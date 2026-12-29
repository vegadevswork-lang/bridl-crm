'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { formatShortDateTime, REAL_PROPERTIES } from '@/lib/crm-constants';
import type { LeadRecord } from '@/types/lead';
import type { ApprovalStatus, PropertyRecord } from '@/types/property';

interface PropertiesViewProps {
  leads: LeadRecord[];
  accessToken?: string;
  onFilterByProperty: (propertyName: string) => void;
}

const APPROVAL_BADGE: Record<ApprovalStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending Review', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Live on Website', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function PropertiesView({
  leads,
  accessToken,
  onFilterByProperty,
}: PropertiesViewProps) {
  const [submissions, setSubmissions] = useState<PropertyRecord[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchSubmissions = useCallback(async () => {
    setLoadingSubs(true);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = {};
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch('/api/properties', { headers });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErrorMsg(d.error || 'Could not load submitted properties.');
        return;
      }
      const data = await res.json();
      setSubmissions(Array.isArray(data.properties) ? data.properties : []);
    } catch {
      setErrorMsg('Network error loading submitted properties.');
    } finally {
      setLoadingSubs(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void fetchSubmissions();
  }, [fetchSubmissions]);

  const updateApproval = async (id: string, status: ApprovalStatus) => {
    setBusyId(id);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch(`/api/properties/${id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ approval_status: status }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErrorMsg(d.error || 'Failed to update status.');
        return;
      }
      const data = await res.json();
      setSubmissions((prev) =>
        prev.map((p) => (p.id === id ? data.property || { ...p, approval_status: status } : p)),
      );
    } finally {
      setBusyId(null);
    }
  };

  const deleteSubmission = async (sub: PropertyRecord) => {
    const ok = window.confirm(`Delete "${sub.name}" permanently?`);
    if (!ok) return;
    setBusyId(sub.id);
    setErrorMsg('');
    try {
      const headers: Record<string, string> = {};
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const res = await fetch(`/api/properties/${sub.id}`, { method: 'DELETE', headers });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setErrorMsg(d.error || 'Failed to delete property.');
        return;
      }
      setSubmissions((prev) => prev.filter((p) => p.id !== sub.id));
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = submissions.filter((s) => s.approval_status === 'pending').length;

  return (
    <div className="space-y-8">
      {/* Builder & Agent Submissions */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Properties</h1>
            <p className="text-sm text-slate-500">
              Review builder &amp; agent submissions and manage live website listings
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
              {pendingCount} Pending
            </span>
            <button
              type="button"
              onClick={fetchSubmissions}
              disabled={loadingSubs}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSubs ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        )}

        {loadingSubs && submissions.length === 0 ? (
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#103492]" />
            Loading submitted properties...
          </div>
        ) : submissions.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {submissions.map((sub) => {
              const badge = APPROVAL_BADGE[sub.approval_status] || APPROVAL_BADGE.pending;
              const isBusy = busyId === sub.id;
              const phoneDigits = (sub.submitted_by_phone || '').replace(/\D/g, '');
              const waUrl = phoneDigits
                ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(
                    `Hi ${sub.submitted_by_name}, regarding your property listing "${sub.name}" on Bridl360.`,
                  )}`
                : '';

              return (
                <div
                  key={sub.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">{sub.name}</h2>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3 w-3" />
                          <span>
                            {sub.locality}, {sub.city} · {sub.builder}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">
                        {sub.specs} · {sub.price_label}
                      </div>
                      <div>
                        Type: <span className="capitalize">{sub.property_type}</span> · Status:{' '}
                        {sub.status} · RERA: <span className="font-semibold">{sub.rera_id}</span>
                      </div>
                      {sub.land_area && <div>Scale: {sub.land_area}</div>}
                    </div>

                    {/* Submitter Box */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-700">
                        <UserCheck className="h-3.5 w-3.5 text-[#103492]" />
                        <span>
                          <strong>{sub.submitted_by_name || 'Unknown'}</strong> ({sub.submitted_by_role})
                          {sub.created_at ? ` · ${formatShortDateTime(sub.created_at)}` : ''}
                        </span>
                      </div>
                      {sub.submitted_by_phone && (
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`tel:${phoneDigits ? `+${phoneDigits}` : sub.submitted_by_phone}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#103492]"
                          >
                            <Phone className="h-3 w-3" />
                            {sub.submitted_by_phone}
                          </a>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <MessageSquare className="h-3 w-3" />
                              WA
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    {sub.approval_status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateApproval(sub.id, 'approved')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                        Approve
                      </button>
                    )}
                    {sub.approval_status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => updateApproval(sub.id, 'rejected')}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => deleteSubmission(sub)}
                      className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            No builder or agent submissions yet. Properties submitted at{' '}
            <span className="font-semibold text-slate-700">bridl360.com/add-property</span> will
            appear here for approval.
          </div>
        )}
      </div>

      {/* Existing Website Catalog */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold tracking-tight text-slate-900">
          Active Website Projects
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {REAL_PROPERTIES.map((prop) => {
            const count = leads.filter(
              (l) =>
                l.property_label.toLowerCase().includes(prop.name.toLowerCase()) ||
                String(l.details?.projectId || '').toLowerCase() === prop.id,
            ).length;

            return (
              <div
                key={prop.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#103492]">
                        <Building2 className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{prop.name}</h3>
                        <div className="flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3 w-3" />
                          <span>
                            {prop.locality}, Hyderabad · {prop.builder}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#103492]">
                      {count} {count === 1 ? 'Lead' : 'Leads'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-1 text-xs text-slate-600">
                    <div>{prop.specs}</div>
                    <div>
                      TS RERA: <span className="font-semibold text-slate-800">{prop.rera}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onFilterByProperty(prop.name)}
                  className="mt-5 w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#103492] hover:text-white"
                >
                  View Enquiries for {prop.name}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
