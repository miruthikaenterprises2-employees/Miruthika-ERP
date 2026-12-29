import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, Link2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import { Field, Input, Select, Textarea, ErrorBanner } from '../ui/Form';
import { quotationApi, serviceApi, customerApi, enquiryApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { useSettings } from '../../context/SettingsContext';
import { todayISO, shiftDateISO, formatCurrency, formatNumber } from '../../utils/format';
import { QUOTE_STATUSES } from '../../utils/constants';
import { notifyDataChanged } from '../common/QuickAddContext';

let rowSeq = 1;
function blankItem() {
  return { _key: `row-${Date.now()}-${rowSeq++}`, service_id: '', service_name: '', description: '', quantity: '1', unit_price: '' };
}

export default function QuotationFormModal({ open, onClose, quotation, enquiryId, onSaved }) {
  const toast = useToast();
  const { settings } = useSettings();
  const [form, setForm] = useState({});
  const [items, setItems] = useState([blankItem()]);
  const [services, setServices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [saving, setSaving] = useState(false);
  const [loadingInit, setLoadingInit] = useState(false);
  const [error, setError] = useState('');
  const quickAddRef = useRef(null);

  const isEdit = Boolean(quotation?.id);

  useEffect(() => {
    if (!open) return;
    setError('');
    setSaving(false);

    let cancelled = false;
    (async () => {
      setLoadingInit(true);
      try {
        const [svcList, custList] = await Promise.all([
          serviceApi.list().catch(() => []),
          customerApi.list().catch(() => []),
        ]);
        if (cancelled) return;
        setServices(svcList);
        setCustomers(custList);

        if (quotation) {
          setForm({
            customer_name: quotation.customer_name || '',
            business_name: quotation.business_name || '',
            phone: quotation.phone || '',
            location: quotation.location || '',
            quote_date: quotation.quote_date || todayISO(),
            validity_date: quotation.validity_date || '',
            discount_amount: Number(quotation.discount_amount) ? String(quotation.discount_amount) : '',
            tax_percent: Number(quotation.tax_percent) ? String(quotation.tax_percent) : '0',
            notes: quotation.notes || '',
            terms: quotation.terms || settings.default_terms || '',
            status: quotation.status || 'Draft',
            enquiry_id: quotation.enquiry_id || null,
          });
          setItems(
            (quotation.items || []).map((it) => ({
              _key: `row-${it.id}-${rowSeq++}`,
              service_id: it.service_id ? String(it.service_id) : '',
              service_name: it.service_name || '',
              description: it.description || '',
              quantity: String(it.quantity ?? 1),
              unit_price: String(it.unit_price ?? 0),
            }))
          );
        } else {
          setForm({
            customer_name: '',
            business_name: '',
            phone: '',
            location: '',
            quote_date: todayISO(),
            validity_date: shiftDateISO(todayISO(), 15),
            discount_amount: '',
            tax_percent: '0',
            notes: '',
            terms: settings.default_terms || '',
            status: 'Draft',
            enquiry_id: enquiryId ? Number(enquiryId) : null,
          });
          setItems([blankItem()]);

          if (enquiryId) {
            try {
              const enq = await enquiryApi.get(Number(enquiryId));
              if (cancelled) return;
              setForm((prev) => ({
                ...prev,
                customer_name: enq.customer_name || '',
                business_name: enq.business_name || '',
                phone: enq.phone || '',
                location: enq.location || '',
                enquiry_id: enq.id,
                notes: enq.budget ? `Customer mentioned budget: ${formatCurrency(enq.budget)}` : '',
              }));
              const linkedSvc = enq.service_id ? svcList.find((s) => Number(s.id) === Number(enq.service_id)) : null;
              if (linkedSvc) {
                setItems([
                  {
                    _key: `row-init-${rowSeq++}`,
                    service_id: String(linkedSvc.id),
                    service_name: linkedSvc.name,
                    description: linkedSvc.description || '',
                    quantity: String(linkedSvc.moq || 1),
                    unit_price: String(linkedSvc.price || 0),
                  },
                ]);
              } else {
                const svcName = enq.service_name || enq.interested_service_name || '';
                if (svcName) {
                  setItems([
                    {
                      _key: `row-init-${rowSeq++}`,
                      service_id: '',
                      service_name: svcName,
                      description: enq.requirements || '',
                      quantity: '1',
                      unit_price: '',
                    },
                  ]);
                }
              }
            } catch (_) {
              // enquiry prefill optional
            }
          }
        }
      } finally {
        if (!cancelled) setLoadingInit(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, quotation, enquiryId, settings.default_terms]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const updateItem = (key, patch) => {
    setItems((prev) => prev.map((it) => (it._key === key ? { ...it, ...patch } : it)));
  };

  const selectServiceForRow = (rowKey, serviceIdStr) => {
    if (!serviceIdStr) {
      updateItem(rowKey, { service_id: '' });
      return;
    }
    const svc = services.find((s) => String(s.id) === String(serviceIdStr));
    if (!svc) return;
    updateItem(rowKey, {
      service_id: String(svc.id),
      service_name: svc.name,
      quantity: String(svc.moq || 1),
      unit_price: String(svc.price || 0),
    });
  };

  const appendServiceRow = (serviceIdStr) => {
    if (!serviceIdStr) return;
    const svc = services.find((s) => String(s.id) === String(serviceIdStr));
    if (!svc) return;
    const newRow = {
      _key: `row-${Date.now()}-${rowSeq++}`,
      service_id: String(svc.id),
      service_name: svc.name,
      description: '',
      quantity: String(svc.moq || 1),
      unit_price: String(svc.price || 0),
    };
    // Replace single empty initial row automatically
    setItems((prev) =>
      prev.length === 1 && !prev[0].service_name && prev[0].unit_price === '' ? [newRow] : [...prev, newRow]
    );
    if (quickAddRef.current) quickAddRef.current.value = '';
  };

  const handleCustomerSelect = (cid) => {
    const c = customers.find((x) => String(x.id) === String(cid));
    if (!c) return;
    setForm((prev) => ({
      ...prev,
      customer_name: c.name,
      business_name: c.business_name || '',
      phone: c.phone || '',
      location: c.location || prev.location,
    }));
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((acc, it) => {
      const q = Number(it.quantity) || 0;
      const p = Number(it.unit_price) || 0;
      return acc + q * p;
    }, 0);
    const discount = Math.max(0, Number(form.discount_amount) || 0);
    const taxPct = Math.max(0, Number(form.tax_percent) || 0);
    const taxable = Math.max(0, subtotal - discount);
    const taxAmount = (taxable * taxPct) / 100;
    const total = taxable + taxAmount;
    return { subtotal, discount, taxPct, taxAmount, total };
  }, [items, form.discount_amount, form.tax_percent]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.customer_name?.trim()) return setError('Customer Name is required.');
    const phoneDigits = String(form.phone || '').replace(/\D/g, '');
    if (phoneDigits.length < 8 || phoneDigits.length > 15) return setError('Please enter a valid Phone Number (8–15 digits).');

    const cleanItems = items.filter((it) => it.service_name.trim() || Number(it.unit_price) > 0);
    if (cleanItems.length === 0) return setError('Add at least one item with a service/item name.');

    for (let i = 0; i < cleanItems.length; i++) {
      const it = cleanItems[i];
      if (!it.service_name.trim()) return setError(`Item ${i + 1}: Service or item name is required.`);
      if (!(Number(it.quantity) > 0)) return setError(`Item ${i + 1}: Quantity must be greater than 0.`);
      if (it.unit_price === '' || isNaN(Number(it.unit_price)) || Number(it.unit_price) < 0) {
        return setError(`Item ${i + 1}: Enter a valid Unit Price (0 or more).`);
      }
    }

    const disc = Number(form.discount_amount) || 0;
    if (disc < 0) return setError('Discount cannot be negative.');
    if (disc > totals.subtotal) return setError('Discount cannot exceed the quotation subtotal.');
    const taxPct = Number(form.tax_percent) || 0;
    if (taxPct < 0 || taxPct > 100) return setError('GST / Tax % must be between 0 and 100.');

    const payload = {
      customer_name: form.customer_name.trim(),
      business_name: form.business_name || '',
      phone: form.phone.trim(),
      location: form.location || '',
      quote_date: form.quote_date || todayISO(),
      validity_date: form.validity_date || '',
      discount_amount: disc,
      tax_percent: taxPct,
      notes: form.notes || '',
      terms: form.terms || '',
      status: form.status || 'Draft',
      enquiry_id: form.enquiry_id || null,
      items: cleanItems.map((it) => ({
        service_id: it.service_id ? Number(it.service_id) : null,
        service_name: it.service_name.trim(),
        description: it.description || '',
        quantity: Number(it.quantity),
        unit_price: Number(it.unit_price),
      })),
    };

    setSaving(true);
    try {
      const saved = isEdit
        ? await quotationApi.update(quotation.id, payload)
        : await quotationApi.create(payload);
      toast.success(isEdit ? `Quotation ${saved.quote_number} updated!` : `Quotation ${saved.quote_number} created!`);
      notifyDataChanged('quotations');
      onSaved?.(saved, isEdit);
      onClose?.();
    } catch (err) {
      setError(err.message || 'Could not save quotation.');
      toast.error(err.message || 'Could not save quotation.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose?.()}
      title={isEdit ? `Edit Quotation ${quotation.quote_number}` : 'Create Quotation'}
      subtitle="Build itemized quotations with discount and GST — print or share directly"
      size="3xl"
      closeOnBackdrop={!saving}
      footer={
        <>
          <div className="mr-auto text-left hidden sm:block">
            <span className="text-xs text-slate-500 mr-2">Grand Total:</span>
            <span className="text-lg font-extrabold text-brand-purple">{formatCurrency(totals.total)}</span>
          </div>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="quotation-form" loading={saving}>
            {isEdit ? 'Save Changes' : 'Save Quotation'}
          </Button>
        </>
      }
    >
      <form id="quotation-form" onSubmit={handleSubmit} className="space-y-5">
        <ErrorBanner message={error} />

        {form.enquiry_id ? (
          <div className="flex items-center justify-between rounded-lg bg-purple-50 border border-purple-200 px-3.5 py-2 text-xs text-brand-purple">
            <span className="flex items-center gap-1.5 font-semibold">
              <Link2 className="h-3.5 w-3.5" /> Linked to Enquiry #{form.enquiry_id} (Accepting this quote marks the enquiry Converted)
            </span>
            <button type="button" onClick={() => set('enquiry_id', null)} className="font-semibold hover:underline">
              Unlink
            </button>
          </div>
        ) : null}

        {/* Customer details */}
        <div className="rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-sm font-bold text-slate-900">Customer Information</h4>
            {customers.length > 0 ? (
              <div className="w-full sm:w-64">
                <Select
                  defaultValue=""
                  onChange={(e) => {
                    handleCustomerSelect(e.target.value);
                    e.target.value = '';
                  }}
                  className="py-1.5 text-xs"
                >
                  <option value="">⚡ Fill from saved customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Customer Name" required className="sm:col-span-2 lg:col-span-1">
              <Input value={form.customer_name || ''} onChange={(e) => set('customer_name', e.target.value)} placeholder="Customer name" />
            </Field>
            <Field label="Business Name">
              <Input value={form.business_name || ''} onChange={(e) => set('business_name', e.target.value)} placeholder="Business / Shop name" />
            </Field>
            <Field label="Phone Number" required>
              <Input type="tel" value={form.phone || ''} onChange={(e) => set('phone', e.target.value)} placeholder="Phone number" />
            </Field>
            <Field label="Location">
              <Input value={form.location || ''} onChange={(e) => set('location', e.target.value)} placeholder="City / Area" />
            </Field>
            <Field label="Quote Date" required>
              <Input type="date" value={form.quote_date || ''} onChange={(e) => set('quote_date', e.target.value)} />
            </Field>
            <Field label="Validity Date">
              <Input type="date" value={form.validity_date || ''} onChange={(e) => set('validity_date', e.target.value)} />
            </Field>
            <Field label="Status">
              <Select value={form.status || 'Draft'} onChange={(e) => set('status', e.target.value)}>
                {QUOTE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="GST / Tax (%)">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={form.tax_percent ?? '0'}
                onChange={(e) => set('tax_percent', e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* Items editor */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-sm font-bold text-slate-900">Quotation Items ({items.length})</h4>
            <div className="flex flex-wrap items-center gap-2">
              <select
                ref={quickAddRef}
                defaultValue=""
                onChange={(e) => appendServiceRow(e.target.value)}
                className="input py-1.5 text-xs w-56 cursor-pointer"
              >
                <option value="">⚡ Quick add service...</option>
                {services.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name} — {s.pricing_type === 'custom_quote' ? 'Custom' : formatCurrency(s.price)}
                  </option>
                ))}
              </select>
              <Button variant="outline" size="sm" icon={Plus} onClick={() => setItems((prev) => [...prev, blankItem()])}>
                Add Row
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {items.map((it, idx) => {
              const lineTotal = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
              return (
                <div key={it._key} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-4">
                      <label className="label">Service from Catalogue</label>
                      <Select value={it.service_id} onChange={(e) => selectServiceForRow(it._key, e.target.value)} className="text-xs">
                        <option value="">— Custom Item (type name below) —</option>
                        {services.map((s) => (
                          <option key={s.id} value={String(s.id)}>
                            {s.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="lg:col-span-5">
                      <label className="label">
                        Item / Service Name <span className="text-red-500">*</span>
                      </label>
                      <Input
                        value={it.service_name}
                        onChange={(e) => updateItem(it._key, { service_name: e.target.value })}
                        placeholder={`Item ${idx + 1} name`}
                      />
                    </div>
                    <div className="lg:col-span-3 flex items-end justify-between gap-2">
                      <div>
                        <p className="label mb-0">Line Total</p>
                        <p className="text-sm font-extrabold text-brand-purple py-2">{formatCurrency(lineTotal)}</p>
                      </div>
                      {items.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((x) => x._key !== it._key))}
                          className="rounded-lg p-2 text-red-500 hover:bg-red-50"
                          title="Remove row"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end">
                    <div className="col-span-2 sm:col-span-6">
                      <Input
                        value={it.description}
                        onChange={(e) => updateItem(it._key, { description: e.target.value })}
                        placeholder="Optional description / specification"
                        className="py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[10px] font-semibold text-slate-500">Quantity</label>
                      <Input
                        type="number"
                        min="0.01"
                        step="any"
                        value={it.quantity}
                        onChange={(e) => updateItem(it._key, { quantity: e.target.value })}
                        className="py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="text-[10px] font-semibold text-slate-500">Unit Price (₹)</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={it.unit_price}
                        onChange={(e) => updateItem(it._key, { unit_price: e.target.value })}
                        placeholder="0"
                        className="py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Totals & terms */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3">
            <Field label="Notes for Customer (optional)">
              <Textarea
                rows={2}
                value={form.notes || ''}
                onChange={(e) => set('notes', e.target.value)}
                placeholder="Delivery timeline, special package details..."
              />
            </Field>
            <Field label="Terms & Conditions">
              <Textarea
                rows={5}
                value={form.terms || ''}
                onChange={(e) => set('terms', e.target.value)}
              />
            </Field>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 h-fit">
            <h4 className="text-sm font-bold text-slate-900">Quotation Summary</h4>
            <div className="flex justify-between text-sm text-slate-600">
              <span>Subtotal ({formatNumber(items.length)} items)</span>
              <span className="font-bold text-slate-800">{formatCurrency(totals.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-slate-600">Discount (₹)</span>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={form.discount_amount ?? ''}
                onChange={(e) => set('discount_amount', e.target.value)}
                placeholder="0"
                className="w-32 py-1.5 text-right"
              />
            </div>
            {totals.taxPct > 0 || totals.taxAmount > 0 ? (
              <div className="flex justify-between text-sm text-slate-600">
                <span>GST / Tax ({totals.taxPct}%)</span>
                <span className="font-bold text-slate-800">{formatCurrency(totals.taxAmount)}</span>
              </div>
            ) : null}
            <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
              <span className="text-sm font-bold text-slate-900">Grand Total</span>
              <span className="text-2xl font-extrabold text-brand-purple">{formatCurrency(totals.total)}</span>
            </div>
            {totals.discount > totals.subtotal ? (
              <p className="text-xs text-red-600 font-semibold">Discount exceeds subtotal — please reduce discount.</p>
            ) : null}
          </div>
        </div>

        {loadingInit ? <p className="text-xs text-slate-400">Preparing quotation data...</p> : null}
        {!isEdit && enquiryId ? (
          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200">Prefilled from enquiry #{enquiryId}</Badge>
        ) : null}
      </form>
    </Modal>
  );
}
