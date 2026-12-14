import { NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';
import { deriveLeadStatus, requireCrmUser } from '@/lib/lead-utils';
import {
  createLocalActivity,
  readLocalDb,
  updateLocalLeadFields,
  writeLocalDb,
} from '@/lib/local-store';
import type { CallOutcome, LeadStatus } from '@/types/lead';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;

  if (!useSupabase) {
    const db = readLocalDb();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    const activities = db.activities
      .filter((a) => a.lead_id === id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const recordings = (db.recordings || [])
      .filter((r) => r.lead_id === id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return NextResponse.json({ lead, activities, recordings });
  }

  const supabase = getSupabaseAdmin();
  const [
    { data: lead, error: leadErr },
    { data: activities, error: actErr },
    { data: recordings },
  ] = await Promise.all([
    supabase.from('leads').select('*').eq('id', id).single(),
    supabase
      .from('lead_activities')
      .select('*')
      .eq('lead_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('lead_recordings')
      .select('*')
      .eq('lead_id', id)
      .order('created_at', { ascending: false }),
  ]);

  if (leadErr || !lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }
  if (actErr) {
    return NextResponse.json({ error: actErr.message }, { status: 500 });
  }

  return NextResponse.json({
    lead,
    activities: activities ?? [],
    recordings: recordings ?? [],
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  let userEmail = 'local-admin';
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    userEmail = user.email || 'admin';
  }

  const { id } = await context.params;
  const body = (await req.json()) as {
    status?: LeadStatus;
    call_outcome?: CallOutcome;
    follow_up_at?: string | null;
    appointment_at?: string | null;
    notes?: string;
    property_label?: string;
  };

  if (!useSupabase) {
    const db = readLocalDb();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    const updated = updateLocalLeadFields(db, lead, body);
    writeLocalDb(db);
    return NextResponse.json({ lead: updated });
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from('leads')
    .select('status, call_outcome, follow_up_at, appointment_at')
    .eq('id', id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  const nextOutcome = (body.call_outcome ?? existing.call_outcome) as CallOutcome;
  const nextFollowUp =
    body.follow_up_at !== undefined ? body.follow_up_at : existing.follow_up_at;
  const nextAppointment =
    body.appointment_at !== undefined ? body.appointment_at : existing.appointment_at;
  const derivedStatus = deriveLeadStatus({
    call_outcome: nextOutcome,
    follow_up_at: nextFollowUp,
    appointment_at: nextAppointment,
  });

  const updates: Record<string, unknown> = {
    status: derivedStatus,
    updated_at: new Date().toISOString(),
  };
  if (body.call_outcome !== undefined) updates.call_outcome = body.call_outcome;
  if (body.follow_up_at !== undefined) updates.follow_up_at = body.follow_up_at;
  if (body.appointment_at !== undefined) updates.appointment_at = body.appointment_at;
  if (body.notes !== undefined) updates.notes = body.notes;
  if (body.property_label !== undefined) updates.property_label = body.property_label;

  const { data: updated, error } = await supabase
    .from('leads')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message || 'Update failed' }, { status: 500 });
  }

  if (derivedStatus !== existing.status) {
    await supabase.from('lead_activities').insert({
      lead_id: id,
      type: derivedStatus === 'appointment' ? 'appointment' : 'status_change',
      message: `Status auto-updated from ${existing.status} to ${derivedStatus}`,
      payload: { from: existing.status, to: derivedStatus, by: userEmail },
    });
  }

  return NextResponse.json({ lead: updated });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  let userEmail = 'local-admin';
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    userEmail = user.email || 'admin';
  }

  const { id } = await context.params;
  const body = (await req.json()) as { note?: string };
  const note = body.note?.trim();
  if (!note) {
    return NextResponse.json({ error: 'Note text is required' }, { status: 400 });
  }

  if (!useSupabase) {
    const db = readLocalDb();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    const activity = createLocalActivity(db, id, 'note', note, { by: userEmail });
    lead.updated_at = new Date().toISOString();
    writeLocalDb(db);
    return NextResponse.json({ activity }, { status: 201 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('lead_activities')
    .insert({
      lead_id: id,
      type: 'note',
      message: note,
      payload: { by: userEmail },
    })
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await supabase
    .from('leads')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', id);

  return NextResponse.json({ activity: data }, { status: 201 });
}
