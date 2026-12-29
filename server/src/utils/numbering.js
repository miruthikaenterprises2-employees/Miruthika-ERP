async function getSettingsRow(db) {
  return db.prepare('SELECT * FROM company_settings WHERE id = 1').get();
}

async function nextDocumentNumber(db, table, column, kindLabel) {
  const settings = await getSettingsRow(db);
  const prefixBase = ((settings && settings.invoice_prefix) || 'ME').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'ME';
  const year = new Date().getFullYear();
  const middle = kindLabel ? `-${kindLabel}` : '';
  const pattern = `${prefixBase}${middle}-${year}-%`;
  const prefixLiteral = `${prefixBase}${middle}-${year}-`;

  const row = await db
    .prepare(`SELECT ${column} AS doc_no FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(pattern);

  let next = 1;
  if (row && row.doc_no && row.doc_no.startsWith(prefixLiteral)) {
    const lastPart = Number(row.doc_no.slice(prefixLiteral.length));
    if (Number.isInteger(lastPart) && lastPart > 0) next = lastPart + 1;
  }
  return `${prefixLiteral}${String(next).padStart(4, '0')}`;
}

module.exports = { getSettingsRow, nextDocumentNumber };
