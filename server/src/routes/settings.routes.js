const express = require('express');
const { getDb, localTimestamp } = require('../db/connection');
const { wrap, str, badRequest, notFound } = require('../utils/helpers');
const { imageUpload } = require('../utils/upload');

const router = express.Router();

async function getPublicSettings(db) {
  const row = (await db
    .prepare(
      `SELECT id, company_name, contact_number, whatsapp_number, address, email, gst_number, invoice_prefix,
              default_terms, updated_at, CASE WHEN logo_data IS NOT NULL THEN 1 ELSE 0 END AS has_logo
       FROM company_settings WHERE id = 1`
    )
    .get());
  return {
    ...row,
    has_logo: Boolean(Number(row.has_logo)),
    logo_url: Number(row.has_logo)
      ? `/api/settings/logo?v=${encodeURIComponent(row.updated_at || '')}`
      : null,
  };
}

router.get(
  '/',
  wrap(async (_req, res) => {
    res.json((await getPublicSettings(getDb())));
  })
);

router.put(
  '/',
  wrap(async (req, res) => {
    const db = getDb();
    const current = (await db.prepare('SELECT * FROM company_settings WHERE id = 1').get());
    const companyName = str(req.body.company_name !== undefined ? req.body.company_name : current.company_name);
    const contactNumber = str(req.body.contact_number !== undefined ? req.body.contact_number : current.contact_number);
    if (!companyName) badRequest('Company Name is required.');
    if (!contactNumber) badRequest('Contact Number is required.');

    const prefix = str(req.body.invoice_prefix !== undefined ? req.body.invoice_prefix : current.invoice_prefix)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (!prefix) badRequest('Invoice / Quote Prefix must contain letters or numbers (e.g. ME).');
    if (prefix.length > 8) badRequest('Invoice / Quote Prefix must be 8 characters or fewer.');

    const removeLogo = req.body.remove_logo === true || req.body.remove_logo === 'true';
    const logoData = removeLogo ? null : current.logo_data;
    const logoMime = removeLogo ? null : current.logo_mime;

    (await db.prepare(
      `UPDATE company_settings
       SET company_name = ?, contact_number = ?, whatsapp_number = ?, address = ?, email = ?, gst_number = ?,
           invoice_prefix = ?, default_terms = ?, logo_data = ?, logo_mime = ?, updated_at = ?
       WHERE id = 1`
    ).run(
      companyName,
      contactNumber,
      str(req.body.whatsapp_number !== undefined ? req.body.whatsapp_number : current.whatsapp_number),
      str(req.body.address !== undefined ? req.body.address : current.address),
      str(req.body.email !== undefined ? req.body.email : current.email),
      str(req.body.gst_number !== undefined ? req.body.gst_number : current.gst_number),
      prefix,
      str(req.body.default_terms !== undefined ? req.body.default_terms : current.default_terms),
      logoData,
      logoMime,
      localTimestamp()
    ));

    res.json((await getPublicSettings(db)));
  })
);

router.post(
  '/logo',
  imageUpload.single('logo'),
  wrap(async (req, res) => {
    if (!req.file) badRequest('Please choose a JPG, PNG or WEBP logo image.');
    const db = getDb();
    (await db.prepare('UPDATE company_settings SET logo_data = ?, logo_mime = ?, updated_at = ? WHERE id = 1').run(
      req.file.buffer,
      req.file.mimetype,
      localTimestamp()
    ));
    res.json((await getPublicSettings(db)));
  })
);

router.get(
  '/logo',
  wrap(async (_req, res) => {
    const row = (await getDb().prepare('SELECT logo_data, logo_mime FROM company_settings WHERE id = 1').get());
    if (!row || !row.logo_data) return notFound('Company logo not set.');
    res.setHeader('Content-Type', row.logo_mime || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.send(Buffer.from(row.logo_data));
  })
);

module.exports = router;
