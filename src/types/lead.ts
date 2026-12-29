export type LeadSource =
  | 'project_enquiry'
  | 'consultation'
  | 'callback'
  | 'whatsapp'
  | 'instagram'
  | 'meta_ads'
  | 'manual';
export type LeadStatus = 'new' | 'follow_up' | 'appointment' | 'closed';
export type CallOutcome =
  | 'not_contacted'
  | 'interested'
  | 'not_picked'
  | 'call_later'
  | 'not_interested'
  | 'deal_won';
export type LeadPriority = 'hot' | 'warm' | 'normal';

export interface LeadRecord {
  id: string;
  name: string;
  phone: string;
  phone_normalized: string;
  email: string | null;
  source: LeadSource;
  property_label: string;
  summary: string;
  priority: LeadPriority;
  status: LeadStatus;
  call_outcome: CallOutcome;
  follow_up_at: string | null;
  appointment_at: string | null;
  assigned_to?: string | null;
  notes: string;
  details: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface LeadActivity {
  id: string;
  lead_id: string;
  type: 'enquiry' | 'note' | 'status_change' | 'recording' | 'appointment';
  message: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface LeadRecording {
  id: string;
  lead_id: string;
  file_name: string;
  storage_path: string;
  file_url: string;
  mime_type: string;
  size_bytes: number;
  note: string;
  created_by: string;
  created_at: string;
}

export interface WebsiteLeadPayload {
  formType?: string;
  name: string;
  phone: string;
  countryCode?: string;
  email?: string;
  consent: boolean;
  company_website?: string;
  formLoadedAt?: number;
  projectId?: string;
  projectName?: string;
  location?: string;
  budgetRange?: string;
  leadTemp?: 'hot' | 'warm' | 'cold';
  bhk?: string;
  propertyType?: string;
  message?: string;
  page?: string;
  utm?: Record<string, string>;
}
