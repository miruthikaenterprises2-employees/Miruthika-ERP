const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const {
  wrap,
  str,
  num,
  optionalNum,
  badRequest,
  notFound,
  isValidDateString,
  todayISO,
  likePattern,
} = require('../utils/helpers');
const { toCSV } = require('../utils/csv');
const { upsertCustomerRecord, validatePhone } = require('../utils/customerHelper');

const router = express.Router();

const STATUS_LIST = ['New', 'Contacted', 'Follow-up', 'Converted', 'Closed'];

const SELECT_SQL = `
  SELECT e.*, COALESCE(s.name, e.interested_service_name, '') AS service_display_name,
         c.name AS category_name
  FROM enquiries e
  LEFT JOIN services s ON s.id = e.service_id
  LEFT JOIN categories c ON c.id = s.category_id
`;

function formatRow(r) {
  const serviceName = r.service_display_name || r.interested_service_name || '';
  return {
    ...r,
    budget: r.budget === null || r.budget === undefined ? null : Number(r.budget),
    interested_service_name: serviceName,
    service_name: serviceName,
    category_name: r.category_name || '',
    next_follow_up_date: r.next_follow_up_date || '',
  };
}

async function getEnquiryRow(db, id) {
  const row = (await db.prepare(`${SELECT_SQL} WHERE e.id = ?`).get(Number(id)));
  if (!row) notFound('Enquiry not found.');
  return formatRow(row);
}

async function getFollowups(db, enquiryId) {
  return (await db
    .prepare('SELECT * FROM enquiry_followups WHERE enquiry_id = ? ORDER BY id DESC, created_at DESC')
    .all(enquiryId));
}

function buildFilters(query) {
  const where = [];
  const params = [];

  const search = str(query.search);
  if (search) {
    const p = likePattern(search);
    where.push(
      '(e.customer_name LIKE ? OR e.business_name LIKE ? OR e.phone LIKE ? OR e.whatsapp LIKE ? OR e.location LIKE ? OR e.interested_service_name LIKE ?)'
    );
    params.push(p, p, p, p, p, p);
  }

  const status = str(query.status);
  if (status && STATUS_LIST.includes(status)) {
    where.push('e.status = ?');
    params.push(status);
  }

  const serviceId = str(query.serviceId);
  if (serviceId) {
    const sid = Number(serviceId);
    if (Number.isInteger(sid) && sid > 0) {
      where.push('e.service_id = ?');
      params.push(sid);
    }
  }

  const customerId = str(query.customerId);
  if (customerId) {
    const cid = Number(customerId);
    if (Number.isInteger(cid) && cid > 0) {
      where.push('e.customer_id = ?');
      params.push(cid);
    }
  }

  const fromDate = str(query.fromDate);
  if (fromDate && isValidDateString(fromDate)) {
    where.push('e.enquiry_date >= ?');
    params.push(fromDate);
  }

  const toDate = str(query.toDate);
  if (toDate && isValidDateString(toDate)) {
    where.push('e.enquiry_date <= ?');
    params.push(toDate);
  }

  return { whereSql: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

async function validateEnquiryBody(db, body, existing = null) {
  const customerName = str(body.customer_name !== undefined ? body.customer_name : existing?.customer_name);
  if (!customerName) badRequest('Customer Name is required.');

  const phone = validatePhone(body.phone !== undefined ? body.phone : existing?.phone, 'Phone Number');
  let whatsapp = str(body.whatsapp !== undefined ? body.whatsapp : existing ? existing.whatsapp : phone);
  if (whatsapp) {
    const d = whatsapp.replace(/\D/g, '');
    if (d.length < 8 || d.length > 15) badRequest('WhatsApp Number must contain between 8 and 15 digits.');
  } else {
    whatsapp = phone;
  }

  let serviceId = null;
  let serviceNameSnapshot = str(
    body.interested_service_name !== undefined ? body.interested_service_name : existing?.interested_service_name || ''
  );
  if (body.service_id !== undefined) {
    if (body.service_id !== null && body.service_id !== '') {
      serviceId = Number(body.service_id);
      if (!Number.isInteger(serviceId) || serviceId <= 0) badRequest('Please select a valid Interested Service.');
      const service = (await db.prepare('SELECT id, name FROM services WHERE id = ?').get(serviceId));
      if (!service) badRequest('Selected Interested Service no longer exists.');
      serviceNameSnapshot = service.name;
    }
  } else if (existing) {
    serviceId = existing.service_id;
    if (serviceId && !str(body.interested_service_name)) {
      const s = (await db.prepare('SELECT name FROM services WHERE id = ?').get(serviceId));
      if (s) serviceNameSnapshot = s.name;
    }
  }

  const budgetRaw = body.budget !== undefined ? body.budget : existing?.budget;
  const budget = optionalNum(budgetRaw);
  if (budget !== null && (!Number.isFinite(budget) || budget < 0)) {
    badRequest('Budget must be a non-negative number or left empty.');
  }

  const enquiryDate = str(body.enquiry_date !== undefined ? body.enquiry_date : existing?.enquiry_date || todayISO()) || todayISO();
  if (!isValidDateString(enquiryDate)) badRequest('Enquiry Date must be a valid date.');

  const status = str(body.status !== undefined ? body.status : existing?.status || 'New');
  if (!STATUS_LIST.includes(status)) badRequest('Please select a valid enquiry Status.');

  const nextFollowUp = str(
    body.next_follow_up_date !== undefined ? body.next_follow_up_date : existing?.next_follow_up_date || ''
  );
  if (!isValidDateString(nextFollowUp)) badRequest('Next Follow-up Date must be a valid date.');

  return {
    customer_name: customerName,
    business_name: str(body.business_name !== undefined ? body.business_name : existing?.business_name || ''),
    phone,
    whatsapp,
    service_id: serviceId,
    interested_service_name: serviceNameSnapshot,
    location: str(body.location !== undefined ? body.location : existing?.location || ''),
    budget,
    requirements: str(body.requirements !== undefined ? body.requirements : existing?.requirements || ''),
    enquiry_date: enquiryDate,
    status,
    next_follow_up_date: status === 'Closed' || status === 'Converted' ? (body.keep_next_follow_up ? nextFollowUp : '') : nextFollowUp,
  };
}

router.get(
  '/export/csv',
  wrap(async (req, res) => {
    const db = getDb();
    const { whereSql, params } = buildFilters(req.query);
    const rows = (await db
      .prepare(`${SELECT_SQL} ${whereSql} ORDER BY e.enquiry_date DESC, e.id DESC`)
      .all(...params))
      .map(formatRow);

    const csv = toCSV(
      [
        { label: 'Enquiry Date', value: 'enquiry_date' },
        { label: 'Customer Name', value: 'customer_name' },
        { label: 'Business Name', value: 'business_name' },
        { label: 'Phone Number', value: 'phone' },
        { label: 'WhatsApp Number', value: 'whatsapp' },
        { label: 'Interested Service', value: 'interested_service_name' },
        { label: 'Category', value: 'category_name' },
        { label: 'Customer Location', value: 'location' },
        { label: 'Budget (INR)', value: 'budget' },
        { label: 'Requirements', value: 'requirements' },
        { label: 'Status', value: 'status' },
        { label: 'Next Follow-up Date', value: 'next_follow_up_date' },
      ],
      rows
    );

    const filename = `enquiries-${todayISO()}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  })
);

router.get(
  '/',
  wrap(async (req, res) => {
    const { whereSql, params } = buildFilters(req.query);
    const rows = (await getDb()
      .prepare(`${SELECT_SQL} ${whereSql} ORDER BY e.enquiry_date DESC, e.id DESC`)
      .all(...params));
    res.json(rows.map(formatRow));
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const enquiry = (await getEnquiryRow(db, req.params.id));
    res.json({ ...enquiry, followups: (await getFollowups(db, enquiry.id)) });
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const data = (await validateEnquiryBody(db, req.body));

    const id = (await transaction(async () => {
      const customerId = (await upsertCustomerRecord(db, {
        name: data.customer_name,
        business_name: data.business_name,
        phone: data.phone,
        whatsapp: data.whatsapp,
        location: data.location,
      }));

      const r = (await db
        .prepare(
          `INSERT INTO enquiries
             (customer_name, business_name, phone, whatsapp, service_id, interested_service_name, location, budget,
              requirements, enquiry_date, status, next_follow_up_date, customer_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          data.customer_name,
          data.business_name,
          data.phone,
          data.whatsapp,
          data.service_id,
          data.interested_service_name,
          data.location,
          data.budget,
          data.requirements,
          data.enquiry_date,
          data.status,
          data.next_follow_up_date,
          customerId
        ));
      const enquiryId = Number(r.lastInsertRowid);

      const initialNote = str(req.body.initial_note) || `Enquiry recorded with status "${data.status}".`;
      (await db.prepare(
        'INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)'
      ).run(enquiryId, initialNote, data.status, data.next_follow_up_date));

      return enquiryId;
    }));

    res.status(201).json((await getEnquiryRow(db, id)));
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getEnquiryRow(db, id));
    const data = (await validateEnquiryBody(db, req.body, existing));

    (await transaction(async () => {
      const customerId = (await upsertCustomerRecord(db, {
        name: data.customer_name,
        business_name: data.business_name,
        phone: data.phone,
        whatsapp: data.whatsapp,
        location: data.location,
      }));

      (await db.prepare(
        `UPDATE enquiries
         SET customer_name = ?, business_name = ?, phone = ?, whatsapp = ?, service_id = ?, interested_service_name = ?,
             location = ?, budget = ?, requirements = ?, enquiry_date = ?, status = ?, next_follow_up_date = ?,
             customer_id = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.customer_name,
        data.business_name,
        data.phone,
        data.whatsapp,
        data.service_id,
        data.interested_service_name,
        data.location,
        data.budget,
        data.requirements,
        data.enquiry_date,
        data.status,
        data.next_follow_up_date,
        customerId,
        localTimestamp(),
        id
      ));

      if (existing.status !== data.status) {
        const note = str(req.body.status_note) || `Status changed from "${existing.status}" to "${data.status}".`;
        (await db.prepare(
          'INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)'
        ).run(id, note, data.status, data.next_follow_up_date));
      }
    }));

    res.json((await getEnquiryRow(db, id)));
  })
);

router.patch(
  '/:id/status',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getEnquiryRow(db, id));
    const status = str(req.body.status);
    if (!STATUS_LIST.includes(status)) badRequest('Please select a valid enquiry Status.');

    const nextFollowUp =
      req.body.next_follow_up_date !== undefined ? str(req.body.next_follow_up_date) : existing.next_follow_up_date;
    if (!isValidDateString(nextFollowUp)) badRequest('Next Follow-up Date must be a valid date.');

    (await transaction(async () => {
      const effectiveNext = status === 'Closed' || status === 'Converted' ? '' : nextFollowUp;
      (await db.prepare("UPDATE enquiries SET status = ?, next_follow_up_date = ?, updated_at = ? WHERE id = ?").run(
        status,
        effectiveNext,
        localTimestamp(),
        id
      ));
      if (existing.status !== status || str(req.body.note)) {
        const note = str(req.body.note) || `Status changed from "${existing.status}" to "${status}".`;
        (await db.prepare(
          'INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)'
        ).run(id, note, status, effectiveNext));
      }
    }));

    res.json((await getEnquiryRow(db, id)));
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    (await transaction(async () => {
      const existing = (await db.prepare('SELECT id FROM enquiries WHERE id = ?').get(id));
      if (!existing) notFound('Enquiry not found.');
      (await db.prepare('DELETE FROM enquiries WHERE id = ?').run(id));
    }));
    res.json({ success: true });
  })
);

router.get(
  '/:id/followups',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const exists = (await db.prepare('SELECT id FROM enquiries WHERE id = ?').get(id));
    if (!exists) notFound('Enquiry not found.');
    res.json((await getFollowups(db, id)));
  })
);

router.post(
  '/:id/followups',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const enquiry = (await getEnquiryRow(db, id));

    const status = req.body.status !== undefined && req.body.status !== '' ? str(req.body.status) : enquiry.status;
    if (!STATUS_LIST.includes(status)) badRequest('Please select a valid enquiry Status.');

    let nextFollowUp = req.body.next_follow_up_date !== undefined ? str(req.body.next_follow_up_date) : enquiry.next_follow_up_date;
    if (!isValidDateString(nextFollowUp)) badRequest('Next Follow-up Date must be a valid date.');
    if (status === 'Closed' || status === 'Converted') nextFollowUp = '';

    let note = str(req.body.note);
    const statusChanged = status !== enquiry.status;
    const dateChanged = nextFollowUp !== enquiry.next_follow_up_date;
    if (!note) {
      if (statusChanged) note = `Status changed from "${enquiry.status}" to "${status}".`;
      else if (dateChanged) note = `Next follow-up date updated to ${nextFollowUp || 'none'}.`;
      else badRequest('Please enter a follow-up note or change the status/date.');
    }

    (await transaction(async () => {
      (await db.prepare(
        'INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)'
      ).run(id, note, status, nextFollowUp));
      (await db.prepare('UPDATE enquiries SET status = ?, next_follow_up_date = ?, updated_at = ? WHERE id = ?').run(
        status,
        nextFollowUp,
        localTimestamp(),
        id
      ));
    }));

    res.status(201).json({ enquiry: (await getEnquiryRow(db, id)), followups: (await getFollowups(db, id)) });
  })
);

router.delete(
  '/:id/followups/:fid',
  wrap(async (req, res) => {
    const db = getDb();
    const result = (await db
      .prepare('DELETE FROM enquiry_followups WHERE id = ? AND enquiry_id = ?')
      .run(Number(req.params.fid), Number(req.params.id)));
    if (!result.changes) notFound('Follow-up note not found.');
    res.json({ success: true });
  })
);

module.exports = router;
