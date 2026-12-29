import React, { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { Field, Input, Select, Textarea, ErrorBanner } from '../ui/Form';
import { enquiryApi, serviceApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { ENQUIRY_STATUSES } from '../../utils/constants';
import { todayISO } from '../../utils/format';

export default function EnquiryFormModal({ open, onClose, enquiry, prefill, services: servicesProp, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({});
  const [services, setServices] = useState(servicesProp || []);
  const [sameWhatsapp, setSameWhatsapp] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isEdit = Boolean(enquiry?.id);

  useEffect(() => {
    if (!open) return;
    if (enquiry) {
      setForm({
        customer_name: enquiry.customer_name || '',
        business_name: enquiry.business_name || '',
        phone: enquiry.phone || '',
        whatsapp: enquiry.whatsapp || '',
        service_id: enquiry.service_id ? String(enquiry.service_id) : '',
        interested_service_name: enquiry.service_id ? '' : enquiry.interested_service_name || '',
        location: enquiry.location || '',
        budget: enquiry.budget === null || enquiry.budget === undefined ? '' : String(enquiry.budget),
        requirements: enquiry.requirements || '',
        enquiry_date: enquiry.enquiry_date || todayISO(),
        status: enquiry.status || 'New',
        next_follow_up_date: enquiry.next_follow_up_date || '',
        initial_note: '',
      });
      setSameWhatsapp(!enquiry.whatsapp || enquiry.whatsapp === enquiry.phone);
    } else {
      const p = prefill || {};
      setForm({
        customer_name: p.customer_name || p.name || '',
        business_name: p.business_name || '',
        phone: p.phone || '',
        whatsapp: p.whatsapp || p.phone || '',
        service_id: p.service_id ? String(p.service_id) : '',
        interested_service_name: p.interested_service_name || '',
        location: p.location || '',
        budget: p.budget !== undefined && p.budget !== null ? String(p.budget) : '',
        requirements: p.requirements || '',
        enquiry_date: todayISO(),
        status: 'New',
        next_follow_up_date: '',
        initial_note: '',
      });
      setSameWhatsapp(true);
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
  }, [open, enquiry, prefill]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handlePhoneChange = (value) => {
    setForm((prev) => ({ ...prev, phone: value, ...(sameWhatsapp ? { whatsapp: value } : {}) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.customer_name?.trim()) return setError('Customer Name is required.');
    const digits = String(form.phone || '').replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return setError('Please enter a valid Phone Number (8–15 digits).');
    if (form.budget !== '' && form.budget !== null && (isNaN(Number(form.budget)) || Number(form.budget) < 0)) {
      return setError('Budget must be a valid non-negative number or left empty.');
    }

    const selectedService = services.find((s) => String(s.id) === String(form.service_id));

    const payload = {
      customer_name: form.customer_name.trim(),
      business_name: form.business_name || '',
      phone: form.phone.trim(),
      whatsapp: sameWhatsapp ? form.phone.trim() : form.whatsapp || '',
      service_id: form.service_id ? Number(form.service_id) : null,
      interested_service_name: form.service_id
        ? selectedService?.name || ''
        : form.interested_service_name || '',
      location: form.location || '',
      budget: form.budget === '' || form.budget === null ? null : Number(form.budget),
      requirements: form.requirements || '',
      enquiry_date: form.enquiry_date || todayISO(),
      status: form.status || 'New',
      next_follow_up_date: form.next_follow_up_date || '',
      initial_note: form.initial_note || '',
    };

    setSaving(true);
    try {
      const saved = isEdit
        ? await enquiryApi.update(enquiry.id, payload)
        : await enquiryApi.create(payload);
      toast.success(isEdit ? 'Enquiry updated successfully!' : 'Customer enquiry added successfully!');
      onSaved?.(saved, isEdit);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not save the enquiry.');
      toast.error(err.message || 'Could not save the enquiry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose?.()}
      title={isEdit ? 'Edit Customer Enquiry' : 'Add Customer Enquiry'}
      subtitle="Record customer details, interested service and follow-up plan"
      size="xl"
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="enquiry-form" loading={saving}>
            {isEdit ? 'Save Changes' : 'Save Enquiry'}
          </Button>
        </>
      }
    >
      <form id="enquiry-form" onSubmit={handleSubmit} className="space-y-4">
        <ErrorBanner message={error} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Customer Name" required>
            <Input
              value={form.customer_name || ''}
              onChange={(e) => set('customer_name', e.target.value)}
              placeholder="e.g. Ramesh Kumar"
              autoFocus
            />
          </Field>
          <Field label="Business Name">
            <Input
              value={form.business_name || ''}
              onChange={(e) => set('business_name', e.target.value)}
              placeholder="e.g. Sri Sakthi Textiles"
            />
          </Field>

          <Field label="Phone Number" required>
            <Input
              type="tel"
              value={form.phone || ''}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="e.g. 98407 51620"
            />
          </Field>

          <Field label="WhatsApp Number">
            <div className="space-y-1.5">
              <Input
                type="tel"
                value={sameWhatsapp ? form.phone || '' : form.whatsapp || ''}
                disabled={sameWhatsapp}
                onChange={(e) => set('whatsapp', e.target.value)}
                placeholder="WhatsApp number"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameWhatsapp}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSameWhatsapp(checked);
                    if (checked) set('whatsapp', form.phone || '');
                  }}
                  className="rounded border-slate-300 text-brand-purple focus:ring-brand-purple"
                />
                Same as Phone Number
              </label>
            </div>
          </Field>

          <Field label="Interested Service" className="sm:col-span-2">
            <Select value={form.service_id || ''} onChange={(e) => set('service_id', e.target.value)}>
              <option value="">— Custom / Not Selected (type below) —</option>
              {services.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} ({s.category_name})
                </option>
              ))}
            </Select>
            {!form.service_id ? (
              <Input
                className="mt-2"
                value={form.interested_service_name || ''}
                onChange={(e) => set('interested_service_name', e.target.value)}
                placeholder="Type interested service manually (e.g. Wedding Shoot Package)"
              />
            ) : null}
          </Field>

          <Field label="Customer Location">
            <Input
              value={form.location || ''}
              onChange={(e) => set('location', e.target.value)}
              placeholder="City / Area (e.g. Coimbatore)"
            />
          </Field>

          <Field label="Budget (₹)">
            <Input
              type="number"
              min="0"
              step="100"
              value={form.budget ?? ''}
              onChange={(e) => set('budget', e.target.value)}
              placeholder="Approximate budget in ₹"
            />
          </Field>

          <Field label="Enquiry Date" required>
            <Input type="date" value={form.enquiry_date || ''} onChange={(e) => set('enquiry_date', e.target.value)} />
          </Field>

          <Field label="Status" required>
            <Select value={form.status || 'New'} onChange={(e) => set('status', e.target.value)}>
              {ENQUIRY_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Next Follow-up Date"
            hint="Optional — reminders appear on your Dashboard when due."
            className="sm:col-span-2"
          >
            <Input
              type="date"
              value={form.next_follow_up_date || ''}
              onChange={(e) => set('next_follow_up_date', e.target.value)}
            />
          </Field>
        </div>

        <Field label="Requirements">
          <Textarea
            rows={3}
            value={form.requirements || ''}
            onChange={(e) => set('requirements', e.target.value)}
            placeholder="What does the customer need? Mention quantities, dates, references or special requests..."
          />
        </Field>

        {!isEdit ? (
          <Field label="Initial Follow-up Note (optional)">
            <Input
              value={form.initial_note || ''}
              onChange={(e) => set('initial_note', e.target.value)}
              placeholder="e.g. Received call on WhatsApp, shared service catalogue."
            />
          </Field>
        ) : null}
      </form>
    </Modal>
  );
}
