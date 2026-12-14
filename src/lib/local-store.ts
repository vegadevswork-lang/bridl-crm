import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  CallOutcome,
  LeadActivity,
  LeadRecording,
  LeadRecord,
  LeadStatus,
} from '@/types/lead';
import { deriveLeadStatus, sameTimestamp } from './lead-utils';

interface LocalDb {
  leads: LeadRecord[];
  activities: LeadActivity[];
  recordings?: LeadRecording[];
}

const DATA_DIR = path.join(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'leads.json');
export const LOCAL_RECORDINGS_DIR = path.join(DATA_DIR, 'recordings');

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

function hoursAhead(h: number): string {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}

function seedData(): LocalDb {
  const l1 = '11111111-1111-4111-8111-111111111101';
  const l2 = '11111111-1111-4111-8111-111111111102';
  const l3 = '11111111-1111-4111-8111-111111111103';
  const l4 = '11111111-1111-4111-8111-111111111104';
  const l5 = '11111111-1111-4111-8111-111111111105';

  const leads: LeadRecord[] = [
    {
      id: l1,
      name: 'Rahul Sharma',
      phone: '+91 9876543210',
      phone_normalized: '919876543210',
      email: 'rahul.sharma@example.com',
      source: 'project_enquiry',
      property_label: 'Brigade Barcelona',
      summary: 'Brigade Barcelona · Kokapet',
      priority: 'hot',
      status: 'new',
      call_outcome: 'not_contacted',
      follow_up_at: null,
      appointment_at: null,
      notes: '',
      details: {
        projectId: 'brigade-barcelona',
        projectName: 'Brigade Barcelona',
        location: 'Kokapet',
        page: '/projects/brigade-barcelona',
      },
      created_at: hoursAgo(1),
      updated_at: hoursAgo(1),
    },
    {
      id: l2,
      name: 'Priya Nair',
      phone: '+91 9988776655',
      phone_normalized: '919988776655',
      email: 'priya.nair@example.com',
      source: 'consultation',
      property_label: 'Kokapet (3 BHK)',
      summary: 'Apartments · 3 BHK · ₹1.3 Cr – ₹3 Cr · Kokapet',
      priority: 'warm',
      status: 'follow_up',
      call_outcome: 'call_later',
      follow_up_at: hoursAhead(3),
      appointment_at: null,
      notes: 'Looking for 3 BHK in Kokapet, budget around ₹2.5 Cr.',
      details: {
        propertyType: 'Apartments',
        bhk: '3 BHK',
        budgetRange: '1.3-3',
        location: 'Kokapet',
        page: '/contact',
      },
      created_at: hoursAgo(5),
      updated_at: hoursAgo(3),
    },
    {
      id: l3,
      name: 'Arjun Kumar',
      phone: '+91 9849012345',
      phone_normalized: '919849012345',
      email: 'arjun.k@example.com',
      source: 'project_enquiry',
      property_label: 'Prestige Golden Grove',
      summary: 'Prestige Golden Grove · Tellapur',
      priority: 'hot',
      status: 'appointment',
      call_outcome: 'interested',
      follow_up_at: hoursAhead(20),
      appointment_at: hoursAhead(22),
      notes: 'Confirmed site visit with family for 3 BHK sample flat.',
      details: {
        projectId: 'prestige-golden-grove',
        projectName: 'Prestige Golden Grove',
        location: 'Tellapur',
        page: '/projects/prestige-golden-grove',
      },
      created_at: hoursAgo(26),
      updated_at: hoursAgo(10),
    },
    {
      id: l4,
      name: 'Karthik Reddy',
      phone: '+91 9123456780',
      phone_normalized: '919123456780',
      email: null,
      source: 'callback',
      property_label: "Silpa's RV Vibhuman",
      summary: 'Chatbot: 2 BHK in Kondapur',
      priority: 'warm',
      status: 'follow_up',
      call_outcome: 'not_picked',
      follow_up_at: hoursAhead(5),
      appointment_at: null,
      notes: 'Tried once, no answer. Call back in evening.',
      details: {
        message: '2 BHK in Kondapur',
        page: '/',
      },
      created_at: hoursAgo(8),
      updated_at: hoursAgo(6),
    },
    {
      id: l5,
      name: 'Vikram Rao',
      phone: '+91 9000112233',
      phone_normalized: '919000112233',
      email: 'vikram.rao@example.com',
      source: 'consultation',
      property_label: 'Godrej Epoque, Neopolis',
      summary: 'Apartments · 4 BHK · ₹3 Cr – ₹6 Cr · Kokapet',
      priority: 'hot',
      status: 'closed',
      call_outcome: 'deal_won',
      follow_up_at: null,
      appointment_at: hoursAgo(48),
      notes: 'Booked 4 BHK East-facing unit in Tower 1.',
      details: {
        propertyType: 'Apartments',
        bhk: '4 BHK',
        budgetRange: '3-6',
        location: 'Kokapet',
        page: '/contact',
      },
      created_at: hoursAgo(96),
      updated_at: hoursAgo(24),
    },
  ];

  const activities: LeadActivity[] = [
    {
      id: '22222222-2222-4222-8222-222222222201',
      lead_id: l1,
      type: 'enquiry',
      message: 'Initial project enquiry: Brigade Barcelona · Kokapet',
      payload: leads[0].details,
      created_at: hoursAgo(1),
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      lead_id: l2,
      type: 'enquiry',
      message: 'Initial consultation: Apartments · 3 BHK · ₹1.3 Cr – ₹3 Cr · Kokapet',
      payload: leads[1].details,
      created_at: hoursAgo(5),
    },
    {
      id: '22222222-2222-4222-8222-222222222203',
      lead_id: l3,
      type: 'appointment',
      message: 'Site visit booked for Prestige Golden Grove',
      payload: {},
      created_at: hoursAgo(10),
    },
  ];

  return { leads, activities, recordings: [] };
}

function normalizeLegacyLead(l: LeadRecord): LeadRecord {
  const rawStatus = l.status as string;
  let status: LeadStatus = l.status;
  if (rawStatus === 'contacted') status = 'follow_up';
  if (rawStatus === 'site_visit') status = 'appointment';

  const details = l.details || {};
  const propertyLabel =
    l.property_label ||
    (typeof details.projectName === 'string' && details.projectName) ||
    (typeof details.location === 'string' && details.bhk
      ? `${details.location} (${details.bhk})`
      : l.summary);

  return {
    ...l,
    status,
    property_label: propertyLabel,
    call_outcome: l.call_outcome || 'not_contacted',
    appointment_at: l.appointment_at ?? null,
  };
}

export function readLocalDb(): LocalDb {
  if (!fs.existsSync(DATA_FILE)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const seeded = seedData();
    fs.writeFileSync(DATA_FILE, JSON.stringify(seeded, null, 2), 'utf8');
    return seeded;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  const parsed = JSON.parse(raw) as LocalDb;
  parsed.leads = (parsed.leads || []).map(normalizeLegacyLead);
  return parsed;
}

export function writeLocalDb(db: LocalDb): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export function createLocalActivity(
  db: LocalDb,
  leadId: string,
  type: LeadActivity['type'],
  message: string,
  payload: Record<string, unknown> = {},
): LeadActivity {
  const act: LeadActivity = {
    id: crypto.randomUUID(),
    lead_id: leadId,
    type,
    message,
    payload,
    created_at: new Date().toISOString(),
  };
  db.activities.unshift(act);
  return act;
}

export function createLocalRecording(
  db: LocalDb,
  recording: Omit<LeadRecording, 'id' | 'created_at'>,
): LeadRecording {
  if (!db.recordings) db.recordings = [];
  const rec: LeadRecording = {
    ...recording,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  db.recordings.unshift(rec);
  return rec;
}

export function updateLocalLeadFields(
  db: LocalDb,
  lead: LeadRecord,
  patch: {
    status?: LeadStatus;
    call_outcome?: CallOutcome;
    follow_up_at?: string | null;
    appointment_at?: string | null;
    notes?: string;
    property_label?: string;
  },
): { lead: LeadRecord; changed: boolean } {
  const prevStatus = lead.status;
  const nextOutcome = patch.call_outcome ?? lead.call_outcome;
  const nextFollowUp =
    patch.follow_up_at !== undefined ? patch.follow_up_at : lead.follow_up_at;
  const nextAppt =
    patch.appointment_at !== undefined ? patch.appointment_at : lead.appointment_at;
  const nextNotes = patch.notes !== undefined ? patch.notes : lead.notes;
  const nextProp =
    patch.property_label !== undefined ? patch.property_label : lead.property_label;

  const derivedStatus = deriveLeadStatus({
    call_outcome: nextOutcome,
    follow_up_at: nextFollowUp,
    appointment_at: nextAppt,
  });

  const changed =
    nextOutcome !== lead.call_outcome ||
    !sameTimestamp(nextFollowUp, lead.follow_up_at) ||
    !sameTimestamp(nextAppt, lead.appointment_at) ||
    nextNotes !== lead.notes ||
    nextProp !== lead.property_label ||
    derivedStatus !== lead.status;

  if (!changed) {
    return { lead, changed: false };
  }

  lead.call_outcome = nextOutcome;
  lead.follow_up_at = nextFollowUp;
  lead.appointment_at = nextAppt;
  lead.notes = nextNotes;
  lead.property_label = nextProp;
  lead.status = derivedStatus;
  lead.updated_at = new Date().toISOString();

  if (lead.status !== prevStatus) {
    createLocalActivity(
      db,
      lead.id,
      lead.status === 'appointment' ? 'appointment' : 'status_change',
      `Status auto-updated from ${prevStatus} to ${lead.status}`,
      { from: prevStatus, to: lead.status, by: 'auto' },
    );
  }
  return { lead, changed: true };
}
