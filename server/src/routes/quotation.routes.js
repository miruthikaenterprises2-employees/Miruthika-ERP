const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const {
  wrap,
  str,
  num,
  badRequest,
  notFound,
  isValidDateString,
  todayISO,
  shiftDateISO,
  round2,
  likePattern,
} = require('../utils/helpers');
const { validatePhone, upsertCustomerRecord } = require('../utils/customerHelper');
const { nextDocumentNumber } = require('../utils/numbering');
const { DEFAULT_TERMS } = require('../db/constants-seed-terms');

const router = express.Router();
const STATUSES = ['Draft', 'Sent', 'Accepted', 'Rejected'];

async function getQuoteOrThrow(db, id) {
  const q = (await db.prepare('SELECT * FROM quotations WHERE id = ?').get(Number(id)));
  if (!q) notFound('Quotation not found.');
  return q;
}

async function attachItems(db, quotes) {
  if (!quotes.length) return [];
  const rows = (await db.prepare('SELECT * FROM quotation_items ORDER BY quotation_id ASC, sort_order ASC, id ASC').all());
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.quotation_id)) map.set(r.quotation_id, []);
    map.get(r.quotation_id).push({
      ...r,
      quantity: Number(r.quantity),
      unit_price: Number(r.unit_price),
      line_total: Number(r.line_total),
    });
  }
  return quotes.map((q) => ({ ...q, items: map.get(q.id) || [] }));
}

async function validateQuoteBody(db, body, existing = null) {
  const customerName = str(body.customer_name !== undefined ? body.customer_name : existing?.customer_name);
  if (!customerName) badRequest('Customer Name is required.');
  const phone = validatePhone(body.phone !== undefined ? body.phone : existing?.phone, 'Phone Number');

  const status = str(body.status !== undefined ? body.status : existing?.status || 'Draft');
  if (!STATUSES.includes(status)) badRequest('Please select a valid quotation status.');

  const quoteDate = str(body.quote_date !== undefined ? body.quote_date : existing?.quote_date || todayISO()) || todayISO();
  if (!isValidDateString(quoteDate)) badRequest('Quote Date must be a valid date.');
  const validityDate = str(body.validity_date !== undefined ? body.validity_date : existing?.validity_date || '');
  if (!isValidDateString(validityDate)) badRequest('Validity Date must be a valid date.');

  let enquiryId = null;
  if (body.enquiry_id !== undefined) {
    enquiryId = body.enquiry_id ? Number(body.enquiry_id) : null;
    if (enquiryId && !(await db.prepare('SELECT id FROM enquiries WHERE id = ?').get(enquiryId))) {
      badRequest('Linked enquiry does not exist.');
    }
  } else {
    enquiryId = existing?.enquiry_id || null;
  }

  const rawItems = Array.isArray(body.items) ? body.items : null;
  if (!rawItems && !existing) badRequest('Add at least one item to the quotation.');
  if (rawItems && rawItems.length === 0) badRequest('Add at least one item to the quotation.');

  let items = null;
  if (rawItems) {
    items = [];
    for (let idx = 0; idx < rawItems.length; idx++) {
      const it = rawItems[idx];
      let serviceId = it.service_id ? Number(it.service_id) : null;
      if (serviceId && !Number.isInteger(serviceId)) serviceId = null;
      let serviceName = str(it.service_name);
      if (serviceId) {
        const s = await (await db.prepare('SELECT id, name FROM services WHERE id = ?').get(serviceId));
        if (!s) badRequest(`Item ${idx + 1}: selected service no longer exists.`);
        if (!serviceName) serviceName = s.name;
      }
      if (!serviceName) badRequest(`Item ${idx + 1}: Service or item name is required.`);
      const quantity = num(it.quantity, 1);
      if (!Number.isFinite(quantity) || quantity <= 0) badRequest(`Item ${idx + 1}: Quantity must be greater than 0.`);
      const unitPrice = num(it.unit_price, 0);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) badRequest(`Item ${idx + 1}: Unit Price must be a non-negative number.`);
      items.push({
        service_id: serviceId,
        service_name: serviceName,
        description: str(it.description),
        quantity,
        unit_price: unitPrice,
        line_total: round2(quantity * unitPrice),
        sort_order: idx,
      });
    }
  }

  const effectiveSubtotal = items
    ? round2(items.reduce((acc, i) => acc + i.line_total, 0))
    : Number(existing.subtotal);

  const discountAmount = num(body.discount_amount !== undefined ? body.discount_amount : existing?.discount_amount ?? 0, 0);
  if (!Number.isFinite(discountAmount) || discountAmount < 0) badRequest('Discount must be a non-negative number.');
  if (discountAmount > effectiveSubtotal) badRequest('Discount cannot exceed the quotation subtotal.');

  const taxPercent = num(body.tax_percent !== undefined ? body.tax_percent : existing?.tax_percent ?? 0, 0);
  if (!Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) badRequest('GST / Tax % must be between 0 and 100.');

  const subtotal = effectiveSubtotal;
  const taxAmount = round2(((subtotal - discountAmount) * taxPercent) / 100);
  const total = round2(subtotal - discountAmount + taxAmount);

  return {
    customer_name: customerName,
    business_name: str(body.business_name !== undefined ? body.business_name : existing?.business_name || ''),
    phone,
    location: str(body.location !== undefined ? body.location : existing?.location || ''),
    quote_date: quoteDate,
    validity_date: validityDate,
    discount_amount: discountAmount,
    tax_percent: taxPercent,
    subtotal,
    tax_amount: taxAmount,
    total,
    notes: str(body.notes !== undefined ? body.notes : existing?.notes || ''),
    terms: str(body.terms !== undefined ? body.terms : existing?.terms ?? DEFAULT_TERMS),
    status,
    enquiry_id: enquiryId,
    items,
  };
}

async function syncCustomerAndEnquiry(db, quote, quoteId, quoteNumber) {
  const customerId = (await upsertCustomerRecord(db, {
    name: quote.customer_name,
    business_name: quote.business_name,
    phone: quote.phone,
    whatsapp: quote.phone,
    location: quote.location,
  }));
  (await db.prepare('UPDATE quotations SET customer_id = ? WHERE id = ?').run(customerId, quoteId));

  if (quote.enquiry_id) {
    const enq = (await db.prepare('SELECT id, status FROM enquiries WHERE id = ?').get(quote.enquiry_id));
    if (enq) {
      let targetStatus = enq.status;
      if (quote.status === 'Accepted' && enq.status !== 'Converted' && enq.status !== 'Closed') {
        targetStatus = 'Converted';
      } else if (quote.status === 'Sent' && enq.status === 'New') {
        targetStatus = 'Contacted';
      }
      if (targetStatus !== enq.status) {
        (await db.prepare("UPDATE enquiries SET status = ?, next_follow_up_date = '', updated_at = ? WHERE id = ?").run(
          targetStatus,
          localTimestamp(),
          enq.id
        ));
        (await db.prepare('INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)').run(
          enq.id,
          `Quotation ${quoteNumber} ${quote.status === 'Accepted' ? 'accepted — marked Converted' : 'sent'}.`,
          targetStatus,
          ''
        ));
      }
    }
  }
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
      where.push('(quote_number LIKE ? OR customer_name LIKE ? OR business_name LIKE ? OR phone LIKE ?)');
      params.push(p, p, p, p);
    }
    if (status && STATUSES.includes(status)) {
      where.push('status = ?');
      params.push(status);
    }
    const sql = `SELECT * FROM quotations ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC`;
    res.json((await attachItems(db, (await db.prepare(sql).all(...params)))));
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const q = (await getQuoteOrThrow(db, req.params.id));
    res.json((await attachItems(db, [q]))[0]);
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const data = (await validateQuoteBody(db, req.body));

    const id = (await transaction(async () => {
      const quoteNumber = (await nextDocumentNumber(db, 'quotations', 'quote_number', ''));
      const r = (await db
        .prepare(
          `INSERT INTO quotations
             (quote_number, enquiry_id, customer_name, business_name, phone, location, quote_date, validity_date,
              discount_amount, tax_percent, subtotal, tax_amount, total, notes, terms, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          quoteNumber,
          data.enquiry_id,
          data.customer_name,
          data.business_name,
          data.phone,
          data.location,
          data.quote_date,
          data.validity_date,
          data.discount_amount,
          data.tax_percent,
          data.subtotal,
          data.tax_amount,
          data.total,
          data.notes,
          data.terms,
          data.status
        ));
      const quoteId = Number(r.lastInsertRowid);
      const ins = db.prepare(
        `INSERT INTO quotation_items (quotation_id, service_id, service_name, description, quantity, unit_price, line_total, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const it of data.items) {
        (await ins.run(quoteId, it.service_id, it.service_name, it.description, it.quantity, it.unit_price, it.line_total, it.sort_order));
      }
      (await syncCustomerAndEnquiry(db, data, quoteId, quoteNumber));
      return quoteId;
    }));

    res.status(201).json((await attachItems(db, [(await getQuoteOrThrow(db, id))]))[0]);
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getQuoteOrThrow(db, id));
    const data = (await validateQuoteBody(db, req.body, existing));

    (await transaction(async () => {
      (await db.prepare(
        `UPDATE quotations
         SET enquiry_id = ?, customer_name = ?, business_name = ?, phone = ?, location = ?, quote_date = ?, validity_date = ?,
             discount_amount = ?, tax_percent = ?, subtotal = ?, tax_amount = ?, total = ?, notes = ?, terms = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.enquiry_id,
        data.customer_name,
        data.business_name,
        data.phone,
        data.location,
        data.quote_date,
        data.validity_date,
        data.discount_amount,
        data.tax_percent,
        data.subtotal,
        data.tax_amount,
        data.total,
        data.notes,
        data.terms,
        data.status,
        localTimestamp(),
        id
      ));

      if (data.items) {
        (await db.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(id));
        const ins = db.prepare(
          `INSERT INTO quotation_items (quotation_id, service_id, service_name, description, quantity, unit_price, line_total, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const it of data.items) {
          (await ins.run(id, it.service_id, it.service_name, it.description, it.quantity, it.unit_price, it.line_total, it.sort_order));
        }
      }
      (await syncCustomerAndEnquiry(db, data, id, existing.quote_number));
    }));

    res.json((await attachItems(db, [(await getQuoteOrThrow(db, id))]))[0]);
  })
);

router.patch(
  '/:id/status',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getQuoteOrThrow(db, id));
    const status = str(req.body.status);
    if (!STATUSES.includes(status)) badRequest('Invalid quotation status.');

    (await transaction(async () => {
      (await db.prepare("UPDATE quotations SET status = ?, updated_at = ? WHERE id = ?").run(status, localTimestamp(), id));
      const updated = { ...existing, status };
      (await syncCustomerAndEnquiry(db, updated, id, existing.quote_number));
    }));

    res.json((await attachItems(db, [(await getQuoteOrThrow(db, id))]))[0]);
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    (await transaction(async () => {
      (await getQuoteOrThrow(db, req.params.id));
      (await db.prepare('DELETE FROM quotations WHERE id = ?').run(Number(req.params.id)));
    }));
    res.json({ success: true });
  })
);

router.post(
  '/:id/convert-job',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    let alreadyExists = false;

    const jobId = (await transaction(async () => {
      const q = (await getQuoteOrThrow(db, id));
      const existingJob = (await db.prepare('SELECT id FROM jobs WHERE quotation_id = ? ORDER BY id DESC LIMIT 1').get(q.id));
      if (existingJob) {
        alreadyExists = true;
        return existingJob.id;
      }

      const quoteFull = (await attachItems(db, [q]))[0];
      const jobNumber = (await nextDocumentNumber(db, 'jobs', 'job_number', 'JOB'));
      const itemNames = quoteFull.items.map((i) => i.service_name);
      const defaultTitle = itemNames.length
        ? itemNames.slice(0, 2).join(' + ') + (itemNames.length > 2 ? ` +${itemNames.length - 2} more` : '')
        : `${q.customer_name} Order`;
      const dueDate = q.validity_date || shiftDateISO(todayISO(), 14);

      const r = (await db
        .prepare(
          `INSERT INTO jobs
             (job_number, quotation_id, enquiry_id, customer_id, customer_name, business_name, phone, title, description,
              status, total_amount, paid_amount, start_date, due_date, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, 0, ?, ?, ?)`
        )
        .run(
          jobNumber,
          q.id,
          q.enquiry_id,
          q.customer_id || null,
          q.customer_name,
          q.business_name,
          q.phone,
          str(req.body.title) || defaultTitle,
          str(req.body.description) || quoteFull.items.map((i) => `${i.quantity} x ${i.service_name}`).join(', '),
          q.total,
          todayISO(),
          dueDate,
          q.notes || ''
        ));
      const newJobId = Number(r.lastInsertRowid);
      (await db.prepare("UPDATE quotations SET status = 'Accepted', updated_at = ? WHERE id = ?").run(localTimestamp(), q.id));

      if (q.enquiry_id) {
        const enq = (await db.prepare('SELECT id, status FROM enquiries WHERE id = ?').get(q.enquiry_id));
        if (enq && enq.status !== 'Converted') {
          (await db.prepare("UPDATE enquiries SET status = 'Converted', next_follow_up_date = '', updated_at = ? WHERE id = ?").run(
            localTimestamp(),
            enq.id
          ));
          (await db.prepare('INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)').run(
            enq.id,
            `Converted to Job ${jobNumber} (Quotation ${q.quote_number}).`,
            'Converted',
            ''
          ));
        }
      }
      return newJobId;
    }));

    const job = (await db.prepare('SELECT * FROM jobs WHERE id = ?').get(jobId));
    res.status(alreadyExists ? 200 : 201).json({ job, already_exists: alreadyExists });
  })
);

module.exports = router;
