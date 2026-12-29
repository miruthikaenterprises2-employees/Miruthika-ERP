import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Megaphone,
  Printer,
  Copy,
  Eye,
  Pencil,
  Trash2,
  CalendarClock,
  Layers,
  Sparkles,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { LoadingState } from '../components/ui/Spinner';
import { Select } from '../components/ui/Form';
import Pagination, { usePagination } from '../components/ui/Pagination';
import SearchFilterBar from '../components/common/SearchFilterBar';
import ServiceImage from '../components/common/ServiceImage';
import PrintPortal from '../components/common/PrintPortal';
import AdvertisementFormModal from '../components/advertisements/AdvertisementFormModal';
import AdvertisementPrintView from '../components/advertisements/AdvertisementPrintView';
import { advertisementApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { useSettings } from '../context/SettingsContext';
import { formatDate, getAdValidityInfo } from '../utils/format';
import { buildAdSummaryText, copyText } from '../utils/share';
import { triggerPrint } from '../utils/printHelper';

export default function Advertisements() {
  const toast = useToast();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [searchParams, setSearchParams] = useSearchParams();

  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [validityFilter, setValidityFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingAd, setEditingAd] = useState(null);
  const [prefillServiceId, setPrefillServiceId] = useState(null);
  const [deletingAd, setDeletingAd] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [printAd, setPrintAd] = useState(null);

  // Handle query params (?add=1, ?service=12)
  useEffect(() => {
    if (searchParams.get('add') === '1') {
      const svc = searchParams.get('service');
      setEditingAd(null);
      setPrefillServiceId(svc ? Number(svc) : null);
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      next.delete('service');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const load = useCallback(async () => {
    try {
      const list = await advertisementApi.list();
      setAds(list);
    } catch (err) {
      toast.error(err.message || 'Could not load advertisements.');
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

  const handlePrint = (ad) => {
    setPrintAd(ad);
    setTimeout(() => {
      triggerPrint();
    }, 150);
  };

  const handleCopy = async (ad) => {
    const ok = await copyText(buildAdSummaryText(ad, settings));
    if (ok) toast.success('Offer summary copied! You can paste it directly in WhatsApp.');
    else toast.error('Could not copy summary to clipboard.');
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await advertisementApi.remove(deletingAd.id);
      toast.success('Advertisement deleted.');
      setDeletingAd(null);
      load();
    } catch (err) {
      toast.error(err.message || 'Could not delete advertisement.');
      setDeletingAd(null);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ads.filter((ad) => {
      if (q) {
        const inTitle = ad.title.toLowerCase().includes(q);
        const inOffer = (ad.offer_details || '').toLowerCase().includes(q);
        const inDiscount = (ad.discount_info || '').toLowerCase().includes(q);
        const inServices = (ad.services || []).some((s) => s.name.toLowerCase().includes(q));
        if (!inTitle && !inOffer && !inDiscount && !inServices) return false;
      }
      if (validityFilter) {
        const state = getAdValidityInfo(ad.validity_date).state;
        if (validityFilter === 'valid' && state !== 'valid') return false;
        if (validityFilter === 'expiring' && state !== 'soon') return false;
        if (validityFilter === 'expired' && state !== 'expired') return false;
      }
      return true;
    });
  }, [ads, search, validityFilter]);

  const { page, setPage, totalPages, paged, pageSize } = usePagination(filtered, 9, [search, validityFilter]);
  const hasFilters = Boolean(search || validityFilter);

  return (
    <div>
      <PageHeader
        title="Advertisement Management"
        subtitle="Create multi-service promotional packages, generate WhatsApp summaries and print offer sheets."
        actions={
          <Button
            variant="primary"
            size="lg"
            icon={Plus}
            onClick={() => {
              setEditingAd(null);
              setPrefillServiceId(null);
              setFormOpen(true);
            }}
          >
            Create Advertisement
          </Button>
        }
      />

      <div className="card p-4 mb-5">
        <SearchFilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Search by title, offer, discount or service name..."
          hasFilters={hasFilters}
          onReset={() => {
            setSearch('');
            setValidityFilter('');
          }}
        >
          <Select
            value={validityFilter}
            onChange={(e) => setValidityFilter(e.target.value)}
            className="w-full sm:w-44"
            aria-label="Filter by validity"
          >
            <option value="">All Validity Status</option>
            <option value="valid">Valid Offers</option>
            <option value="expiring">Expiring Soon</option>
            <option value="expired">Expired Offers</option>
          </Select>
        </SearchFilterBar>
      </div>

      {loading ? (
        <LoadingState label="Loading advertisements..." />
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Megaphone}
            title={hasFilters ? 'No advertisements match your search' : 'No advertisements yet'}
            description={
              hasFilters
                ? 'Try clearing your search or filter.'
                : 'Combine multiple services into an attractive offer and share the summary on WhatsApp.'
            }
            actionLabel={hasFilters ? 'Clear Filters' : 'Create Advertisement'}
            onAction={
              hasFilters
                ? () => {
                    setSearch('');
                    setValidityFilter('');
                  }
                : () => {
                    setEditingAd(null);
                    setPrefillServiceId(null);
                    setFormOpen(true);
                  }
            }
            actionIcon={hasFilters ? undefined : Plus}
          />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {paged.map((ad) => {
              const validity = getAdValidityInfo(ad.validity_date);
              const services = ad.services || [];
              const shownImages = services.slice(0, 4);
              return (
                <div
                  key={ad.id}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden hover:shadow-md hover:border-brand-purple/30 transition flex flex-col"
                >
                  <div className="bg-gradient-to-br from-brand-purple via-purple-800 to-brand-navy p-4 text-white relative">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${validity.className}`}>
                        {validity.label}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-200">
                        <Layers className="h-3 w-3" /> {services.length} service{services.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <h3
                      onClick={() => navigate(`/advertisements/${ad.id}`)}
                      className="mt-3 text-base font-extrabold leading-snug line-clamp-2 cursor-pointer hover:text-purple-100 transition"
                      title={ad.title}
                    >
                      {ad.title}
                    </h3>
                    {ad.discount_info ? (
                      <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-amber-400 text-slate-900 px-2.5 py-0.5 text-[11px] font-extrabold">
                        <Sparkles className="h-3 w-3" /> {ad.discount_info}
                      </span>
                    ) : null}
                  </div>

                  <div className="p-4 flex-1 flex flex-col">
                    {shownImages.length > 0 ? (
                      <div className="flex items-center gap-2 mb-3">
                        {shownImages.map((s) => (
                          <ServiceImage
                            key={s.id}
                            src={s.image_url}
                            alt={s.name}
                            className="h-11 w-11 ring-2 ring-white shadow-sm"
                            rounded="rounded-lg"
                          />
                        ))}
                        {services.length > 4 ? (
                          <span className="h-11 w-11 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center">
                            +{services.length - 4}
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    {ad.offer_details ? (
                      <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">{ad.offer_details}</p>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No offer description added.</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {services.slice(0, 3).map((s) => (
                        <span key={s.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 truncate max-w-full">
                          {s.name}
                        </span>
                      ))}
                      {services.length > 3 ? (
                        <span className="text-[10px] text-brand-purple font-semibold px-1">+{services.length - 3} more</span>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                      <CalendarClock className="h-3.5 w-3.5 text-slate-400" />
                      {ad.validity_date ? `Valid till ${formatDate(ad.validity_date)}` : 'No expiry date'}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2">
                      <Button variant="outline" size="sm" icon={Eye} onClick={() => navigate(`/advertisements/${ad.id}`)}>
                        Details
                      </Button>
                      <Button variant="outline" size="sm" icon={Printer} onClick={() => handlePrint(ad)}>
                        Print
                      </Button>
                      <Button variant="outline" size="sm" icon={Copy} onClick={() => handleCopy(ad)} className="text-brand-purple border-purple-200">
                        Copy
                      </Button>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Pencil}
                        onClick={() => {
                          setPrefillServiceId(null);
                          setEditingAd(ad);
                          setFormOpen(true);
                        }}
                        className="text-slate-600"
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        onClick={() => setDeletingAd(ad)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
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

      <AdvertisementFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        ad={editingAd}
        prefillServiceId={prefillServiceId}
        onSaved={(saved) => {
          load();
          if (!editingAd) navigate(`/advertisements/${saved.id}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingAd)}
        onClose={() => setDeletingAd(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Advertisement?"
        message={`Are you sure you want to delete "${deletingAd?.title}"? The services inside it will not be deleted.`}
        confirmText="Delete Advertisement"
      />

      {printAd ? (
        <PrintPortal>
          <AdvertisementPrintView ad={printAd} settings={settings} />
        </PrintPortal>
      ) : null}
    </div>
  );
}
