const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const { wrap, str, badRequest, notFound, conflict, likePattern } = require('../utils/helpers');
const { validatePhone, normalizePhoneKey } = require('../utils/customerHelper');

const router = express.Router();

async function getCustomerOrThrow(db, id) {
  const row = (await db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(id)));
  if (!row) notFound('Customer not found.');
  return row;
}

router.get(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const search = str(req.query.search);
    const params = [];
    let where = '';
    if (search) {
      const p = likePattern(search);
      where = 'WHERE c.name LIKE ? OR c.business_name LIKE ? OR c.phone LIKE ? OR c.whatsapp LIKE ? OR c.location LIKE ?';
      params.push(p, p, p, p, p);
    }
    const rows = (await db
      .prepare(
        `SELECT c.*,
           (SELECT COUNT(*) FROM enquiries e WHERE e.customer_id = c.id OR e.phone = c.phone) AS enquiry_count,
           (SELECT COUNT(*) FROM quotations q WHERE q.customer_id = c.id OR q.phone = c.phone) AS quotation_count,
           (SELECT COUNT(*) FROM jobs j WHERE j.customer_id = c.id OR j.phone = c.phone) AS job_count,
           (SELECT MAX(e.enquiry_date) FROM enquiries e WHERE e.customer_id = c.id OR e.phone = c.phone) AS last_enquiry_date
         FROM customers c ${where}
         ORDER BY c.id DESC`
      )
      .all(...params));
    res.json(rows);
  })
);

router.get(
  '/:id/history',
  wrap(async (req, res) => {
    const db = getDb();
    const customer = (await getCustomerOrThrow(db, req.params.id));
    const [enquiries, quotations, jobs] = await Promise.all([
      db
        .prepare(
          `SELECT e.*, COALESCE(s.name, e.interested_service_name, '') AS service_display_name
           FROM enquiries e LEFT JOIN services s ON s.id = e.service_id
           WHERE e.customer_id = ? OR e.phone = ? ORDER BY e.enquiry_date DESC, e.id DESC`
        )
        .all(customer.id, customer.phone),
      db
        .prepare('SELECT id, quote_number, quote_date, total, status FROM quotations WHERE customer_id = ? OR phone = ? ORDER BY id DESC')
        .all(customer.id, customer.phone),
      db
        .prepare(
          'SELECT id, job_number, title, status, total_amount, paid_amount, due_date FROM jobs WHERE customer_id = ? OR phone = ? ORDER BY id DESC'
        )
        .all(customer.id, customer.phone),
    ]);

    res.json({ customer, enquiries, quotations, jobs });
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const name = str(req.body.name);
    if (!name) badRequest('Customer Name is required.');
    const phone = validatePhone(req.body.phone, 'Phone Number');
    const key = normalizePhoneKey(phone);
    const allPhones = (await db.prepare('SELECT id, phone FROM customers').all());
    if (allPhones.some((c) => normalizePhoneKey(c.phone) === key)) {
      conflict('A customer with this phone number already exists.');
    }

    const result = (await db
      .prepare(
        `INSERT INTO customers (name, business_name, phone, whatsapp, location, email, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        str(req.body.business_name),
        phone,
        str(req.body.whatsapp) || phone,
        str(req.body.location),
        str(req.body.email),
        str(req.body.notes)
      ));
    res.status(201).json((await db.prepare('SELECT * FROM customers WHERE id = ?').get(Number(result.lastInsertRowid))));
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const customer = (await getCustomerOrThrow(db, req.params.id));
    const name = str(req.body.name !== undefined ? req.body.name : customer.name);
    if (!name) badRequest('Customer Name is required.');
    const phone = validatePhone(req.body.phone !== undefined ? req.body.phone : customer.phone, 'Phone Number');

    const key = normalizePhoneKey(phone);
    const others = (await db.prepare('SELECT id, phone FROM customers WHERE id != ?').all(customer.id));
    if (others.some((c) => normalizePhoneKey(c.phone) === key)) {
      conflict('Another customer with this phone number already exists.');
    }

    (await db.prepare(
      `UPDATE customers SET name = ?, business_name = ?, phone = ?, whatsapp = ?, location = ?, email = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      name,
      str(req.body.business_name !== undefined ? req.body.business_name : customer.business_name),
      phone,
      str(req.body.whatsapp !== undefined ? req.body.whatsapp : customer.whatsapp),
      str(req.body.location !== undefined ? req.body.location : customer.location),
      str(req.body.email !== undefined ? req.body.email : customer.email),
      str(req.body.notes !== undefined ? req.body.notes : customer.notes),
      localTimestamp(),
      customer.id
    ));
    res.json((await db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id)));
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    (await transaction(async () => {
      const customer = (await getCustomerOrThrow(db, req.params.id));
      // Linked enquiries, quotations and jobs keep their own snapshots (customer_id set to NULL)
      (await db.prepare('DELETE FROM customers WHERE id = ?').run(customer.id));
    }));
    res.json({ success: true });
  })
);

module.exports = router;
