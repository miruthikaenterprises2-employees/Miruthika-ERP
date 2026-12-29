/**
 * PostgreSQL (Supabase) data-access layer.
 *
 * Exposes an interface compatible with the old SQLite layer, made async:
 *   const db = getDb();
 *   await db.prepare('SELECT * FROM services WHERE id = ?').get(id);
 *   await db.prepare('...').all(...params);
 *   const r = await db.prepare('INSERT INTO ... VALUES (?)').run(val); // -> { changes, lastInsertRowid }
 *   await db.exec(multiStatementSql);
 *   await transaction(() => { ... }); // nested transactions reuse the same client via AsyncLocalStorage
 */
const { Pool, types } = require('pg');
const { AsyncLocalStorage } = require('node:async_hooks');
const { validatePgEnv } = require('../config');

// Postgres returns int8 (COUNT(*), BIGINT) and numeric as strings by default -> parse as JS numbers
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

const TABLE_TIMESTAMP_EXPR = "to_char(timezone('Asia/Kolkata', now()), 'YYYY-MM-DD HH24:MI:SS')";
const NO_ID_TABLES = new Set(['advertisement_services', 'app_meta', 'schema_migrations']);

const als = new AsyncLocalStorage();
let pool = null;

function getPool() {
  if (!pool) {
    const cfg = validatePgEnv();
    const { schema, ...poolCfg } = cfg;
    pool = new Pool(poolCfg);
    pool.on('error', (err) => {
      console.error('[Postgres] Unexpected idle client error:', err.message);
    });
  }
  return pool;
}

async function ensureSchema(client) {
  const schema = getSchemaName();
  if (schema === 'public') return;
  if (!client.__searchPathPromise) {
    client.__searchPathPromise = client
      .query(`SET search_path TO "${schema}", public`)
      .catch((err) => {
        delete client.__searchPathPromise;
        throw err;
      });
  }
  await client.__searchPathPromise;
}

function getSchemaName() {
  const schema = String(process.env.PGSCHEMA || 'public').trim() || 'public';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema)) {
    throw new Error(`Invalid PGSCHEMA: ${schema}`);
  }
  return schema;
}

/**
 * Converts SQLite-flavoured SQL to Postgres SQL:
 *  - datetime('now', 'localtime') -> IST timestamp expression (TEXT 'YYYY-MM-DD HH24:MI:SS')
 *  - LIKE -> ILIKE (SQLite LIKE is case-insensitive for ASCII)
 *  - ? placeholders -> $1, $2, ... (respecting quotes and comments)
 */
function transformCodeChunk(chunk) {
  return chunk
    .replace(/\bCOLLATE\s+NOCASE\b/gi, '')
    .replace(/\bLIKE\b/g, 'ILIKE');
}

function toPgSql(sql) {
  const src = String(sql)
    .replace(/datetime\('now',\s*'localtime'\)/gi, TABLE_TIMESTAMP_EXPR)
    .replace(/datetime\('now'\)/gi, TABLE_TIMESTAMP_EXPR);
  let out = '';
  let codeBuf = '';
  let paramIndex = 0;
  let i = 0;

  const flushCode = () => {
    if (!codeBuf) return;
    // Replace ? placeholders inside code chunk using a running index offset via closure counter
    let replaced = '';
    for (let k = 0; k < codeBuf.length; k++) {
      if (codeBuf[k] === '?') {
        paramIndex += 1;
        replaced += `$${paramIndex}`;
      } else {
        replaced += codeBuf[k];
      }
    }
    out += transformCodeChunk(replaced);
    codeBuf = '';
  };

  while (i < src.length) {
    const ch = src[i];
    if (ch === "'") {
      flushCode();
      out += ch;
      i++;
      while (i < src.length) {
        out += src[i];
        if (src[i] === "'") {
          if (src[i + 1] === "'") {
            out += src[i + 1];
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '"') {
      flushCode();
      out += ch;
      i++;
      while (i < src.length) {
        out += src[i];
        if (src[i] === '"') {
          if (src[i + 1] === '"') {
            out += src[i + 1];
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (ch === '-' && src[i + 1] === '-') {
      flushCode();
      while (i < src.length && src[i] !== '\n') {
        out += src[i];
        i++;
      }
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      flushCode();
      out += '/*';
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i];
        i++;
      }
      if (i < src.length) {
        out += '*/';
        i += 2;
      }
      continue;
    }
    codeBuf += ch;
    i++;
  }
  flushCode();
  return out;
}

async function executeQuery(text, params, { alreadyConverted = false } = {}) {
  const converted = alreadyConverted ? text : toPgSql(text);
  for (let attempt = 0; attempt < 4; attempt++) {
    const active = als.getStore();
    if (active) {
      await ensureSchema(active.client);
      return active.client.query(converted, params);
    }
    const client = await getPool().connect();
    let destroy = false;
    try {
      await ensureSchema(client);
      const result = await client.query(converted, params);
      client.release();
      return result;
    } catch (err) {
      const msg = `${err.code || ''} ${err.message || ''}`;
      const transientPooler = /EMAXCONNSESSION|max clients reached|Connection terminated|ECONNRESET|terminating connection/i.test(msg);
      if (transientPooler || /^(08|XX)/.test(err.code || '')) destroy = true;
      try {
        client.release(destroy);
      } catch (_) {
        // ignore release error
      }
      if (!transientPooler || attempt === 3) throw err;
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw new Error('Database query failed after retries.');
}

const preparedDb = {
  prepare(sql) {
    return {
      async get(...params) {
        const res = await executeQuery(sql, params);
        return res.rows[0];
      },
      async all(...params) {
        const res = await executeQuery(sql, params);
        return res.rows;
      },
      async run(...params) {
        let converted = toPgSql(sql);
        const insertMatch = /^\s*INSERT\s+INTO\s+"?([a-zA-Z_][a-zA-Z0-9_]*)"?/i.exec(converted);
        if (insertMatch && !/\bRETURNING\b/i.test(converted)) {
          const table = insertMatch[1].toLowerCase();
          if (!NO_ID_TABLES.has(table)) converted += ' RETURNING id';
        }
        const res = await executeQuery(converted, params, { alreadyConverted: true });
        return {
          changes: res.rowCount || 0,
          lastInsertRowid: res.rows && res.rows[0] && res.rows[0].id !== undefined ? Number(res.rows[0].id) : undefined,
        };
      },
    };
  },
  async exec(sql) {
    const active = als.getStore();
    if (active) {
      await ensureSchema(active.client);
      return active.client.query(sql);
    }
    const client = await getPool().connect();
    try {
      await ensureSchema(client);
      return await client.query(sql);
    } finally {
      client.release();
    }
  },
  async query(sql, params = []) {
    return executeQuery(sql, params, { alreadyConverted: true });
  },
};

function getDb() {
  return preparedDb;
}

/**
 * Runs fn inside a Postgres transaction on a dedicated client.
 * Any db.prepare(...) call made anywhere inside fn (via AsyncLocalStorage) uses that same client.
 * Nested transaction(...) calls join the outer transaction (matching previous SQLite behaviour).
 */
async function transaction(fn) {
  const existing = als.getStore();
  if (existing) {
    return fn(existing.client);
  }
  const client = await getPool().connect();
  try {
    await ensureSchema(client);
    await client.query('BEGIN');
    const result = await als.run({ client }, () => fn(client));
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (_) {
      // ignore rollback error
    }
    throw err;
  } finally {
    client.release();
  }
}

async function closeDb() {
  if (pool) {
    const p = pool;
    pool = null;
    await p.end();
  }
}

async function reopenDb() {
  await closeDb();
  getPool();
  return getDb();
}

function localTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

module.exports = {
  getDb,
  getPool,
  closeDb,
  reopenDb,
  transaction,
  localTimestamp,
  toPgSql,
};
