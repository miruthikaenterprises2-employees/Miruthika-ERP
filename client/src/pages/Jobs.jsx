import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  FolderKanban,
  Pencil,
  Trash2,
  Wallet,
  IndianRupee,
  Phone,
  Eye,
  X,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FilterTabs from '../components/ui/FilterTabs';
import StatCard from '../components/ui/StatCard';
import Pagination, { usePagination } from '../components/ui/Pagination';
import { LoadingState } from '../components/ui/Spinner';
import { Field, Input, Select, Textarea, ErrorBanner } from '../components/ui/Form';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusSelect from '../components/common/StatusSelect';
import StatusBadge from '../components/common/StatusBadge';
import { jobApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, todayISO, whatsappPhoneDigits } from '../utils/format';
import { JOB_STATUSES } from '../utils/constants';
import { notifyDataChanged } from '../components/common/QuickAddContext';

function computePaymentStatus(total, paid) {
  const t = Number(total) || 0;
  const p = Number(paid) || 0;
  const bal = Math.max(0, t - p);
  return { balance: bal, paymentStatus: bal <= 0 && t > 0 ? 'Paid' : p > 0 ? 'Partially Paid' : 'Unpaid' };
}

export default function Jobs() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [payFilter, setPayFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({});
  const [paySaving, setPaySaving] = useState(false);
  const [payError, setPayError] = useState('');

  const [viewJob, setViewJob] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await jobApi.list();
      setJobs(list);
    } catch (err) {
      toast.error(err.message || 'Could not load jobs.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (searchParams.get('search') !== null) {
      setSearch(searchParams.get('search'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      customer_name: '',
      business_name: '',
      phone: '',
      title: '',
      description: '',
      status: 'Pending',
      total_amount: '',
      paid_amount: '0',
      start_date: todayISO(),
      due_date: '',
      notes: '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (job) => {
    setEditing(job);
    setForm({
      customer_name: job.customer_name || '',
      business_name: job.business_name || '',
      phone: job.phone || '',
      title: job.title || '',
      description: job.description || '',
      status: job.status || 'Pending',
      total_amount: String(job.total_amount ?? ''),
      paid_amount: String(job.paid_amount ?? 0),
      start_date: job.start_date || todayISO(),
      due_date: job.due_date || '',
      notes: job.notes || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.customer_name.trim()) return setFormError('Customer Name is required.');
    const digits = String(form.phone || '').replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return setFormError('Please enter a valid Phone Number (8–15 digits).');
    if (!form.title.trim()) return setFormError('Job / Project Title is required.');
    const total = Number(form.total_amount);
    const paid = Number(form.paid_amount || 0);
    if (!Number.isFinite(total) || total < 0) return setFormError('Total Amount must be a non-negative number.');
    if (!Number.isFinite(paid) || paid < 0) return setFormError('Paid Amount must be a non-negative number.');
    if (paid > total) return setFormError(`Paid Amount cannot exceed Total Amount (${formatCurrency(total)}).`);

    const payload = {
      ...form,
      customer_name: form.customer_name.trim(),
      title: form.title.trim(),
      total_amount: total,
      paid_amount: paid,
    };

    setSaving(true);
    try {
      if (editing) {
        await jobApi.update(editing.id, payload);
        toast.success('Job updated successfully!');
      } else {
        const created = await jobApi.create(payload);
        toast.success(`Job ${created.job_number} created successfully!`);
      }
      setFormOpen(false);
      load();
      notifyDataChanged('jobs');
    } catch (err) {
      setFormError(err.message || 'Could not save job.');
    } finally {
      setSaving(false);
    }
  };

  const openPayment = (job) => {
    setPayTarget(job);
    setPayForm({ paid_amount: String(job.paid_amount ?? 0), status: job.status, appendNote: '' });
    setPayError('');
  };

  const handlePaymentSave = async (e) => {
    e.preventDefault();
    setPayError('');
    const paid = Number(payForm.paid_amount);
    const total = Number(payTarget.total_amount);
    if (!Number.isFinite(paid) || paid < 0) return setPayError('Paid amount must be a non-negative number.');
    if (paid > total) return setPayError(`Paid amount cannot exceed Total Amount (${formatCurrency(total)}).`);

    const prevPaid = Number(payTarget.paid_amount || 0);
    const diff = Math.round((paid - prevPaid) * 100) / 100;
    const dateStr = todayISO();
    let extraLine = '';
    if (diff > 0) extraLine = `[${dateStr}] Payment received: ${formatCurrency(diff)} (Total paid: ${formatCurrency(paid)})`;
    else if (diff < 0) extraLine = `[${dateStr}] Payment adjusted by −${formatCurrency(Math.abs(diff))} (Total paid: ${formatCurrency(paid)})`;

    const existingNotes = payTarget.notes || '';
    const manualNote = payForm.appendNote.trim();
    const lines = [extraLine, manualNote].filter(Boolean).join('\n');
    const newNotes = lines ? (existingNotes ? `${existingNotes}\n${lines}` : lines) : existingNotes;

    setPaySaving(true);
    try {
      await jobApi.patch(payTarget.id, {
        paid_amount: paid,
        status: payForm.status,
        notes: newNotes,
      });
      toast.success(`Payment updated for ${payTarget.job_number}.`);
      setPayTarget(null);
      load();
      notifyDataChanged('jobs');
    } catch (err) {
      setPayError(err.message || 'Could not update payment.');
    } finally {
      setPaySaving(false);
    }
  };

  const handleStatusChange = async (job, status) => {
    try {
      await jobApi.patch(job.id, { status });
      toast.success(`${job.job_number} status updated to ${status}.`);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not update status.');
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await jobApi.remove(deleting.id);
      toast.success('Job deleted.');
      setDeleting(null);
      load();
      notifyDataChanged('jobs');
    } catch (err) {
      toast.error(err.message || 'Could not delete job.');
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const stats = useMemo(() => {
    const totalJobs = jobs.length;
    const activeJobs = jobs.filter((j) => j.status === 'Pending' || j.status === 'In Progress').length;
    const totalValue = jobs.reduce((s, j) => s + Number(j.total_amount || 0), 0);
    const received = jobs.reduce((s, j) => s + Number(j.paid_amount || 0), 0);
    const pendingBalance = jobs.reduce((s, j) => s + Math.max(0, Number(j.total_amount || 0) - Number(j.paid_amount || 0)), 0);
    return { totalJobs, activeJobs, totalValue, received, pendingBalance };
  }, [jobs]);

  const counts = useMemo(() => {
    const c = { all: jobs.length };
    for (const s of JOB_STATUSES) c[s] = jobs.filter((j) => j.status === s).length;
    return c;
  }, [jobs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (statusFilter && j.status !== statusFilter) return false;
      if (payFilter && j.payment_status !== payFilter) return false;
      if (q) {
        const hay = `${j.job_number} ${j.customer_name} ${j.business_name} ${j.phone} ${j.title}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, search, statusFilter, payFilter]);

  const { page, setPage, totalPages, paged, pageSize } = usePagination(filtered, 10, [search, statusFilter, payFilter]);

  return (
    <div>
      <PageHeader
        title="Jobs & Payments"
        subtitle="Track confirmed orders, production status, advance payments and pending balance."
        actions={
          <Button variant="primary" icon={Plus} onClick={openAdd}>
            New Job / Order
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <StatCard label="Active Jobs" value={stats.activeJobs} subtitle={`${stats.totalJobs} total jobs`} icon={FolderKanban} accent="purple" />
        <StatCard label="Total Job Value" value={formatCurrency(stats.totalValue)} icon={IndianRupee} accent="navy" />
        <StatCard label="Payments Received" value={formatCurrency(stats.received)} icon={Wallet} accent="emerald" />
        <StatCard label="Pending Balance" value={formatCurrency(stats.pendingBalance)} icon={Wallet} accent="amber" />
      </div>

      <div className="mb-4">
        <FilterTabs
          tabs={[
            { key: '', label: 'All Jobs', count: counts.all },
            ...JOB_STATUSES.map((s) => ({ key: s, label: s, count: counts[s] || 0 })),
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </div>

      <div className="card p-4 mb-5">
        <SearchFilterBar
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            if (searchParams.get('search')) setSearchParams({}, { replace: true });
          }}
          placeholder="Search by job number, title, customer name or phone..."
          hasFilters={Boolean(search || statusFilter || payFilter)}
          onReset={() => {
            setSearch('');
            setStatusFilter('');
            setPayFilter('');
            setSearchParams({}, { replace: true });
          }}
        >
          <Select value={payFilter} onChange={(e) => setPayFilter(e.target.value)} className="w-full sm:w-44" aria-label="Filter by payment">
            <option value="">All Payment Status</option>
            <option value="Unpaid">Unpaid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Paid">Fully Paid</option>
          </Select>
        </SearchFilterBar>
      </div>

      {loading ? (
        <LoadingState label="Loading jobs..." />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={FolderKanban}
            title={search || statusFilter || payFilter ? 'No jobs match your filters' : 'No jobs yet'}
            description="Create a job directly or convert an accepted quotation into a job in one click."
            actionLabel="New Job"
            onAction={openAdd}
            actionIcon={Plus}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[1000px]">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Job & Customer</th>
                  <th className="px-4 py-3.5 font-semibold">Dates</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-4 py-3.5 font-semibold">Payment Progress</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Amounts</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.map((j) => {
                  const pct = j.total_amount > 0 ? Math.min(100, Math.round((j.paid_amount / j.total_amount) * 100)) : 0;
                  return (
                    <tr key={j.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-4 max-w-[280px]">
                        <button type="button" onClick={() => setViewJob(j)} className="font-bold text-brand-purple hover:underline text-xs">
                          {j.job_number}
                        </button>
                        <p className="font-semibold text-slate-900 text-sm mt-0.5">{j.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {j.customer_name}
                          {j.business_name ? ` • ${j.business_name}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Phone className="h-3 w-3" /> {j.phone}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        <p>Start: {formatDate(j.start_date)}</p>
                        <p className="mt-1">Due: <strong className={j.due_date && j.due_date < todayISO() && !['Completed', 'Delivered'].includes(j.status) ? 'text-red-600' : 'text-slate-800'}>{formatDate(j.due_date)}</strong></p>
                      </td>
                      <td className="px-4 py-4">
                        <StatusSelect value={j.status} options={JOB_STATUSES} onChange={(val) => handleStatusChange(j, val)} />
                      </td>
                      <td className="px-4 py-4 w-52">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <StatusBadge status={j.payment_status} />
                          <span className="font-bold text-slate-600">{pct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-emerald-500' : 'bg-brand-purple'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => openPayment(j)}
                          className="mt-1.5 text-[11px] font-semibold text-brand-purple hover:underline"
                        >
                          Update Payment
                        </button>
                      </td>
                      <td className="px-4 py-4 text-right text-xs space-y-0.5">
                        <p className="text-slate-600">Total: <strong className="text-slate-900">{formatCurrency(j.total_amount)}</strong></p>
                        <p className="text-emerald-700">Paid: {formatCurrency(j.paid_amount)}</p>
                        <p className="font-bold text-red-600">Bal: {formatCurrency(j.balance_amount)}</p>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => setViewJob(j)} className="rounded-lg p-2 text-slate-500 hover:bg-purple-50 hover:text-brand-purple" title="View Job">
                            <Eye className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => openPayment(j)} className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600" title="Record Payment">
                            <Wallet className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => openEdit(j)} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600" title="Edit Job">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setDeleting(j)} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" title="Delete Job">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            totalItems={filtered.length}
            pageSize={pageSize}
          />
        </div>
      )}

      {/* Add/Edit Job Modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? `Edit Job ${editing.job_number}` : 'Create New Job / Order'}
        subtitle="Set job scope, timeline and payment details"
        size="xl"
        closeOnBackdrop={!saving}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="job-form" loading={saving}>
              {editing ? 'Save Changes' : 'Create Job'}
            </Button>
          </>
        }
      >
        <form id="job-form" onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Customer Name" required>
              <Input value={form.customer_name || ''} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
            </Field>
            <Field label="Business Name">
              <Input value={form.business_name || ''} onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
            </Field>
            <Field label="Phone Number" required>
              <Input type="tel" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Status">
              <Select value={form.status || 'Pending'} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Job / Project Title" required className="sm:col-span-2">
              <Input value={form.title || ''} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Wedding Photography + Reels Package" />
            </Field>
            <Field label="Total Amount (₹)" required>
              <Input type="number" min="0" step="0.01" value={form.total_amount ?? ''} onChange={(e) => setForm({ ...form, total_amount: e.target.value })} />
            </Field>
            <Field label="Paid Amount (₹)">
              <Input type="number" min="0" step="0.01" value={form.paid_amount ?? ''} onChange={(e) => setForm({ ...form, paid_amount: e.target.value })} />
            </Field>
            <Field label="Start Date">
              <Input type="date" value={form.start_date || ''} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </Field>
            <Field label="Due Date">
              <Input type="date" value={form.due_date || ''} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
            </Field>
          </div>
          <Field label="Job Description / Scope">
            <Textarea rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Notes">
            <Textarea rows={3} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </form>
      </Modal>

      {/* Payment modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => !paySaving && setPayTarget(null)}
        title="Record Payment & Status"
        subtitle={payTarget ? `${payTarget.job_number} • ${payTarget.customer_name}` : ''}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setPayTarget(null)} disabled={paySaving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="payment-form" loading={paySaving}>
              Save Payment
            </Button>
          </>
        }
      >
        {payTarget ? (
          <form id="payment-form" onSubmit={handlePaymentSave} className="space-y-4">
            <ErrorBanner message={payError} />
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-[11px] text-slate-500 font-semibold uppercase">Total</p>
                <p className="text-sm font-extrabold text-slate-900 mt-1">{formatCurrency(payTarget.total_amount)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 font-semibold uppercase">Paid Before</p>
                <p className="text-sm font-extrabold text-emerald-700 mt-1">{formatCurrency(payTarget.paid_amount)}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 font-semibold uppercase">Balance After</p>
                <p className="text-sm font-extrabold text-red-600 mt-1">
                  {formatCurrency(computePaymentStatus(payTarget.total_amount, payForm.paid_amount).balance)}
                </p>
              </div>
            </div>

            <Field label="Total Paid Amount (₹)" required hint="Enter cumulative amount received so far (including previous payments).">
              <Input
                type="number"
                min="0"
                max={payTarget.total_amount}
                step="0.01"
                value={payForm.paid_amount ?? ''}
                onChange={(e) => setPayForm({ ...payForm, paid_amount: e.target.value })}
                autoFocus
              />
            </Field>

            <div className="flex flex-wrap gap-2">
              {[
                ['+ ₹1,000', Math.min(payTarget.total_amount, Number(payTarget.paid_amount || 0) + 1000)],
                ['+ ₹5,000', Math.min(payTarget.total_amount, Number(payTarget.paid_amount || 0) + 5000)],
                ['Pay Full Balance', payTarget.total_amount],
              ].map(([label, val]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setPayForm({ ...payForm, paid_amount: String(val) })}
                  className="rounded-lg bg-purple-50 text-brand-purple border border-purple-200 px-2.5 py-1 text-xs font-semibold hover:bg-purple-100"
                >
                  {label}
                </button>
              ))}
            </div>

            <Field label="Job Status">
              <Select value={payForm.status || 'Pending'} onChange={(e) => setPayForm({ ...payForm, status: e.target.value })}>
                {JOB_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Payment Note (optional)">
              <Input value={payForm.appendNote || ''} onChange={(e) => setPayForm({ ...payForm, appendNote: e.target.value })} placeholder="e.g. Paid via GPay / Cash / UPI" />
            </Field>
          </form>
        ) : null}
      </Modal>

      {/* Job details modal */}
      <Modal
        open={Boolean(viewJob)}
        onClose={() => setViewJob(null)}
        title={viewJob ? `${viewJob.job_number} — Job Details` : ''}
        size="lg"
        footer={
          viewJob ? (
            <>
              <Button variant="outline" onClick={() => setViewJob(null)}>Close</Button>
              <Button variant="primary" icon={Wallet} onClick={() => { const j = viewJob; setViewJob(null); openPayment(j); }}>
                Update Payment
              </Button>
            </>
          ) : null
        }
      >
        {viewJob ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={viewJob.status} />
              <StatusBadge status={viewJob.payment_status} />
            </div>
            <h3 className="text-lg font-bold text-slate-900">{viewJob.title}</h3>
            <p className="text-sm text-slate-600">
              Customer: <strong>{viewJob.customer_name}</strong> {viewJob.business_name ? `(${viewJob.business_name})` : ''} • {viewJob.phone}
            </p>
            {viewJob.description ? (
              <div className="rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700 whitespace-pre-line">{viewJob.description}</div>
            ) : null}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total</p>
                <p className="font-extrabold text-slate-900">{formatCurrency(viewJob.total_amount)}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                <p className="text-xs text-emerald-700">Paid</p>
                <p className="font-extrabold text-emerald-700">{formatCurrency(viewJob.paid_amount)}</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/50 p-3">
                <p className="text-xs text-red-600">Balance</p>
                <p className="font-extrabold text-red-600">{formatCurrency(viewJob.balance_amount)}</p>
              </div>
            </div>
            {viewJob.notes ? (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">Payment & Job Notes</h4>
                <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 whitespace-pre-line leading-relaxed">{viewJob.notes}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={deleteLoading}
        title="Delete Job?"
        message={`Are you sure you want to delete job "${deleting?.job_number}" (${deleting?.title})?`}
        confirmText="Delete Job"
      />
    </div>
  );
}
