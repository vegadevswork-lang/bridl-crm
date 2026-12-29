import type { CallOutcome, LeadPriority, LeadSource, LeadStatus } from '@/types/lead';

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

export const SALES_CALLERS = ['Vamshi', 'Gopi', 'Raghavendra'] as const;

export const CALLER_BADGE: Record<string, string> = {
  Vamshi: 'bg-violet-50 text-violet-700 border-violet-200',
  Gopi: 'bg-teal-50 text-teal-700 border-teal-200',
  Raghavendra: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export const SOURCE_META: Record<LeadSource, string> = {
  project_enquiry: 'Project Enquiry',
  consultation: 'Consultation',
  callback: 'Chatbot',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  meta_ads: 'Meta Ads',
  manual: 'Manual Entry',
};

export const PRIORITY_META: Record<
  LeadPriority,
  { label: string; badge: string }
> = {
  hot: {
    label: 'Hot',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  warm: {
    label: 'Warm',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  normal: {
    label: 'Cold',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
  },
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
  {
    id: 'candeur-arbora',
    name: 'Candeur Arbora',
    locality: 'Kukatpally',
    builder: 'Candeur Developers',
    specs: '3 BHK · 1,565 - 2,205 sq. ft.',
    rera: 'On Request',
  },
  {
    id: 'alekhya-rise',
    name: 'Alekhya Rise',
    locality: 'Narsingi',
    builder: 'Alekhya Homes',
    specs: '3 & 4 BHK · 3,565 - 6,165 sq. ft.',
    rera: 'P02400004409',
  },
  {
    id: 'myscape-palma',
    name: 'Myscape Palma',
    locality: 'Puppalaguda',
    builder: 'Myscape',
    specs: '3 BHK · 1,930 - 2,600 sq. ft.',
    rera: 'P02400010344',
  },
  {
    id: 'sumadhura-palais-royale',
    name: 'Sumadhura Palais Royale',
    locality: 'Puppalaguda',
    builder: 'Sumadhura Group',
    specs: '4 BHK · 3,800 - 6,610 sq. ft.',
    rera: 'P02400008107',
  },
  {
    id: 'the-roots-by-ramky',
    name: 'The Roots by Ramky',
    locality: 'Shankarpally',
    builder: 'Ramky Estates',
    specs: '4 BHK Villas · 275 & 336 sq. yd.',
    rera: 'P02400011108',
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
