import React from 'react';
import PrintHeader from '../common/PrintHeader';
import { formatDate, formatPriceLabel, featureList, getAdValidityInfo } from '../../utils/format';
import { resolveAssetUrl } from '../../api/client';

export default function AdvertisementPrintView({ ad, settings = {} }) {
  if (!ad) return null;
  const validity = getAdValidityInfo(ad.validity_date);
  const services = ad.services || [];

  return (
    <div style={{ fontFamily: "'Segoe UI', Arial, sans-serif", color: '#0F172A', padding: '4px' }}>
      <PrintHeader settings={settings} docLabel="Special Offer" />

      {/* Offer Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #6D28D9 0%, #4C1D95 55%, #0F172A 100%)',
          color: '#ffffff',
          borderRadius: '14px',
          padding: '22px 24px',
          marginBottom: '18px',
        }}
      >
        <p style={{ margin: 0, fontSize: '11px', fontWeight: 700, letterSpacing: '2px', textTransform: 'uppercase', color: '#DDD6FE' }}>
          {settings.company_name || 'Miruthika Enterprises'} • Exclusive Package
        </p>
        <h2 style={{ margin: '8px 0 0', fontSize: '26px', fontWeight: 800, lineHeight: 1.25 }}>{ad.title}</h2>

        {ad.discount_info ? (
          <div
            style={{
              display: 'inline-block',
              marginTop: '12px',
              background: '#FBBF24',
              color: '#0F172A',
              fontWeight: 800,
              fontSize: '14px',
              padding: '6px 14px',
              borderRadius: '999px',
            }}
          >
            {ad.discount_info}
          </div>
        ) : null}

        {ad.offer_details ? (
          <p style={{ margin: '14px 0 0', fontSize: '13.5px', lineHeight: 1.6, color: '#EDE9FE', whiteSpace: 'pre-line' }}>
            {ad.offer_details}
          </p>
        ) : null}

        <div style={{ marginTop: '14px', fontSize: '12px', fontWeight: 600, color: '#E9D5FF' }}>
          {ad.validity_date ? `Offer Valid Till: ${formatDate(ad.validity_date)}` : validity.label}
        </div>
      </div>

      {/* Included services */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
          Services Included in this Offer ({services.length})
        </h3>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '18px' }}>
        {services.map((svc, idx) => {
          const features = featureList(svc.features).slice(0, 4);
          return (
            <div
              key={svc.id || idx}
              style={{
                border: '1.5px solid #E2E8F0',
                borderRadius: '12px',
                overflow: 'hidden',
                background: '#FFFFFF',
                pageBreakInside: 'avoid',
              }}
            >
              <div style={{ display: 'flex', gap: '12px', padding: '12px', alignItems: 'center' }}>
                {svc.image_url ? (
                  <img
                    src={resolveAssetUrl(svc.image_url)}
                    alt={svc.name}
                    style={{ width: '62px', height: '62px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : null}
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: '10px', fontWeight: 700, color: '#6D28D9', textTransform: 'uppercase' }}>
                    {svc.category_name || 'Service'}
                  </p>
                  <p style={{ margin: '3px 0 0', fontSize: '13.5px', fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}>
                    {idx + 1}. {svc.name}
                  </p>
                  <p style={{ margin: '4px 0 0', fontSize: '12.5px', fontWeight: 800, color: '#6D28D9' }}>
                    {formatPriceLabel(svc)}
                  </p>
                </div>
              </div>
              <div style={{ background: '#F8FAFC', borderTop: '1px solid #F1F5F9', padding: '8px 12px', fontSize: '11px', color: '#475569' }}>
                <span style={{ fontWeight: 600 }}>Minimum Order Qty:</span> {svc.moq}
                {features.length > 0 ? (
                  <ul style={{ margin: '5px 0 0', paddingLeft: '16px', lineHeight: 1.5 }}>
                    {features.map((f, fi) => (
                      <li key={fi}>{f}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {ad.terms_conditions ? (
        <div
          style={{
            border: '1px solid #E2E8F0',
            borderRadius: '10px',
            padding: '12px 14px',
            background: '#F8FAFC',
            marginBottom: '16px',
            pageBreakInside: 'avoid',
          }}
        >
          <p style={{ margin: '0 0 5px', fontSize: '11px', fontWeight: 800, color: '#0F172A', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Terms & Conditions
          </p>
          <p style={{ margin: 0, fontSize: '11.5px', color: '#475569', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
            {ad.terms_conditions}
          </p>
        </div>
      ) : null}

      <div
        style={{
          background: '#0F172A',
          color: '#ffffff',
          borderRadius: '10px',
          padding: '13px 18px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          pageBreakInside: 'avoid',
        }}
      >
        <div>
          <p style={{ margin: 0, fontSize: '12px', fontWeight: 700 }}>Ready to book this package?</p>
          <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#CBD5E1' }}>
            Contact {settings.company_name || 'Miruthika Enterprises'} today
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#C4B5FD' }}>
            {settings.contact_number || '99407 51620'}
          </p>
          <p style={{ margin: 0, fontSize: '10px', color: '#CBD5E1' }}>Call / WhatsApp</p>
        </div>
      </div>
    </div>
  );
}
