import React from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  message,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  loading = false,
  danger = true,
  children,
}) {
  return (
    <Modal
      open={open}
      onClose={() => !loading && onClose?.()}
      title={title}
      size="sm"
      closeOnBackdrop={!loading}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {cancelText}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmText}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5">
        <div className={`rounded-full p-2.5 shrink-0 ${danger ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'}`}>
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-3 text-sm text-slate-600 leading-relaxed flex-1">
          <p>{message}</p>
          {children}
        </div>
      </div>
    </Modal>
  );
}
