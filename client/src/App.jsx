import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { SettingsProvider } from './context/SettingsContext';
import Layout from './components/layout/Layout';

import Dashboard from './pages/Dashboard';
import Categories from './pages/Categories';
import Services from './pages/Services';
import Advertisements from './pages/Advertisements';
import AdvertisementDetails from './pages/AdvertisementDetails';
import Enquiries from './pages/Enquiries';
import Customers from './pages/Customers';
import Quotations from './pages/Quotations';
import QuotationDetails from './pages/QuotationDetails';
import Jobs from './pages/Jobs';
import Settings from './pages/Settings';
import NotFound from './pages/NotFound';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <SettingsProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/services" element={<Services />} />
              <Route path="/advertisements" element={<Advertisements />} />
              <Route path="/advertisements/:id" element={<AdvertisementDetails />} />
              <Route path="/enquiries" element={<Enquiries />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/quotations" element={<Quotations />} />
              <Route path="/quotations/:id" element={<QuotationDetails />} />
              <Route path="/jobs" element={<Jobs />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </SettingsProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
