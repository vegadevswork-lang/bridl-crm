import type { LeadRecord } from '@/types/lead';

function toCalendarTimestamp(iso: string): string {
  const d = new Date(iso);
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function buildEventContent(lead: LeadRecord, kind: 'follow_up' | 'appointment') {
  const location =
    (typeof lead.details?.location === 'string' && lead.details.location.trim()) ||
    lead.property_label ||
    'Hyderabad';
  const title =
    kind === 'appointment'
      ? `Site Visit: ${lead.name} (${location})`
      : `Follow-up: ${lead.name} (${location})`;
  const detailsLines = [
    `Lead: ${lead.name}`,
    `Phone: ${lead.phone}`,
    `Property / Location: ${location}`,
    lead.summary ? `Requirement: ${lead.summary}` : '',
    lead.notes ? `Notes: ${lead.notes}` : '',
  ].filter(Boolean);

  return { title, description: detailsLines.join('\n'), location };
}

export function buildGoogleCalendarUrl(
  lead: LeadRecord,
  isoStart: string,
  kind: 'follow_up' | 'appointment',
): string {
  const start = new Date(isoStart);
  const end = new Date(start.getTime() + 30 * 60_000);
  const { title, description, location } = buildEventContent(lead, kind);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${toCalendarTimestamp(start.toISOString())}/${toCalendarTimestamp(end.toISOString())}`,
    details: description,
    location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadIcsReminder(
  lead: LeadRecord,
  isoStart: string,
  kind: 'follow_up' | 'appointment',
): void {
  const start = new Date(isoStart);
  const end = new Date(start.getTime() + 30 * 60_000);
  const { title, description, location } = buildEventContent(lead, kind);

  const uid = `${lead.id}-${kind}-${start.getTime()}@bridl360.com`;
  const nowStamp = toCalendarTimestamp(new Date().toISOString());

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Bridl360//CRM Follow-up Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toCalendarTimestamp(start.toISOString())}`,
    `DTEND:${toCalendarTimestamp(end.toISOString())}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(location)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(title)}`,
    'TRIGGER:-PT10M',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(title)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bridl360-${kind}-${lead.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
