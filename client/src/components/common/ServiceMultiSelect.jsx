import React, { useMemo, useState } from 'react';
import { Search, X, CheckSquare, Square } from 'lucide-react';
import { formatPriceLabel } from '../../utils/format';

export default function ServiceMultiSelect({ services = [], value = [], onChange }) {
  const [filter, setFilter] = useState('');

  const grouped = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const filtered = services.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.category_name || '').toLowerCase().includes(q)
    );
    const map = new Map();
    for (const s of filtered) {
      const key = s.category_name || 'Other Services';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(s);
    }
    return Array.from(map.entries());
  }, [services, filter]);

  const selectedSet = useMemo(() => new Set(value.map(Number)), [value]);
  const selectedServices = useMemo(
    () => services.filter((s) => selectedSet.has(Number(s.id))),
    [services, selectedSet]
  );

  const toggle = (id) => {
    const numId = Number(id);
    if (selectedSet.has(numId)) {
      onChange(value.filter((v) => Number(v) !== numId));
    } else {
      onChange([...value, numId]);
    }
  };

  const allFilteredSelected =
    grouped.flatMap(([, list]) => list).length > 0 &&
    grouped.flatMap(([, list]) => list).every((s) => selectedSet.has(Number(s.id)));

  const toggleAllFiltered = () => {
    const visibleIds = grouped.flatMap(([, list]) => list.map((s) => Number(s.id)));
    if (allFilteredSelected) {
      onChange(value.filter((id) => !visibleIds.includes(Number(id))));
    } else {
      onChange([...new Set([...value.map(Number), ...visibleIds])]);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            Selected Services <span className="ml-1 rounded-full bg-brand-purple text-white px-2 py-0.5 text-[11px]">{selectedServices.length}</span>
          </span>
          <div className="flex items-center gap-3 text-xs font-semibold">
            <button type="button" onClick={toggleAllFiltered} className="text-brand-purple hover:underline">
              {allFilteredSelected ? 'Unselect shown' : 'Select all shown'}
            </button>
            {value.length > 0 ? (
              <button type="button" onClick={() => onChange([])} className="text-slate-500 hover:text-red-600">
                Clear
              </button>
            ) : null}
          </div>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter services to select..."
            className="input pl-8 py-1.5 text-xs"
          />
        </div>
      </div>

      {selectedServices.length > 0 ? (
        <div className="px-3 pt-2.5 flex flex-wrap gap-1.5">
          {selectedServices.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1 rounded-full bg-brand-purpleLight text-brand-purple px-2.5 py-1 text-[11px] font-semibold"
            >
              {s.name}
              <button type="button" onClick={() => toggle(s.id)} className="hover:text-red-600 focus:outline-none" aria-label={`Remove ${s.name}`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div className="max-h-64 overflow-y-auto p-2 space-y-2 mt-1">
        {grouped.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">No matching services found.</p>
        ) : (
          grouped.map(([catName, list]) => (
            <div key={catName}>
              <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{catName}</p>
              <div className="space-y-0.5">
                {list.map((s) => {
                  const checked = selectedSet.has(Number(s.id));
                  return (
                    <label
                      key={s.id}
                      className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 cursor-pointer transition ${
                        checked ? 'bg-brand-purpleLight/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className={`mt-0.5 shrink-0 ${checked ? 'text-brand-purple' : 'text-slate-300'}`}>
                          {checked ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(s.id)}
                          className="sr-only"
                        />
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold leading-snug ${checked ? 'text-brand-purple' : 'text-slate-800'}`}>
                            {s.name}
                          </p>
                          {s.status === 'inactive' ? (
                            <span className="text-[10px] text-amber-700 font-medium">Inactive service</span>
                          ) : null}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                        {formatPriceLabel(s)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
