const express = require('express');
const { getDb, transaction, localTimestamp } = require('../db/connection');
const { wrap, str, num, badRequest, notFound, conflict, likePattern } = require('../utils/helpers');
const { mapService } = require('../utils/mappers');
const { imageUpload } = require('../utils/upload');

const router = express.Router();

const BASE_SELECT = `
  SELECT s.id, s.name, s.category_id, c.name AS category_name, s.description, s.pricing_type, s.price, s.moq,
         CASE WHEN s.image_data IS NOT NULL THEN 1 ELSE 0 END AS has_image,
         s.features, s.notes, s.status, s.created_at, s.updated_at
  FROM services s
  JOIN categories c ON c.id = s.category_id
`;

const PRICING_TYPES = ['fixed', 'starting_from', 'custom_quote'];

async function getServiceOrThrow(db, id) {
  const row = (await db.prepare(`${BASE_SELECT} WHERE s.id = ?`).get(Number(id)));
  if (!row) notFound('Service not found.');
  return row;
}

async function validatePayload(db, body, existing = null) {
  const name = str(body.name !== undefined ? body.name : existing?.name);
  if (!name) badRequest('Service Name is required.');
  if (name.length > 200) badRequest('Service Name must be 200 characters or fewer.');

  const categoryIdRaw = body.category_id !== undefined ? body.category_id : existing?.category_id;
  const categoryId = Number(categoryIdRaw);
  if (!Number.isInteger(categoryId) || categoryId <= 0) badRequest('Please select a valid Category.');
  const catExists = (await db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId));
  if (!catExists) badRequest('Selected category does not exist. Please choose another category.');

  const pricingType = str(body.pricing_type !== undefined ? body.pricing_type : existing?.pricing_type || 'fixed');
  if (!PRICING_TYPES.includes(pricingType)) badRequest('Invalid Pricing Type selected.');

  const priceRaw = body.price !== undefined ? body.price : existing?.price;
  if (pricingType !== 'custom_quote' && (priceRaw === '' || priceRaw === null || priceRaw === undefined)) {
    badRequest('Price is required for Fixed Price and Starting From services.');
  }
  const price = num(priceRaw, 0);
  if (!Number.isFinite(price) || price < 0) badRequest('Price must be a non-negative number.');

  const moqRaw = body.moq !== undefined ? body.moq : existing?.moq ?? 1;
  const moq = num(moqRaw, 1);
  if (!Number.isFinite(moq) || moq < 1) badRequest('Minimum Order Quantity must be at least 1.');

  const status = str(body.status !== undefined ? body.status : existing?.status || 'active');
  if (!['active', 'inactive'].includes(status)) badRequest('Status must be Active or Inactive.');

  return {
    name,
    category_id: categoryId,
    description: str(body.description !== undefined ? body.description : existing?.description),
    pricing_type: pricingType,
    price: pricingType === 'custom_quote' ? (Number.isFinite(price) ? price : 0) : price,
    moq,
    features: str(body.features !== undefined ? body.features : existing?.features),
    notes: str(body.notes !== undefined ? body.notes : existing?.notes),
    status,
  };
}

router.get(
  '/',
  wrap(async (req, res) => {
    const { search, categoryId, status, pricingType } = req.query;
    const where = [];
    const params = [];

    if (str(search)) {
      const p = likePattern(str(search));
      where.push('(s.name LIKE ? OR s.description LIKE ? OR s.features LIKE ?)');
      params.push(p, p, p);
    }
    if (str(categoryId)) {
      const cid = Number(categoryId);
      if (Number.isInteger(cid) && cid > 0) {
        where.push('s.category_id = ?');
        params.push(cid);
      }
    }
    if (str(status) && ['active', 'inactive'].includes(str(status))) {
      where.push('s.status = ?');
      params.push(str(status));
    }
    if (str(pricingType) && PRICING_TYPES.includes(str(pricingType))) {
      where.push('s.pricing_type = ?');
      params.push(str(pricingType));
    }

    const sql = `${BASE_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.id DESC`;
    res.json((await getDb().prepare(sql).all(...params)).map(mapService));
  })
);

router.get(
  '/:id/image',
  wrap(async (req, res) => {
    const row = (await getDb().prepare('SELECT image_data, image_mime FROM services WHERE id = ?').get(Number(req.params.id)));
    if (!row || !row.image_data) return notFound('Service image not found.');
    res.setHeader('Content-Type', row.image_mime || 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(Buffer.from(row.image_data));
  })
);

router.get(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    const row = (await getServiceOrThrow(db, req.params.id));
    const ads = (await db
      .prepare(
        `SELECT a.id, a.title FROM advertisements a
         JOIN advertisement_services ads ON ads.advertisement_id = a.id
         WHERE ads.service_id = ? ORDER BY a.id DESC`
      )
      .all(row.id));
    res.json({ ...mapService(row), advertisements: ads });
  })
);

router.post(
  '/',
  imageUpload.single('image'),
  wrap(async (req, res) => {
    const db = getDb();
    const data = (await validatePayload(db, req.body));

    const result = (await transaction(async () => {
      const r = (await db
        .prepare(
          `INSERT INTO services (name, category_id, description, pricing_type, price, moq, image_data, image_mime, features, notes, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          data.name,
          data.category_id,
          data.description,
          data.pricing_type,
          data.price,
          data.moq,
          req.file ? req.file.buffer : null,
          req.file ? req.file.mimetype : null,
          data.features,
          data.notes,
          data.status
        ));
      return Number(r.lastInsertRowid);
    }));

    res.status(201).json(mapService((await getServiceOrThrow(db, result))));
  })
);

router.put(
  '/:id',
  imageUpload.single('image'),
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = (await getServiceOrThrow(db, id));
    const data = (await validatePayload(db, req.body, existing));
    const removeImage = ['true', '1', 'on'].includes(String(req.body.remove_image || '').toLowerCase()) || req.body.remove_image === true;

    (await transaction(async () => {
      let imageData = existing.has_image ? undefined : null;
      let imageMime = undefined;

      const currentBlob = (await db.prepare('SELECT image_data, image_mime FROM services WHERE id = ?').get(id));
      imageData = currentBlob.image_data;
      imageMime = currentBlob.image_mime;

      if (req.file) {
        imageData = req.file.buffer;
        imageMime = req.file.mimetype;
      } else if (removeImage) {
        imageData = null;
        imageMime = null;
      }

      (await db.prepare(
        `UPDATE services
         SET name = ?, category_id = ?, description = ?, pricing_type = ?, price = ?, moq = ?,
             image_data = ?, image_mime = ?, features = ?, notes = ?, status = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        data.name,
        data.category_id,
        data.description,
        data.pricing_type,
        data.price,
        data.moq,
        imageData,
        imageMime,
        data.features,
        data.notes,
        data.status,
        localTimestamp(),
        id
      ));
    }));

    res.json(mapService((await getServiceOrThrow(db, id))));
  })
);

router.patch(
  '/:id/status',
  wrap(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    (await getServiceOrThrow(db, id));
    const status = str(req.body.status);
    if (!['active', 'inactive'].includes(status)) badRequest('Status must be active or inactive.');
    (await db.prepare('UPDATE services SET status = ?, updated_at = ? WHERE id = ?').run(status, localTimestamp(), id));
    res.json(mapService((await getServiceOrThrow(db, id))));
  })
);

router.delete(
  '/:id',
  wrap(async (req, res) => {
    const db = getDb();
    (await transaction(async () => {
      const service = (await getServiceOrThrow(db, req.params.id));
      const adRefs = (await db
        .prepare(
          `SELECT a.title FROM advertisements a
           JOIN advertisement_services ads ON ads.advertisement_id = a.id
           WHERE ads.service_id = ?`
        )
        .all(service.id));

      if (adRefs.length > 0) {
        const names = adRefs.slice(0, 3).map((r) => `"${r.title}"`).join(', ');
        conflict(
          `Cannot delete "${service.name}" because it is included in ${adRefs.length} advertisement(s) (${names}${adRefs.length > 3 ? '…' : ''}). Remove it from those advertisements first.`
        );
      }

      // enquiries.service_id and quotation_items.service_id use ON DELETE SET NULL;
      // preserve service name snapshots on enquiries before deleting if not already filled.
      (await db.prepare(
        `UPDATE enquiries SET interested_service_name = ? WHERE service_id = ? AND (interested_service_name IS NULL OR interested_service_name = '')`
      ).run(service.name, service.id));

      (await db.prepare('DELETE FROM services WHERE id = ?').run(service.id));
    }));
    res.json({ success: true });
  })
);

module.exports = router;
