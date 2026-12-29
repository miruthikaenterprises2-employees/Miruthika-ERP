const inrFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatCurrency(value) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return `₹${inrFormatter.format(safe)}`;
}

export function formatNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export function formatPriceLabel(service) {
  if (!service) return '';
  if (service.pricing_type === 'custom_quote') return 'Custom Quote';
  const base = formatCurrency(service.price);
  return service.pricing_type === 'starting_from' ? `Starting From ${base}` : base;
}

export function parseDateSafe(value) {
  if (!value) return null;
  const s = String(value).trim();
  // SQLite datetime "YYYY-MM-DD HH:MM:SS" -> local ISO
  const normalized = s.includes(' ') && !s.includes('T') ? s.replace(' ', 'T') : s;
  const d = normalized.length === 10 ? new Date(`${normalized}T00:00:00`) : new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value) {
  const d = parseDateSafe(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  const d = parseDateSafe(value);
  if (!d) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function shiftDateISO(baseISO, days) {
  const d = new Date(`${baseISO}T00:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getAdValidityInfo(validityDate) {
  if (!validityDate) {
    return { label: 'No Expiry Date', className: 'bg-slate-100 text-slate-600 border-slate-200', state: 'none' };
  }
  const today = todayISO();
  if (validityDate < today) {
    return { label: 'Expired', className: 'bg-red-50 text-red-700 border-red-200', state: 'expired' };
  }
  if (validityDate === today) {
    return { label: 'Expires Today', className: 'bg-amber-50 text-amber-800 border-amber-200', state: 'soon' };
  }
  const diffDays = Math.round((new Date(validityDate) - new Date(today)) / 86400000);
  if (diffDays <= 7) {
    return { label: 'Expiring Soon', className: 'bg-amber-50 text-amber-800 border-amber-200', state: 'soon' };
  }
  return { label: 'Valid', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', state: 'valid' };
}

export function featureList(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim().replace(/^[-•*]\s*/, ''))
    .filter(Boolean);
}

export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function whatsappPhoneDigits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function formatFileSize(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
