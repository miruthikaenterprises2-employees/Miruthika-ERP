import React, { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Field, Input, Select, Textarea, ErrorBanner } from '../ui/Form';
import ImageUploader from '../common/ImageUploader';
import { categoryApi, serviceApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { compressImageFile } from '../../utils/imageCompress';
import { PRICING_TYPES } from '../../utils/constants';

const EMPTY_FORM = {
  name: '',
  category_id: '',
  pricing_type: 'fixed',
  price: '',
  moq: '1',
  description: '',
  features: '',
  notes: '',
  status: 'active',
};

export default function ServiceFormModal({ open, onClose, service, categories: categoriesProp, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [categories, setCategories] = useState(categoriesProp || []);
  const [imageFile, setImageFile] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isEdit = Boolean(service?.id);

  useEffect(() => {
    if (!open) return;
    setForm(
      service
        ? {
            name: service.name || '',
            category_id: service.category_id ? String(service.category_id) : '',
            pricing_type: service.pricing_type || 'fixed',
            price: service.pricing_type === 'custom_quote' && Number(service.price) === 0 ? '' : String(service.price ?? ''),
            moq: String(service.moq ?? 1),
            description: service.description || '',
            features: service.features || '',
            notes: service.notes || '',
            status: service.status || 'active',
          }
        : EMPTY_FORM
    );
    setImageFile(null);
    setRemoveImage(false);
    setError('');
    setSaving(false);

    let cancelled = false;
    (async () => {
      try {
        const list = await categoryApi.list();
        if (!cancelled) setCategories(list);
      } catch (_) {
        if (!cancelled && categoriesProp) setCategories(categoriesProp);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, service, categoriesProp]);

  // Auto-select first category for new services once categories load
  useEffect(() => {
    if (open && !service && categories.length > 0 && !form.category_id) {
      setForm((prev) => ({ ...prev, category_id: String(categories[0].id) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, service, categories]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) return setError('Please enter the Service Name.');
    if (!form.category_id) return setError('Please select a Category.');
    if (form.pricing_type !== 'custom_quote' && form.price === '') {
      return setError('Please enter the Price (or choose Custom Quote).');
    }
    if (form.price !== '' && (isNaN(Number(form.price)) || Number(form.price) < 0)) {
      return setError('Price must be a valid non-negative number.');
    }
    if (!form.moq || Number(form.moq) < 1) return setError('Minimum Order Quantity must be at least 1.');

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('category_id', form.category_id);
      fd.append('pricing_type', form.pricing_type);
      fd.append('price', form.price === '' ? '0' : form.price);
      fd.append('moq', form.moq);
      fd.append('description', form.description);
      fd.append('features', form.features);
      fd.append('notes', form.notes);
      fd.append('status', form.status);
      fd.append('remove_image', removeImage ? 'true' : 'false');

      if (imageFile) {
        const compressed = await compressImageFile(imageFile);
        fd.append('image', compressed);
      }

      const saved = isEdit
        ? await serviceApi.updateForm(service.id, fd)
        : await serviceApi.createForm(fd);

      toast.success(isEdit ? 'Service updated successfully!' : 'Service added successfully!');
      onSaved?.(saved, isEdit);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not save the service.');
      toast.error(err.message || 'Could not save the service.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose?.()}
      title={isEdit ? 'Edit Service' : 'Add New Service'}
      subtitle="Fill in the service details, pricing and features below"
      size="xl"
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="service-form" loading={saving}>
            {isEdit ? 'Save Changes' : 'Add Service'}
          </Button>
        </>
      }
    >
      <form id="service-form" onSubmit={handleSubmit} className="space-y-5">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Service Name" required className="sm:col-span-2">
            <Input
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Instagram Reels Creation (Shoot + Edit)"
              maxLength={200}
              autoFocus
            />
          </Field>

          <Field label="Category" required>
            <Select value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
              <option value="">— Select Category —</option>
              {categories.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Status">
            <Select value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <Field label="Pricing Type" required>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-1">
              {PRICING_TYPES.map((pt) => {
                const active = form.pricing_type === pt.value;
                return (
                  <label
                    key={pt.value}
                    className={`flex items-center justify-center rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer transition ${
                      active
                        ? 'bg-brand-purple text-white border-brand-purple shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-brand-purple/50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="pricing_type"
                      value={pt.value}
                      checked={active}
                      onChange={() => set('pricing_type', pt.value)}
                      className="sr-only"
                    />
                    {pt.label}
                  </label>
                );
              })}
            </div>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              label={form.pricing_type === 'custom_quote' ? 'Reference Price (₹)' : 'Price (₹)'}
              required={form.pricing_type !== 'custom_quote'}
              hint={form.pricing_type === 'custom_quote' ? 'Optional — Custom Quote services can have ₹0 price.' : 'Enter price in Indian Rupees (₹).'}
            >
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) => set('price', e.target.value)}
                placeholder={form.pricing_type === 'custom_quote' ? 'Optional' : 'e.g. 2500'}
              />
            </Field>

            <Field label="Minimum Order Quantity" required hint="Minimum quantity per order (e.g. 1 service, 4 reels, 20 products).">
              <Input
                type="number"
                min="1"
                step="1"
                value={form.moq}
                onChange={(e) => set('moq', e.target.value)}
              />
            </Field>
          </div>
        </div>

        <Field label="Service Image" hint="Stored safely inside your local database — included in backups.">
          <ImageUploader
            existingUrl={service?.image_url}
            file={imageFile}
            removed={removeImage}
            onSelect={(f) => {
              setImageFile(f);
              setRemoveImage(false);
            }}
            onRemove={() => {
              setImageFile(null);
              setRemoveImage(true);
            }}
          />
        </Field>

        <Field label="Service Description">
          <Textarea
            rows={3}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Describe what is included in this service and who it is best for..."
          />
        </Field>

        <Field label="Service Features" hint="Enter one feature per line — each line becomes a bullet point.">
          <Textarea
            rows={4}
            value={form.features}
            onChange={(e) => set('features', e.target.value)}
            placeholder={'High-quality output\nOn-time delivery\n2 free revisions\nDedicated support'}
          />
        </Field>

        <Field label="Additional Notes">
          <Textarea
            rows={2}
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="Any terms, delivery timeline, or extra conditions for this service..."
          />
        </Field>
      </form>
    </Modal>
  );
}
