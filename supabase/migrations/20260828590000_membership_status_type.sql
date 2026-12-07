-- Reconstructed: membership_status type reused by organization_memberships.
-- Implemented as a text domain so restaurant_memberships.status (text, already
-- referenced by storage policies) does not need its column type changed.
create domain public.membership_status as text
  check (value in ('active', 'invited', 'suspended'));
