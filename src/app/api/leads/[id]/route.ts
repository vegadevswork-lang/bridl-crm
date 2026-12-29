import { NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';
import {
  canAccessLead,
  deriveLeadStatus,
  getCrmAccess,
  isValidIsoOrNull,
  isValidOutcome,
  requireCrmUser,
  sameTimestamp,
  type CrmAccess,
} from '@/lib/lead-utils';
import {
  createLocalActivity,
  readLocalDb,
  updateLocalLeadFields,
  writeLocalDb,
} from '@/lib/local-store';
import { SALES_CALLERS } from '@/lib/crm-constants';
import type { CallOutcome, LeadStatus } from '@/types/lead';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  let access: CrmAccess | null = null;
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    access = getCrmAccess(user);
    if (access.role === 'none') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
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
  if (access && !canAccessLead(access, lead.assigned_to)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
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
  let patchAccess: CrmAccess | null = null;
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    patchAccess = getCrmAccess(user);
    if (patchAccess.role === 'none') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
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
    assigned_to?: string | null;
  };

  if (body.call_outcome !== undefined && !isValidOutcome(body.call_outcome)) {
    return NextResponse.json({ error: 'Invalid call_outcome' }, { status: 400 });
  }
  if (body.follow_up_at !== undefined && !isValidIsoOrNull(body.follow_up_at)) {
    return NextResponse.json({ error: 'Invalid follow_up_at timestamp' }, { status: 400 });
  }
  if (body.appointment_at !== undefined && !isValidIsoOrNull(body.appointment_at)) {
    return NextResponse.json({ error: 'Invalid appointment_at timestamp' }, { status: 400 });
  }
  if (body.notes !== undefined && (typeof body.notes !== 'string' || body.notes.length > 5000)) {
    return NextResponse.json({ error: 'Notes must be under 5000 characters' }, { status: 400 });
  }

  if (!useSupabase) {
    const db = readLocalDb();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
    const { lead: updated, changed } = updateLocalLeadFields(db, lead, body);
    if (changed) writeLocalDb(db);
    return NextResponse.json({ lead: updated, unchanged: !changed });
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from('leads')
    .select('*')
    .eq('id', id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }
  if (patchAccess && !canAccessLead(patchAccess, existing.assigned_to)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (body.assigned_to !== undefined && patchAccess && patchAccess.role !== 'admin') {
    return NextResponse.json({ error: 'Only admin can reassign leads' }, { status: 403 });
  }

  const nextOutcome = (body.call_outcome ?? existing.call_outcome) as CallOutcome;
  const nextFollowUp =
    body.follow_up_at !== undefined ? body.follow_up_at : existing.follow_up_at;
  const nextAppointment =
    body.appointment_at !== undefined ? body.appointment_at : existing.appointment_at;
  const nextNotes = body.notes !== undefined ? body.notes : existing.notes;
  const nextProperty =
    body.property_label !== undefined ? body.property_label : existing.property_label;
  const nextAssignedTo =
    body.assigned_to !== undefined ? body.assigned_to || null : existing.assigned_to || null;

  if (
    body.assigned_to !== undefined &&
    body.assigned_to !== null &&
    body.assigned_to !== '' &&
    !(SALES_CALLERS as readonly string[]).includes(body.assigned_to)
  ) {
    return NextResponse.json({ error: 'Invalid caller assignment' }, { status: 400 });
  }

  const derivedStatus = deriveLeadStatus({
    call_outcome: nextOutcome,
    follow_up_at: nextFollowUp,
    appointment_at: nextAppointment,
  });

  const hasChanges =
    nextOutcome !== existing.call_outcome ||
    !sameTimestamp(nextFollowUp, existing.follow_up_at) ||
    !sameTimestamp(nextAppointment, existing.appointment_at) ||
    nextNotes !== existing.notes ||
    nextProperty !== existing.property_label ||
    nextAssignedTo !== (existing.assigned_to || null) ||
    derivedStatus !== existing.status;

  // Short-circuit: zero DB writes when nothing actually changed
  if (!hasChanges) {
    return NextResponse.json({ lead: existing, unchanged: true });
  }

  const updates: Record<string, unknown> = {
    status: derivedStatus,
    updated_at: new Date().toISOString(),
  };
  if (body.call_outcome !== undefined) updates.call_outcome = body.call_outcome;
  if (body.follow_up_at !== undefined) updates.follow_up_at = body.follow_up_at;
  if (body.appointment_at !== undefined) updates.appointment_at = body.appointment_at;
  if (body.notes !== undefined) updates.notes = body.notes;
  if (body.property_label !== undefined) updates.property_label = body.property_label;
  if (body.assigned_to !== undefined) updates.assigned_to = nextAssignedTo;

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
  let noteAccess: CrmAccess | null = null;
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    noteAccess = getCrmAccess(user);
    if (noteAccess.role === 'none') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    userEmail = user.email || 'admin';
  }

  const { id } = await context.params;
  if (useSupabase && noteAccess && noteAccess.role !== 'admin') {
    const supabaseCheck = getSupabaseAdmin();
    const { data: targetLead } = await supabaseCheck
      .from('leads')
      .select('assigned_to')
      .eq('id', id)
      .maybeSingle();
    if (!targetLead || !canAccessLead(noteAccess, targetLead.assigned_to)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }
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
