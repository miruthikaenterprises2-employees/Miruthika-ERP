import React from 'react';
import { Search, X, RotateCcw } from 'lucide-react';

export default function SearchFilterBar({
  search,
  onSearchChange,
  placeholder = 'Search...',
  children,
  onReset,
  hasFilters = false,
  right,
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="relative flex-1 min-w-[220px]">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="input pl-9 pr-9"
          aria-label="Search"
        />
        {search ? (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {children}

      {hasFilters && onReset ? (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-brand-purple hover:bg-brand-purpleLight transition"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      ) : null}

      {right ? <div className="ml-auto flex items-center gap-2">{right}</div> : null}
    </div>
  );
}
