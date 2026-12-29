const fs = require('fs');
const path = require('path');
const { getDb, transaction } = require('./connection');
const { seedDatabase } = require('./seed');
const { DEFAULT_TERMS } = require('./constants-seed-terms');

const ADDITIVE_STATEMENTS = [
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS whatsapp_number TEXT DEFAULT '99407 51620'",
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS address TEXT DEFAULT ''",
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS email TEXT DEFAULT ''",
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS gst_number TEXT DEFAULT ''",
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS invoice_prefix TEXT NOT NULL DEFAULT 'ME'",
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS default_terms TEXT DEFAULT ''",
  'ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS logo_data BYTEA',
  'ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS logo_mime TEXT',
  "ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS updated_at TEXT DEFAULT ''",
  "ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS next_follow_up_date TEXT DEFAULT ''",
  'ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL',
  "ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS interested_service_name TEXT DEFAULT ''",
];

async function initializeDatabase({ skipSeed = false } = {}) {
  const db = getDb();
  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');

  await transaction(async () => {
    await db.exec(schemaSql);
    for (const stmt of ADDITIVE_STATEMENTS) {
      await db.exec(stmt);
    }
    await db.exec("CREATE UNIQUE INDEX IF NOT EXISTS categories_name_nocase ON categories (LOWER(name))");
    await db
      .prepare('INSERT INTO schema_migrations (version) VALUES (1) ON CONFLICT (version) DO NOTHING')
      .run();
    await db
      .prepare(
        `INSERT INTO company_settings (id, company_name, contact_number, whatsapp_number, address, email, invoice_prefix, default_terms)
         VALUES (1, 'Miruthika Enterprises', '99407 51620', '99407 51620', '', '', 'ME', ?)
         ON CONFLICT (id) DO NOTHING`
      )
      .run(DEFAULT_TERMS);
  });

  if (!skipSeed) {
    await seedDatabase();
  }
}

module.exports = { initializeDatabase, DEFAULT_TERMS };
