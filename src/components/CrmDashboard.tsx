'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  Building2,
  CalendarDays,
  Check,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { getSupabaseBrowser, isSupabaseConfigured } from '@/lib/supabase';
import { deriveLeadStatus } from '@/lib/lead-utils';
import {
  CALLER_BADGE,
  formatShortDateTime,
  getInitials,
  OUTCOME_META,
  PRIORITY_META,
  SALES_CALLERS,
  SOURCE_META,
  STATUS_META,
} from '@/lib/crm-constants';
import type {
  CallOutcome,
  LeadPriority,
  LeadRecord,
  LeadSource,
  LeadStatus,
} from '@/types/lead';
import { AddLeadModal } from './AddLeadModal';
import { AppointmentsView } from './AppointmentsView';
import { DashboardView } from './DashboardView';
import { LeadDrawer } from './LeadDrawer';
import { PropertiesView } from './PropertiesView';

type NavSection = 'dashboard' | 'leads' | 'follow_ups' | 'appointments' | 'properties';

const STATUS_TABS: { value: 'all' | LeadStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'appointment', label: 'Appointment' },
  { value: 'closed', label: 'Closed' },
];

export function CrmDashboard() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [localMode, setLocalMode] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  const [section, setSection] = useState<NavSection>('leads');
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LeadSource>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | LeadPriority>('all');
  const [projectFilter, setProjectFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [callerFilter, setCallerFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [userRole, setUserRole] = useState<'admin' | 'caller'>('caller');
  const [callerName, setCallerName] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [savingRows, setSavingRows] = useState<Record<string, boolean>>({});
  const [savedRows, setSavedRows] = useState<Record<string, boolean>>({});
  const [rowError, setRowError] = useState('');

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setLocalMode(true);
      setAuthReady(true);
      return;
    }
    const supabase = getSupabaseBrowser();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const fetchLeads = useCallback(async () => {
    if (!localMode && !session?.access_token) return;
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      const res = await fetch('/api/leads', { headers });
      if (res.ok) {
        const data = await res.json();
        setLeads(data.leads || []);
        if (data.access?.role) {
          setUserRole(data.access.role);
          setCallerName(data.access.callerName || null);
        } else if (data.mode === 'local') {
          setUserRole('admin');
          setCallerName('Raghavendra');
        }
      } else if (res.status === 403) {
        setAuthError('This account has no CRM role assigned. Contact admin.');
        setLeads([]);
        setUserRole('caller');
        setCallerName(null);
        if (!localMode) {
          await getSupabaseBrowser().auth.signOut();
        }
      }
    } finally {
      setLoading(false);
    }
  }, [localMode, session?.access_token]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSigningIn(true);
    try {
      const supabase = getSupabaseBrowser();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setAuthError(error.message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    const supabase = getSupabaseBrowser();
    await supabase.auth.signOut();
    setLeads([]);
    setSelectedLead(null);
    setUserRole('caller');
    setCallerName(null);
    setCallerFilter('all');
    setSection('leads');
    setEmail('');
    setPassword('');
    setAuthError('');
  };

  const patchLeadRow = async (
    leadId: string,
    patch: { status?: LeadStatus; call_outcome?: CallOutcome },
  ) => {
    if (!localMode && !session?.access_token) return;
    const current = leads.find((l) => l.id === leadId);
    if (!current) return;
    if (
      patch.call_outcome !== undefined &&
      patch.call_outcome === current.call_outcome &&
      patch.status === undefined
    ) {
      return;
    }

    // Optimistic update so the UI reflects the change immediately
    const optimisticOutcome = patch.call_outcome ?? current.call_outcome;
    const optimisticStatus =
      patch.status ??
      deriveLeadStatus({
        call_outcome: optimisticOutcome,
        follow_up_at: current.follow_up_at,
        appointment_at: current.appointment_at,
      });

    setRowError('');
    setSavingRows((prev) => ({ ...prev, [leadId]: true }));
    setLeads((prev) =>
      prev.map((l) =>
        l.id === leadId
          ? { ...l, ...patch, call_outcome: optimisticOutcome, status: optimisticStatus }
          : l,
      ),
    );

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch(`/api/leads/${leadId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        throw new Error('Failed to save');
      }
      const data = await res.json();
      setLeads((prev) => prev.map((l) => (l.id === leadId ? data.lead : l)));
      setSavedRows((prev) => ({ ...prev, [leadId]: true }));
      setTimeout(() => {
        setSavedRows((prev) => {
          const next = { ...prev };
          delete next[leadId];
          return next;
        });
      }, 1500);
    } catch {
      // Roll back on failure and alert the salesperson
      setLeads((prev) => prev.map((l) => (l.id === leadId ? current : l)));
      setRowError('Could not save call outcome. Please try again.');
    } finally {
      setSavingRows((prev) => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
    }
  };

  const followUpBadgeCount = useMemo(
    () => leads.filter((l) => l.status === 'follow_up').length,
    [leads],
  );

  const projectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of leads) {
      const p =
        (typeof l.details?.projectName === 'string' && l.details.projectName.trim()) ||
        (l.source === 'project_enquiry' ? l.property_label.trim() : '');
      if (p && !map.has(p.toLowerCase())) {
        map.set(p.toLowerCase(), p);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const locationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of leads) {
      const loc =
        (typeof l.details?.location === 'string' && l.details.location.trim()) ||
        (l.source === 'meta_ads' ? l.property_label.trim() : '');
      if (loc && !map.has(loc.toLowerCase())) {
        map.set(loc.toLowerCase(), loc);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (section === 'follow_ups' && l.status !== 'follow_up') return false;
      if (section === 'leads' && statusFilter !== 'all' && l.status !== statusFilter) {
        return false;
      }
      const temp = (l.details?.leadTemp as string | undefined)?.toLowerCase() || '';
      const hasSocialTemp = ['hot', 'warm', 'cold'].includes(temp);
      const hasSocialDetails =
        Boolean(l.details?.location) || Boolean(l.details?.budgetRange);
      const effectiveSource: LeadSource =
        l.source === 'callback' && (hasSocialTemp || hasSocialDetails) ? 'instagram' : l.source;

      if (sourceFilter !== 'all' && effectiveSource !== sourceFilter) return false;
      if (priorityFilter !== 'all') {
        const isSocial = effectiveSource === 'instagram' || effectiveSource === 'whatsapp';
        if (!isSocial || !hasSocialTemp) return false;
        const mapped = temp === 'hot' ? 'hot' : temp === 'warm' ? 'warm' : 'normal';
        if (mapped !== priorityFilter) return false;
      }
      if (projectFilter !== 'all') {
        const p = (
          (typeof l.details?.projectName === 'string' && l.details.projectName.trim()) ||
          (l.source === 'project_enquiry' ? l.property_label.trim() : '')
        ).toLowerCase();
        if (p !== projectFilter.toLowerCase()) return false;
      }
      if (locationFilter !== 'all') {
        const loc = (
          (typeof l.details?.location === 'string' && l.details.location.trim()) ||
          (l.source === 'meta_ads' ? l.property_label.trim() : '')
        ).toLowerCase();
        if (loc !== locationFilter.toLowerCase()) return false;
      }
      if (callerFilter !== 'all') {
        const assigned = (l.assigned_to || '').trim();
        if (callerFilter === 'unassigned') {
          if (assigned) return false;
        } else if (assigned !== callerFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${l.name} ${l.phone} ${l.property_label} ${l.summary} ${l.assigned_to || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, section, statusFilter, sourceFilter, priorityFilter, projectFilter, locationFilter, callerFilter, search]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Loading Bridl360 CRM...
      </div>
    );
  }

  if (!localMode && !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <form
          onSubmit={handleLogin}
          autoComplete="off"
          className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"
        >
          <div className="text-xs font-bold uppercase tracking-widest text-[#103492]">
            Bridl360 Hyderabad
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">CRM Sign In</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sign in with your Supabase team account.
          </p>

          {authError && (
            <div className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {authError}
            </div>
          )}

          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Email</span>
              <input
                type="email"
                required
                value={email}
                autoComplete="off"
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#103492] focus:outline-none"
                placeholder="consultant@bridl360.in"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Password</span>
              <input
                type="password"
                required
                value={password}
                autoComplete="new-password"
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#103492] focus:outline-none"
                placeholder="••••••••"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={signingIn}
            className="mt-6 w-full rounded-xl bg-[#103492] py-2.5 text-sm font-semibold text-white hover:bg-[#0b266d] disabled:opacity-60"
          >
            {signingIn ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  const navItems: { id: NavSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'leads', label: 'All Leads', icon: <Users className="h-4 w-4" /> },
    {
      id: 'follow_ups',
      label: 'Follow-ups',
      icon: <PhoneCall className="h-4 w-4" />,
      badge: followUpBadgeCount,
    },
    { id: 'appointments', label: 'Appointments', icon: <CalendarDays className="h-4 w-4" /> },
    ...(userRole === 'admin'
      ? [{ id: 'properties' as NavSection, label: 'Properties', icon: <Building2 className="h-4 w-4" /> }]
      : []),
  ];

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left Sidebar (Bridl360 Cobalt Slate) */}
      <aside className="hidden w-60 shrink-0 flex-col bg-[#0b225e] text-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
          <img
            src="/logo-white.png"
            alt="Bridl360"
            className="h-9 w-8 object-contain"
          />
          <div>
            <div className="text-sm font-bold tracking-tight">Bridl360</div>
            <div className="text-[11px] text-blue-200">Hyderabad CRM</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-white text-[#103492] shadow-xs'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-[#103492] text-white'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4 text-xs text-blue-100">
          <div className="font-semibold text-white">
            {localMode ? 'Local Mode' : session?.user.email}
          </div>
          <div className="mt-0.5 text-[11px] text-blue-200">Sales Consultant Desk</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            {/* Mobile Nav Tabs */}
            <div className="flex flex-wrap gap-1 md:hidden">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    section === item.id
                      ? 'bg-[#103492] text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (section !== 'leads' && section !== 'follow_ups') {
                    setSection('leads');
                  }
                }}
                placeholder="Search leads, phone or property..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-[#103492] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchLeads}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#103492] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#0b266d]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Lead</span>
              </button>
              {!localMode && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {section === 'dashboard' && (
            <DashboardView
              leads={leads}
              onOpenLead={setSelectedLead}
              onGoToAppointments={() => setSection('appointments')}
              onGoToLeads={() => setSection('leads')}
            />
          )}

          {section === 'appointments' && (
            <AppointmentsView leads={leads} onOpenLead={setSelectedLead} />
          )}

          {section === 'properties' && userRole === 'admin' && (
            <PropertiesView
              leads={leads}
              accessToken={session?.access_token}
              onFilterByProperty={(propName) => {
                setSearch(propName);
                setStatusFilter('all');
                setSection('leads');
              }}
            />
          )}

          {(section === 'leads' || section === 'follow_ups') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {section === 'follow_ups' ? 'Follow-ups' : 'All Leads'}
                  </h1>
                  <p className="text-sm text-slate-500">
                    {filteredLeads.length} {filteredLeads.length === 1 ? 'enquiry' : 'enquiries'}
                    {userRole === 'caller' && callerName ? ` · Showing only ${callerName}'s leads` : ''}
                  </p>
                </div>
              </div>

              {rowError && (
                <div
                  role="alert"
                  className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700"
                >
                  <span>{rowError}</span>
                  <button
                    type="button"
                    onClick={() => setRowError('')}
                    className="ml-3 text-rose-500 hover:text-rose-700"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                {section === 'leads' ? (
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_TABS.map((tab) => (
                      <button
                        key={tab.value}
                        type="button"
                        onClick={() => setStatusFilter(tab.value)}
                        className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                          statusFilter === tab.value
                            ? 'bg-[#103492] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-slate-600">
                    Showing leads marked for Follow-up
                  </span>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {userRole === 'admin' && (
                    <select
                      value={callerFilter}
                      onChange={(e) => setCallerFilter(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      <option value="all">All Callers</option>
                      {SALES_CALLERS.map((caller) => (
                        <option key={caller} value={caller}>
                          {caller}
                        </option>
                      ))}
                      <option value="unassigned">Unassigned</option>
                    </select>
                  )}

                  <select
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="all">All Projects</option>
                    {projectOptions.map((proj) => (
                      <option key={proj} value={proj}>
                        {proj}
                      </option>
                    ))}
                  </select>

                  <select
                    value={locationFilter}
                    onChange={(e) => setLocationFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="all">All Locations</option>
                    {locationOptions.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>

                  <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value as 'all' | LeadPriority)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="all">All Temps</option>
                    <option value="hot">Hot</option>
                    <option value="warm">Warm</option>
                    <option value="normal">Cold</option>
                  </select>

                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value as 'all' | LeadSource)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <option value="all">All Sources</option>
                    <option value="meta_ads">Meta Ads</option>
                    <option value="instagram">Instagram</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="project_enquiry">Project Enquiry</option>
                    <option value="consultation">Consultation</option>
                    <option value="callback">Chatbot</option>
                    <option value="manual">Manual Entry</option>
                  </select>
                </div>
              </div>

              {/* Rearranged Unified Table: Name | Phone | Property | Status | Call Outcome | Next Follow-up | Actions */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                        <th className="px-4 py-3.5">Name</th>
                        <th className="px-4 py-3.5">Phone</th>
                        <th className="px-4 py-3.5">Property</th>
                        <th className="px-4 py-3.5">Call Outcome</th>
                        <th className="px-4 py-3.5">Next Follow-up</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLeads.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-12 text-center text-sm text-slate-500"
                          >
                            {loading ? 'Loading leads...' : 'No leads match your filters.'}
                          </td>
                        </tr>
                      ) : (
                        filteredLeads.map((lead) => {
                          const waUrl = `https://wa.me/${lead.phone_normalized}?text=${encodeURIComponent(
                            `Hi ${lead.name}, this is Bridl360 Hyderabad regarding ${lead.property_label}.`,
                          )}`;
                          const rawTemp =
                            typeof lead.details?.leadTemp === 'string'
                              ? lead.details.leadTemp.toLowerCase()
                              : '';
                          const detailLocation =
                            typeof lead.details?.location === 'string'
                              ? lead.details.location.trim()
                              : '';
                          const detailBudget =
                            typeof lead.details?.budgetRange === 'string'
                              ? lead.details.budgetRange.trim()
                              : '';
                          const detailAction =
                            typeof lead.details?.message === 'string'
                              ? lead.details.message.trim()
                              : '';
                          const isSocialLead =
                            lead.source === 'instagram' ||
                            lead.source === 'whatsapp' ||
                            (lead.source === 'callback' &&
                              (['hot', 'warm', 'cold'].includes(rawTemp) ||
                                Boolean(detailLocation) ||
                                Boolean(detailBudget)));
                          const detailPlatform =
                            typeof lead.details?.platform === 'string'
                              ? lead.details.platform.trim().toUpperCase()
                              : '';
                          const isMetaAd = lead.source === 'meta_ads';
                          const displaySource = isMetaAd
                            ? detailPlatform
                              ? `Meta Ads · ${detailPlatform}`
                              : 'Meta Ads'
                            : lead.source === 'whatsapp'
                              ? 'WhatsApp'
                              : lead.source === 'instagram' || isSocialLead
                                ? 'Instagram'
                                : SOURCE_META[lead.source] || lead.source;
                          const propertyTop =
                            isSocialLead || isMetaAd
                              ? detailLocation || lead.property_label
                              : lead.property_label;
                          const propertyBottom =
                            isSocialLead || isMetaAd
                              ? detailAction ||
                                (lead.summary !== propertyTop
                                  ? lead.summary.replace(/^Chatbot:\s*/i, '')
                                  : '')
                              : lead.summary && lead.summary !== propertyTop
                                ? lead.summary
                                : '';
                          return (
                            <tr
                              key={lead.id}
                              onClick={() => setSelectedLead(lead)}
                              className="cursor-pointer transition hover:bg-blue-50/30"
                            >
                              {/* 1. Name (only name + avatar) */}
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2.5">
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#103492]">
                                    {getInitials(lead.name)}
                                  </span>
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-slate-900">
                                        {lead.name}
                                      </span>
                                      {isSocialLead &&
                                        ['hot', 'warm', 'cold'].includes(rawTemp) && (() => {
                                          const key: LeadPriority =
                                            rawTemp === 'hot'
                                              ? 'hot'
                                              : rawTemp === 'warm'
                                                ? 'warm'
                                                : 'normal';
                                          return (
                                            <span
                                              className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none ${PRIORITY_META[key].badge}`}
                                            >
                                              {PRIORITY_META[key].label}
                                            </span>
                                          );
                                        })()}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                      <span>{displaySource}</span>
                                      {lead.assigned_to && (
                                        <span
                                          className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                                            CALLER_BADGE[lead.assigned_to] ||
                                            'bg-slate-100 text-slate-600 border-slate-200'
                                          }`}
                                        >
                                          {lead.assigned_to}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              {/* 2. Phone */}
                              <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-slate-700">
                                {lead.phone}
                              </td>

                              {/* 3. Property */}
                              <td className="max-w-52 px-4 py-3.5">
                                <div className="truncate text-xs font-semibold text-slate-800">
                                  {propertyTop}
                                </div>
                                {propertyBottom && (
                                  <div className="truncate text-[11px] text-slate-400">
                                    {propertyBottom}
                                  </div>
                                )}
                              </td>

                              {/* 4. Call Outcome */}
                              <td
                                className="px-4 py-3.5"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <select
                                    value={lead.call_outcome}
                                    disabled={Boolean(savingRows[lead.id])}
                                    onChange={(e) =>
                                      patchLeadRow(lead.id, {
                                        call_outcome: e.target.value as CallOutcome,
                                      })
                                    }
                                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-60 ${OUTCOME_META[lead.call_outcome].badge}`}
                                  >
                                    <option value="not_contacted">Not Contacted</option>
                                    <option value="interested">Interested</option>
                                    <option value="not_picked">Not Picked</option>
                                    <option value="call_later">Call Later</option>
                                    <option value="not_interested">Not Interested</option>
                                    <option value="deal_won">Deal Won</option>
                                  </select>
                                  {savingRows[lead.id] && (
                                    <Loader2
                                      className="h-3.5 w-3.5 animate-spin text-[#103492]"
                                      aria-label="Saving"
                                    />
                                  )}
                                  {!savingRows[lead.id] && savedRows[lead.id] && (
                                    <Check
                                      className="h-3.5 w-3.5 text-emerald-600"
                                      aria-label="Saved"
                                    />
                                  )}
                                </div>
                              </td>

                              {/* 5. Next Follow-up */}
                              <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                                {formatShortDateTime(lead.follow_up_at)}
                              </td>

                              {/* 6. Status (read-only, auto-determined) */}
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS_META[lead.status].badge}`}
                                >
                                  {STATUS_META[lead.status].label}
                                </span>
                              </td>

                              {/* 7. Actions */}
                              <td
                                className="px-4 py-3.5 text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <a
                                    href={`tel:${lead.phone_normalized}`}
                                    className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                                    title="Call"
                                  >
                                    <Phone className="h-3.5 w-3.5" />
                                  </a>
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                                    title="WhatsApp"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" />
                                  </a>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <LeadDrawer
        lead={selectedLead}
        accessToken={session?.access_token ?? ''}
        isAdmin={userRole === 'admin'}
        onClose={() => setSelectedLead(null)}
        onUpdated={(updated) => {
          setSelectedLead(updated);
          setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
        }}
      />

      <AddLeadModal
        open={addModalOpen}
        accessToken={session?.access_token ?? ''}
        onClose={() => setAddModalOpen(false)}
        onCreated={(created) => {
          setLeads((prev) => [
            created,
            ...prev.filter((l) => l.id !== created.id),
          ]);
        }}
      />
    </div>
  );
}
