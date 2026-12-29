import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Package, StickyNote, Pencil, Megaphone, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import ConfirmDialog from '../ui/ConfirmDialog';
import StatusBadge from '../common/StatusBadge';
import ServiceImage from '../common/ServiceImage';
import { serviceApi } from '../../api/endpoints';
import { formatPriceLabel, featureList, formatDateTime, formatCurrency } from '../../utils/format';
import { useToast } from '../../context/ToastContext';

export default function ServiceDetailsModal({ open, onClose, service, onEdit, onDeleted }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [details, setDetails] = useState(service);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDetails(service || null);
    if (open && service?.id) {
      let cancelled = false;
      serviceApi
        .get(service.id)
        .then((full) => {
          if (!cancelled) setDetails(full);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [open, service]);

  if (!details) return null;

  const features = featureList(details.features);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await serviceApi.remove(details.id);
      toast.success('Service deleted successfully.');
      setConfirmDelete(false);
      onClose?.();
      onDeleted?.(details.id);
    } catch (err) {
      toast.error(err.message || 'Could not delete this service.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Modal
        open={open && !confirmDelete}
        onClose={onClose}
        title="Service Details"
        subtitle={details.category_name}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between w-full gap-2">
            <Button variant="ghost" className="text-red-600 hover:bg-red-50" icon={Trash2} onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                icon={Megaphone}
                onClick={() => {
                  onClose?.();
                  navigate(`/advertisements?add=1&service=${details.id}`);
                }}
              >
                Create Ad with this Service
              </Button>
              <Button variant="primary" icon={Pencil} onClick={() => onEdit?.(details)}>
                Edit Service
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          <ServiceImage src={details.image_url} alt={details.name} className="h-52 w-full" rounded="rounded-xl" />

          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-purple-50 text-brand-purple border-purple-200">{details.category_name}</Badge>
            <StatusBadge status={details.status} />
            <StatusBadge status={details.pricing_type} />
          </div>

          <div>
            <h3 className="text-xl font-extrabold text-slate-900">{details.name}</h3>
            <div className="mt-2.5 flex flex-wrap items-center gap-4">
              <span className="text-2xl font-extrabold text-brand-purple">
                {formatPriceLabel(details)}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                <Package className="h-3.5 w-3.5" /> Minimum Order Qty: {details.moq}
              </span>
              {details.pricing_type === 'custom_quote' && Number(details.price) > 0 ? (
                <span className="text-xs text-slate-500">Reference price: {formatCurrency(details.price)}</span>
              ) : null}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">Service Description</h4>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {details.description || 'No description added.'}
            </p>
          </div>

          {features.length > 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Service Features</h4>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {features.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {details.notes ? (
            <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 flex items-start gap-3">
              <StickyNote className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider">Additional Notes</h4>
                <p className="mt-1 text-sm text-amber-900/90 whitespace-pre-line">{details.notes}</p>
              </div>
            </div>
          ) : null}

          {details.advertisements?.length ? (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Included in Advertisements</h4>
              <div className="flex flex-wrap gap-2">
                {details.advertisements.map((ad) => (
                  <button
                    key={ad.id}
                    type="button"
                    onClick={() => {
                      onClose?.();
                      navigate(`/advertisements/${ad.id}`);
                    }}
                    className="rounded-full bg-brand-purpleLight text-brand-purple px-3 py-1 text-xs font-semibold hover:bg-purple-200 transition"
                  >
                    {ad.title}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100">
            Last updated: {formatDateTime(details.updated_at)}
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Service?"
        message={`Are you sure you want to delete "${details.name}"? This action cannot be undone.`}
      />
    </>
  );
}
