import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Download,
  MessageSquareText,
  Pencil,
  Trash2,
  FileText,
  MessageSquarePlus,
  Phone,
  MapPin,
  CalendarClock,
  BellRing,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FilterTabs from '../components/ui/FilterTabs';
import Pagination, { usePagination } from '../components/ui/Pagination';
import { LoadingState } from '../components/ui/Spinner';
import { Select, Input } from '../components/ui/Form';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusSelect from '../components/common/StatusSelect';
import EnquiryFormModal from '../components/enquiries/EnquiryFormModal';
import FollowUpsModal from '../components/enquiries/FollowUpsModal';
import { enquiryApi, serviceApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { formatDate, formatCurrency, todayISO, whatsappPhoneDigits } from '../utils/format';
import { ENQUIRY_STATUSES } from '../utils/constants';
import { notifyDataChanged } from '../components/common/QuickAddContext';

export default function Enquiries() {
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [enquiries, setEnquiries] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [serviceFilter, setServiceFilter] = useState(searchParams.get('serviceId') || '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState(null);
  const [prefill, setPrefill] = useState(null);

  const [followUpTarget, setFollowUpTarget] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await enquiryApi.list();
      setEnquiries(list);
    } catch (err) {
      toast.error(err.message || 'Could not load enquiries.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
    serviceApi.list().then(setServices).catch(() => {});
  }, [load]);

  // Sync query params (?add=1, ?status=..., ?followup=ID, ?serviceId=)
  useEffect(() => {
    let dirty = false;
    const next = new URLSearchParams(searchParams);

    if (searchParams.get('status') !== null) {
      setStatusFilter(searchParams.get('status'));
      next.delete('status');
      dirty = true;
    }
    if (searchParams.get('serviceId') !== null) {
      setServiceFilter(searchParams.get('serviceId'));
      next.delete('serviceId');
      dirty = true;
    }
    if (searchParams.get('add') === '1') {
      setEditingEnquiry(null);
      setPrefill(null);
      setFormOpen(true);
      next.delete('add');
      dirty = true;
    }
    const followupId = searchParams.get('followup');
    if (followupId) {
      next.delete('followup');
      dirty = true;
      enquiryApi
        .get(Number(followupId))
        .then((item) => setFollowUpTarget(item))
        .catch((err) => toast.error(err.message || 'Enquiry not found.'));
    }
    if (dirty) setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleStatusChange = async (enquiry, newStatus) => {
    if (enquiry.status === newStatus) return;
    setStatusUpdatingId(enquiry.id);
    try {
      await enquiryApi.updateStatus(enquiry.id, newStatus);
      toast.success(`Status updated to "${newStatus}" for ${enquiry.customer_name}.`);
      load();
      notifyDataChanged('enquiries');
    } catch (err) {
      toast.error(err.message || 'Could not update status.');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await enquiryApi.remove(deleting.id);
      toast.success('Enquiry deleted.');
      setDeleting(null);
      load();
      notifyDataChanged('enquiries');
    } catch (err) {
      toast.error(err.message || 'Could not delete enquiry.');
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await enquiryApi.exportCsv({
        search: search.trim(),
        status: statusFilter,
        serviceId: serviceFilter,
        fromDate,
        toDate,
      });
      toast.success('Enquiries exported to CSV successfully!');
    } catch (err) {
      toast.error(err.message || 'Could not export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const statusCounts = useMemo(() => {
    const counts = { All: enquiries.length };
    for (const s of ENQUIRY_STATUSES) counts[s] = 0;
    for (const e of enquiries) counts[e.status] = (counts[e.status] || 0) + 1;
    return counts;
  }, [enquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (statusFilter && e.status !== statusFilter) return false;
      if (serviceFilter && String(e.service_id) !== String(serviceFilter)) return false;
      if (fromDate && e.enquiry_date < fromDate) return false;
      if (toDate && e.enquiry_date > toDate) return false;
      if (q) {
        const hay = `${e.customer_name} ${e.business_name} ${e.phone} ${e.whatsapp} ${e.location} ${e.service_name || ''} ${e.interested_service_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enquiries, search, statusFilter, serviceFilter, fromDate, toDate]);

  const { page, setPage, totalPages, paged, pageSize } = usePagination(filtered, 12, [
    search,
    statusFilter,
    serviceFilter,
    fromDate,
    toDate,
  ]);

  const hasFilters = Boolean(search || statusFilter || serviceFilter || fromDate || toDate);
  const today = todayISO();

  return (
    <div>
      <PageHeader
        title="Customer Enquiries"
        subtitle="Track enquiries, update statuses, maintain follow-up notes and convert leads into quotations."
        actions={
          <>
            <Button variant="outline" icon={Download} onClick={handleExportCsv} loading={exporting}>
              Export CSV
            </Button>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                setEditingEnquiry(null);
                setPrefill(null);
                setFormOpen(true);
              }}
            >
              Add Enquiry
            </Button>
          </>
        }
      />

      {/* Status tabs */}
      <div className="mb-4">
        <FilterTabs
          tabs={[
            { key: '', label: 'All Enquiries', count: statusCounts.All },
            ...ENQUIRY_STATUSES.map((s) => ({ key: s, label: s, count: statusCounts[s] || 0 })),
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </div>

      {/* Filters */}
      <div className="card p-4 mb-5 space-y-3">
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search name, business, phone, location or service..."
          hasFilters={hasFilters}
          onReset={() => {
            setSearch('');
            setStatusFilter('');
            setServiceFilter('');
            setFromDate('');
            setToDate('');
          }}
        >
          <Select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="w-full sm:w-56"
            aria-label="Filter by service"
          >
            <option value="">All Interested Services</option>
            {services.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </Select>
        </SearchFilterBar>
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold">Enquiry Date From:</span>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="py-1.5 w-auto text-xs" />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold">To:</span>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="py-1.5 w-auto text-xs" />
          </div>
          <span className="ml-auto text-xs text-slate-500">
            Showing <strong className="text-slate-800">{filtered.length}</strong> of {enquiries.length} enquiries
          </span>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <LoadingState label="Loading enquiries..." />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={MessageSquarePlus}
            title={hasFilters ? 'No enquiries match your filters' : 'No customer enquiries yet'}
            description={
              hasFilters
                ? 'Try adjusting your search or clearing filters.'
                : 'Start recording customer enquiries to track follow-ups and convert them into orders.'
            }
            actionLabel={hasFilters ? 'Clear Filters' : 'Add First Enquiry'}
            onAction={
              hasFilters
                ? () => {
                    setSearch('');
                    setStatusFilter('');
                    setServiceFilter('');
                    setFromDate('');
                    setToDate('');
                  }
                : () => {
                    setEditingEnquiry(null);
                    setPrefill(null);
                    setFormOpen(true);
                  }
            }
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[1050px]">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Customer Details</th>
                  <th className="px-4 py-3.5 font-semibold">Interested Service</th>
                  <th className="px-4 py-3.5 font-semibold">Location & Budget</th>
                  <th className="px-4 py-3.5 font-semibold">Dates & Follow-up</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.map((e) => {
                  const waDigits = whatsappPhoneDigits(e.whatsapp || e.phone);
                  const overdue = e.next_follow_up_date && e.next_follow_up_date <= today && !['Closed', 'Converted'].includes(e.status);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/70 transition align-top">
                      <td className="px-4 py-4">
                        <button
                          type="button"
                          onClick={() => setFollowUpTarget(e)}
                          className="font-bold text-slate-900 hover:text-brand-purple text-left"
                        >
                          {e.customer_name}
                        </button>
                        {e.business_name ? <p className="text-xs font-medium text-slate-600 mt-0.5">{e.business_name}</p> : null}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <a href={`tel:${e.phone.replace(/\s/g, '')}`} className="hover:text-brand-purple flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {e.phone}
                          </a>
                          {waDigits ? (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-emerald-600 hover:underline font-semibold"
                              title={`WhatsApp: ${e.whatsapp || e.phone}`}
                            >
                              WhatsApp
                            </a>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-4 max-w-[220px]">
                        <p className="text-xs font-semibold text-slate-800 leading-snug">
                          {e.service_name || e.interested_service_name || 'General enquiry'}
                        </p>
                        {e.category_name ? (
                          <Badge className="mt-1.5 bg-purple-50 text-brand-purple border-purple-200 text-[10px]">{e.category_name}</Badge>
                        ) : null}
                        {e.requirements ? (
                          <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-2" title={e.requirements}>
                            {e.requirements}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-xs font-bold text-slate-800">
                          {e.budget !== null && e.budget !== undefined ? formatCurrency(e.budget) : 'Budget not set'}
                        </p>
                        {e.location ? (
                          <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {e.location}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-xs">
                        <p className="text-slate-600 font-medium">{formatDate(e.enquiry_date)}</p>
                        {e.next_follow_up_date ? (
                          <p
                            className={`mt-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                              overdue ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            <BellRing className="h-3 w-3" /> {formatDate(e.next_follow_up_date)}
                          </p>
                        ) : (
                          <p className="mt-1.5 text-[11px] text-slate-400 flex items-center gap-1">
                            <CalendarClock className="h-3 w-3" /> No reminder
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <StatusSelect
                          value={e.status}
                          options={ENQUIRY_STATUSES}
                          disabled={statusUpdatingId === e.id}
                          onChange={(val) => handleStatusChange(e, val)}
                        />
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            icon={MessageSquareText}
                            onClick={() => setFollowUpTarget(e)}
                            className="text-brand-purple border-purple-200"
                            title="Follow-up notes & history"
                          >
                            Follow-up
                          </Button>
                          <button
                            type="button"
                            onClick={() => navigate(`/quotations?add=1&enquiryId=${e.id}`)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-600 transition"
                            title="Create Quotation from this enquiry"
                          >
                            <FileText className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEnquiry(e);
                              setPrefill(null);
                              setFormOpen(true);
                            }}
                            className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600 transition"
                            title="Edit Enquiry"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(e)}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 transition"
                            title="Delete Enquiry"
                          >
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

      <EnquiryFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        enquiry={editingEnquiry}
        prefill={prefill}
        services={services}
        onSaved={() => {
          load();
          notifyDataChanged('enquiries');
        }}
      />

      <FollowUpsModal
        open={Boolean(followUpTarget)}
        onClose={() => setFollowUpTarget(null)}
        enquiry={followUpTarget}
        onUpdated={() => {
          load();
          notifyDataChanged('enquiries');
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={deleteLoading}
        title="Delete Enquiry?"
        message={`Are you sure you want to delete the enquiry from "${deleting?.customer_name}"? All follow-up notes for this enquiry will also be removed.`}
      />
    </div>
  );
}
