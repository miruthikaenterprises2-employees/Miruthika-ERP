import React from 'react';
import { Loader2 } from 'lucide-react';

export function LoadingState({ label = 'Loading data...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
      <Loader2 className="h-8 w-8 animate-spin text-brand-purple" />
      <p className="mt-3 text-sm font-medium">{label}</p>
    </div>
  );
}

export default function Spinner({ className = 'h-4 w-4' }) {
  return <Loader2 className={`${className} animate-spin`} />;
}
