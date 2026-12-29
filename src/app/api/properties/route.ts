import { NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';
import { requireCrmUser } from '@/lib/lead-utils';

export async function GET(req: Request) {
  const useSupabase = isSupabaseAdminConfigured();
  if (!useSupabase) {
    return NextResponse.json({ properties: [], mode: 'local' });
  }

  const user = await requireCrmUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('properties')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ properties: data ?? [], mode: 'supabase' });
}
