-- Run this once in Supabase Dashboard -> SQL Editor

create extension if not exists pgcrypto;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  phone_normalized text not null unique,
  email text,
  source text not null check (source in ('project_enquiry', 'consultation', 'callback', 'whatsapp', 'instagram', 'meta_ads', 'manual')),
  property_label text not null default 'Hyderabad Advisory',
  summary text not null,
  priority text not null default 'warm' check (priority in ('hot', 'warm', 'normal')),
  status text not null default 'new' check (status in ('new', 'follow_up', 'appointment', 'closed')),
  call_outcome text not null default 'not_contacted' check (call_outcome in ('not_contacted', 'interested', 'not_picked', 'call_later', 'not_interested', 'deal_won')),
  follow_up_at timestamptz,
  appointment_at timestamptz,
  assigned_to text,
  notes text default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_leads_updated_at on public.leads (updated_at desc);
create index if not exists idx_leads_source on public.leads (source);
create index if not exists idx_leads_status on public.leads (status);

create table if not exists public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  type text not null check (type in ('enquiry', 'note', 'status_change', 'recording', 'appointment')),
  message text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_activities_lead_id on public.lead_activities (lead_id, created_at desc);

create table if not exists public.lead_recordings (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  file_url text not null,
  mime_type text not null,
  size_bytes integer not null,
  note text default '',
  created_by text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_lead_recordings_lead_id on public.lead_recordings (lead_id, created_at desc);

alter table public.leads enable row level security;
alter table public.lead_activities enable row level security;
alter table public.lead_recordings enable row level security;
