import React from 'react';

export default function FilterTabs({ tabs, value, onChange }) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 -mb-1">
      {tabs.map((tab) => {
        const active = value === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap border transition ${
              active
                ? 'bg-brand-purple text-white border-brand-purple shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:border-brand-purple/40 hover:text-brand-purple'
            }`}
          >
            {tab.label}
            {tab.count !== undefined && tab.count !== null ? (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold leading-tight ${
                  active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
