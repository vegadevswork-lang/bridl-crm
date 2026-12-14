import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { LOCAL_RECORDINGS_DIR } from '@/lib/local-store';

const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.webm': 'audio/webm',
  '.aac': 'audio/aac',
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const { filename } = await context.params;
  const safe = path.basename(decodeURIComponent(filename));
  const fullPath = path.join(LOCAL_RECORDINGS_DIR, safe);

  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: 'Recording not found' }, { status: 404 });
  }

  const ext = path.extname(safe).toLowerCase();
  const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
  const bytes = fs.readFileSync(fullPath);

  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(bytes.length),
      'Accept-Ranges': 'bytes',
    },
  });
}
