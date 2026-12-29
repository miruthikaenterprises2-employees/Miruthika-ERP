import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Users,
  Pencil,
  Trash2,
  History,
  Phone,
  MapPin,
  MessageSquarePlus,
  Mail,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import StatusBadge from '../components/common/StatusBadge';
import { LoadingState } from '../components/ui/Spinner';
import { Field, Input, Textarea, ErrorBanner } from '../components/ui/Form';
import SearchFilterBar from '../components/common/SearchFilterBar';
import EnquiryFormModal from '../components/enquiries/EnquiryFormModal';
import { customerApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { formatCurrency, formatDate, whatsappPhoneDigits } from '../utils/format';
import { notifyDataChanged } from '../components/common/QuickAddContext';

export default function Customers() {
  const toast = useToast();
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleting, setDeleting] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [historyId, setHistoryId] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyTab, setHistoryTab] = useState('enquiries');

  const [enquiryModalCustomer, setEnquiryModalCustomer] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    try {
      const list = await customerApi.list({ search: debouncedSearch });
      setCustomers(list);
    } catch (err) {
      toast.error(err.message || 'Could not load customers.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', business_name: '', phone: '', whatsapp: '', location: '', email: '', notes: '' });
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      name: c.name || '',
      business_name: c.business_name || '',
      phone: c.phone || '',
      whatsapp: c.whatsapp || '',
      location: c.location || '',
      email: c.email || '',
      notes: c.notes || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) return setFormError('Customer Name is required.');
    const digits = String(form.phone || '').replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return setFormError('Please enter a valid Phone Number (8–15 digits).');

    setSaving(true);
    try {
      if (editing) {
        await customerApi.update(editing.id, form);
        toast.success('Customer updated successfully!');
      } else {
        await customerApi.create(form);
        toast.success('Customer added successfully!');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      setFormError(err.message || 'Could not save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await customerApi.remove(deleting.id);
      toast.success('Customer removed from directory.');
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete customer.');
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const openHistory = async (id) => {
    setHistoryId(id);
    setHistory(null);
    setHistoryTab('enquiries');
    setHistoryLoading(true);
    try {
      const data = await customerApi.history(id);
      setHistory(data);
    } catch (err) {
      toast.error(err.message || 'Could not load customer history.');
      setHistoryId(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  const enquiryPrefill = useMemo(() => {
    if (!enquiryModalCustomer) return null;
    return {
      customer_name: enquiryModalCustomer.name,
      business_name: enquiryModalCustomer.business_name,
      phone: enquiryModalCustomer.phone,
      whatsapp: enquiryModalCustomer.whatsapp,
      location: enquiryModalCustomer.location,
    };
  }, [enquiryModalCustomer]);

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Your customer directory with complete enquiry, quotation and job history. Customers are also added automatically from enquiries and orders."
        actions={
          <Button variant="primary" icon={Plus} onClick={openAdd}>
            Add Customer
          </Button>
        }
      />

      <div className="card p-4 mb-5">
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search customers by name, business, phone or location..."
          hasFilters={Boolean(search)}
          onReset={() => setSearch('')}
        />
      </div>

      {loading ? (
        <LoadingState label="Loading customers..." />
      ) : customers.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title={search ? 'No matching customers' : 'No customers in directory yet'}
            description={
              search
                ? 'Try a different name or phone number.'
                : 'Customers are automatically saved when you record an enquiry, quotation or job.'
            }
            actionLabel={!search ? 'Add Customer' : 'Clear Search'}
            onAction={!search ? openAdd : () => setSearch('')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {customers.map((c) => {
            const waDigits = whatsappPhoneDigits(c.whatsapp || c.phone);
            return (
              <div key={c.id} className="card p-5 flex flex-col hover:border-brand-purple/30 transition">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-xl bg-brand-purpleLight text-brand-purple font-extrabold text-sm flex items-center justify-center shrink-0">
                      {c.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 truncate">{c.name}</h3>
                      {c.business_name ? <p className="text-xs font-medium text-slate-600 truncate">{c.business_name}</p> : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                      title="Edit Customer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(c)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete Customer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3.5 space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="hover:text-brand-purple font-semibold text-slate-800">
                      {c.phone}
                    </a>
                    {waDigits ? (
                      <a
                        href={`https://wa.me/${waDigits}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 hover:underline font-semibold ml-1"
                      >
                        WhatsApp
                      </a>
                    ) : null}
                  </p>
                  {c.location ? (
                    <p className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" /> {c.location}
                    </p>
                  ) : null}
                  {c.email ? (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-slate-400" /> {c.email}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Badge className="bg-purple-50 text-brand-purple border-purple-200">{c.enquiry_count} Enquiries</Badge>
                  <Badge className="bg-blue-50 text-blue-700 border-blue-200">{c.quotation_count} Quotes</Badge>
                  <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">{c.job_count} Jobs</Badge>
                </div>

                <div className="mt-auto pt-4 mt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" icon={History} onClick={() => openHistory(c.id)}>
                    History
                  </Button>
                  <Button variant="primary" size="sm" icon={MessageSquarePlus} onClick={() => setEnquiryModalCustomer(c)}>
                    New Enquiry
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit modal */}
      <Modal
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit Customer' : 'Add New Customer'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="customer-form" loading={saving}>
              {editing ? 'Save Changes' : 'Add Customer'}
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Customer Name" required>
              <Input value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
            </Field>
            <Field label="Business Name">
              <Input value={form.business_name || ''} onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
            </Field>
            <Field label="Phone Number" required>
              <Input
                type="tel"
                value={form.phone || ''}
                onChange={(e) => {
                  const v = e.target.value;
                  setForm((p) => ({ ...p, phone: v, ...(editing ? {} : { whatsapp: v }) }));
                }}
              />
            </Field>
            <Field label="WhatsApp Number">
              <Input type="tel" value={form.whatsapp || ''} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
            </Field>
            <Field label="Location">
              <Input value={form.location || ''} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </Field>
            <Field label="Email Address">
              <Input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          </div>
          <Field label="Notes">
            <Textarea rows={3} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </form>
      </Modal>

      {/* History modal */}
      <Modal
        open={Boolean(historyId)}
        onClose={() => setHistoryId(null)}
        title={history?.customer ? `${history.customer.name} — History` : 'Customer History'}
        subtitle={history?.customer ? `${history.customer.phone} • ${history.customer.business_name || 'Customer'}` : ''}
        size="xl"
      >
        {historyLoading || !history ? (
          <LoadingState label="Loading customer history..." />
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              {[
                ['enquiries', `Enquiries (${history.enquiries.length})`],
                ['quotations', `Quotations (${history.quotations.length})`],
                ['jobs', `Jobs (${history.jobs.length})`],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHistoryTab(key)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    historyTab === key ? 'bg-brand-purple text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {historyTab === 'enquiries' ? (
              history.enquiries.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No enquiries recorded for this customer.</p>
              ) : (
                <div className="space-y-2.5">
                  {history.enquiries.map((e) => (
                    <div key={e.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {e.service_display_name || e.interested_service_name || 'General enquiry'}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatDate(e.enquiry_date)} {e.budget ? `• Budget ${formatCurrency(e.budget)}` : ''} {e.location ? `• ${e.location}` : ''}
                        </p>
                      </div>
                      <StatusBadge status={e.status} />
                    </div>
                  ))}
                </div>
              )
            ) : null}

            {historyTab === 'quotations' ? (
              history.quotations.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No quotations for this customer.</p>
              ) : (
                <div className="space-y-2.5">
                  {history.quotations.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setHistoryId(null);
                        navigate(`/quotations/${q.id}`);
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-brand-purple/40 transition"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">{q.quote_number}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatDate(q.quote_date)} • <span className="font-bold text-slate-700">{formatCurrency(q.total)}</span>
                        </p>
                      </div>
                      <StatusBadge status={q.status} />
                    </button>
                  ))}
                </div>
              )
            ) : null}

            {historyTab === 'jobs' ? (
              history.jobs.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">No jobs for this customer.</p>
              ) : (
                <div className="space-y-2.5">
                  {history.jobs.map((j) => (
                    <button
                      key={j.id}
                      type="button"
                      onClick={() => {
                        setHistoryId(null);
                        navigate(`/jobs?search=${encodeURIComponent(j.job_number)}`);
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-brand-purple/40 transition"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {j.job_number} — {j.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Total {formatCurrency(j.total_amount)} • Paid {formatCurrency(j.paid_amount)}
                        </p>
                      </div>
                      <StatusBadge status={j.status} />
                    </button>
                  ))}
                </div>
              )
            ) : null}
          </div>
        )}
      </Modal>

      {/* New enquiry for this customer */}
      <EnquiryFormModal
        open={Boolean(enquiryModalCustomer)}
        onClose={() => setEnquiryModalCustomer(null)}
        enquiry={null}
        prefill={enquiryPrefill}
        onSaved={() => {
          load();
          notifyDataChanged('enquiries');
          toast.info('Tip: Open Customer Enquiries to create a quotation from this enquiry.');
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={deleteLoading}
        title="Remove Customer from Directory?"
        message={`Remove "${deleting?.name}" from the customer directory? Their existing enquiries, quotations and jobs will be kept safely with all details.`}
      />
    </div>
  );
}
