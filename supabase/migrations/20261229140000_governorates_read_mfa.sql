-- PR-S2 · Inactive governorates follow the administrative MFA gate.
--
-- `governorates_select` exposed its administrative branch through
-- `app.is_super_admin()`, which checks the role but not the token's assurance
-- level. An aal1 super administrator could therefore read inactive governorates
-- directly even though ADR-0019 requires aal2 for administrative reads.
--
-- Active rows stay readable to every authenticated client. The customer
-- directory is unaffected: `list_public_locations()` is SECURITY DEFINER and
-- filters `is_active` itself. This change only narrows the direct inactive read.

alter policy governorates_select
  on public.governorates
  using (is_active or app.is_super_admin_mfa());
