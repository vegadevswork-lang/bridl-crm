'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { REAL_PROPERTIES } from '@/lib/crm-constants';
import type { LeadRecord } from '@/types/lead';

interface AddLeadModalProps {
  open: boolean;
  accessToken: string;
  onClose: () => void;
  onCreated: (lead: LeadRecord) => void;
}

export function AddLeadModal({
  open,
  accessToken,
  onClose,
  onCreated,
}: AddLeadModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [propertyName, setPropertyName] = useState(REAL_PROPERTIES[0].name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const prop = REAL_PROPERTIES.find((p) => p.name === propertyName);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('/api/leads', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          formType: 'manual',
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          projectId: prop?.id,
          projectName: propertyName,
          location: prop?.locality || 'Hyderabad',
          consent: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to add lead');
        return;
      }
      if (data.lead) onCreated(data.lead);
      setName('');
      setPhone('');
      setEmail('');
      onClose();
    } catch {
      setError('Network error while adding lead.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Add New Lead</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Full Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#103492] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Phone Number *</span>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#103492] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="buyer@example.com"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#103492] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Interested Property</span>
            <select
              value={propertyName}
              onChange={(e) => setPropertyName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#103492] focus:outline-none"
            >
              {REAL_PROPERTIES.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.name} ({p.locality})
                </option>
              ))}
            </select>
          </label>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#103492] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b266d] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
