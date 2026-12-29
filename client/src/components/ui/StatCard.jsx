import React from 'react';

export default function StatCard({ label, value, subtitle, icon: Icon, accent = 'purple', onClick, badge }) {
  const accents = {
    purple: 'bg-purple-100 text-brand-purple',
    navy: 'bg-indigo-100 text-indigo-700',
    blue: 'bg-blue-100 text-blue-700',
    emerald: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-700',
    rose: 'bg-rose-100 text-rose-600',
  };

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card p-5 flex items-start justify-between gap-4 text-left w-full transition-all ${
        onClick ? 'hover:border-brand-purple/40 hover:shadow-md cursor-pointer group' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="mt-2 text-3xl font-extrabold text-slate-900 tracking-tight">{value}</p>
        {subtitle ? <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{subtitle}</p> : null}
        {badge}
      </div>
      {Icon ? (
        <div
          className={`rounded-xl p-3 shrink-0 transition-transform ${accents[accent] || accents.purple} ${
            onClick ? 'group-hover:scale-105' : ''
          }`}
        >
          <Icon className="h-6 w-6" />
        </div>
      ) : null}
    </Wrapper>
  );
}
