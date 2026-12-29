/**
 * Copies all existing data from the local SQLite file (server/data/miruthika-erp.db)
 * into your Supabase PostgreSQL database.
 *
 * Usage:
 *   node server/scripts/migrate-sqlite-to-pg.js            # refuses to overwrite non-empty target
 *   node server/scripts/migrate-sqlite-to-pg.js --force    # replaces target tables with SQLite data
 *
 * The original .db file is NEVER modified: we copy it (plus -wal / -shm) to a temporary
 * folder and read from the copy.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

// Allow --schema=<name> override before config/connection are loaded
const schemaArg = process.argv.find((a) => a.startsWith('--schema='));
if (schemaArg) process.env.PGSCHEMA = schemaArg.slice('--schema='.length);

const { SQLITE_DB_PATH, getPgConfig } = require('../src/config');
const { getDb, transaction, closeDb } = require('../src/db/connection');
const { initializeDatabase } = require('../src/db/migrate');

const force = process.argv.includes('--force');

const TABLES_IN_FK_ORDER = [
  'schema_migrations',
  'app_meta',
  'company_settings',
  'categories',
  'services',
  'advertisements',
  'advertisement_services',
  'customers',
  'enquiries',
  'enquiry_followups',
  'quotations',
  'quotation_items',
  'jobs',
];

function readSqliteData(dbFilePath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'miruthika-sqlite-copy-'));
  const tmpDb = path.join(tmpDir, 'source.db');
  try {
    fs.copyFileSync(dbFilePath, tmpDb);
    for (const ext of ['-wal', '-shm']) {
      if (fs.existsSync(dbFilePath + ext)) fs.copyFileSync(dbFilePath + ext, tmpDb + ext);
    }
    const sqlite = new DatabaseSync(tmpDb);
    try {
      const tables = {};
      const existingTables = new Set(
        sqlite
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all()
          .map((r) => r.name)
      );
      for (const table of TABLES_IN_FK_ORDER) {
        if (!existingTables.has(table)) {
          tables[table] = [];
          continue;
        }
        const rows = sqlite.prepare(`SELECT * FROM ${table}`).all();
        tables[table] = rows.map((row) => {
          const out = {};
          for (const [k, v] of Object.entries(row)) {
            // node:sqlite returns BLOBs as Uint8Array; pg expects Buffer for BYTEA
            out[k] = v instanceof Uint8Array && !Buffer.isBuffer(v) ? Buffer.from(v) : v;
          }
          return out;
        });
      }
      return tables;
    } finally {
      sqlite.close();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  console.log('============================================================');
  console.log('  Miruthika ERP — Migrate local SQLite data to Supabase');
  console.log(`  Source SQLite: ${SQLITE_DB_PATH}`);
  console.log(`  Target PG:     ${getPgConfig().host || 'DATABASE_URL'} / schema: ${process.env.PGSCHEMA || 'public'}`);
  console.log('============================================================\n');

  if (!fs.existsSync(SQLITE_DB_PATH)) {
    throw new Error(`SQLite database file not found at ${SQLITE_DB_PATH}`);
  }

  // Create schema structure first (skipSeed so we never write sample data on top)
  await initializeDatabase({ skipSeed: true });

  const db = getDb();
  const existingSvc = await db.prepare('SELECT COUNT(*) AS c FROM services').get();
  const existingCat = await db.prepare('SELECT COUNT(*) AS c FROM categories').get();

  if (!force && (Number(existingSvc.c) > 0 || Number(existingCat.c) > 0)) {
    console.log('Target Supabase schema already contains data — nothing was overwritten.');
    console.log(`  Existing categories: ${existingCat.c}, services: ${existingSvc.c}`);
    console.log('  If you really want to replace it with the local SQLite copy, run with --force');
    await closeDb();
    return;
  }

  console.log('Reading SQLite database (via temporary copy)...');
  const sqliteTables = readSqliteData(SQLITE_DB_PATH);

  // Read target schema columns so only valid columns are inserted
  const colRes = await db.query(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema()`
  );
  const colsByTable = new Map();
  for (const r of colRes.rows) {
    if (!colsByTable.has(r.table_name)) colsByTable.set(r.table_name, new Set());
    colsByTable.get(r.table_name).add(r.column_name);
  }

  await transaction(async () => {
    const truncList = [...TABLES_IN_FK_ORDER].reverse().join(', ');
    await db.exec(`TRUNCATE TABLE ${truncList} RESTART IDENTITY CASCADE`);

    for (const table of TABLES_IN_FK_ORDER) {
      const rows = sqliteTables[table] || [];
      if (rows.length === 0) continue;
      const validCols = colsByTable.get(table);
      const sampleCols = Object.keys(rows[0]).filter((c) => validCols.has(c));
      const colList = sampleCols.map((c) => `"${c}"`).join(', ');
      const maxRowsPerBatch = Math.max(1, Math.floor(4000 / sampleCols.length));

      for (let start = 0; start < rows.length; start += maxRowsPerBatch) {
        const slice = rows.slice(start, start + maxRowsPerBatch);
        const params = [];
        const tuples = [];
        for (const row of slice) {
          const group = [];
          for (const c of sampleCols) {
            const v = row[c] === undefined ? null : row[c];
            params.push(v);
            group.push(`$${params.length}`);
          }
          tuples.push(`(${group.join(', ')})`);
        }
        await db.query(`INSERT INTO "${table}" (${colList}) VALUES ${tuples.join(', ')}`, params);
      }
    }

    // Reset identity sequences to MAX(id) + 1
    const idTables = TABLES_IN_FK_ORDER.filter(
      (t) => !['advertisement_services', 'app_meta', 'schema_migrations', 'company_settings'].includes(t)
    );
    for (const table of idTables) {
      await db.exec(
        `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`
      );
    }

    // Never auto-seed sample data over migrated data
    await db
      .prepare(
        "INSERT INTO app_meta (key, value) VALUES ('seed_completed', '1') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value"
      )
      .run();
  });

  console.log('\nMigration complete! Verifying row counts in Supabase:\n');
  let allMatch = true;
  for (const table of TABLES_IN_FK_ORDER) {
    const srcCount = (sqliteTables[table] || []).length;
    const dstCount = Number((await db.prepare(`SELECT COUNT(*) AS c FROM "${table}"`).get()).c);
    const match = srcCount === dstCount || (table === 'app_meta' && dstCount >= srcCount);
    if (!match) allMatch = false;
    console.log(`  ${match ? '✔' : '✘'} ${table.padEnd(25)} SQLite: ${String(srcCount).padStart(4)}   Supabase: ${String(dstCount).padStart(4)}`);
  }

  await closeDb();
  if (!allMatch) throw new Error('Row count mismatch detected after migration!');
  console.log('\n✓ All data copied to Supabase and verified. Original SQLite file was left untouched.\n');
}

main().catch(async (err) => {
  console.error('\n[Migration failed]', err);
  try {
    await closeDb();
  } catch (_) {
    // ignore
  }
  process.exit(1);
});
