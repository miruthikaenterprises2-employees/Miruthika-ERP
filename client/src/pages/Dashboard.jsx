import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Briefcase,
  Tags,
  Users,
  Sparkles,
  Plus,
  ArrowRight,
  BellRing,
  FolderKanban,
  FileText,
  Wallet,
  MessageSquarePlus,
  Eye,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/Spinner';
import StatusBadge from '../components/common/StatusBadge';
import { dashboardApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { useQuickAdd } from '../components/common/QuickAddContext';
import { useSettings } from '../context/SettingsContext';
import { formatDate, formatCurrency } from '../utils/format';
import { ENQUIRY_STATUSES } from '../utils/constants';

export default function Dashboard() {
  const navigate = useNavigate();
  const toast = useToast();
  const { openQuickAddService } = useQuickAdd();
  const { settings } = useSettings();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await dashboardApi.get();
      setData(res);
    } catch (err) {
      toast.error(err.message || 'Could not load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('erp:data-changed', handler);
    return () => window.removeEventListener('erp:data-changed', handler);
  }, [load]);

  if (loading && !data) return <LoadingState label="Loading dashboard..." />;
  if (!data) return <EmptyState title="Could not load dashboard" actionLabel="Retry" onAction={load} />;

  const maxCatCount = Math.max(1, ...data.categoryBreakdown.map((c) => Number(c.service_count)));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome to ${settings.company_name || 'Miruthika Enterprises'}`}
        subtitle="Overview of your advertising services, offers, enquiries and business pipeline."
        actions={
          <>
            <Button variant="outline" icon={MessageSquarePlus} onClick={() => navigate('/enquiries?add=1')}>
              New Enquiry
            </Button>
            <Button variant="primary" size="lg" icon={Plus} onClick={openQuickAddService}>
              Quick Add Service
            </Button>
          </>
        }
      />

      {/* Main 4 stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Services"
          value={data.totalServices}
          subtitle={`${data.activeServices} active • ${data.inactiveServices} inactive`}
          icon={Briefcase}
          accent="purple"
          onClick={() => navigate('/services')}
        />
        <StatCard
          label="Total Categories"
          value={data.totalCategories}
          subtitle="Advertising service categories"
          icon={Tags}
          accent="navy"
          onClick={() => navigate('/categories')}
        />
        <StatCard
          label="Total Customer Enquiries"
          value={data.totalEnquiries}
          subtitle={`${data.statusCounts.Converted || 0} converted • ${data.statusCounts['Follow-up'] || 0} in follow-up`}
          icon={Users}
          accent="blue"
          onClick={() => navigate('/enquiries')}
        />
        <StatCard
          label="New Enquiries"
          value={data.newEnquiries}
          subtitle={`${data.followUpsDue.length} follow-ups need attention`}
          icon={Sparkles}
          accent="amber"
          onClick={() => navigate('/enquiries?status=New')}
        />
      </div>

      {/* Enquiry status pipeline */}
      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-slate-800">Enquiry Pipeline Overview</h2>
          <Link to="/enquiries" className="text-xs font-semibold text-brand-purple hover:underline flex items-center gap-1">
            Manage Enquiries <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {ENQUIRY_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => navigate(`/enquiries?status=${encodeURIComponent(status)}`)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-left hover:border-brand-purple/50 hover:bg-purple-50/40 transition"
            >
              <p className="text-xs font-semibold text-slate-500">{status}</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">{data.statusCounts[status] || 0}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Main split: Recent Enquiries + Follow-ups Due */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">Recent Enquiries</h2>
            <Link to="/enquiries" className="text-xs font-semibold text-brand-purple hover:underline flex items-center gap-1">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.recentEnquiries.length === 0 ? (
            <EmptyState
              title="No customer enquiries yet"
              description="Start recording customer enquiries to track and convert them."
              actionLabel="Add First Enquiry"
              onAction={() => navigate('/enquiries?add=1')}
            />
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Interested Service</th>
                    <th className="px-4 py-3 font-semibold hidden md:table-cell">Date</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentEnquiries.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-slate-900">{e.customer_name}</p>
                        <p className="text-xs text-slate-500">
                          {e.business_name || e.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 max-w-[180px] truncate" title={e.service_name}>
                        {e.service_name || 'General enquiry'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 hidden md:table-cell whitespace-nowrap">
                        {formatDate(e.enquiry_date)}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={e.status} />
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => navigate(`/enquiries?followup=${e.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand-purple hover:bg-brand-purpleLight transition"
                          title="View or add follow-up notes"
                        >
                          <Eye className="h-3.5 w-3.5" /> Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Follow-ups Due */}
        <div className="card flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-amber-600" /> Follow-ups Due
            </h2>
            <span className="rounded-full bg-amber-50 text-amber-800 text-xs font-bold px-2.5 py-0.5">
              {data.followUpsDue.length}
            </span>
          </div>
          {data.followUpsDue.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              <BellRing className="h-8 w-8 text-slate-300 mx-auto mb-3" />
              All caught up! No follow-ups are overdue or due today.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 flex-1">
              {data.followUpsDue.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/enquiries?followup=${f.id}`)}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{f.customer_name}</p>
                      <p className="text-xs text-slate-500 truncate">{f.business_name || f.phone}</p>
                      <p className="text-[11px] text-brand-purple font-medium mt-1 truncate">
                        {f.service_name || 'Follow-up call'}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap ${
                        f.is_overdue ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {f.is_overdue ? 'Overdue' : 'Today'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Category breakdown + mini business metrics */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Services by Category</h2>
            <Link to="/services" className="text-xs font-semibold text-brand-purple hover:underline">
              Manage Services
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3.5">
            {data.categoryBreakdown.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/services?category=${cat.id}`)}
                className="text-left group"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-700 group-hover:text-brand-purple truncate pr-2">
                    {cat.name}
                  </span>
                  <span className="font-bold text-slate-800">{cat.service_count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-purple to-brand-accent transition-all"
                    style={{ width: `${Math.max(cat.service_count > 0 ? 6 : 0, (Number(cat.service_count) / maxCatCount) * 100)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="card p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 mb-1">Business Snapshot</h2>
          <Link
            to="/customers"
            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 hover:border-brand-purple/30 transition"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <Users className="h-4 w-4 text-brand-purple" /> Total Customers
            </span>
            <span className="text-sm font-extrabold text-slate-900">{data.totals.customers}</span>
          </Link>
          <Link
            to="/quotations"
            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 hover:border-brand-purple/30 transition"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <FileText className="h-4 w-4 text-blue-600" /> Quotations
            </span>
            <span className="text-sm font-extrabold text-slate-900">{data.totals.quotations}</span>
          </Link>
          <Link
            to="/jobs"
            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 hover:border-brand-purple/30 transition"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <FolderKanban className="h-4 w-4 text-indigo-600" /> Active Jobs
            </span>
            <span className="text-sm font-extrabold text-slate-900">{data.totals.activeJobs}</span>
          </Link>
          <Link
            to="/jobs"
            className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3 hover:border-emerald-300 transition"
          >
            <span className="flex items-center gap-2.5 text-sm font-semibold text-emerald-900">
              <Wallet className="h-4 w-4 text-emerald-600" /> Payments Received
            </span>
            <span className="text-sm font-extrabold text-emerald-700">{formatCurrency(data.totals.revenueReceived)}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
