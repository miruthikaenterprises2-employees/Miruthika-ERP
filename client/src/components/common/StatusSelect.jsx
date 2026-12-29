import React from 'react';
import { ENQUIRY_STATUS_STYLES, QUOTE_STATUS_STYLES, JOB_STATUS_STYLES } from '../../utils/constants';

const STYLE_LOOKUP = { ...ENQUIRY_STATUS_STYLES, ...QUOTE_STATUS_STYLES, ...JOB_STATUS_STYLES };

/**
 * Inline colored status dropdown for table rows — updates instantly.
 */
export default function StatusSelect({ value, options, onChange, disabled = false, className = '' }) {
  const style = STYLE_LOOKUP[value] || 'bg-slate-100 text-slate-700 border-slate-300';
  return (
    <select
      value={value}
      disabled={disabled}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Update status"
      className={`appearance-none rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-purple/30 transition disabled:opacity-60 pr-7 ${style} ${className}`}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23475569' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 8px center',
      }}
    >
      {options.map((opt) => (
        <option key={opt} value={opt} className="bg-white text-slate-800">
          {opt}
        </option>
      ))}
    </select>
  );
}
