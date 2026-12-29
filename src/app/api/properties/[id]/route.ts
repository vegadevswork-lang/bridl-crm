import { NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';
import { getCrmAccess, requireCrmUser } from '@/lib/lead-utils';
import type { ApprovalStatus } from '@/types/property';

const VALID_APPROVALS = new Set<ApprovalStatus>(['pending', 'approved', 'rejected']);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (getCrmAccess(user).role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }
  }

  const { id } = await context.params;
  let body: { approval_status?: string };
  try {
    body = (await req.json()) as { approval_status?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.approval_status || !VALID_APPROVALS.has(body.approval_status as ApprovalStatus)) {
    return NextResponse.json({ error: 'Invalid approval_status' }, { status: 400 });
  }

  if (!useSupabase) {
    return NextResponse.json({ ok: true, id, approval_status: body.approval_status });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('properties')
    .update({
      approval_status: body.approval_status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ property: data });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (getCrmAccess(user).role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }
  }

  const { id } = await context.params;
  if (!useSupabase) {
    return NextResponse.json({ ok: true, deleted: id });
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('properties').delete().eq('id', id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, deleted: id });
}
