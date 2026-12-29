export type PropertyType = 'apartments' | 'villas' | 'commercial';
export type ProjectStatus = 'New Launch' | 'Under Construction' | 'Ready to Move';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type SubmitterRole = 'Builder' | 'Agent' | 'Owner';

export interface PropertyRecord {
  id: string;
  slug: string;
  name: string;
  locality: string;
  city: string;
  property_type: PropertyType;
  bhk_options: string[];
  specs: string;
  price_lakhs: number;
  price_label: string;
  status: ProjectStatus;
  builder: string;
  rera_id: string;
  possession: string;
  land_area: string;
  overview: string;
  highlights: string[];
  image_url: string;
  image_alt: string;
  submitted_by_name: string;
  submitted_by_phone: string;
  submitted_by_role: SubmitterRole;
  approval_status: ApprovalStatus;
  created_at: string;
  updated_at: string;
}
