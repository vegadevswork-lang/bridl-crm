import type { CallOutcome, LeadSource, LeadStatus } from '@/types/lead';

export const STATUS_META: Record<
  LeadStatus,
  { label: string; badge: string }
> = {
  new: {
    label: 'New Lead',
    badge: 'bg-blue-50 text-[#103492] border-blue-200',
  },
  follow_up: {
    label: 'Follow-up',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  appointment: {
    label: 'Appointment',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  closed: {
    label: 'Closed',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

export const OUTCOME_META: Record<
  CallOutcome,
  { label: string; badge: string }
> = {
  not_contacted: {
    label: 'Not Contacted',
    badge: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  },
  interested: {
    label: 'Interested',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  not_picked: {
    label: 'Not Picked',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  call_later: {
    label: 'Call Later',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  not_interested: {
    label: 'Not Interested',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  deal_won: {
    label: 'Deal Won',
    badge: 'bg-blue-50 text-[#103492] border-blue-200',
  },
};

export const SOURCE_META: Record<LeadSource, string> = {
  project_enquiry: 'Project Enquiry',
  consultation: 'Consultation',
  callback: 'Chatbot',
  manual: 'Manual Entry',
};

export const REAL_PROPERTIES = [
  {
    id: 'brigade-barcelona',
    name: 'Brigade Barcelona',
    locality: 'Kokapet',
    builder: 'Brigade Group',
    specs: '3 & 4 BHK · 2,790 - 3,764 sq. ft.',
    rera: 'P02400011156',
  },
  {
    id: 'prestige-golden-grove',
    name: 'Prestige Golden Grove',
    locality: 'Tellapur',
    builder: 'Prestige Group',
    specs: '2, 3 & 4 BHK · 1,169 - 3,013 sq. ft.',
    rera: 'P01100010708',
  },
  {
    id: 'godrej-epoque-neopolis',
    name: 'Godrej Epoque, Neopolis',
    locality: 'Kokapet',
    builder: 'Godrej Properties',
    specs: '3 & 4 BHK · 1,960 - 3,236 sq. ft.',
    rera: 'On Request',
  },
  {
    id: 'silpas-rv-vibhuman',
    name: "Silpa's RV Vibhuman",
    locality: 'Kondapur',
    builder: 'RV Silpa Homes',
    specs: '2 & 3 BHK · 1,314 - 1,863 sq. ft.',
    rera: 'P02400004756',
  },
];

export function formatShortDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}
