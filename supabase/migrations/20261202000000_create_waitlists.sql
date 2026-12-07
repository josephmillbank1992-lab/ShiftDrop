begin;

create table public.worker_waitlist (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  location text not null check (char_length(btrim(location)) between 1 and 80),
  consent_version text not null check (consent_version = 'launch-email-v1'),
  registered_at timestamptz not null default now()
);

create table public.business_waitlist (
  email text primary key check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  business_name text not null check (char_length(btrim(business_name)) between 1 and 120),
  location text not null check (char_length(btrim(location)) between 1 and 80),
  consent_version text not null check (consent_version = 'launch-email-v1'),
  registered_at timestamptz not null default now()
);

alter table public.worker_waitlist enable row level security;
alter table public.business_waitlist enable row level security;
revoke all on table public.worker_waitlist, public.business_waitlist from public, anon, authenticated, service_role;
grant select, insert on table public.worker_waitlist, public.business_waitlist to service_role;

commit;

