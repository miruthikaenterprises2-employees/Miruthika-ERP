import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, FileText, Eye, Pencil, Trash2, Printer, FolderKanban } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import FilterTabs from '../components/ui/FilterTabs';
import Pagination, { usePagination } from '../components/ui/Pagination';
import { LoadingState } from '../components/ui/Spinner';
import SearchFilterBar from '../components/common/SearchFilterBar';
import StatusSelect from '../components/common/StatusSelect';
import PrintPortal from '../components/common/PrintPortal';
import QuotationFormModal from '../components/quotations/QuotationFormModal';
import QuotationPrintView from '../components/quotations/QuotationPrintView';
import { quotationApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { formatCurrency, formatDate } from '../utils/format';
import { QUOTE_STATUSES } from '../utils/constants';
import { triggerPrint } from '../utils/printHelper';
import { notifyDataChanged } from '../components/common/QuickAddContext';

export default function Quotations() {
  const toast = useToast();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const [quotes, setQuotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [prefillEnquiryId, setPrefillEnquiryId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [convertingId, setConvertingId] = useState(null);
  const [printQuote, setPrintQuote] = useState(null);

  const load = useCallback(async () => {
    try {
      const list = await quotationApi.list();
      setQuotes(list);
    } catch (err) {
      toast.error(err.message || 'Could not load quotations.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let dirty = false;
    const next = new URLSearchParams(searchParams);
    if (searchParams.get('add') === '1') {
      setEditing(null);
      const eid = searchParams.get('enquiryId');
      setPrefillEnquiryId(eid ? Number(eid) : null);
      setFormOpen(true);
      next.delete('add');
      next.delete('enquiryId');
      dirty = true;
    }
    if (dirty) setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleStatusChange = async (q, status) => {
    try {
      await quotationApi.updateStatus(q.id, status);
      toast.success(`Quotation ${q.quote_number} marked as ${status}.`);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not update status.');
    }
  };

  const handlePrint = (q) => {
    setPrintQuote(q);
    setTimeout(() => triggerPrint(), 150);
  };

  const handleConvertToJob = async (q) => {
    setConvertingId(q.id);
    try {
      const res = await quotationApi.convertToJob(q.id);
      notifyDataChanged('jobs');
      notifyDataChanged('quotations');
      if (res.already_exists) {
        toast.info(`Job ${res.job.job_number} already exists for this quotation. Opening Jobs page.`);
      } else {
        toast.success(`Job ${res.job.job_number} created from quotation ${q.quote_number}!`);
      }
      load();
      navigate(`/jobs?search=${encodeURIComponent(res.job.job_number)}`);
    } catch (err) {
      toast.error(err.message || 'Could not convert quotation to job.');
    } finally {
      setConvertingId(null);
    }
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    try {
      await quotationApi.remove(deleting.id);
      toast.success('Quotation deleted.');
      setDeleting(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete quotation.');
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  const counts = useMemo(() => {
    const c = { all: quotes.length };
    for (const s of QUOTE_STATUSES) c[s] = quotes.filter((q) => q.status === s).length;
    return c;
  }, [quotes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotes.filter((qt) => {
      if (statusFilter && qt.status !== statusFilter) return false;
      if (q) {
        const hay = `${qt.quote_number} ${qt.customer_name} ${qt.business_name} ${qt.phone} ${(qt.items || []).map((i) => i.service_name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [quotes, search, statusFilter]);

  const { page, setPage, totalPages, paged, pageSize } = usePagination(filtered, 12, [search, statusFilter]);

  return (
    <div>
      <PageHeader
        title="Quotations & Estimates"
        subtitle="Create professional quotations with discount and GST, print A4 copies and convert accepted quotes into jobs."
        actions={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setPrefillEnquiryId(null);
              setFormOpen(true);
            }}
          >
            Create Quotation
          </Button>
        }
      />

      <div className="mb-4">
        <FilterTabs
          tabs={[
            { key: '', label: 'All Quotes', count: counts.all },
            ...QUOTE_STATUSES.map((s) => ({ key: s, label: s, count: counts[s] || 0 })),
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
        />
      </div>

      <div className="card p-4 mb-5">
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search by quote number, customer name, phone or item..."
          hasFilters={Boolean(search || statusFilter)}
          onReset={() => {
            setSearch('');
            setStatusFilter('');
          }}
        />
      </div>

      {loading ? (
        <LoadingState label="Loading quotations..." />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={FileText}
            title={search || statusFilter ? 'No quotations match your filters' : 'No quotations yet'}
            description="Create your first quotation or generate one directly from a customer enquiry."
            actionLabel="Create Quotation"
            onAction={() => {
              setEditing(null);
              setPrefillEnquiryId(null);
              setFormOpen(true);
            }}
            actionIcon={Plus}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[950px]">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 font-semibold">Quote Details</th>
                  <th className="px-4 py-3.5 font-semibold">Customer</th>
                  <th className="px-4 py-3.5 font-semibold">Items</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Total Amount</th>
                  <th className="px-4 py-3.5 font-semibold">Status</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70 transition">
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/quotations/${q.id}`)}
                        className="font-bold text-brand-purple hover:underline"
                      >
                        {q.quote_number}
                      </button>
                      <p className="text-xs text-slate-500 mt-0.5">Date: {formatDate(q.quote_date)}</p>
                      {q.validity_date ? <p className="text-[11px] text-slate-400">Valid till: {formatDate(q.validity_date)}</p> : null}
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-slate-900">{q.customer_name}</p>
                      {q.business_name ? <p className="text-xs text-slate-600">{q.business_name}</p> : null}
                      <p className="text-xs text-slate-500 mt-0.5">{q.phone}</p>
                    </td>
                    <td className="px-4 py-4 max-w-[230px]">
                      <p className="text-xs text-slate-700 line-clamp-2">
                        {(q.items || []).map((i) => i.service_name).join(', ') || '—'}
                      </p>
                      <span className="text-[11px] text-slate-400">{q.items?.length || 0} item(s)</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <p className="font-extrabold text-slate-900">{formatCurrency(q.total)}</p>
                      {Number(q.tax_percent) > 0 ? <p className="text-[11px] text-slate-400">Incl. GST {q.tax_percent}%</p> : null}
                    </td>
                    <td className="px-4 py-4">
                      <StatusSelect value={q.status} options={QUOTE_STATUSES} onChange={(val) => handleStatusChange(q, val)} />
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/quotations/${q.id}`)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-purple-50 hover:text-brand-purple"
                          title="View Quotation"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint(q)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-purple-50 hover:text-brand-purple"
                          title="Print Quotation"
                        >
                          <Printer className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={convertingId === q.id}
                          onClick={() => handleConvertToJob(q)}
                          className="rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 flex items-center gap-1"
                          title="Convert to Job / Order"
                        >
                          <FolderKanban className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPrefillEnquiryId(null);
                            setEditing(q);
                            setFormOpen(true);
                          }}
                          className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                          title="Edit Quotation"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(q)}
                          className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                          title="Delete Quotation"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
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

      <QuotationFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        quotation={editing}
        enquiryId={prefillEnquiryId}
        onSaved={(saved, isEdit) => {
          load();
          if (!isEdit) navigate(`/quotations/${saved.id}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={deleteLoading}
        title="Delete Quotation?"
        message={`Are you sure you want to delete quotation "${deleting?.quote_number}"?`}
        confirmText="Delete Quotation"
      />

      {printQuote ? (
        <PrintPortal>
          <QuotationPrintView quotation={printQuote} settings={settings} />
        </PrintPortal>
      ) : null}
    </div>
  );
}
