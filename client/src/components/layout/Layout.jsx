import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { QuickAddProvider, useQuickAdd } from '../common/QuickAddContext';

function LayoutShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { openQuickAddService } = useQuickAdd();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-white app-shell">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="lg:pl-64 flex flex-col min-h-screen">
        <Topbar onMenuClick={() => setMobileOpen(true)} onQuickAddService={openQuickAddService} />
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <Outlet />
        </main>
        <footer className="no-print border-t border-slate-100 px-6 py-3.5 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} Miruthika Enterprises • Advertisement & Business ERP • All data stored locally on this computer
        </footer>
      </div>
    </div>
  );
}

export default function Layout() {
  return (
    <QuickAddProvider>
      <LayoutShell />
    </QuickAddProvider>
  );
}
