import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { settingsApi } from '../api/endpoints';

const DEFAULT_SETTINGS = {
  company_name: 'Miruthika Enterprises',
  contact_number: '99407 51620',
  whatsapp_number: '99407 51620',
  address: '',
  email: '',
  gst_number: '',
  invoice_prefix: 'ME',
  default_terms: '',
  logo_url: null,
};

const SettingsContext = createContext({
  settings: DEFAULT_SETTINGS,
  loading: true,
  refreshSettings: async () => {},
});

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refreshSettings = useCallback(async () => {
    try {
      const data = await settingsApi.get();
      setSettings((prev) => ({ ...prev, ...data }));
      return data;
    } catch (_) {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  return (
    <SettingsContext.Provider value={{ settings, loading, refreshSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
