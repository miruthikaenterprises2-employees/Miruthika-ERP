import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer, Copy, Pencil, Trash2, CheckCircle2, MessageSquareText } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { LoadingState } from '../components/ui/Spinner';
import EmptyState from '../components/ui/EmptyState';
import PrintPortal from '../components/common/PrintPortal';
import AdvertisementFormModal from '../components/advertisements/AdvertisementFormModal';
import AdvertisementPrintView from '../components/advertisements/AdvertisementPrintView';
import { advertisementApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { formatDate, formatDateTime, getAdValidityInfo } from '../utils/format';
import { buildAdSummaryText, copyText } from '../utils/share';
import { triggerPrint } from '../utils/printHelper';
import { notifyDataChanged } from '../components/common/QuickAddContext';

export default function AdvertisementDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { settings } = useSettings();

  const [ad, setAd] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await advertisementApi.get(id);
      setAd(data);
      setNotFound(false);
    } catch (err) {
      setNotFound(true);
      toast.error(err.message || 'Could not load advertisement.');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  // Auto-print if opened via ?print=1
  useEffect(() => {
    if (ad && searchParams.get('print') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('print');
      setSearchParams(next, { replace: true });
      setTimeout(() => triggerPrint(), 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ad, searchParams]);

  const handleCopy = async () => {
    if (!ad) return;
    const ok = await copyText(buildAdSummaryText(ad, settings));
    if (ok) {
      toast.success('Summary copied to clipboard! Paste directly into WhatsApp.');
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      toast.error('Could not copy automatically. You can copy from the summary box below.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await advertisementApi.remove(ad.id);
      toast.success('Advertisement deleted.');
      notifyDataChanged('advertisements');
      navigate('/advertisements');
    } catch (err) {
      toast.error(err.message || 'Could not delete advertisement.');
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (loading) return <LoadingState label="Loading advertisement details..." />;
  if (notFound || !ad) {
    return (
      <EmptyState
        title="Advertisement not found"
        description="This advertisement may have been deleted."
        actionLabel="Back to Advertisements"
        onAction={() => navigate('/advertisements')}
      />
    );
  }

  const summaryText = buildAdSummaryText(ad, settings);
  const validity = getAdValidityInfo(ad.validity_date);

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title="Advertisement Details"
          breadcrumb="Advertising / Advertisements"
          subtitle={`Created ${formatDateTime(ad.created_at)} • Last updated ${formatDateTime(ad.updated_at)}`}
          actions={
            <>
              <Button variant="outline" icon={ArrowLeft} onClick={() => navigate('/advertisements')}>
                Back
              </Button>
              <Button variant="outline" icon={Pencil} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
              <Button variant="secondary" icon={copied ? CheckCircle2 : Copy} onClick={handleCopy}>
                {copied ? 'Copied!' : 'Copy Summary'}
              </Button>
              <Button variant="primary" icon={Printer} onClick={() => triggerPrint()}>
                Print Advertisement
              </Button>
            </>
          }
        />

        <div className="mb-5 flex flex-wrap items-center gap-2">
          <Badge className={validity.className}>{validity.label}</Badge>
          {ad.validity_date ? <Badge className="bg-slate-100 text-slate-700 border-slate-200">Valid till {formatDate(ad.validity_date)}</Badge> : null}
          <Badge className="bg-purple-50 text-brand-purple border-purple-200">{ad.service_count || ad.services?.length || 0} Services Included</Badge>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg px-3 py-1.5 transition"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Advertisement
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Printable sheet preview on screen */}
          <div className="xl:col-span-2 bg-slate-100 rounded-2xl p-3 sm:p-6 border border-slate-200 overflow-x-auto">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 sm:p-7 min-w-[540px]">
              <AdvertisementPrintView ad={ad} settings={settings} />
            </div>
          </div>

          {/* WhatsApp summary sidebar */}
          <div className="card overflow-hidden sticky top-24">
            <div className="px-4 py-3.5 bg-brand-navy text-white flex items-center justify-between">
              <span className="text-sm font-bold flex items-center gap-2">
                <MessageSquareText className="h-4 w-4 text-brand-accent" /> WhatsApp Offer Summary
              </span>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-500 leading-relaxed">
                This ready-to-send summary includes all selected services, prices, MOQ, offer, validity and your company phone number ({settings.contact_number || '99407 51620'}).
              </p>
              <textarea
                readOnly
                value={summaryText}
                onFocus={(e) => e.target.select()}
                className="w-full h-80 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-brand-purple/20"
              />
              <Button variant="primary" className="w-full" icon={Copy} onClick={handleCopy}>
                Copy Summary for WhatsApp
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Always mounted for Ctrl+P */}
      <PrintPortal>
        <AdvertisementPrintView ad={ad} settings={settings} />
      </PrintPortal>

      <AdvertisementFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        ad={ad}
        onSaved={(saved) => {
          setAd(saved);
          load();
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Advertisement?"
        message={`Are you sure you want to delete "${ad.title}"? Your services will remain in the catalogue.`}
        confirmText="Delete Advertisement"
      />
    </div>
  );
}
