import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase';
import { canAccessLead, getCrmAccess, requireCrmUser } from '@/lib/lead-utils';
import {
  createLocalActivity,
  createLocalRecording,
  LOCAL_RECORDINGS_DIR,
  readLocalDb,
  writeLocalDb,
} from '@/lib/local-store';

const MAX_BYTES = 25 * 1024 * 1024; // 25 MB
const STORAGE_BUCKET = 'lead-recordings';

function safeFileName(original: string): string {
  const cleaned = original.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.slice(-80) || 'recording.webm';
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const useSupabase = isSupabaseAdminConfigured();
  let userEmail = 'local-admin';
  let recAccess = null;
  if (useSupabase) {
    const user = await requireCrmUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    recAccess = getCrmAccess(user);
    if (recAccess.role === 'none') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    userEmail = user.email || 'consultant';
  }

  const { id } = await context.params;
  if (useSupabase && recAccess && recAccess.role !== 'admin') {
    const supabaseCheck = getSupabaseAdmin();
    const { data: targetLead } = await supabaseCheck
      .from('leads')
      .select('assigned_to')
      .eq('id', id)
      .maybeSingle();
    if (!targetLead || !canAccessLead(recAccess, targetLead.assigned_to)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }
  const form = await req.formData();
  const file = form.get('audio');
  const note = String(form.get('note') || '').trim();

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: 'Recording must be between 1 byte and 25 MB' },
      { status: 400 },
    );
  }

  const mimeType = file.type || 'audio/mpeg';
  const originalName = safeFileName(file.name || 'recording.mp3');
  const storedName = `${id}-${crypto.randomUUID().slice(0, 8)}-${originalName}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  if (!useSupabase) {
    const db = readLocalDb();
    const lead = db.leads.find((l) => l.id === id);
    if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

    fs.mkdirSync(LOCAL_RECORDINGS_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOCAL_RECORDINGS_DIR, storedName), buffer);

    const fileUrl = `/api/recordings/${encodeURIComponent(storedName)}`;
    const recording = createLocalRecording(db, {
      lead_id: id,
      file_name: file.name || originalName,
      storage_path: storedName,
      file_url: fileUrl,
      mime_type: mimeType,
      size_bytes: file.size,
      note,
      created_by: userEmail,
    });

    const activity = createLocalActivity(
      db,
      id,
      'recording',
      note
        ? `Uploaded voice recording (${file.name}): ${note}`
        : `Uploaded voice recording (${file.name})`,
      { recordingId: recording.id, fileUrl },
    );

    lead.updated_at = new Date().toISOString();
    writeLocalDb(db);

    return NextResponse.json({ recording, activity }, { status: 201 });
  }

  const supabase = getSupabaseAdmin();
  const { data: lead } = await supabase
    .from('leads')
    .select('id')
    .eq('id', id)
    .single();
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

  const storagePath = `${id}/${storedName}`;
  let { error: uploadErr } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, buffer, { contentType: mimeType, upsert: false });

  // Only create bucket on-demand if missing (avoids listing buckets on every upload)
  if (uploadErr && uploadErr.message.toLowerCase().includes('bucket')) {
    await supabase.storage.createBucket(STORAGE_BUCKET, { public: true });
    const retry = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, buffer, { contentType: mimeType, upsert: false });
    uploadErr = retry.error;
  }

  if (uploadErr) {
    return NextResponse.json({ error: uploadErr.message }, { status: 500 });
  }

  const { data: pub } = supabase.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(storagePath);

  const { data: recording, error: recErr } = await supabase
    .from('lead_recordings')
    .insert({
      lead_id: id,
      file_name: file.name || originalName,
      storage_path: storagePath,
      file_url: pub.publicUrl,
      mime_type: mimeType,
      size_bytes: file.size,
      note,
      created_by: userEmail,
    })
    .select('*')
    .single();

  if (recErr || !recording) {
    return NextResponse.json(
      { error: recErr?.message || 'Failed to save recording record' },
      { status: 500 },
    );
  }

  const { data: activity } = await supabase
    .from('lead_activities')
    .insert({
      lead_id: id,
      type: 'recording',
      message: note
        ? `Uploaded voice recording (${file.name}): ${note}`
        : `Uploaded voice recording (${file.name})`,
      payload: { recordingId: recording.id, fileUrl: pub.publicUrl },
    })
    .select('*')
    .single();

  await supabase
    .from('leads')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', id);

  return NextResponse.json({ recording, activity }, { status: 201 });
}
