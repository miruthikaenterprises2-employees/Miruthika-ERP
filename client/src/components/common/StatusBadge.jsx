import React from 'react';
import Badge from '../ui/Badge';
import { ENQUIRY_STATUS_STYLES, QUOTE_STATUS_STYLES, JOB_STATUS_STYLES, pricingTypeLabel } from '../../utils/constants';

export default function StatusBadge({ status, className = '' }) {
  if (status === undefined || status === null || status === '') return null;

  const styles =
    ENQUIRY_STATUS_STYLES[status] ||
    QUOTE_STATUS_STYLES[status] ||
    JOB_STATUS_STYLES[status] ||
    ({
      active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      inactive: 'bg-slate-100 text-slate-600 border-slate-300',
      Inactive: 'bg-slate-100 text-slate-600 border-slate-300',
      Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      'Partially Paid': 'bg-amber-50 text-amber-800 border-amber-200',
      Unpaid: 'bg-red-50 text-red-700 border-red-200',
      fixed: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      starting_from: 'bg-purple-50 text-brand-purple border-purple-200',
      custom_quote: 'bg-amber-50 text-amber-800 border-amber-200',
    }[status] || 'bg-slate-100 text-slate-700 border-slate-200');

  const label =
    status === 'active'
      ? 'Active'
      : status === 'inactive'
      ? 'Inactive'
      : ['fixed', 'starting_from', 'custom_quote'].includes(status)
      ? pricingTypeLabel(status)
      : status;

  return (
    <Badge className={`${styles} ${className}`} dot>
      {label}
    </Badge>
  );
}
