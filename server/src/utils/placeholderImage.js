const PALETTES = [
  ['#4C1D95', '#6D28D9', '#A78BFA'],
  ['#0F172A', '#1E1B4B', '#6366F1'],
  ['#1E1B4B', '#4338CA', '#818CF8'],
  ['#312E81', '#6D28D9', '#C4B5FD'],
  ['#0F172A', '#312E81', '#8B5CF6'],
  ['#581C87', '#7E22CE', '#D8B4FE'],
];

function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapWords(text, maxCharsPerLine = 26, maxLines = 3) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  } else if (lines.length === maxLines) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, maxCharsPerLine - 1) + '…';
  }
  return lines;
}

function makeServicePosterSVG(title, categoryName, paletteIndex = 0) {
  const [c1, c2, accent] = PALETTES[paletteIndex % PALETTES.length];
  const titleLines = wrapWords(title, 25, 3);
  const tSpans = titleLines
    .map((line, i) => `<tspan x="64" dy="${i === 0 ? 0 : 56}">${escapeXml(line)}</tspan>`)
    .join('');
  const startY = titleLines.length === 3 ? 200 : titleLines.length === 2 ? 228 : 256;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="560" viewBox="0 0 800 560">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="60%" stop-color="${c2}"/>
      <stop offset="100%" stop-color="${c1}"/>
    </linearGradient>
    <linearGradient id="bar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accent}"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.2"/>
    </linearGradient>
  </defs>
  <rect width="800" height="560" fill="url(#bg)"/>
  <circle cx="700" cy="90" r="170" fill="#FFFFFF" opacity="0.06"/>
  <circle cx="745" cy="60" r="100" fill="#FFFFFF" opacity="0.06"/>
  <circle cx="70" cy="510" r="120" fill="#FFFFFF" opacity="0.05"/>
  <rect x="64" y="56" width="270" height="36" rx="18" fill="#FFFFFF" opacity="0.16"/>
  <text x="84" y="80" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="700" fill="#FFFFFF" letter-spacing="0.8">${escapeXml(categoryName.slice(0, 26)).toUpperCase()}</text>
  <text x="64" y="${startY}" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="800" fill="#FFFFFF" letter-spacing="-0.5">${tSpans}</text>
  <rect x="64" y="424" width="160" height="6" rx="3" fill="url(#bar)"/>
  <text x="64" y="478" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" fill="#FFFFFF" opacity="0.95">Miruthika Enterprises</text>
  <text x="64" y="508" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="#FFFFFF" opacity="0.8">Creative • Photography • Digital Marketing</text>
  <text x="736" y="508" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="700" fill="#FFFFFF">99407 51620</text>
</svg>`;

  return Buffer.from(svg, 'utf8');
}

module.exports = { makeServicePosterSVG };
