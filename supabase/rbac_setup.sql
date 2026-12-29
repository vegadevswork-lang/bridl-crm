-- =============================================================================
-- Bridl360 CRM — Role-Based Access Control (RBAC) Setup
-- NEVER store plaintext passwords in git or client code!
--
-- Step 1: In Supabase Dashboard -> Authentication -> Users -> "Add user" -> "Create new user"
--         (check "Auto Confirm User" for each, and pick a strong 16+ char password):
--           - Vamshi: e.g. vamshi@bridl360.com
--           - Gopi:   e.g. gopi@bridl360.com
--         (Keep Raghavendra's existing connect@bridl360... account as Admin.)
--
-- Step 2: Run the SQL below in Supabase Dashboard -> SQL Editor (replace emails if different).
--         This writes to raw_app_meta_data (SERVER-ONLY, cannot be modified by browsers/clients!).
-- =============================================================================

-- Admin: Raghavendra (full access to all leads, reassignment, and property approvals)
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin","caller_name":"Raghavendra"}'::jsonb
where lower(email) in ('connect@bridl360.com', 'connect@bridl360.in');

-- Caller: Vamshi (strictly sees and edits ONLY leads assigned to 'Vamshi')
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"caller","caller_name":"Vamshi"}'::jsonb
where lower(email) = 'vamshi@bridl360.com';

-- Caller: Gopi (strictly sees and edits ONLY leads assigned to 'Gopi')
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"caller","caller_name":"Gopi"}'::jsonb
where lower(email) = 'gopi@bridl360.com';
