'use client';

import { Building2, MapPin } from 'lucide-react';
import { REAL_PROPERTIES } from '@/lib/crm-constants';
import type { LeadRecord } from '@/types/lead';

interface PropertiesViewProps {
  leads: LeadRecord[];
  onFilterByProperty: (propertyName: string) => void;
}

export function PropertiesView({
  leads,
  onFilterByProperty,
}: PropertiesViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Properties</h1>
        <p className="text-sm text-slate-500">
          Active Bridl360 Hyderabad projects synced with your website
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {REAL_PROPERTIES.map((prop) => {
          const count = leads.filter((l) =>
            l.property_label.toLowerCase().includes(prop.name.toLowerCase()) ||
            String(l.details?.projectId || '').toLowerCase() === prop.id,
          ).length;

          return (
            <div
              key={prop.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#103492]">
                      <Building2 className="h-5 w-5" />
                    </span>
                    <div>
                      <h2 className="text-base font-bold text-slate-900">{prop.name}</h2>
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3" />
                        <span>{prop.locality}, Hyderabad · {prop.builder}</span>
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#103492]">
                    {count} {count === 1 ? 'Lead' : 'Leads'}
                  </span>
                </div>

                <div className="mt-4 space-y-1 text-xs text-slate-600">
                  <div>{prop.specs}</div>
                  <div>TS RERA: <span className="font-semibold text-slate-800">{prop.rera}</span></div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onFilterByProperty(prop.name)}
                className="mt-5 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#103492] hover:text-white"
              >
                View Enquiries for {prop.name}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
