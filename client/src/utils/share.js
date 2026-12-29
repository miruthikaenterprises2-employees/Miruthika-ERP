import { formatCurrency, formatDate, formatPriceLabel, featureList } from './format';

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // fall through to legacy fallback
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

export function buildAdSummaryText(ad, settings) {
  const lines = [];
  lines.push(`*${ad.title}*`);
  lines.push(`${settings?.company_name || 'Miruthika Enterprises'}`);
  lines.push('--------------------------------');
  if (ad.offer_details) {
    lines.push('');
    lines.push(ad.offer_details);
  }
  if (ad.discount_info) {
    lines.push('');
    lines.push(`*Special Offer / Discount:* ${ad.discount_info}`);
  }
  lines.push('');
  lines.push('*Services Included:*');
  (ad.services || []).forEach((s, i) => {
    lines.push(`${i + 1}. ${s.name} — ${formatPriceLabel(s)} (Min. Qty: ${s.moq})`);
    const f = featureList(s.features).slice(0, 2);
    if (f.length) lines.push(`   • ${f.join(' | ')}`);
  });
  if (ad.validity_date) {
    lines.push('');
    lines.push(`*Offer Valid Till:* ${formatDate(ad.validity_date)}`);
  }
  if (ad.terms_conditions) {
    lines.push('');
    lines.push('*Terms & Conditions:*');
    lines.push(ad.terms_conditions);
  }
  lines.push('');
  lines.push(`For booking & enquiries, contact:`);
  lines.push(`*${settings?.company_name || 'Miruthika Enterprises'}*`);
  lines.push(`Phone / WhatsApp: ${settings?.contact_number || '99407 51620'}`);
  return lines.join('\n');
}

export function buildQuoteSummaryText(q, settings) {
  const lines = [];
  lines.push(`*Quotation: ${q.quote_number}*`);
  lines.push(`${settings?.company_name || 'Miruthika Enterprises'}`);
  lines.push('--------------------------------');
  lines.push(`Dear ${q.customer_name}${q.business_name ? ` (${q.business_name})` : ''},`);
  lines.push('');
  lines.push(`Quotation Date: ${formatDate(q.quote_date)}`);
  if (q.validity_date) lines.push(`Valid Till: ${formatDate(q.validity_date)}`);
  lines.push('');
  lines.push('*Items:*');
  (q.items || []).forEach((it, i) => {
    lines.push(`${i + 1}. ${it.service_name} — ${it.quantity} x ${formatCurrency(it.unit_price)} = ${formatCurrency(it.line_total)}`);
  });
  lines.push('');
  lines.push(`Subtotal: ${formatCurrency(q.subtotal)}`);
  if (Number(q.discount_amount)) lines.push(`Discount: -${formatCurrency(q.discount_amount)}`);
  if (Number(q.tax_percent)) lines.push(`GST (${q.tax_percent}%): ${formatCurrency(q.tax_amount)}`);
  lines.push(`*Total Amount: ${formatCurrency(q.total)}*`);
  if (q.notes) {
    lines.push('');
    lines.push(q.notes);
  }
  lines.push('');
  lines.push(`Contact: *${settings?.contact_number || '99407 51620'}*`);
  return lines.join('\n');
}

export async function printElementImagesReady() {
  const images = Array.from(document.querySelectorAll('.print-sheet img'));
  await Promise.all(
    images.map((img) =>
      img.complete
        ? (img.decode ? img.decode().catch(() => {}) : Promise.resolve())
        : new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
            setTimeout(resolve, 2000);
          })
    )
  );
  window.print();
}
