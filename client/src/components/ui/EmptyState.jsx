import React from 'react';
import { FolderOpen } from 'lucide-react';
import Button from './Button';

export default function EmptyState({
  icon: Icon = FolderOpen,
  title = 'Nothing here yet',
  description = '',
  actionLabel,
  onAction,
  actionIcon,
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="rounded-2xl bg-brand-purpleLight p-4 text-brand-purple mb-4">
        <Icon className="h-8 w-8" />
      </div>
      <h3 className="text-base font-bold text-slate-800">{title}</h3>
      {description ? <p className="mt-1.5 text-sm text-slate-500 max-w-md">{description}</p> : null}
      {actionLabel && onAction ? (
        <Button className="mt-5" icon={actionIcon} onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </div>
  );
}
