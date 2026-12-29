/**
 * Backup & Restore for Supabase PostgreSQL.
 *
 * Backups are self-contained JSON files containing every ERP table (including service
 * images and company logo as base64-encoded BYTEA). Restores run inside one atomic
 * Postgres transaction after saving a pre-restore safety backup locally.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const { BACKUP_DIR } = require('../config');
const { wrap, badRequest } = require('../utils/helpers');
const { dbUpload } = require('../utils/upload');
const { DEFAULT_TERMS } = require('../db/constants-seed-terms');

const router = express.Router();

const CLEAR_CONFIRM_TEXT = 'DELETE ALL';
const BACKUP_FORMAT = 'miruthika-erp-backup';
const BACKUP_VERSION = 1;

// Insertion order respects every foreign key constraint in our schema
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

const REQUIRED_TABLES = ['categories', 'services', 'advertisements', 'enquiries', 'company_settings'];
const BYTEA_MARKER = '__miruthika_bytea_base64__';

function stamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function serializeValue(value) {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return { [BYTEA_MARKER]: value.toString('base64') };
  return value;
}

function deserializeValue(value) {
  if (value && typeof value === 'object' && typeof value[BYTEA_MARKER] === 'string') {
    return Buffer.from(value[BYTEA_MARKER], 'base64');
  }
  return value === undefined ? null : value;
}

async function exportAllTables() {
  return transaction(async () => {
    await getDb().exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const db = getDb();
    const tables = {};
    for (const table of TABLES_IN_FK_ORDER) {
      const rows = await db.prepare(`SELECT * FROM ${table}`).all();
      tables[table] = rows.map((row) => {
        const out = {};
        for (const [k, v] of Object.entries(row)) out[k] = serializeValue(v);
        return out;
      });
    }
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      database: 'postgresql',
      created_at: localTimestamp(),
      tables,
    };
  });
}

async function buildBackupBuffer() {
  const payload = await exportAllTables();
  return Buffer.from(JSON.stringify(payload), 'utf8');
}

async function writeBackupFile(destPath) {
  const buf = await buildBackupBuffer();
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((name) => {
      const full = path.join(BACKUP_DIR, name);
      const st = fs.statSync(full);
      return {
        name,
        size: st.size,
        modified_at: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.name.localeCompare(a.name));
}

function pruneAutoBackups(keep = 10) {
  const auto = listBackups().filter((b) => b.name.startsWith('auto-'));
  for (const b of auto.slice(keep)) {
    try {
      fs.rmSync(path.join(BACKUP_DIR, b.name), { force: true });
    } catch (_) {
      // ignore cleanup failure
    }
  }
}

async function createStartupBackupIfNeeded() {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const todayPrefix = `auto-${stamp().slice(0, 8)}`;
    const existingToday = listBackups().some((b) => b.name.startsWith(todayPrefix));
    if (!existingToday) {
      const dest = path.join(BACKUP_DIR, `${todayPrefix}-${stamp().slice(9)}.json`);
      await writeBackupFile(dest);
    }
    pruneAutoBackups(10);
  } catch (err) {
    console.warn('[Backup] Automatic startup backup skipped:', err.message);
  }
}

function parseAndValidateBackup(buffer) {
  if (!buffer || buffer.length < 20) {
    badRequest('Please choose a valid .json backup file downloaded from this ERP.');
  }

  let parsed;
  try {
    parsed = JSON.parse(buffer.toString('utf8'));
  } catch (_) {
    badRequest('Invalid backup file: this file is not valid JSON. Please upload a .json backup file downloaded from Backup & Restore.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    badRequest('Invalid backup file format.');
  }
  if (parsed.format !== BACKUP_FORMAT && !parsed.tables) {
    badRequest('This JSON file is not a Miruthika ERP backup. Please choose a backup file downloaded from Backup & Restore.');
  }
  const tables = parsed.tables;
  if (!tables || typeof tables !== 'object') {
    badRequest('Invalid backup file: no table data found. Restore cancelled.');
  }
  const missing = REQUIRED_TABLES.filter((t) => !Array.isArray(tables[t]));
  if (missing.length > 0) {
    badRequest(`This backup is missing required ERP tables (${missing.join(', ')}). Restore cancelled.`);
  }

  // Normalize: only known tables, every table must be an array (default [] if an optional table key is absent)
  const normalized = {};
  for (const t of TABLES_IN_FK_ORDER) {
    if (tables[t] !== undefined && !Array.isArray(tables[t])) {
      badRequest(`Backup table "${t}" is corrupted. Restore cancelled.`);
    }
    normalized[t] = Array.isArray(tables[t]) ? tables[t] : [];
  }
  return normalized;
}

async function performRestoreFromBuffer(buffer) {
  const tablesData = parseAndValidateBackup(buffer);
  const db = getDb();

  // Ensure schema exists before touching rows (adds any new columns from this version without seeding)
  const { initializeDatabase } = require('../db/migrate');
  await initializeDatabase({ skipSeed: true });

  // Read actual column names in the current schema so backups from slightly older versions restore cleanly
  const colRes = await getDb().exec(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = current_schema()`
  );
  const columnsByTable = new Map();
  for (const r of colRes.rows) {
    if (!columnsByTable.has(r.table_name)) columnsByTable.set(r.table_name, new Set());
    columnsByTable.get(r.table_name).add(r.column_name);
  }

  // Safety backup of current data before replacing (written to disk outside the restore transaction)
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const safetyName = `pre-restore-${stamp()}.json`;
  await writeBackupFile(path.join(BACKUP_DIR, safetyName));

  try {
    await transaction(async () => {
      const truncList = [...TABLES_IN_FK_ORDER].reverse().join(', ');
      await db.exec(`TRUNCATE TABLE ${truncList} RESTART IDENTITY CASCADE`);

      for (const table of TABLES_IN_FK_ORDER) {
        const validCols = columnsByTable.get(table);
        if (!validCols || validCols.size === 0) continue;

        let rows = tablesData[table];
        if (table === 'company_settings' && rows.length === 0) {
          rows = [{ id: 1, company_name: 'Miruthika Enterprises', contact_number: '99407 51620', invoice_prefix: 'ME' }];
        }
        if (rows.length === 0) continue;

        // Pick a stable column set from the schema for every row (missing keys become NULL/default)
        const sampleCols = Object.keys(rows.find((r) => r && typeof r === 'object') || {}).filter((c) => validCols.has(c));
        if (sampleCols.length === 0) continue;
        const colList = sampleCols.map((c) => `"${c}"`).join(', ');
        const maxRowsPerBatch = Math.max(1, Math.floor(4000 / sampleCols.length));

        for (let start = 0; start < rows.length; start += maxRowsPerBatch) {
          const slice = rows.slice(start, start + maxRowsPerBatch);
          const params = [];
          const tuples = [];
          for (const rawRow of slice) {
            const r = rawRow && typeof rawRow === 'object' ? rawRow : {};
            const group = [];
            for (const c of sampleCols) {
              params.push(deserializeValue(r[c]));
              group.push(`$${params.length}`);
            }
            tuples.push(`(${group.join(', ')})`);
          }
          await db.query(`INSERT INTO "${table}" (${colList}) VALUES ${tuples.join(', ')}`, params);
        }
      }

      // Reset identity sequences so future inserts never collide with restored IDs
      const idTables = TABLES_IN_FK_ORDER.filter((t) => !['advertisement_services', 'app_meta', 'schema_migrations', 'company_settings'].includes(t));
      for (const table of idTables) {
        await db.exec(
          `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 0) + 1, false)`
        );
      }

      await db
        .prepare("INSERT INTO app_meta (key, value) VALUES ('seed_completed', '1') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value")
        .run();
    });
  } catch (err) {
    throw err;
  }

  return {
    success: true,
    message: 'Database restored successfully. A safety backup of your previous data was saved automatically.',
    safety_backup: safetyName,
  };
}

router.get(
  '/download',
  wrap(async (_req, res) => {
    const buffer = await buildBackupBuffer();
    const filename = `miruthika-erp-backup-${stamp()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  })
);

router.get(
  '/list',
  wrap((_req, res) => {
    res.json(listBackups());
  })
);

router.post(
  '/local',
  wrap(async (_req, res) => {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const filename = `manual-${stamp()}.json`;
    const dest = path.join(BACKUP_DIR, filename);
    await writeBackupFile(dest);
    res.status(201).json({ success: true, backup: listBackups().find((b) => b.name === filename), list: listBackups() });
  })
);

router.post(
  '/restore',
  dbUpload.single('backup'),
  wrap(async (req, res) => {
    if (!req.file) badRequest('Please choose a .json backup file to upload.');
    res.json(await performRestoreFromBuffer(req.file.buffer));
  })
);

router.post(
  '/restore-local',
  wrap(async (req, res) => {
    const name = String(req.body.name || '');
    if (!/^[A-Za-z0-9._-]+\.json$/.test(name)) badRequest('Invalid backup file name.');
    const fullPath = path.join(BACKUP_DIR, name);
    if (!fs.existsSync(fullPath)) badRequest('Selected local backup file was not found.');
    res.json(await performRestoreFromBuffer(fs.readFileSync(fullPath)));
  })
);

/**
 * Clear all business data so the owner can enter fresh data.
 * - Requires confirm_text === 'DELETE ALL'
 * - Always writes a pre-clear-all-*.json safety backup on disk before deleting anything
 * - Runs in a single atomic Postgres transaction and resets ID counters back to 1
 * - Sets seed_completed = '1' so sample data is NEVER re-created on restart
 */
async function clearAllBusinessData({ keepSettings = true, keepCategories = true } = {}) {
  const db = getDb();

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const safetyName = `pre-clear-all-${stamp()}.json`;
  await writeBackupFile(path.join(BACKUP_DIR, safetyName));

  const tablesToTruncate = [
    'quotation_items',
    'jobs',
    'quotations',
    'enquiry_followups',
    'enquiries',
    'advertisement_services',
    'advertisements',
    'customers',
    'services',
  ];
  if (!keepCategories) tablesToTruncate.push('categories');

  const deletedCounts = await transaction(async () => {
    const counts = {};
    for (const t of tablesToTruncate) {
      counts[t] = Number((await db.prepare(`SELECT COUNT(*) AS c FROM "${t}"`).get()).c);
    }

    await db.exec(`TRUNCATE TABLE ${tablesToTruncate.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`);

    if (!keepSettings) {
      await db
        .prepare(
          `UPDATE company_settings
           SET company_name = 'Miruthika Enterprises', contact_number = '99407 51620', whatsapp_number = '99407 51620',
               address = '', email = '', gst_number = '', invoice_prefix = 'ME', default_terms = ?,
               logo_data = NULL, logo_mime = NULL, updated_at = ?
           WHERE id = 1`
        )
        .run(DEFAULT_TERMS, localTimestamp());
    }

    // Guarantee sample data never comes back after a manual clear (even after restart)
    await db
      .prepare("INSERT INTO app_meta (key, value) VALUES ('seed_completed', '1') ON CONFLICT (key) DO UPDATE SET value = '1'")
      .run();

    return counts;
  });

  return {
    success: true,
    message: 'All selected data has been cleared. Fresh IDs start from 1 and sample data will not return.',
    safety_backup: safetyName,
    kept_settings: keepSettings,
    kept_categories: keepCategories,
    deleted_counts: deletedCounts,
  };
}

router.post(
  '/clear-all',
  wrap(async (req, res) => {
    const body = req.body || {};
    if (String(body.confirm_text || '').trim() !== CLEAR_CONFIRM_TEXT) {
      badRequest('Please type DELETE ALL exactly to confirm clearing all data.');
    }
    const keepSettings = body.keep_settings !== false && body.keep_settings !== 'false';
    const keepCategories = body.keep_categories !== false && body.keep_categories !== 'false';
    res.json(await clearAllBusinessData({ keepSettings, keepCategories }));
  })
);

module.exports = {
  backupRouter: router,
  createStartupBackupIfNeeded,
  listBackups,
  writeBackupFile,
  clearAllBusinessData,
};
