const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const { wrap, str, num, badRequest, notFound, isValidDateString, todayISO, round2, likePattern } = require('../utils/helpers');
const { validatePhone, upsertCustomerRecord } = require('../utils/customerHelper');
const { nextDocumentNumber } = require('../utils/numbering');

const router = express.Router();
const STATUSES = ['Pending', 'In Progress', 'Completed', 'Delivered'];

function decorateJob(row) {
  const total = round2(Number(row.total_amount || 0));
  const paid = round2(Number(row.paid_amount || 0));
  const balance = round2(Math.max(0, total - paid));
  const paymentStatus = balance <= 0 && total > 0 ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid';
  return { ...row, total_amount: total, paid_amount: paid, balance_amount: balance, payment_status: paymentStatus };
}

async function getJobOrThrow(db, id) {
  const row = (await db.prepare('SELECT * FROM jobs WHERE id = ?').get(Number(id)));
  if (!row) notFound('Job not found.');
  return row;
}

async function validateJobBody(db, body, existing = null) {
  const customerName = str(body.customer_name !== undefined ? body.customer_name : existing?.customer_name);
  if (!customerName) badRequest('Customer Name is required.');
  const phone = validatePhone(body.phone !== undefined ? body.phone : existing?.phone, 'Phone Number');
  const title = str(body.title !== undefined ? body.title : existing?.title);
  if (!title) badRequest('Job / Project Title is required.');

  const status = str(body.status !== undefined ? body.status : existing?.status || 'Pending');
  if (!STATUSES.includes(status)) badRequest('Please select a valid job Status.');

  const total = num(body.total_amount !== undefined ? body.total_amount : existing?.total_amount ?? 0, 0);
  if (!Number.isFinite(total) || total < 0) badRequest('Total Amount must be a non-negative number.');
  const paid = num(body.paid_amount !== undefined ? body.paid_amount : existing?.paid_amount ?? 0, 0);
  if (!Number.isFinite(paid) || paid < 0) badRequest('Paid Amount must be a non-negative number.');
  if (paid > total) badRequest('Paid Amount cannot exceed Total Amount.');

  const startDate = str(body.start_date !== undefined ? body.start_date : existing?.start_date || todayISO());
  const dueDate = str(body.due_date !== undefined ? body.due_date : existing?.due_date || '');
  if (!isValidDateString(startDate)) badRequest('Start Date must be a valid date.');
  if (!isValidDateString(dueDate)) badRequest('Due Date must be a valid date.');

  const resolveFk = async (key, table) => {
    if (body[key] === undefined) return existing?.[key] ?? null;
    if (body[key] === null || body[key] === '') return null;
    const id = Number(body[key]);
    const found = await (await db.prepare(`SELECT id FROM ${table} WHERE id = ?`).get(id));
    if (!Number.isInteger(id) || !found) {
      badRequest(`Linked ${table} record does not exist.`);
    }
    return id;
  };

  return {
    customer_name: customerName,
    business_name: str(body.business_name !== undefined ? body.business_name : existing?.business_name || ''),
    phone,
    title,
    description: str(body.description !== undefined ? body.description : existing?.description || ''),
    status,
    total_amount: total,
    paid_amount: paid,
    start_date: startDate,
    due_date: dueDate,
    notes: str(body.notes !== undefined ? body.notes : existing?.notes || ''),
    quotation_id: await (await resolveFk('quotation_id', 'quotations')),
    enquiry_id: await (await resolveFk('enquiry_id', 'enquiries')),
    customer_id: await (await resolveFk('customer_id', 'customers')),
  };
}

router.get(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const search = str(req.query.search);
    const status = str(req.query.status);
    const where = [];
    const params = [];
    if (search) {
      const p = likePattern(search);
      where.push('(job_number LIKE ? OR customer_name LIKE ? OR business_name LIKE ? OR phone LIKE ? OR title LIKE ?)');
      params.push(p, p, p, p, p);
    }
    if (status && STATUSES.includes(status)) {
      where.push('status = ?');
      params.push(status);
    }
    const sql = `SELECT * FROM jobs ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
    res.json((await db.prepare(sql).all(...params)).map(decorateJob));
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    res.json(decorateJob((await getJobOrThrow(getDb(), req.params.id))));
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const data = (await validateJobBody(db, req.body));
    const id = (await transaction(async () => {
      const jobNumber = (await nextDocumentNumber(db, 'jobs', 'job_number', 'JOB'));
      const r = (await db
        .prepare(
          `INSERT INTO jobs
             (job_number, quotation_id, enquiry_id, customer_id, customer_name, business_name, phone, title, description,
              status, total_amount, paid_amount, start_date, due_date, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          jobNumber,
          data.quotation_id,
          data.enquiry_id,
          data.customer_id,
          data.customer_name,
          data.business_name,
          data.phone,
          data.title,
          data.description,
          data.status,
          data.total_amount,
          data.paid_amount,
          data.start_date,
          data.due_date,
          data.notes
        ));
      const jobId = Number(r.lastInsertRowid);
      const cid = (await upsertCustomerRecord(db, {
        name: data.customer_name,
        business_name: data.business_name,
        phone: data.phone,
        location: '',
      }));
      (await db.prepare('UPDATE jobs SET customer_id = ? WHERE id = ?').run(cid, jobId));
      return jobId;
    }));
    res.status(201).json(decorateJob((await getJobOrThrow(db, id))));
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getJobOrThrow(db, id));
    const data = (await validateJobBody(db, req.body, existing));

    (await transaction(async () => {
      (await db.prepare(
        `UPDATE jobs
         SET quotation_id = ?, enquiry_id = ?, customer_name = ?, business_name = ?, phone = ?, title = ?, description = ?,
             status = ?, total_amount = ?, paid_amount = ?, start_date = ?, due_date = ?, notes = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.quotation_id,
        data.enquiry_id,
        data.customer_name,
        data.business_name,
        data.phone,
        data.title,
        data.description,
        data.status,
        data.total_amount,
        data.paid_amount,
        data.start_date,
        data.due_date,
        data.notes,
        localTimestamp(),
        id
      ));
      const cid = (await upsertCustomerRecord(db, {
        name: data.customer_name,
        business_name: data.business_name,
        phone: data.phone,
      }));
      (await db.prepare('UPDATE jobs SET customer_id = ? WHERE id = ?').run(cid, id));
    }));
    res.json(decorateJob((await getJobOrThrow(db, id))));
  })
);

router.patch(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getJobOrThrow(db, id));
    const merged = { ...existing, ...req.body };
    const data = (await validateJobBody(db, merged, existing));

    (await transaction(async () => {
      (await db.prepare(
        `UPDATE jobs
         SET quotation_id = ?, enquiry_id = ?, customer_name = ?, business_name = ?, phone = ?, title = ?, description = ?,
             status = ?, total_amount = ?, paid_amount = ?, start_date = ?, due_date = ?, notes = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.quotation_id,
        data.enquiry_id,
        data.customer_name,
        data.business_name,
        data.phone,
        data.title,
        data.description,
        data.status,
        data.total_amount,
        data.paid_amount,
        data.start_date,
        data.due_date,
        data.notes,
        localTimestamp(),
        id
      ));
    }));
    res.json(decorateJob((await getJobOrThrow(db, id))));
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    (await transaction(async () => {
      (await getJobOrThrow(db, req.params.id));
      (await db.prepare('DELETE FROM jobs WHERE id = ?').run(Number(req.params.id)));
    }));
    res.json({ success: true });
  })
);

module.exports = router;
