import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';
import {
  buildCorsHeaders,
  buildLeadSummary,
  buildPropertyLabel,
  computeLeadPriority,
  getCrmAccess,
  higherPriority,
  normalizePhone,
  normalizeSource,
  requireCrmUser,
  validateEmail,
} from '@/lib/lead-utils';
import { createLocalActivity, readLocalDb, writeLocalDb } from '@/lib/local-store';
import { checkRateLimit } from '@/lib/rate-limit';
import type { LeadPriority, LeadRecord, WebsiteLeadPayload } from '@/types/lead';

export async function OPTIONS(req: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(req.headers.get('origin')),
  });
}

export async function GET(req: Request) {
  const useSupabase = isSupabaseAdminConfigured();

  let access: { role: 'admin' | 'caller'; callerName: string | null } = {
    role: 'admin',
    callerName: 'Raghavendra',
  };

  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const resolved = getCrmAccess(user);
    if (resolved.role === 'none') {
      return NextResponse.json(
        { error: 'Account has no CRM role assigned. Contact admin.' },
        { status: 403 },
      );
    }
    access = { role: resolved.role, callerName: resolved.callerName };
  }

  const { searchParams } = new URL(req.url);
  const source = searchParams.get('source');
  const status = searchParams.get('status');
  const q = searchParams.get('q')?.trim().toLowerCase();

  if (!useSupabase) {
    const db = readLocalDb();
    let rows = [...db.leads].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
    );
    if (source && source !== 'all') rows = rows.filter((r) => r.source === source);
    if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
    if (q) {
      rows = rows.filter((r) =>
        `${r.name} ${r.phone} ${r.property_label} ${r.email || ''} ${r.summary}`
          .toLowerCase()
          .includes(q),
      );
    }
    return NextResponse.json({ leads: rows, mode: 'local' });
  }

  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('leads')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(200);

  if (source && source !== 'all') query = query.eq('source', source);
  if (status && status !== 'all') query = query.eq('status', status);
  // Strict server-side isolation: callers can ONLY read their own assigned leads
  if (access.role === 'caller' && access.callerName) {
    query = query.eq('assigned_to', access.callerName);
  }
  if (q) {
    const safeQ = q.replace(/[,()*%]/g, '').trim();
    if (safeQ) {
      query = query.or(
        `name.ilike.%${safeQ}%,phone.ilike.%${safeQ}%,property_label.ilike.%${safeQ}%,summary.ilike.%${safeQ}%`,
      );
    }
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ leads: data ?? [], mode: 'supabase', access });
}

export async function POST(req: Request) {
  const cors = buildCorsHeaders(req.headers.get('origin'));
  const useSupabase = isSupabaseAdminConfigured();

  // Allow either X-Site-Key (website) OR authenticated CRM user (manual "+ Add Lead")
  const expectedKey = process.env.CRM_SITE_KEY || '';
  const siteKey = req.headers.get('x-site-key') || '';
  const hasAuth = Boolean(req.headers.get('authorization'));
  if (useSupabase && !hasAuth && expectedKey) {
    const a = Buffer.from(siteKey);
    const b = Buffer.from(expectedKey);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: 'Invalid site key' }, { status: 401, headers: cors });
    }
  }
  let postCallerName: string | null = null;
  if (useSupabase && hasAuth) {
    const user = await requireCrmUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: cors });
    }
    const resolved = getCrmAccess(user);
    if (resolved.role === 'none') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: cors });
    }
    if (resolved.role === 'caller') {
      postCallerName = resolved.callerName;
    }
  }

  if (!hasAuth) {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rl = checkRateLimit(`ingest:${ip}`, 15, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again shortly.' },
        {
          status: 429,
          headers: { ...cors, 'Retry-After': String(rl.retryAfterSec) },
        },
      );
    }
  }

  let body: WebsiteLeadPayload;
  try {
    body = (await req.json()) as WebsiteLeadPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400, headers: cors });
  }

  if (body.company_website && body.company_website.trim() !== '') {
    return NextResponse.json({ accepted: true }, { status: 202, headers: cors });
  }

  // Silent bot speed-check: reject automated submissions sent < 1.2s after form mount
  if (
    body.formType !== 'manual' &&
    typeof body.formLoadedAt === 'number' &&
    Date.now() - body.formLoadedAt < 1200
  ) {
    return NextResponse.json({ accepted: true }, { status: 202, headers: cors });
  }

  const trimmedName = (body.name || '').trim();
  if (trimmedName.length < 2 || trimmedName.length > 80 || !/[a-zA-Z]{2,}/.test(trimmedName)) {
    return NextResponse.json({ error: 'Please enter a valid name (2–80 characters).' }, { status: 400, headers: cors });
  }

  if (!body.phone?.trim()) {
    return NextResponse.json({ error: 'Name and phone are required' }, { status: 400, headers: cors });
  }

  if (body.formType !== 'manual' && body.consent !== true) {
    return NextResponse.json({ error: 'Consent is required' }, { status: 400, headers: cors });
  }

  const source = normalizeSource(body.formType);
  const {
    display: phoneDisplay,
    normalized: phoneNormalized,
    valid: phoneValid,
    error: phoneError,
  } = normalizePhone(body.phone, body.countryCode);

  if (!phoneValid) {
    return NextResponse.json({ error: phoneError || 'Invalid phone number' }, { status: 400, headers: cors });
  }

  const emailCheck = validateEmail(body.email);
  if (!emailCheck.valid) {
    return NextResponse.json({ error: emailCheck.error || 'Invalid email address' }, { status: 400, headers: cors });
  }

  // Per-phone burst throttle (blocks bot IP rotation targeting one number)
  if (!hasAuth) {
    const phoneRl = checkRateLimit(`phone:${phoneNormalized}`, 3, 10 * 60_000);
    if (!phoneRl.allowed) {
      return NextResponse.json(
        { error: 'We already received your enquiry. Our team will reach out shortly.' },
        {
          status: 429,
          headers: { ...cors, 'Retry-After': String(phoneRl.retryAfterSec) },
        },
      );
    }
  }

  const propertyLabel = buildPropertyLabel(source, body);
  const summary = buildLeadSummary(source, body);
  const priority = computeLeadPriority(source, body);
  const details: Record<string, unknown> = {
    ...(body.projectId && { projectId: body.projectId }),
    ...(body.projectName && { projectName: body.projectName }),
    ...(body.location && { location: body.location }),
    ...(body.budgetRange && { budgetRange: body.budgetRange }),
    ...(body.leadTemp && { leadTemp: body.leadTemp }),
    ...(body.bhk && { bhk: body.bhk }),
    ...(body.propertyType && { propertyType: body.propertyType }),
    ...(body.message && { message: body.message }),
    ...(body.page && { page: body.page }),
    ...(body.utm && { utm: body.utm }),
  };

  if (!useSupabase) {
    const db = readLocalDb();
    const existing = db.leads.find((l) => l.phone_normalized === phoneNormalized);
    const now = new Date().toISOString();

    if (existing) {
      existing.name = existing.name || body.name.trim();
      existing.email = existing.email || body.email?.trim() || null;
      existing.source = source;
      existing.property_label =
        propertyLabel !== 'Hyderabad Advisory' ? propertyLabel : existing.property_label;
      existing.summary =
        summary.length >= (existing.summary || '').length ? summary : existing.summary;
      existing.priority = higherPriority(existing.priority, priority);
      existing.details = { ...(existing.details || {}), ...details };
      existing.updated_at = now;
      createLocalActivity(
        db,
        existing.id,
        'enquiry',
        `New ${source.replace('_', ' ')}: ${summary}`,
        details,
      );
      writeLocalDb(db);
      return NextResponse.json(
        { accepted: true, lead: existing, leadId: existing.id, deduplicated: true },
        { status: 202, headers: cors },
      );
    }

    const newLead: LeadRecord = {
      id: crypto.randomUUID(),
      name: body.name.trim(),
      phone: phoneDisplay,
      phone_normalized: phoneNormalized,
      email: body.email?.trim() || null,
      source,
      property_label: propertyLabel,
      summary,
      priority,
      status: 'new',
      call_outcome: 'not_contacted',
      follow_up_at: null,
      appointment_at: null,
      notes: '',
      details,
      created_at: now,
      updated_at: now,
    };
    db.leads.unshift(newLead);
    createLocalActivity(
      db,
      newLead.id,
      'enquiry',
      `Initial ${source.replace('_', ' ')}: ${summary}`,
      details,
    );
    writeLocalDb(db);
    return NextResponse.json(
      { accepted: true, lead: newLead, leadId: newLead.id, deduplicated: false },
      { status: 202, headers: cors },
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from('leads')
    .select('*')
    .eq('phone_normalized', phoneNormalized)
    .maybeSingle();

  if (existing) {
    const mergedDetails = {
      ...(existing.details || {}),
      ...details,
    };
    const nextPriority = higherPriority(
      (existing.priority as LeadPriority) || 'normal',
      priority,
    );

    // Keep the original caller on duplicate enquiries so there is zero confusion.
    // Only assign a caller if the existing row had none yet.
    let nextAssignedTo: string | null | undefined = existing.assigned_to;
    if (!nextAssignedTo) {
      const { data: rrCaller } = await supabase.rpc('claim_next_caller');
      if (typeof rrCaller === 'string' && rrCaller) {
        nextAssignedTo = rrCaller;
      }
    }

    const { data: updated, error: updateErr } = await supabase
      .from('leads')
      .update({
        name: existing.name || body.name.trim(),
        email: existing.email || body.email?.trim() || null,
        source,
        property_label:
          propertyLabel !== 'Hyderabad Advisory' ? propertyLabel : existing.property_label,
        summary:
          summary.length >= (existing.summary || '').length ? summary : existing.summary,
        priority: nextPriority,
        ...(nextAssignedTo ? { assigned_to: nextAssignedTo } : {}),
        details: mergedDetails,
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select('*')
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500, headers: cors });
    }

    await supabase.from('lead_activities').insert({
      lead_id: existing.id,
      type: 'enquiry',
      message: `New ${source.replace('_', ' ')}: ${summary}`,
      payload: details,
    });

    return NextResponse.json(
      { accepted: true, lead: updated, leadId: existing.id, deduplicated: true },
      { status: 202, headers: cors },
    );
  }

  // If a sales caller manually adds their own walk-in lead, keep it assigned to them.
  // Otherwise atomically claim the next caller in round-robin order (Vamshi -> Gopi -> Raghavendra).
  let assignedTo: string | null = postCallerName;
  if (!assignedTo) {
    try {
      const { data: rrCaller } = await supabase.rpc('claim_next_caller');
      if (typeof rrCaller === 'string' && rrCaller) {
        assignedTo = rrCaller;
      }
    } catch {
      // Graceful fallback if round_robin_migration.sql has not been run yet
    }
  }

  const insertPayload: Record<string, unknown> = {
    name: body.name.trim(),
    phone: phoneDisplay,
    phone_normalized: phoneNormalized,
    email: body.email?.trim() || null,
    source,
    property_label: propertyLabel,
    summary,
    priority,
    status: 'new',
    call_outcome: 'not_contacted',
    details,
  };
  if (assignedTo) {
    insertPayload.assigned_to = assignedTo;
  }

  const { data: created, error: insertErr } = await supabase
    .from('leads')
    .insert(insertPayload)
    .select('*')
    .single();

  if (insertErr || !created) {
    return NextResponse.json(
      { error: insertErr?.message || 'Failed to save lead' },
      { status: 500, headers: cors },
    );
  }

  await supabase.from('lead_activities').insert({
    lead_id: created.id,
    type: 'enquiry',
    message: `Initial ${source.replace('_', ' ')}: ${summary}`,
    payload: details,
  });

  return NextResponse.json(
    { accepted: true, lead: created, leadId: created.id, deduplicated: false },
    { status: 202, headers: cors },
  );
}
