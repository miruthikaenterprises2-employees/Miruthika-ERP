import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import ServiceFormModal from '../services/ServiceFormModal';

const QuickAddContext = createContext({ openQuickAddService: () => {} });

export function notifyDataChanged(entity) {
  window.dispatchEvent(new CustomEvent('erp:data-changed', { detail: { entity } }));
}

export function QuickAddProvider({ children }) {
  const [open, setOpen] = useState(false);

  const openQuickAddService = useCallback(() => setOpen(true), []);

  const value = useMemo(() => ({ openQuickAddService }), [openQuickAddService]);

  return (
    <QuickAddContext.Provider value={value}>
      {children}
      <ServiceFormModal
        open={open}
        onClose={() => setOpen(false)}
        service={null}
        onSaved={() => notifyDataChanged('services')}
      />
    </QuickAddContext.Provider>
  );
}

export function useQuickAdd() {
  return useContext(QuickAddContext);
}
