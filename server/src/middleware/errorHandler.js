const multer = require('multer');
const { HttpError } = require('../utils/helpers');

function apiNotFound(req, res) {
  res.status(404).json({ message: `API endpoint not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(err, req, res, _next) {
  if (err instanceof multer.MulterError) {
    let message = 'File upload failed.';
    if (err.code === 'LIMIT_FILE_SIZE') message = 'File is too large. Please choose a smaller file.';
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected number of files uploaded.';
    }
    return res.status(400).json({ message });
  }

  if (err instanceof HttpError || (err.status && Number.isInteger(err.status))) {
    return res.status(err.status).json({ message: err.message });
  }

  // PostgreSQL SQLSTATE error codes (and legacy SQLite message fallbacks)
  const code = err.code !== undefined && err.code !== null ? String(err.code) : '';
  const msg = String(err.message || '');
  if (
    code === '23505' ||
    msg.includes('UNIQUE constraint failed') ||
    msg.includes('duplicate key value')
  ) {
    return res.status(409).json({ message: 'A record with this name, phone or number already exists.' });
  }
  if (
    code === '23503' ||
    code === '23001' ||
    msg.includes('FOREIGN KEY constraint failed') ||
    msg.includes('foreign key constraint')
  ) {
    return res.status(409).json({ message: 'This record is linked to other records and cannot be deleted or changed.' });
  }
  if (code === '23514' || code === '23502' || msg.includes('CHECK constraint failed')) {
    return res.status(400).json({ message: 'One or more field values are invalid.' });
  }

  if (['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNRESET'].includes(code)) {
    console.error('[Database Connection Error]', code, msg);
    return res
      .status(503)
      .json({ message: 'Could not reach the cloud database (Supabase). Please check your internet connection and try again.' });
  }

  console.error('[API Error]', req.method, req.originalUrl, err);
  return res.status(500).json({ message: 'Something went wrong on the server. Please try again.' });
}

module.exports = { apiNotFound, errorHandler };
