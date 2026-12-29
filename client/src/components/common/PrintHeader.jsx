import React from 'react';
import { Phone, MapPin, Mail } from 'lucide-react';
import { resolveAssetUrl } from '../../api/client';

export default function PrintHeader({ settings = {}, docLabel = '', docNumber = '', rightMeta = [] }) {
  return (
    <div style={{ borderBottom: '3px solid #6D28D9', paddingBottom: '14px', marginBottom: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          {settings.logo_url ? (
            <img
              src={resolveAssetUrl(settings.logo_url)}
              alt={settings.company_name || 'Logo'}
              style={{ width: '64px', height: '64px', objectFit: 'contain', borderRadius: '10px' }}
            />
          ) : (
            <div
              style={{
                width: '58px',
                height: '58px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #6D28D9, #0F172A)',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '26px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {(settings.company_name || 'M').trim().charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: '#0F172A', lineHeight: 1.2 }}>
              {settings.company_name || 'Miruthika Enterprises'}
            </h1>
            <div style={{ marginTop: '5px', fontSize: '12px', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Phone size={12} /> {settings.contact_number || '99407 51620'}
              </span>
              {settings.whatsapp_number && settings.whatsapp_number !== settings.contact_number ? (
                <span>WhatsApp: {settings.whatsapp_number}</span>
              ) : null}
              {settings.email ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Mail size={12} /> {settings.email}
                </span>
              ) : null}
            </div>
            {settings.address ? (
              <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#64748B', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <MapPin size={12} /> {settings.address}
              </p>
            ) : null}
            {settings.gst_number ? (
              <p style={{ margin: '3px 0 0', fontSize: '11px', color: '#64748B' }}>GSTIN: {settings.gst_number}</p>
            ) : null}
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {docLabel ? (
            <span
              style={{
                display: 'inline-block',
                background: '#6D28D9',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12px',
                letterSpacing: '1px',
                padding: '6px 14px',
                borderRadius: '8px',
                textTransform: 'uppercase',
              }}
            >
              {docLabel}
            </span>
          ) : null}
          {docNumber ? (
            <p style={{ margin: '8px 0 0', fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>{docNumber}</p>
          ) : null}
          {rightMeta.map((line, i) => (
            <p key={i} style={{ margin: '3px 0 0', fontSize: '11px', color: '#64748B' }}>
              {line}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
