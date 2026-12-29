import React, { useEffect, useState } from 'react';
import { Clock, Trash2, Send, CalendarClock, Phone } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import ConfirmDialog from '../ui/ConfirmDialog';
import { Field, Input, Select, Textarea } from '../ui/Form';
import StatusBadge from '../common/StatusBadge';
import { enquiryApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';
import { ENQUIRY_STATUSES } from '../../utils/constants';
import { formatDate, formatDateTime, formatCurrency, todayISO, shiftDateISO, whatsappPhoneDigits } from '../../utils/format';

export default function FollowUpsModal({ open, onClose, enquiry, onUpdated }) {
  const toast = useToast();
  const [detail, setDetail] = useState(enquiry || null);
  const [followups, setFollowups] = useState([]);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState(enquiry?.status || 'New');
  const [nextDate, setNextDate] = useState(enquiry?.next_follow_up_date || '');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deleteFid, setDeleteFid] = useState(null);
  const [deletingNote, setDeletingNote] = useState(false);

  const enquiryId = enquiry?.id;

  const loadDetails = async () => {
    if (!enquiryId) return;
    setLoading(true);
    try {
      const full = await enquiryApi.get(enquiryId);
      setDetail(full);
      setFollowups(full.followups || []);
      setStatus(full.status);
      setNextDate(full.next_follow_up_date || '');
    } catch (err) {
      toast.error(err.message || 'Could not load enquiry details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && enquiryId) {
      setNote('');
      loadDetails();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, enquiryId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!note.trim()) {
      if (status !== detail.status || (nextDate || '') !== (detail.next_follow_up_date || '')) {
        // Backend also generates an automatic note for pure status/date changes
      } else {
        toast.error('Please enter a follow-up note.');
        return;
      }
    }
    setSaving(true);
    try {
      const res = await enquiryApi.addFollowup(enquiryId, {
        note: note.trim(),
        status,
        next_follow_up_date: nextDate || '',
      });
      setDetail(res.enquiry);
      setFollowups(res.followups);
      setStatus(res.enquiry.status);
      setNextDate(res.enquiry.next_follow_up_date || '');
      setNote('');
      toast.success('Follow-up saved successfully!');
      onUpdated?.();
    } catch (err) {
      toast.error(err.message || 'Could not save follow-up.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async () => {
    setDeletingNote(true);
    try {
      await enquiryApi.removeFollowup(enquiryId, deleteFid);
      setFollowups((prev) => prev.filter((f) => f.id !== deleteFid));
      setDeleteFid(null);
      toast.success('Follow-up note removed.');
    } catch (err) {
      toast.error(err.message || 'Could not delete note.');
      setDeleteFid(null);
    } finally {
      setDeletingNote(false);
    }
  };

  if (!enquiry) return null;
  const info = detail || enquiry;
  const today = todayISO();
  const waDigits = whatsappPhoneDigits(info.whatsapp || info.phone);

  return (
    <>
      <Modal
        open={open}
        onClose={() => !saving && onClose?.()}
        title="Follow-up Notes & Status"
        subtitle={`${info.customer_name} • ${info.phone}`}
        size="lg"
        footer={
          <div className="flex w-full items-center justify-between flex-wrap gap-2">
            {waDigits ? (
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hello ${info.customer_name}, regarding your enquiry at Miruthika Enterprises...`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline btn-sm text-emerald-700 border-emerald-200 hover:bg-emerald-50"
              >
                Open WhatsApp Chat
              </a>
            ) : <span />}
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Close
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Enquiry summary card */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">
                {info.customer_name}
                {info.business_name ? <span className="font-medium text-slate-500"> — {info.business_name}</span> : null}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {info.service_name || info.interested_service_name || 'General enquiry'}
                {info.location ? ` • ${info.location}` : ''}
                {info.budget !== null && info.budget !== undefined ? ` • Budget: ${formatCurrency(info.budget)}` : ''}
              </p>
              {info.requirements ? (
                <p className="mt-2 text-xs text-slate-700 bg-white rounded-lg border border-slate-200 px-3 py-2 leading-relaxed">
                  <span className="font-semibold text-slate-800">Requirements: </span>
                  {info.requirements}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={info.status} />
              {info.next_follow_up_date ? (
                <Badge
                  className={
                    info.next_follow_up_date < today
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : 'bg-purple-50 text-brand-purple border-purple-200'
                  }
                >
                  Next: {formatDate(info.next_follow_up_date)}
                </Badge>
              ) : null}
            </div>
          </div>

          {/* Add follow-up form */}
          <form onSubmit={handleAdd} className="rounded-xl border border-purple-200 bg-brand-purpleLight/30 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Send className="h-4 w-4 text-brand-purple" /> Add Follow-up
              </h4>
              <span className="text-[11px] text-slate-500">Add a note and optionally update status & next date</span>
            </div>
            <Textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What happened in this call / meeting? What did the customer say?"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Enquiry Status">
                <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                  {ENQUIRY_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Next Follow-up Date">
                <Input type="date" value={nextDate} onChange={(e) => setNextDate(e.target.value)} min={today} />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['Today', today],
                  ['Tomorrow', shiftDateISO(today, 1)],
                  ['In 3 days', shiftDateISO(today, 3)],
                  ['Next week', shiftDateISO(today, 7)],
                ].map(([label, val]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setNextDate(val)}
                    className="rounded-md bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-brand-purple hover:text-brand-purple transition"
                  >
                    {label}
                  </button>
                ))}
                {nextDate ? (
                  <button
                    type="button"
                    onClick={() => setNextDate('')}
                    className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-400 hover:text-red-600"
                  >
                    Clear date
                  </button>
                ) : null}
              </div>
              <Button type="submit" size="sm" loading={saving} icon={Send}>
                Save Follow-up
              </Button>
            </div>
          </form>

          {/* Timeline */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
              <Clock className="h-3.5 w-3.5" /> Follow-up History ({followups.length})
            </h4>

            {loading && followups.length === 0 ? (
              <p className="text-sm text-slate-400 py-4 text-center">Loading notes...</p>
            ) : followups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                No follow-up notes yet. Add your first call or WhatsApp update above.
              </div>
            ) : (
              <ol className="relative border-l-2 border-purple-100 ml-2.5 space-y-4">
                {followups.map((f) => (
                  <li key={f.id} className="relative pl-5 group">
                    <span className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-brand-purple ring-4 ring-white" />
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 hover:border-purple-200 transition">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">{f.note}</p>
                        <button
                          type="button"
                          onClick={() => setDeleteFid(f.id)}
                          className="text-slate-300 hover:text-red-600 p-1 rounded shrink-0 opacity-70 group-hover:opacity-100"
                          title="Delete note"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>{formatDateTime(f.created_at)}</span>
                        {f.status ? <StatusBadge status={f.status} /> : null}
                        {f.next_follow_up_date ? (
                          <span className="inline-flex items-center gap-1 text-brand-purple font-semibold">
                            <CalendarClock className="h-3 w-3" /> Next: {formatDate(f.next_follow_up_date)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteFid)}
        onClose={() => setDeleteFid(null)}
        onConfirm={handleDeleteNote}
        loading={deletingNote}
        title="Delete Follow-up Note?"
        message="This note will be permanently removed from the follow-up history."
        confirmText="Delete Note"
      />
    </>
  );
}
