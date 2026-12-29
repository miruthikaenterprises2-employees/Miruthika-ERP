const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const SERVER_ROOT = path.resolve(__dirname, '..');
const PROJECT_ROOT = path.resolve(SERVER_ROOT, '..');

// Load server/.env first (explicit path), without overriding variables already set by the environment
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), override: false, quiet: true });

const DATA_DIR = process.env.MIRUTHIKA_DATA_DIR
  ? path.resolve(process.env.MIRUTHIKA_DATA_DIR)
  : path.join(SERVER_ROOT, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const SQLITE_DB_PATH = process.env.MIRUTHIKA_DB_PATH
  ? path.resolve(process.env.MIRUTHIKA_DB_PATH)
  : path.join(DATA_DIR, 'miruthika-erp.db');
const CLIENT_DIST = path.join(PROJECT_ROOT, 'client', 'dist');
const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '0.0.0.0';

function getPgConfig() {
  const schema = String(process.env.PGSCHEMA || 'public').trim() || 'public';
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema)) {
    throw new Error(`Invalid PGSCHEMA value: "${schema}"`);
  }

  const common = {
    // Supabase Session Pooler defaults to pool_size=15; keep each app instance small (4) so multiple PCs/tests fit comfortably
    max: Number(process.env.PGPOOL_MAX) || 4,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 20000,
    keepAlive: true,
    ssl: { rejectUnauthorized: false },
    application_name: 'miruthika-erp',
  };

  const url = (process.env.DATABASE_URL || '').trim();
  const isPlaceholderUrl = url && (url.includes('YOUR_PROJECT_REF') || url.includes('YOUR-PASSWORD') || url.includes('['));
  if (url && !isPlaceholderUrl) {
    return { ...common, connectionString: url, schema };
  }

  const pgHost = (process.env.PGHOST || '').trim();
  const pgPassword = process.env.PGPASSWORD || '';
  if (pgHost && pgPassword) {
    // Supabase Session Pooler requires username as postgres.<project-ref>; auto-fill when only 'postgres' or empty is given
    const projectRef = (process.env.PGPROJECT_REF || 'vwxywzjmnqkojyatuxbr').trim();
    const rawUser = (process.env.PGUSER || '').trim();
    const user = rawUser && rawUser !== 'postgres' ? rawUser : `postgres.${projectRef}`;
    return {
      ...common,
      host: pgHost,
      port: Number(process.env.PGPORT) || 5432,
      database: (process.env.PGDATABASE || 'postgres').trim(),
      user,
      password: pgPassword,
      schema,
    };
  }

  return { schema };
}

function validatePgEnv() {
  const cfg = getPgConfig();
  if (!cfg.connectionString && !cfg.host) {
    throw new Error('Supabase database is not configured. Please fill DATABASE_URL (or PGHOST/PGPASSWORD) in server/.env');
  }
  const badUrl =
    cfg.connectionString &&
    (cfg.connectionString.includes('YOUR_PROJECT_REF') ||
      cfg.connectionString.includes('[YOUR-PASSWORD]') ||
      cfg.connectionString.includes('['));
  if (badUrl) {
    throw new Error(
      'Please replace [YOUR-PASSWORD] and YOUR_PROJECT_REF in server/.env with your real Supabase Session Pooler details (or fill PGHOST/PGUSER/PGPASSWORD instead and clear DATABASE_URL).'
    );
  }
  return cfg;
}

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

module.exports = {
  SERVER_ROOT,
  PROJECT_ROOT,
  DATA_DIR,
  BACKUP_DIR,
  SQLITE_DB_PATH,
  DB_PATH: SQLITE_DB_PATH, // kept for migration script compatibility
  CLIENT_DIST,
  PORT,
  HOST,
  getPgConfig,
  validatePgEnv,
  ensureDirectories,
};
