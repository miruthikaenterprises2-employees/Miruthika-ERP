import React from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, Plus, CalendarDays, Cloud } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

const TITLES = [
  { match: /^\/$/, title: 'Dashboard' },
  { match: /^\/categories/, title: 'Service Categories' },
  { match: /^\/services/, title: 'Service Management' },
  { match: /^\/advertisements\/[^/]+/, title: 'Advertisement Details' },
  { match: /^\/advertisements/, title: 'Advertisement Management' },
  { match: /^\/enquiries/, title: 'Customer Enquiries' },
  { match: /^\/customers/, title: 'Customers' },
  { match: /^\/quotations\/[^/]+/, title: 'Quotation Details' },
  { match: /^\/quotations/, title: 'Quotations & Estimates' },
  { match: /^\/jobs/, title: 'Jobs & Payments' },
  { match: /^\/settings/, title: 'Settings & Backup' },
];

export default function Topbar({ onMenuClick, onQuickAddService }) {
  const location = useLocation();
  const { settings } = useSettings();
  const current = TITLES.find((t) => t.match.test(location.pathname));
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <header className="no-print sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus:outline-none"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{current?.title || 'Miruthika ERP'}</p>
            <p className="text-[11px] text-slate-500 truncate hidden sm:block">
              {settings.company_name || 'Miruthika Enterprises'} • {settings.contact_number || '99407 51620'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <CalendarDays className="h-3.5 w-3.5" /> {today}
          </span>
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-purple-50 border border-purple-200 px-2.5 py-1 text-[11px] font-semibold text-brand-purple">
            <Cloud className="h-3 w-3" /> Supabase Cloud
          </span>
          <button type="button" onClick={onQuickAddService} className="btn-primary btn-sm sm:btn-md">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Quick Add Service</span>
            <span className="sm:hidden">Service</span>
          </button>
        </div>
      </div>
    </header>
  );
}
