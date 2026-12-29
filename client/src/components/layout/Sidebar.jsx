import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Tags,
  Briefcase,
  Megaphone,
  MessageSquareText,
  Users,
  FileText,
  FolderKanban,
  Settings,
  Phone,
  X,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'Advertising',
    items: [
      { to: '/categories', label: 'Service Categories', icon: Tags },
      { to: '/services', label: 'Services', icon: Briefcase },
      { to: '/advertisements', label: 'Advertisements', icon: Megaphone },
    ],
  },
  {
    label: 'Sales & Customers',
    items: [
      { to: '/enquiries', label: 'Customer Enquiries', icon: MessageSquareText },
      { to: '/customers', label: 'Customers', icon: Users },
      { to: '/quotations', label: 'Quotations', icon: FileText },
      { to: '/jobs', label: 'Jobs & Payments', icon: FolderKanban },
    ],
  },
  {
    label: 'System',
    items: [{ to: '/settings', label: 'Settings & Backup', icon: Settings }],
  },
];

function NavContent({ onNavigate }) {
  const { settings } = useSettings();

  return (
    <div className="flex h-full flex-col bg-brand-navy text-white">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10 shrink-0">
        <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-brand-accent to-brand-purple flex items-center justify-center font-extrabold text-lg shadow-lg shrink-0">
          M
        </div>
        <div className="min-w-0">
          <p className="font-extrabold text-base leading-tight tracking-tight truncate">Miruthika</p>
          <p className="text-[11px] text-purple-200/80 font-medium tracking-wide">ENTERPRISES ERP</p>
        </div>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            className="ml-auto lg:hidden rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">{section.label}</p>
            <ul className="space-y-1">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-brand-purple text-white shadow-md shadow-purple-950/40'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <item.icon className="h-[18px] w-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="rounded-xl bg-white/5 border border-white/10 p-3">
          <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Business Helpline</p>
          <a
            href={`tel:${String(settings.contact_number || '').replace(/\s/g, '')}`}
            className="mt-1.5 flex items-center gap-2 text-sm font-bold text-white hover:text-purple-200 transition"
          >
            <Phone className="h-3.5 w-3.5 text-brand-accent" />
            {settings.contact_number || '99407 51620'}
          </a>
          <p className="mt-1 text-[10px] text-slate-400 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 inline-block" />
            Supabase Cloud • Synced Online
          </p>
        </div>
      </div>
    </div>
  );
}

export default function Sidebar({ mobileOpen, onClose }) {
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:block fixed inset-y-0 left-0 w-64 z-30 shadow-xl">
        <NavContent onNavigate={null} />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]" onClick={onClose} />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            <NavContent onNavigate={onClose} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
