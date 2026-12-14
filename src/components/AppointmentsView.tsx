'use client';

import { useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { formatShortDateTime } from '@/lib/crm-constants';
import type { LeadRecord } from '@/types/lead';

interface AppointmentsViewProps {
  leads: LeadRecord[];
  onOpenLead: (lead: LeadRecord) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AppointmentsView({ leads, onOpenLead }: AppointmentsViewProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const appointments = leads.filter(
    (l) => l.status === 'appointment' || l.appointment_at || l.follow_up_at,
  );

  const byDay = new Map<number, LeadRecord[]>();
  for (const lead of appointments) {
    const dt = lead.appointment_at || lead.follow_up_at;
    if (!dt) continue;
    const d = new Date(dt);
    if (d.getFullYear() === year && d.getMonth() === month) {
      const day = d.getDate();
      byDay.set(day, [...(byDay.get(day) || []), lead]);
    }
  }

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const today = new Date();
  const isCurrentMonth =
    today.getFullYear() === year && today.getMonth() === month;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Appointments &amp; Calendar
          </h1>
          <p className="text-sm text-slate-500">
            Track scheduled site visits and follow-up reminders
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-32 text-center text-xs font-bold text-slate-900">
            {cursor.toLocaleString('en-IN', { month: 'long', year: 'numeric' })}
          </span>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Monthly Calendar Grid */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {cells.map((day, idx) => {
              if (day === null) return <div key={`e-${idx}`} className="h-20" />;
              const dayLeads = byDay.get(day) || [];
              const isToday = isCurrentMonth && today.getDate() === day;

              return (
                <div
                  key={day}
                  className={`flex h-20 flex-col rounded-xl border p-1.5 text-xs ${
                    isToday
                      ? 'border-[#103492] bg-blue-50/50'
                      : 'border-slate-100 bg-slate-50/40'
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                      isToday ? 'bg-[#103492] text-white' : 'text-slate-700'
                    }`}
                  >
                    {day}
                  </span>
                  <div className="mt-1 space-y-0.5 overflow-hidden">
                    {dayLeads.slice(0, 2).map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => onOpenLead(l)}
                        className="block w-full truncate rounded bg-blue-100 px-1 py-0.5 text-left text-[10px] font-semibold text-[#103492] hover:bg-blue-200"
                      >
                        {l.name}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scheduled List */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <CalendarIcon className="h-4 w-4 text-[#103492]" />
            <span>Scheduled Visits &amp; Calls</span>
          </div>

          {appointments.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No upcoming visits or reminders.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {appointments.map((lead) => (
                <li
                  key={lead.id}
                  onClick={() => onOpenLead(lead)}
                  className="cursor-pointer rounded-xl border border-slate-200 p-3 transition hover:border-[#103492]/40 hover:bg-blue-50/30"
                >
                  <div className="text-xs font-bold text-[#103492]">
                    {formatShortDateTime(lead.appointment_at || lead.follow_up_at)}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900">
                    {lead.name} — {lead.property_label}
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3 w-3" />
                    <span>{lead.phone}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
