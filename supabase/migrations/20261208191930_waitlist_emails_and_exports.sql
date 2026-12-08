begin;

alter table public.worker_waitlist add column unsubscribed_at timestamptz;
alter table public.business_waitlist add column unsubscribed_at timestamptz;
grant update (unsubscribed_at) on public.worker_waitlist, public.business_waitlist to service_role;

create table public.waitlist_email_jobs (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('worker', 'business')),
  email text not null,
  kind text not null check (kind in ('welcome', 'notification')),
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'skipped', 'review')),
  attempts integer not null default 0,
  lease uuid,
  available_at timestamptz not null default now(),
  first_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_id text,
  last_error text,
  unique (audience, email, kind)
);
alter table public.waitlist_email_jobs enable row level security;
revoke all on public.waitlist_email_jobs from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.waitlist_email_jobs to service_role;
create index waitlist_email_jobs_pending on public.waitlist_email_jobs (available_at) where status in ('pending', 'sending');

-- Runs as the server-side inserting role. No browser role may invoke it.
create function public.queue_waitlist_emails() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.waitlist_email_jobs (audience, email, kind)
  values (TG_ARGV[0], new.email, 'welcome'), (TG_ARGV[0], new.email, 'notification');
  return new;
end;
$$;
revoke execute on function public.queue_waitlist_emails() from public, anon, authenticated;
grant execute on function public.queue_waitlist_emails() to service_role;
create trigger worker_waitlist_emails after insert on public.worker_waitlist
for each row execute function public.queue_waitlist_emails('worker');
create trigger business_waitlist_emails after insert on public.business_waitlist
for each row execute function public.queue_waitlist_emails('business');

-- A record deletion must also remove its queued email addresses and history.
create function public.remove_waitlist_email_jobs() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.waitlist_email_jobs where audience = TG_ARGV[0] and email = old.email;
  return old;
end;
$$;
revoke execute on function public.remove_waitlist_email_jobs() from public, anon, authenticated;
grant execute on function public.remove_waitlist_email_jobs() to service_role;
create trigger worker_waitlist_email_cleanup after delete on public.worker_waitlist
for each row execute function public.remove_waitlist_email_jobs('worker');
create trigger business_waitlist_email_cleanup after delete on public.business_waitlist
for each row execute function public.remove_waitlist_email_jobs('business');

-- A row lock and lease prevent simultaneous requests sending the same job.
-- Stop automatic retries before Resend's 24-hour idempotency window expires.
create function public.claim_waitlist_emails(p_audience text default null, p_email text default null)
returns setof public.waitlist_email_jobs language plpgsql security invoker set search_path = '' as $$
begin
  update public.waitlist_email_jobs set status = 'review', last_error = 'Automatic retry limit reached; check the provider before resending.'
  where status in ('pending', 'sending') and available_at <= now()
    and (attempts >= 6 or first_attempt_at < now() - interval '20 hours');
  return query
  with candidates as (
    select id from public.waitlist_email_jobs
    where status in ('pending', 'sending') and available_at <= now()
      and (p_audience is null or audience = p_audience)
      and (p_email is null or email = p_email)
    order by created_at, kind limit 4 for update skip locked
  )
  update public.waitlist_email_jobs j
  set status = 'sending', lease = gen_random_uuid(), attempts = attempts + 1,
      first_attempt_at = coalesce(first_attempt_at, now()), available_at = now() + interval '5 minutes'
  from candidates c where j.id = c.id returning j.*;
end;
$$;
revoke execute on function public.claim_waitlist_emails(text, text) from public, anon, authenticated;
grant execute on function public.claim_waitlist_emails(text, text) to service_role;

commit;
