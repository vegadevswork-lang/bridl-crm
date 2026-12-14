'use client';

import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  PhoneCall,
  Users,
} from 'lucide-react';
import { formatShortDateTime, getInitials } from '@/lib/crm-constants';
import type { LeadRecord } from '@/types/lead';

interface DashboardViewProps {
  leads: LeadRecord[];
  onOpenLead: (lead: LeadRecord) => void;
  onGoToAppointments: () => void;
  onGoToLeads: () => void;
}

export function DashboardView({
  leads,
  onOpenLead,
  onGoToAppointments,
  onGoToLeads,
}: DashboardViewProps) {
  const total = leads.length;
  const newCount = leads.filter((l) => l.status === 'new').length;
  const followUpCount = leads.filter((l) => l.status === 'follow_up').length;
  const appointmentCount = leads.filter((l) => l.status === 'appointment').length;
  const closedCount = leads.filter((l) => l.status === 'closed').length;

  const upcomingAppointments = leads
    .filter((l) => l.status === 'appointment' || l.appointment_at)
    .sort((a, b) => {
      const ta = a.appointment_at ? new Date(a.appointment_at).getTime() : 0;
      const tb = b.appointment_at ? new Date(b.appointment_at).getTime() : 0;
      return ta - tb;
    })
    .slice(0, 4);

  const pipelineStages = [
    { label: 'New Leads', count: newCount, color: 'bg-[#103492]', width: '100%' },
    {
      label: 'Follow-ups',
      count: followUpCount,
      color: 'bg-amber-500',
      width: total ? `${Math.max(22, Math.round((followUpCount / total) * 100))}%` : '22%',
    },
    {
      label: 'Appointments',
      count: appointmentCount,
      color: 'bg-emerald-500',
      width: total ? `${Math.max(18, Math.round((appointmentCount / total) * 100))}%` : '18%',
    },
    {
      label: 'Deals Closed',
      count: closedCount,
      color: 'bg-violet-600',
      width: total ? `${Math.max(14, Math.round((closedCount / total) * 100))}%` : '14%',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">Your Bridl360 Hyderabad real estate sales at a glance</p>
        </div>
        <button
          type="button"
          onClick={onGoToLeads}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#103492] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0b266d]"
        >
          <span>View All Leads</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#103492]">
              <Users className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#103492]">
              All Sources
            </span>
          </div>
          <div className="mt-4 text-xs font-medium text-slate-500">Total Leads</div>
          <div className="mt-1 text-3xl font-bold text-slate-900">{total}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <PhoneCall className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
              Active
            </span>
          </div>
          <div className="mt-4 text-xs font-medium text-slate-500">Follow-ups</div>
          <div className="mt-1 text-3xl font-bold text-slate-900">{followUpCount}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CalendarCheck className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              Site Visits
            </span>
          </div>
          <div className="mt-4 text-xs font-medium text-slate-500">Appointments</div>
          <div className="mt-1 text-3xl font-bold text-slate-900">{appointmentCount}</div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
              Won
            </span>
          </div>
          <div className="mt-4 text-xs font-medium text-slate-500">Deals Closed</div>
          <div className="mt-1 text-3xl font-bold text-slate-900">{closedCount}</div>
        </div>
      </div>

      {/* Sales Pipeline + Upcoming Appointments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Sales Pipeline Funnel */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900">Sales Pipeline</h2>
          <p className="text-xs text-slate-500">Lead progression from enquiry to booking</p>

          <div className="mt-6 space-y-4">
            {pipelineStages.map((stage) => (
              <div key={stage.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-700">{stage.label}</span>
                  <span className="text-slate-900">{stage.count}</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${stage.color}`}
                    style={{ width: stage.width }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Appointments */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Upcoming Appointments</h2>
              <p className="text-xs text-slate-500">Scheduled property visits & consultations</p>
            </div>
            <button
              type="button"
              onClick={onGoToAppointments}
              className="text-xs font-semibold text-[#103492] hover:underline"
            >
              View All →
            </button>
          </div>

          {upcomingAppointments.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
              No appointments scheduled yet. Open any lead to book a site visit.
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {upcomingAppointments.map((lead) => (
                <li
                  key={lead.id}
                  onClick={() => onOpenLead(lead)}
                  className="flex cursor-pointer items-center justify-between gap-3 py-3 transition hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-xs font-bold text-[#103492]">
                      {getInitials(lead.name)}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#103492]">
                        {formatShortDateTime(lead.appointment_at || lead.follow_up_at)}
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {lead.property_label}
                      </div>
                      <div className="text-xs text-slate-500">{lead.name} · {lead.phone}</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
