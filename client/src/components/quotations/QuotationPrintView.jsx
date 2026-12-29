import React from 'react';
import PrintHeader from '../common/PrintHeader';
import { formatCurrency, formatDate, formatNumber } from '../../utils/format';

export default function QuotationPrintView({ quotation: q, settings = {} }) {
  if (!q) return null;
  const items = q.items || [];

  return (
    <div style={{ fontFamily: "'Segoe UI', Arial, sans-serif", color: '#0F172A', padding: '4px' }}>
      <PrintHeader
        settings={settings}
        docLabel="Quotation / Estimate"
        docNumber={q.quote_number}
        rightMeta={[`Quote Date: ${formatDate(q.quote_date)}`, q.validity_date ? `Valid Till: ${formatDate(q.validity_date)}` : null].filter(Boolean)}
      />

      {/* Customer box */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          background: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: '10px',
          padding: '12px 16px',
          marginBottom: '16px',
        }}
      >
        <div>
          <p style={{ margin: 0, fontSize: '10px', fontWeight: 800, color: '#6D28D9', textTransform: 'uppercase', letterSpacing: '1px' }}>
            Quotation For
          </p>
          <p style={{ margin: '4px 0 0', fontSize: '15px', fontWeight: 800, color: '#0F172A' }}>
            {q.customer_name}
            {q.business_name ? <span style={{ fontWeight: 600, color: '#475569' }}> — {q.business_name}</span> : null}
          </p>
          <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#475569' }}>Phone: {q.phone}</p>
          {q.location ? <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#475569' }}>Location: {q.location}</p> : null}
        </div>
        <div style={{ textAlign: 'right', fontSize: '12px' }}>
          <p style={{ margin: 0 }}>
            Status: <strong style={{ color: '#6D28D9' }}>{q.status}</strong>
          </p>
          {q.validity_date ? (
            <p style={{ margin: '4px 0 0', color: '#64748B' }}>Offer valid till {formatDate(q.validity_date)}</p>
          ) : null}
        </div>
      </div>

      {/* Items table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '12px' }}>
        <thead>
          <tr style={{ background: '#0F172A', color: '#ffffff' }}>
            <th style={{ padding: '9px 10px', textAlign: 'left', width: '34px', borderRadius: '6px 0 0 0' }}>#</th>
            <th style={{ padding: '9px 10px', textAlign: 'left' }}>Service / Item Description</th>
            <th style={{ padding: '9px 10px', textAlign: 'center', width: '64px' }}>Qty</th>
            <th style={{ padding: '9px 10px', textAlign: 'right', width: '110px' }}>Rate</th>
            <th style={{ padding: '9px 10px', textAlign: 'right', width: '120px', borderRadius: '0 6px 0 0' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, idx) => (
            <tr key={it.id || idx} style={{ borderBottom: '1px solid #E2E8F0', background: idx % 2 === 0 ? '#FFFFFF' : '#FAFAFF' }}>
              <td style={{ padding: '10px', fontWeight: 600, color: '#64748B' }}>{idx + 1}</td>
              <td style={{ padding: '10px' }}>
                <p style={{ margin: 0, fontWeight: 700, color: '#0F172A' }}>{it.service_name}</p>
                {it.description ? <p style={{ margin: '3px 0 0', fontSize: '11px', color: '#64748B' }}>{it.description}</p> : null}
              </td>
              <td style={{ padding: '10px', textAlign: 'center', fontWeight: 600 }}>{formatNumber(it.quantity)}</td>
              <td style={{ padding: '10px', textAlign: 'right' }}>{formatCurrency(it.unit_price)}</td>
              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700 }}>{formatCurrency(it.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '18px', pageBreakInside: 'avoid' }}>
        <div style={{ width: '280px', fontSize: '12.5px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', color: '#475569' }}>
            <span>Subtotal</span>
            <strong style={{ color: '#0F172A' }}>{formatCurrency(q.subtotal)}</strong>
          </div>
          {Number(q.discount_amount) > 0 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', color: '#DC2626' }}>
              <span>Discount</span>
              <strong>− {formatCurrency(q.discount_amount)}</strong>
            </div>
          ) : null}
          {Number(q.tax_percent) > 0 || Number(q.tax_amount) > 0 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', color: '#475569' }}>
              <span>GST / Tax ({q.tax_percent}%)</span>
              <strong style={{ color: '#0F172A' }}>{formatCurrency(q.tax_amount)}</strong>
            </div>
          ) : null}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '11px 12px',
              marginTop: '6px',
              background: '#6D28D9',
              color: '#ffffff',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: 800,
            }}
          >
            <span>Grand Total</span>
            <span>{formatCurrency(q.total)}</span>
          </div>
        </div>
      </div>

      {q.notes ? (
        <div
          style={{
            border: '1px solid #DDD6FE',
            background: '#FAF5FF',
            borderRadius: '8px',
            padding: '10px 12px',
            marginBottom: '12px',
            pageBreakInside: 'avoid',
          }}
        >
          <p style={{ margin: '0 0 4px', fontSize: '11px', fontWeight: 800, color: '#6D28D9' }}>NOTES</p>
          <p style={{ margin: 0, fontSize: '11.5px', color: '#334155', whiteSpace: 'pre-line', lineHeight: 1.5 }}>{q.notes}</p>
        </div>
      ) : null}

      {q.terms ? (
        <div
          style={{
            border: '1px solid #E2E8F0',
            background: '#F8FAFC',
            borderRadius: '8px',
            padding: '10px 12px',
            marginBottom: '24px',
            pageBreakInside: 'avoid',
          }}
        >
          <p style={{ margin: '0 0 4px', fontSize: '11px', fontWeight: 800, color: '#0F172A' }}>TERMS & CONDITIONS</p>
          <p style={{ margin: 0, fontSize: '11px', color: '#475569', whiteSpace: 'pre-line', lineHeight: 1.55 }}>{q.terms}</p>
        </div>
      ) : null}

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '32px', fontSize: '12px', pageBreakInside: 'avoid' }}>
        <div style={{ textAlign: 'center', width: '200px' }}>
          <div style={{ borderTop: '1.5px solid #94A3B8', paddingTop: '6px', color: '#475569' }}>Customer Signature</div>
        </div>
        <div style={{ textAlign: 'center', width: '220px' }}>
          <p style={{ margin: '0 0 28px', fontWeight: 700, color: '#0F172A' }}>For {settings.company_name || 'Miruthika Enterprises'}</p>
          <div style={{ borderTop: '1.5px solid #94A3B8', paddingTop: '6px', color: '#475569' }}>Authorised Signatory</div>
        </div>
      </div>

      <p style={{ marginTop: '20px', textAlign: 'center', fontSize: '11px', color: '#64748B' }}>
        Thank you for choosing {settings.company_name || 'Miruthika Enterprises'}! • Contact: {settings.contact_number || '99407 51620'}
      </p>
    </div>
  );
}
