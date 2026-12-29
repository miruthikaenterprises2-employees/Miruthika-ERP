import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, Copy, Pencil, Trash2, FolderKanban, CheckCircle2 } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { LoadingState } from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import StatusSelect from '../components/common/StatusSelect';
import PrintPortal from '../components/common/PrintPortal';
import QuotationFormModal from '../components/quotations/QuotationFormModal';
import QuotationPrintView from '../components/quotations/QuotationPrintView';
import { quotationApi, jobApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { formatDateTime } from '../utils/format';
import { QUOTE_STATUSES } from '../utils/constants';
import { buildQuoteSummaryText, copyText } from '../utils/share';
import { triggerPrint } from '../utils/printHelper';
import { notifyDataChanged } from '../components/common/QuickAddContext';

export default function QuotationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { settings } = useSettings();

  const [quote, setQuote] = useState(null);
  const [linkedJob, setLinkedJob] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [converting, setConverting] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = await quotationApi.get(id);
      setQuote(q);
      setNotFound(false);
      const jobs = await jobApi.list().catch(() => []);
      setLinkedJob(jobs.find((j) => Number(j.quotation_id) === Number(q.id)) || null);
    } catch (err) {
      setNotFound(true);
      toast.error(err.message || 'Could not load quotation.');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  useEffect(() => {
    if (quote && searchParams.get('print') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('print');
      setSearchParams(next, { replace: true });
      setTimeout(() => triggerPrint(), 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, searchParams]);

  const handleCopy = async () => {
    const ok = await copyText(buildQuoteSummaryText(quote, settings));
    if (ok) {
      toast.success('Quotation summary copied to clipboard!');
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      toast.error('Could not copy to clipboard.');
    }
  };

  const handleStatusChange = async (status) => {
    try {
      const updated = await quotationApi.updateStatus(quote.id, status);
      setQuote(updated);
      toast.success(`Status updated to ${status}.`);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not update status.');
    }
  };

  const handleConvert = async () => {
    setConverting(true);
    try {
      const res = await quotationApi.convertToJob(quote.id);
      notifyDataChanged('jobs');
      notifyDataChanged('quotations');
      if (res.already_exists) {
        toast.info(`Job ${res.job.job_number} already exists for this quotation.`);
      } else {
        toast.success(`Job ${res.job.job_number} created from ${quote.quote_number}!`);
      }
      navigate(`/jobs?search=${encodeURIComponent(res.job.job_number)}`);
    } catch (err) {
      toast.error(err.message || 'Could not convert quotation to job.');
      setConverting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await quotationApi.remove(quote.id);
      toast.success('Quotation deleted.');
      navigate('/quotations');
    } catch (err) {
      toast.error(err.message || 'Could not delete quotation.');
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (loading) return <LoadingState label="Loading quotation..." />;
  if (notFound || !quote) {
    return (
      <EmptyState
        title="Quotation not found"
        actionLabel="Back to Quotations"
        onAction={() => navigate('/quotations')}
      />
    );
  }

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title={`Quotation ${quote.quote_number}`}
          breadcrumb="Sales & Customers / Quotations"
          subtitle={`Created ${formatDateTime(quote.created_at)}${quote.enquiry_id ? ` • Linked to Enquiry #${quote.enquiry_id}` : ''}`}
          actions={
            <>
              <Button variant="outline" icon={ArrowLeft} onClick={() => navigate('/quotations')}>
                Back
              </Button>
              <Button variant="outline" icon={Pencil} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
              <Button variant="outline" icon={copied ? CheckCircle2 : Copy} onClick={handleCopy}>
                {copied ? 'Copied!' : 'Copy Summary'}
              </Button>
              <Button variant="secondary" icon={Printer} onClick={() => triggerPrint()}>
                Print / PDF
              </Button>
              {linkedJob ? (
                <Button variant="primary" icon={FolderKanban} onClick={() => navigate(`/jobs?search=${encodeURIComponent(linkedJob.job_number)}`)}>
                  View Job {linkedJob.job_number}
                </Button>
              ) : (
                <Button variant="primary" icon={FolderKanban} onClick={handleConvert} loading={converting}>
                  Convert to Job
                </Button>
              )}
            </>
          }
        />

        <div className="card p-4 mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Quotation Status:</span>
            <StatusSelect value={quote.status} options={QUOTE_STATUSES} onChange={handleStatusChange} />
            {linkedJob ? (
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1">
                Linked to Job {linkedJob.job_number}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg px-3 py-1.5 transition"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Quotation
          </button>
        </div>

        <div className="bg-slate-100 rounded-2xl p-3 sm:p-6 border border-slate-200 overflow-x-auto">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-8 max-w-4xl mx-auto min-w-[600px]">
            <QuotationPrintView quotation={quote} settings={settings} />
          </div>
        </div>
      </div>

      <PrintPortal>
        <QuotationPrintView quotation={quote} settings={settings} />
      </PrintPortal>

      <QuotationFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        quotation={quote}
        onSaved={(saved) => setQuote(saved)}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Quotation?"
        message={`Are you sure you want to delete "${quote.quote_number}"?`}
        confirmText="Delete Quotation"
      />
    </div>
  );
}
