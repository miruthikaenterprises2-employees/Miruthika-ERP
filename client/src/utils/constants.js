export const PRICING_TYPES = [
  { value: 'fixed', label: 'Fixed Price' },
  { value: 'starting_from', label: 'Starting From' },
  { value: 'custom_quote', label: 'Custom Quote' },
];

export function pricingTypeLabel(value) {
  return PRICING_TYPES.find((t) => t.value === value)?.label || value || 'Fixed Price';
}

export const ENQUIRY_STATUSES = ['New', 'Contacted', 'Follow-up', 'Converted', 'Closed'];

export const ENQUIRY_STATUS_STYLES = {
  New: 'bg-blue-50 text-blue-700 border-blue-200',
  Contacted: 'bg-purple-50 text-purple-700 border-purple-200',
  'Follow-up': 'bg-amber-50 text-amber-800 border-amber-200',
  Converted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Closed: 'bg-slate-100 text-slate-600 border-slate-300',
};

export const QUOTE_STATUSES = ['Draft', 'Sent', 'Accepted', 'Rejected'];

export const QUOTE_STATUS_STYLES = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-300',
  Sent: 'bg-blue-50 text-blue-700 border-blue-200',
  Accepted: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Rejected: 'bg-red-50 text-red-700 border-red-200',
};

export const JOB_STATUSES = ['Pending', 'In Progress', 'Completed', 'Delivered'];

export const JOB_STATUS_STYLES = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200',
  Completed: 'bg-purple-50 text-purple-700 border-purple-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};
