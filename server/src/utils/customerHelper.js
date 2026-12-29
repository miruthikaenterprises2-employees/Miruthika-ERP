const { str, badRequest } = require('./helpers');
const { localTimestamp } = require('../db/connection');

function normalizePhoneKey(phone) {
  return String(phone || '').replace(/[\s\-()+]/g, '').slice(-10);
}

function validatePhone(value, label = 'Phone Number') {
  const trimmed = str(value);
  if (!trimmed) badRequest(`${label} is required.`);
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) {
    badRequest(`${label} must contain between 8 and 15 digits.`);
  }
  return trimmed;
}

/**
 * Creates or updates a customer matched by phone digits.
 * Safe to call inside an existing transaction (uses the ALS transaction client).
 */
async function upsertCustomerRecord(db, { name, business_name = '', phone, whatsapp = '', location = '', email = '', notes = '' }) {
  const cleanPhone = validatePhone(phone, 'Phone Number');
  const key = normalizePhoneKey(cleanPhone);
  const allCustomers = await db.prepare('SELECT * FROM customers').all();
  const existing = allCustomers.find((row) => normalizePhoneKey(row.phone) === key);

  const now = localTimestamp();
  if (existing) {
    const updatedName = str(name) || existing.name;
    await db
      .prepare(
        `UPDATE customers
         SET name = ?, business_name = ?, whatsapp = ?, location = ?, email = ?, notes = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        updatedName,
        str(business_name) || existing.business_name,
        str(whatsapp) || existing.whatsapp,
        str(location) || existing.location,
        str(email) || existing.email,
        str(notes) || existing.notes,
        now,
        existing.id
      );
    return existing.id;
  }

  const result = await db
    .prepare(
      `INSERT INTO customers (name, business_name, phone, whatsapp, location, email, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(str(name), str(business_name), cleanPhone, str(whatsapp), str(location), str(email), str(notes), now, now);
  return Number(result.lastInsertRowid);
}

module.exports = { upsertCustomerRecord, validatePhone, normalizePhoneKey };
