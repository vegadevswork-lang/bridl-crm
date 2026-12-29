import type {
  CallOutcome,
  LeadPriority,
  LeadSource,
  LeadStatus,
  WebsiteLeadPayload,
} from '@/types/lead';
import { getSupabaseAdmin } from './supabase';

export function deriveLeadStatus(fields: {
  call_outcome: CallOutcome;
  follow_up_at: string | null;
  appointment_at: string | null;
}): LeadStatus {
  if (fields.call_outcome === 'deal_won') return 'closed';
  if (fields.appointment_at) return 'appointment';
  if (fields.follow_up_at || fields.call_outcome !== 'not_contacted') {
    return 'follow_up';
  }
  return 'new';
}

export function sameTimestamp(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const ta = new Date(a).getTime();
  const tb = new Date(b).getTime();
  if (Number.isNaN(ta) || Number.isNaN(tb)) return a === b;
  return ta === tb;
}

const VALID_OUTCOMES = new Set<CallOutcome>([
  'not_contacted',
  'interested',
  'not_picked',
  'call_later',
  'not_interested',
  'deal_won',
]);

export function isValidOutcome(v: unknown): v is CallOutcome {
  return typeof v === 'string' && VALID_OUTCOMES.has(v as CallOutcome);
}

export function isValidIsoOrNull(v: unknown): v is string | null {
  if (v === null) return true;
  if (typeof v !== 'string') return false;
  return !Number.isNaN(new Date(v).getTime());
}

const BUDGET_LABELS: Record<string, string> = {
  'under-1.3': 'Under ₹1.3 Cr',
  '1.3-3': '₹1.3 Cr – ₹3 Cr',
  '3-6': '₹3 Cr – ₹6 Cr',
  '6-plus': '₹6 Cr+',
};

export function normalizeSource(formType?: string): LeadSource {
  if (formType === 'project_enquiry') return 'project_enquiry';
  if (formType === 'consultation') return 'consultation';
  if (formType === 'whatsapp') return 'whatsapp';
  if (formType === 'instagram') return 'instagram';
  if (formType === 'meta_ads') return 'meta_ads';
  if (formType === 'manual') return 'manual';
  return 'callback';
}

export function buildPropertyLabel(source: LeadSource, p: WebsiteLeadPayload): string {
  if (p.projectName?.trim()) return p.projectName.trim();
  if (p.projectId?.trim()) return p.projectId.trim();
  const budget = p.budgetRange ? BUDGET_LABELS[p.budgetRange] ?? p.budgetRange : undefined;
  if (source === 'consultation') {
    const parts = [p.location, p.bhk ? `(${p.bhk})` : undefined].filter(Boolean);
    return parts.join(' ') || p.propertyType || 'Hyderabad Consultation';
  }
  if (source === 'instagram' || source === 'whatsapp' || source === 'meta_ads' || p.location?.trim()) {
    if (p.location?.trim()) return p.location.trim();
    if (budget) return budget;
  }
  if (p.message?.trim()) {
    return p.message.trim().slice(0, 40);
  }
  return 'Hyderabad Advisory';
}

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'throwawaymail.com',
  'fakeinbox.com',
  'dispostable.com',
  'getnada.com',
  'maildrop.cc',
  'example.com',
  'test.com',
]);

const FAKE_PHONE_SEQUENCES = new Set([
  '0123456789',
  '1234567890',
  '9876543210',
  '0987654321',
  '6789012345',
  '5432109876',
]);

const COUNTRY_DIGIT_LENGTHS: Record<string, number> = {
  '91': 10,
  '1': 10,
  '44': 10,
  '971': 9,
  '65': 8,
};

export function validateEmail(rawEmail?: string | null): { valid: boolean; email: string | null; error?: string } {
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email) return { valid: true, email: null };
  if (email.length > 120 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) {
    return { valid: false, email: null, error: 'Please enter a valid email address.' };
  }
  const domain = email.split('@')[1] || '';
  if (DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return { valid: false, email: null, error: 'Disposable email addresses are not accepted.' };
  }
  return { valid: true, email };
}

export function normalizePhone(rawPhone: string, countryCode?: string): {
  display: string;
  normalized: string;
  valid: boolean;
  error?: string;
} {
  const cleaned = rawPhone.trim();
  const hasPlus = cleaned.startsWith('+');
  let digits = cleaned.replace(/\D/g, '');
  let ccDigits = (countryCode || '+91').replace(/\D/g, '') || '91';

  if (hasPlus) {
    if (digits.startsWith('91') && digits.length >= 12) {
      ccDigits = '91';
      digits = digits.slice(2);
    } else if (digits.startsWith('971') && digits.length >= 12) {
      ccDigits = '971';
      digits = digits.slice(3);
    } else if (digits.startsWith('44') && digits.length >= 12) {
      ccDigits = '44';
      digits = digits.slice(2);
    } else if (digits.startsWith('65') && digits.length >= 10) {
      ccDigits = '65';
      digits = digits.slice(2);
    } else if (digits.startsWith('1') && digits.length === 11) {
      ccDigits = '1';
      digits = digits.slice(1);
    } else {
      const validE164 = digits.length >= 8 && digits.length <= 15 && !/^(\d)\1+$/.test(digits);
      return {
        display: cleaned,
        normalized: digits,
        valid: validE164,
        error: validE164 ? undefined : 'Please enter a valid international phone number (8–15 digits).',
      };
    }
  } else if (ccDigits === '91') {
    if (digits.length === 11 && digits.startsWith('0')) {
      digits = digits.slice(1);
    } else if (digits.length === 12 && digits.startsWith('91')) {
      digits = digits.slice(2);
    }
  }

  if (ccDigits === '91') {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return {
        display: `+91 ${digits}`,
        normalized: `91${digits}`,
        valid: false,
        error: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
      };
    }
  } else {
    const expectedLen = COUNTRY_DIGIT_LENGTHS[ccDigits];
    if ((expectedLen && digits.length !== expectedLen) || digits.length < 7 || digits.length > 15) {
      return {
        display: `+${ccDigits} ${digits}`,
        normalized: `${ccDigits}${digits}`,
        valid: false,
        error: expectedLen
          ? `Please enter a valid ${expectedLen}-digit phone number for +${ccDigits}.`
          : 'Please enter a valid phone number.',
      };
    }
  }

  if (/^(\d)\1+$/.test(digits) || FAKE_PHONE_SEQUENCES.has(digits)) {
    return {
      display: `+${ccDigits} ${digits}`,
      normalized: `${ccDigits}${digits}`,
      valid: false,
      error: 'Please enter a genuine mobile number.',
    };
  }

  return {
    display: `+${ccDigits} ${digits}`,
    normalized: `${ccDigits}${digits}`,
    valid: true,
  };
}

export function buildLeadSummary(source: LeadSource, p: WebsiteLeadPayload): string {
  if (source === 'project_enquiry') {
    const parts = [p.projectName || p.projectId, p.location].filter(Boolean);
    return parts.join(' · ') || 'Project Enquiry';
  }
  if (source === 'consultation') {
    const budget = p.budgetRange ? BUDGET_LABELS[p.budgetRange] ?? p.budgetRange : undefined;
    const parts = [p.propertyType, p.bhk, budget, p.location].filter(Boolean);
    return parts.join(' · ') || '1-on-1 Consultation';
  }
  if (source === 'instagram' || source === 'whatsapp' || source === 'meta_ads') {
    const budget = p.budgetRange ? BUDGET_LABELS[p.budgetRange] ?? p.budgetRange : undefined;
    const parts = [p.message?.trim(), budget, p.location?.trim()].filter(Boolean);
    const label =
      source === 'instagram'
        ? 'Instagram'
        : source === 'whatsapp'
          ? 'WhatsApp'
          : 'Meta Ads';
    return parts.join(' · ') || `${label} enquiry`;
  }
  if (p.message?.trim()) {
    return `Chatbot: ${p.message.trim().slice(0, 100)}`;
  }
  return 'Chatbot callback request';
}

export function computeLeadPriority(source: LeadSource, p: WebsiteLeadPayload): LeadPriority {
  const budgetLower = (p.budgetRange || '').toLowerCase();
  const isUnder1Cr = budgetLower.includes('under') && budgetLower.includes('1');

  const temp = (p.leadTemp || '').toLowerCase().trim();
  if (temp === 'hot') return isUnder1Cr ? 'warm' : 'hot';
  if (temp === 'warm') return 'warm';
  if (temp === 'cold') return 'normal';

  if (source === 'project_enquiry') return 'hot';
  if (source === 'consultation') {
    if (p.budgetRange === '3-6' || p.budgetRange === '6-plus') return 'hot';
    return 'warm';
  }
  const msg = (p.message || '').toLowerCase();
  if (msg.includes('site visit') || msg.includes('visit this weekend')) {
    return isUnder1Cr ? 'warm' : 'hot';
  }
  if (msg.includes('call') || msg.includes('floor plan') || p.location?.trim()) {
    return 'warm';
  }
  if (msg.includes('bhk') || msg.includes('kokapet') || msg.includes('tellapur') || msg.includes('kondapur')) {
    return 'warm';
  }
  return 'normal';
}

const PRIORITY_RANK: Record<LeadPriority, number> = { normal: 1, warm: 2, hot: 3 };

export function higherPriority(a: LeadPriority, b: LeadPriority): LeadPriority {
  return PRIORITY_RANK[a] >= PRIORITY_RANK[b] ? a : b;
}

export function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = (process.env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin =
    allowed.includes('*')
      ? '*'
      : origin && allowed.includes(origin)
        ? origin
        : allowed[0] || '*';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Site-Key',
  };
}

export async function requireCrmUser(req: Request) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

const ADMIN_EMAILS = new Set(['connect@bridl360.com', 'connect@bridl360.in']);
const ALLOWED_CALLERS = new Set(['Vamshi', 'Gopi', 'Raghavendra']);

export interface CrmAccess {
  userId: string;
  email: string;
  role: 'admin' | 'caller' | 'none';
  callerName: string | null;
}

/**
 * Derives RBAC strictly from server-controlled app_metadata (never client-editable user_metadata).
 * Fails closed ('none') for any untagged account.
 */
export function getCrmAccess(user: {
  id: string;
  email?: string;
  app_metadata?: Record<string, unknown>;
}): CrmAccess {
  const email = (user.email || '').trim().toLowerCase();
  const appMeta = user.app_metadata || {};
  const metaRole = typeof appMeta.role === 'string' ? appMeta.role.toLowerCase() : '';
  const metaCaller = typeof appMeta.caller_name === 'string' ? appMeta.caller_name.trim() : '';

  if (metaRole === 'admin' || ADMIN_EMAILS.has(email)) {
    return {
      userId: user.id,
      email,
      role: 'admin',
      callerName: ALLOWED_CALLERS.has(metaCaller) ? metaCaller : 'Raghavendra',
    };
  }

  if (metaRole === 'caller' && ALLOWED_CALLERS.has(metaCaller)) {
    return {
      userId: user.id,
      email,
      role: 'caller',
      callerName: metaCaller,
    };
  }

  return { userId: user.id, email, role: 'none', callerName: null };
}

export function canAccessLead(access: CrmAccess, assignedTo?: string | null): boolean {
  if (access.role === 'admin') return true;
  if (access.role === 'caller' && access.callerName) {
    return (assignedTo || '').trim() === access.callerName;
  }
  return false;
}
