'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Download,
  Mail,
  MessageSquare,
  Mic,
  Phone,
  Upload,
  X,
} from 'lucide-react';
import {
  buildGoogleCalendarUrl,
  downloadIcsReminder,
} from '@/lib/calendar';
import {
  formatShortDateTime,
  getInitials,
  OUTCOME_META,
  SALES_CALLERS,
  SOURCE_META,
  STATUS_META,
} from '@/lib/crm-constants';
import type {
  CallOutcome,
  LeadRecording,
  LeadRecord,
  LeadStatus,
} from '@/types/lead';

interface LeadDrawerProps {
  lead: LeadRecord | null;
  accessToken: string;
  isAdmin?: boolean;
  onClose: () => void;
  onUpdated: (lead: LeadRecord) => void;
}

type DrawerTab = 'overview' | 'calls' | 'appointments';

const QUICK_OUTCOMES: CallOutcome[] = [
  'interested',
  'not_picked',
  'call_later',
  'not_interested',
];

function formatDateTimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LeadDrawer({
  lead,
  accessToken,
  isAdmin = true,
  onClose,
  onUpdated,
}: LeadDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('overview');
  const [recordings, setRecordings] = useState<LeadRecording[]>([]);

  const [pinnedNotes, setPinnedNotes] = useState('');
  const [savingOutcome, setSavingOutcome] = useState<CallOutcome | null>(null);
  const [savingPinned, setSavingPinned] = useState(false);
  const [pinnedSaved, setPinnedSaved] = useState(false);

  const [followUp, setFollowUp] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [appointmentAt, setAppointmentAt] = useState('');
  const [savingAppt, setSavingAppt] = useState(false);
  const [apptSaved, setApptSaved] = useState(false);
  const [reminderSaved, setReminderSaved] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [dealClosedCelebration, setDealClosedCelebration] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [recordingNote, setRecordingNote] = useState('');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (!lead) return;
    setTab('overview');
    setFollowUp(formatDateTimeLocal(lead.follow_up_at));
    setAppointmentAt(formatDateTimeLocal(lead.appointment_at));
    setPinnedNotes(lead.notes || '');
    setPinnedSaved(false);
    setReminderSaved(false);
    setApptSaved(false);
    setToastMessage('');
    setDealClosedCelebration(false);
    setUploadError('');
    setAudioFile(null);
    setRecordingNote('');

    const headers: Record<string, string> = {};
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    fetch(`/api/leads/${lead.id}`, { headers })
      .then((r) => r.json())
      .then((data) => {
        setRecordings(data.recordings || []);
      })
      .catch(() => {
        setRecordings([]);
      });
  }, [lead, accessToken]);

  if (!lead) return null;

  const waUrl = `https://wa.me/${lead.phone_normalized}?text=${encodeURIComponent(
    `Hi ${lead.name}, this is Bridl360 Hyderabad following up on ${lead.property_label}.`,
  )}`;

  const authHeader = (): Record<string, string> =>
    accessToken ? { Authorization: `Bearer ${accessToken}` } : {};

  const patchLead = async (patch: Record<string, unknown>) => {
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      onUpdated(data.lead);
      return data.lead as LeadRecord;
    }
    return null;
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? '' : curr));
    }, 3000);
  };

  const isFollowUpDirty = followUp !== formatDateTimeLocal(lead.follow_up_at);
  const isNotesDirty = pinnedNotes !== (lead.notes || '');
  const isApptDirty = appointmentAt !== formatDateTimeLocal(lead.appointment_at);

  const handleSaveReminder = async () => {
    if (!isFollowUpDirty) return;
    setSavingFollowUp(true);
    setReminderSaved(false);
    try {
      const iso = followUp ? new Date(followUp).toISOString() : null;
      const updated = await patchLead({ follow_up_at: iso });
      if (updated) {
        setReminderSaved(true);
        showToast(iso ? 'Follow-up saved to database.' : 'Follow-up cleared.');
      }
    } finally {
      setSavingFollowUp(false);
    }
  };

  const handleBookAppointment = async () => {
    // Allow booking default (+24h) if none was set yet, otherwise skip if unchanged
    if (lead.appointment_at && !isApptDirty) return;
    setSavingAppt(true);
    setApptSaved(false);
    try {
      const iso = appointmentAt
        ? new Date(appointmentAt).toISOString()
        : new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      setAppointmentAt(formatDateTimeLocal(iso));
      const updated = await patchLead({
        call_outcome: lead.call_outcome === 'deal_won' ? 'deal_won' : 'interested',
        appointment_at: iso,
      });
      if (updated) {
        setApptSaved(true);
        setTab('appointments');
        showToast('Appointment saved to database.');
      }
    } finally {
      setSavingAppt(false);
    }
  };

  const handleMarkDealClosed = async () => {
    if (lead.status === 'closed' && lead.call_outcome === 'deal_won') {
      setDealClosedCelebration(true);
      return;
    }
    const updated = await patchLead({ call_outcome: 'deal_won' });
    if (updated) setDealClosedCelebration(true);
  };

  const handleSavePinnedNotes = async () => {
    if (!isNotesDirty) return;
    setSavingPinned(true);
    setPinnedSaved(false);
    try {
      const updated = await patchLead({ notes: pinnedNotes });
      if (updated) {
        setPinnedSaved(true);
        showToast('Notes saved to database.');
      }
    } finally {
      setSavingPinned(false);
    }
  };

  const handleUploadRecording = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFile) return;
    setUploadingAudio(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('audio', audioFile);
      if (recordingNote.trim()) fd.append('note', recordingNote.trim());
      const res = await fetch(`/api/leads/${lead.id}/recordings`, {
        method: 'POST',
        headers: { ...authHeader() },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error || 'Upload failed');
        return;
      }
      if (data.recording) setRecordings((prev) => [data.recording, ...prev]);
      setAudioFile(null);
      setRecordingNote('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setUploadError('Network error while uploading recording.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const detailsEntries = Object.entries(lead.details || {}).filter(
    ([k, v]) => v !== undefined && v !== null && v !== '' && k !== 'utm',
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-[#103492]">
              {getInitials(lead.name)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{lead.name}</h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_META[lead.status].badge}`}
                >
                  {STATUS_META[lead.status].label}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {lead.phone} · Interested in <span className="font-semibold text-slate-700">{lead.property_label}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Contact + Tabs */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-6 pt-3">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <a
              href={`tel:${lead.phone_normalized}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#103492] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0b266d]"
            >
              <Phone className="h-3.5 w-3.5" />
              Call
            </a>
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              WhatsApp
            </a>
            {lead.email && (
              <a
                href={`mailto:${lead.email}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Mail className="h-3.5 w-3.5" />
                {lead.email}
              </a>
            )}
            <span className="ml-auto text-[11px] font-medium text-slate-500">
              {SOURCE_META[lead.source]} · {formatShortDateTime(lead.created_at)}
            </span>
          </div>

          <div className="flex gap-5 text-xs font-semibold">
            {(
              [
                ['overview', 'Overview'],
                ['calls', `Call Recordings (${recordings.length})`],
                ['appointments', 'Appointments'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`border-b-2 pb-2.5 transition ${
                  tab === key
                    ? 'border-[#103492] text-[#103492]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {toastMessage && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
              <Check className="h-4 w-4 text-emerald-600" />
              <span>{toastMessage}</span>
            </div>
          )}

          {dealClosedCelebration && (
            <div className="mb-5 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                <div>
                  <div className="text-sm font-bold text-emerald-900">Deal Closed!</div>
                  <div className="text-xs text-emerald-700">
                    {lead.name} ({lead.property_label}) has been marked as Closed &amp; Deal Won.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDealClosedCelebration(false)}
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              {/* Call Outcome Quick-Pick */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Call Outcome
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {QUICK_OUTCOMES.map((outcome) => {
                    const active = lead.call_outcome === outcome;
                    const isSavingThis = savingOutcome === outcome;
                    return (
                      <button
                        key={outcome}
                        type="button"
                        disabled={savingOutcome !== null}
                        onClick={async () => {
                          if (active || savingOutcome !== null) return;
                          setSavingOutcome(outcome);
                          const updated = await patchLead({ call_outcome: outcome });
                          setSavingOutcome(null);
                          if (updated) {
                            showToast(`Updated to ${OUTCOME_META[outcome].label}`);
                          } else {
                            showToast('Could not save call outcome');
                          }
                        }}
                        className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ${
                          active || isSavingThis
                            ? `${OUTCOME_META[outcome].badge} ring-2 ring-[#103492]/25`
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {isSavingThis && (
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        )}
                        <span>{isSavingThis ? 'Saving...' : OUTCOME_META[outcome].label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assigned Sales Caller */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Assigned Caller
                </span>
                {isAdmin ? (
                  <select
                    value={lead.assigned_to || ''}
                    onChange={async (e) => {
                      const nextVal = e.target.value || null;
                      const updated = await patchLead({ assigned_to: nextVal });
                      if (updated) {
                        showToast(nextVal ? `Assigned to ${nextVal}` : 'Unassigned');
                      } else {
                        showToast('Could not update caller');
                      }
                    }}
                    className="cursor-pointer rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    <option value="">Unassigned</option>
                    {SALES_CALLERS.map((caller) => (
                      <option key={caller} value={caller}>
                        {caller}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
                    {lead.assigned_to || 'Unassigned'}
                  </span>
                )}
              </div>

              {/* Schedule Follow-up */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Calendar className="h-3.5 w-3.5 text-[#103492]" />
                    Schedule Follow-up
                  </span>
                  {reminderSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={followUp}
                    onChange={(e) => {
                      setFollowUp(e.target.value);
                      setReminderSaved(false);
                    }}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleSaveReminder}
                    disabled={savingFollowUp || !isFollowUpDirty}
                    className="rounded-xl bg-[#103492] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b266d] disabled:opacity-45"
                  >
                    {savingFollowUp ? 'Saving...' : 'Save'}
                  </button>
                </div>
                {lead.follow_up_at && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3">
                    <a
                      href={buildGoogleCalendarUrl(lead, lead.follow_up_at, 'follow_up')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#103492] transition hover:bg-blue-100"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      Set Alarm (Google Calendar)
                    </a>
                    <button
                      type="button"
                      onClick={() => downloadIcsReminder(lead, lead.follow_up_at!, 'follow_up')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      iPhone / .ics Alarm
                    </button>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Notes
                  </label>
                  {pinnedSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={pinnedNotes}
                  onChange={(e) => {
                    setPinnedNotes(e.target.value);
                    setPinnedSaved(false);
                  }}
                  placeholder="Looking for 3 BHK, budget around ₹2.5 Cr. Prefers Kokapet..."
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#103492] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSavePinnedNotes}
                  disabled={savingPinned || !isNotesDirty}
                  className="mt-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-45"
                >
                  {savingPinned ? 'Saving...' : 'Save Notes'}
                </button>
              </div>

              {/* Captured Form Details */}
              {detailsEntries.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Website Enquiry Details
                  </h3>
                  <dl className="mt-2 grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 p-4 text-sm">
                    {detailsEntries.map(([key, val]) => (
                      <div key={key}>
                        <dt className="text-xs capitalize text-slate-500">
                          {key.replace(/([A-Z])/g, ' $1')}
                        </dt>
                        <dd className="mt-0.5 font-medium text-slate-900">
                          {typeof val === 'object' ? JSON.stringify(val) : String(val)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {/* Bottom Action Buttons (Book Appointment & Mark Deal Closed) */}
              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleBookAppointment}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#103492] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0b266d]"
                >
                  <CalendarCheck className="h-4 w-4" />
                  Book Appointment
                </button>
                <button
                  type="button"
                  onClick={handleMarkDealClosed}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mark Deal Closed
                </button>
              </div>
            </div>
          )}

          {tab === 'calls' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Mic className="h-3.5 w-3.5 text-[#103492]" />
                  <span>Upload Call Voice Recording</span>
                </div>

                <form onSubmit={handleUploadRecording} className="mt-3 space-y-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-blue-50 file:px-3 py-1.5 file:text-xs file:font-semibold file:text-[#103492] hover:file:bg-blue-100"
                  />
                  <input
                    type="text"
                    value={recordingNote}
                    onChange={(e) => setRecordingNote(e.target.value)}
                    placeholder="Optional call note (e.g. Discussed Brigade Barcelona floor plans)"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#103492] focus:outline-none"
                  />
                  {uploadError && (
                    <p className="text-xs font-medium text-rose-600">{uploadError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={!audioFile || uploadingAudio}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#103492] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b266d] disabled:opacity-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingAudio ? 'Uploading...' : 'Upload Recording'}
                  </button>
                </form>
              </div>

              {recordings.length === 0 ? (
                <p className="text-sm text-slate-500">No voice recordings uploaded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {recordings.map((rec) => (
                    <li
                      key={rec.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-slate-900">
                          {rec.file_name}
                        </span>
                        <span className="shrink-0 text-slate-500">
                          {formatShortDateTime(rec.created_at)}
                        </span>
                      </div>
                      {rec.note && <p className="mt-1 text-slate-600">{rec.note}</p>}
                      <audio
                        controls
                        preload="metadata"
                        src={rec.file_url}
                        className="mt-2.5 h-9 w-full"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'appointments' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Site Visit / Appointment Date &amp; Time
                  </label>
                  {apptSaved && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <input
                    type="datetime-local"
                    value={appointmentAt}
                    onChange={(e) => {
                      setAppointmentAt(e.target.value);
                      setApptSaved(false);
                    }}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleBookAppointment}
                    disabled={savingAppt}
                    className="rounded-xl bg-[#103492] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b266d] disabled:opacity-50"
                  >
                    {savingAppt ? 'Saving...' : 'Save Appointment'}
                  </button>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 p-4 text-sm">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Current Scheduled Visit
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {lead.appointment_at
                    ? formatShortDateTime(lead.appointment_at)
                    : 'Not scheduled yet'}
                </div>
                {lead.appointment_at && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <a
                      href={buildGoogleCalendarUrl(lead, lead.appointment_at, 'appointment')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#103492] transition hover:bg-blue-100"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      Set Alarm (Google Calendar)
                    </a>
                    <button
                      type="button"
                      onClick={() => downloadIcsReminder(lead, lead.appointment_at!, 'appointment')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      iPhone / .ics Alarm
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
