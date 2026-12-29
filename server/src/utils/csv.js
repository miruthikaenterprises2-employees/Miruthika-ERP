function escapeCell(value) {
  if (value === null || value === undefined) return '""';
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function toCSV(headers, rows) {
  const lines = [];
  lines.push(headers.map((h) => escapeCell(h.label)).join(','));
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(typeof h.value === 'function' ? h.value(row) : row[h.value])).join(','));
  }
  // UTF-8 BOM so Microsoft Excel opens Indian names and symbols cleanly
  return '\uFEFF' + lines.join('\r\n');
}

module.exports = { toCSV };
