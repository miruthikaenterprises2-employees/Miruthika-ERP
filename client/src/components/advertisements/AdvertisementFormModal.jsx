import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Sparkles } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Field, Input, Textarea, ErrorBanner } from '../ui/Form';
import ServiceMultiSelect from '../common/ServiceMultiSelect';
import { advertisementApi, serviceApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { todayISO, shiftDateISO } from '../../utils/format';
import { buildAdSummaryText, copyText } from '../../utils/share';
import { notifyDataChanged } from '../common/QuickAddContext';

export default function AdvertisementFormModal({ open, onClose, ad, prefillServiceId, onSaved }) {
  const toast = useToast();
  const { settings } = useSettings();
  const [form, setForm] = useState({});
  const [serviceIds, setServiceIds] = useState([]);
  const [services, setServices] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isEdit = Boolean(ad?.id);

  useEffect(() => {
    if (!open) return;
    if (ad) {
      setForm({
        title: ad.title || '',
        offer_details: ad.offer_details || '',
        discount_info: ad.discount_info || '',
        validity_date: ad.validity_date || '',
        terms_conditions: ad.terms_conditions || '',
      });
      setServiceIds((ad.services || []).map((s) => Number(s.id)));
    } else {
      setForm({
        title: '',
        offer_details: '',
        discount_info: '',
        validity_date: shiftDateISO(todayISO(), 30),
        terms_conditions: settings.default_terms || '',
      });
      setServiceIds(prefillServiceId ? [Number(prefillServiceId)] : []);
    }
    setError('');
    setSaving(false);

    let cancelled = false;
    serviceApi
      .list()
      .then((list) => {
        if (!cancelled) setServices(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, ad, prefillServiceId, settings.default_terms]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const previewAd = useMemo(
    () => ({
      title: form.title || 'Your Advertisement Title',
      offer_details: form.offer_details || '',
      discount_info: form.discount_info || '',
      validity_date: form.validity_date || '',
      terms_conditions: form.terms_conditions || '',
      services: services.filter((s) => serviceIds.map(Number).includes(Number(s.id))),
    }),
    [form, serviceIds, services]
  );

  const handleCopySummary = async () => {
    if (serviceIds.length === 0) {
      toast.error('Select at least one service to generate the summary.');
      return;
    }
    const ok = await copyText(buildAdSummaryText(previewAd, settings));
    if (ok) toast.success('Offer summary copied to clipboard! Ready to paste in WhatsApp.');
    else toast.error('Could not copy automatically. Please select and copy the text.');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.title?.trim()) return setError('Please enter an Advertisement Title.');
    if (serviceIds.length === 0) return setError('Please select at least one service for this advertisement.');

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        serviceIds: serviceIds.map(Number),
        offer_details: form.offer_details || '',
        discount_info: form.discount_info || '',
        validity_date: form.validity_date || '',
        terms_conditions: form.terms_conditions || '',
      };
      const saved = isEdit
        ? await advertisementApi.update(ad.id, payload)
        : await advertisementApi.create(payload);
      toast.success(isEdit ? 'Advertisement updated successfully!' : 'Advertisement created successfully!');
      notifyDataChanged('advertisements');
      onSaved?.(saved, isEdit);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not save advertisement.');
      toast.error(err.message || 'Could not save advertisement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose?.()}
      title={isEdit ? 'Edit Advertisement' : 'Create Advertisement'}
      subtitle="Combine multiple services into one attractive offer with auto-generated summary"
      size="2xl"
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button variant="outline" onClick={handleCopySummary} icon={Copy}>
            Copy Summary
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="ad-form" loading={saving}>
            {isEdit ? 'Save Changes' : 'Create Advertisement'}
          </Button>
        </>
      }
    >
      <form id="ad-form" onSubmit={handleSubmit} className="space-y-5">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left column: details */}
          <div className="space-y-4">
            <Field label="Advertisement Title" required>
              <Input
                value={form.title || ''}
                onChange={(e) => set('title', e.target.value)}
                placeholder="e.g. Grand Wedding Season Combo Offer"
                maxLength={250}
                autoFocus
              />
            </Field>

            <Field label="Offer Details">
              <Textarea
                rows={4}
                value={form.offer_details || ''}
                onChange={(e) => set('offer_details', e.target.value)}
                placeholder="Describe the offer package, what makes it special, bonus items included..."
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Discount / Special Offer" hint="e.g. Flat 15% OFF or Free Bonus Reel">
                <Input
                  value={form.discount_info || ''}
                  onChange={(e) => set('discount_info', e.target.value)}
                  placeholder="e.g. 20% OFF on Combo"
                />
              </Field>
              <Field label="Validity Date" hint="Offer expiry date (optional)">
                <Input
                  type="date"
                  value={form.validity_date || ''}
                  onChange={(e) => set('validity_date', e.target.value)}
                />
              </Field>
            </div>

            <Field label="Terms & Conditions">
              <Textarea
                rows={5}
                value={form.terms_conditions || ''}
                onChange={(e) => set('terms_conditions', e.target.value)}
                placeholder="Payment terms, validity conditions, cancellation policy..."
              />
            </Field>
          </div>

          {/* Right column: services + live summary */}
          <div className="space-y-4">
            <Field label="Select Services for this Advertisement" required>
              <ServiceMultiSelect services={services} value={serviceIds} onChange={setServiceIds} />
            </Field>

            <div className="rounded-xl border border-purple-200 bg-brand-purpleLight/30 overflow-hidden">
              <div className="flex items-center justify-between px-3.5 py-2.5 bg-brand-purpleLight/60 border-b border-purple-200">
                <span className="text-xs font-bold text-brand-purple flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Auto-Generated Summary Preview
                </span>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="text-[11px] font-semibold text-brand-purple hover:underline flex items-center gap-1"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
              <pre className="max-h-56 overflow-y-auto p-3.5 text-[11.5px] leading-relaxed text-slate-700 font-sans whitespace-pre-wrap">
                {buildAdSummaryText(previewAd, settings)}
              </pre>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
