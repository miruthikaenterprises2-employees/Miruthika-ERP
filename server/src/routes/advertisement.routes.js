const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const { wrap, str, badRequest, notFound, toIntArray, isValidDateString } = require('../utils/helpers');
const { mapService } = require('../utils/mappers');

const router = express.Router();

async function fetchAdServices(db, adId) {
  const rows = (await db
    .prepare(
      `SELECT s.id, s.name, s.category_id, c.name AS category_name, s.description, s.pricing_type, s.price, s.moq,
              CASE WHEN s.image_data IS NOT NULL THEN 1 ELSE 0 END AS has_image,
              s.features, s.notes, s.status, s.created_at, s.updated_at
       FROM advertisement_services ads
       JOIN services s ON s.id = ads.service_id
       JOIN categories c ON c.id = s.category_id
       WHERE ads.advertisement_id = ?
       ORDER BY ads.sort_order ASC, s.id ASC`
    )
    .all(adId));
  return rows.map(mapService);
}

async function getFullAd(db, id) {
  const ad = (await db.prepare('SELECT * FROM advertisements WHERE id = ?').get(Number(id)));
  if (!ad) notFound('Advertisement not found.');
  const services = (await fetchAdServices(db, ad.id));
  return { ...ad, services, service_count: services.length };
}

async function validateAdBody(db, body, existing = null) {
  const title = str(body.title !== undefined ? body.title : existing?.title);
  if (!title) badRequest('Advertisement Title is required.');
  if (title.length > 250) badRequest('Advertisement Title must be 250 characters or fewer.');

  const serviceIds = body.serviceIds !== undefined ? toIntArray(body.serviceIds) : null;
  if (serviceIds === null) {
    if (!existing) badRequest('Please select at least one service for the advertisement.');
  } else if (serviceIds.length === 0) {
    badRequest('Please select at least one service for the advertisement.');
  }

  if (serviceIds && serviceIds.length > 0) {
    const placeholders = serviceIds.map(() => '?').join(',');
    const found = (await db.prepare(`SELECT COUNT(*) AS c FROM services WHERE id IN (${placeholders})`).get(...serviceIds)).c;
    if (found !== serviceIds.length) badRequest('One or more selected services no longer exist.');
  }

  const validityDate = str(body.validity_date !== undefined ? body.validity_date : existing?.validity_date || '');
  if (!isValidDateString(validityDate)) badRequest('Validity Date must be a valid date (YYYY-MM-DD).');

  return {
    title,
    offer_details: str(body.offer_details !== undefined ? body.offer_details : existing?.offer_details || ''),
    discount_info: str(body.discount_info !== undefined ? body.discount_info : existing?.discount_info || ''),
    validity_date: validityDate,
    terms_conditions: str(body.terms_conditions !== undefined ? body.terms_conditions : existing?.terms_conditions || ''),
    serviceIds,
  };
}

router.get(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const search = str(req.query.search);
    let rows;
    if (search) {
      const p = `%${search}%`;
      rows = (await db
        .prepare(
          `SELECT DISTINCT a.* FROM advertisements a
           LEFT JOIN advertisement_services ads ON ads.advertisement_id = a.id
           LEFT JOIN services s ON s.id = ads.service_id
           WHERE a.title LIKE ? OR a.offer_details LIKE ? OR a.discount_info LIKE ? OR s.name LIKE ?
           ORDER BY a.id DESC`
        )
        .all(p, p, p, p));
    } else {
      rows = (await db.prepare('SELECT * FROM advertisements ORDER BY id DESC').all());
    }

    const servicesByAd = new Map();
    const allLinks = (await db
      .prepare(
        `SELECT ads.advertisement_id, ads.sort_order,
                s.id, s.name, s.pricing_type, s.price, s.moq, s.status,
                CASE WHEN s.image_data IS NOT NULL THEN 1 ELSE 0 END AS has_image,
                c.name AS category_name, s.updated_at
         FROM advertisement_services ads
         JOIN services s ON s.id = ads.service_id
         JOIN categories c ON c.id = s.category_id
         ORDER BY ads.sort_order ASC, s.id ASC`
      )
      .all());

    for (const r of allLinks) {
      if (!servicesByAd.has(r.advertisement_id)) servicesByAd.set(r.advertisement_id, []);
      servicesByAd.get(r.advertisement_id).push(mapService(r));
    }

    res.json(
      rows.map((a) => {
        const services = servicesByAd.get(a.id) || [];
        return { ...a, services, service_count: services.length };
      })
    );
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    res.json((await getFullAd(getDb(), req.params.id)));
  })
);

router.post(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const data = (await validateAdBody(db, req.body));

    const id = (await transaction(async () => {
      const r = (await db
        .prepare(
          `INSERT INTO advertisements (title, offer_details, discount_info, validity_date, terms_conditions)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(data.title, data.offer_details, data.discount_info, data.validity_date, data.terms_conditions));
      const adId = Number(r.lastInsertRowid);
      const insertLink = db.prepare(
        'INSERT INTO advertisement_services (advertisement_id, service_id, sort_order) VALUES (?, ?, ?)'
      );
      for (const [idx, sid] of data.serviceIds.entries()) {
        (await insertLink.run(adId, sid, idx));
      }
      return adId;
    }));

    res.status(201).json((await getFullAd(db, id)));
  })
);

router.put(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await db.prepare('SELECT * FROM advertisements WHERE id = ?').get(id));
    if (!existing) notFound('Advertisement not found.');

    const data = (await validateAdBody(db, req.body, existing));
    (await transaction(async () => {
      (await db.prepare(
        `UPDATE advertisements
         SET title = ?, offer_details = ?, discount_info = ?, validity_date = ?, terms_conditions = ?, updated_at = ?
         WHERE id = ?`
      ).run(data.title, data.offer_details, data.discount_info, data.validity_date, data.terms_conditions, localTimestamp(), id));

      if (data.serviceIds) {
        (await db.prepare('DELETE FROM advertisement_services WHERE advertisement_id = ?').run(id));
        const insertLink = db.prepare(
          'INSERT INTO advertisement_services (advertisement_id, service_id, sort_order) VALUES (?, ?, ?)'
        );
        for (const [idx, sid] of data.serviceIds.entries()) {
          (await insertLink.run(id, sid, idx));
        }
      }
    }));

    res.json((await getFullAd(db, id)));
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    (await transaction(async () => {
      const existing = (await db.prepare('SELECT id FROM advertisements WHERE id = ?').get(id));
      if (!existing) notFound('Advertisement not found.');
      (await db.prepare('DELETE FROM advertisements WHERE id = ?').run(id));
    }));
    res.json({ success: true });
  })
);

module.exports = router;
