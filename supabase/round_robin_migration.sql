-- =============================================================================
-- Bridl360 CRM — Atomic Round-Robin Lead Assignment Migration
-- Rotation order: Vamshi -> Gopi -> Raghavendra -> Vamshi ...
-- Run this ONCE in Supabase Dashboard -> SQL Editor.
-- =============================================================================

-- 1. Add assigned_to column to public.leads
alter table public.leads
  add column if not exists assigned_to text;

create index if not exists idx_leads_assigned_to on public.leads (assigned_to);

-- 2. Single-row atomic state table (never resets on Vercel cold starts!)
create table if not exists public.round_robin_state (
  key text primary key,
  agents text[] not null,
  next_index integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.round_robin_state (key, agents, next_index)
values ('sales_caller', array['Vamshi', 'Gopi', 'Raghavendra'], 0)
on conflict (key) do update
  set agents = excluded.agents;

-- 3. Atomic row-locked function: returns next caller and advances pointer in one transaction
create or replace function public.claim_next_caller()
returns text
language plpgsql
security definer
as $$
declare
  v_agents text[];
  v_idx integer;
  v_caller text;
begin
  select agents, next_index
    into v_agents, v_idx
    from public.round_robin_state
   where key = 'sales_caller'
     for update;

  if v_agents is null or array_length(v_agents, 1) is null or array_length(v_agents, 1) = 0 then
    return null;
  end if;

  -- Postgres arrays are 1-indexed
  v_caller := v_agents[(v_idx % array_length(v_agents, 1)) + 1];

  update public.round_robin_state
     set next_index = (v_idx + 1) % array_length(v_agents, 1),
         updated_at = now()
   where key = 'sales_caller';

  return v_caller;
end;
$$;

alter table public.round_robin_state enable row level security;
grant select, insert, update on public.round_robin_state to service_role;
grant execute on function public.claim_next_caller() to service_role;
