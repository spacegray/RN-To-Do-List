-- Email reminders: a person can ask for an email when a task is due, or an hour or a day before.
--   * email_reminders holds the choice, one row per task. It sits outside the synced tables, so older versions of the
--     app carry on as they are. There's no foreign key to tasks: the choice can arrive before the task has synced.
--   * claim_email_reminders() hands due reminders to the send-reminders function, each one once. A reminder is retried
--     up to 3 times, never sent more than an hour late, and sent again only if its time changes.
--   * Limits: 10 emails a day per person and 60 in total, since sign-in codes share the same daily allowance.
--   * kick_email_reminders() runs every minute and calls the function only when something is due. It does nothing until
--     the two Vault secrets exist: reminders_url and reminders_secret.

create extension if not exists pg_net with schema extensions;

create table public.email_reminders (
  task_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  minutes_before integer not null check (minutes_before in (0, 60, 1440)),
  tz text not null default 'UTC' check (char_length(tz) between 1 and 64),
  created_at timestamptz not null default now(),
  -- written by the server only
  claimed_for timestamptz,
  claimed_at timestamptz,
  attempts integer not null default 0,
  sent_at timestamptz
);
create index email_reminders_user on public.email_reminders (user_id);

alter table public.email_reminders enable row level security;
revoke all on public.email_reminders from public, anon, authenticated;
grant select (task_id, minutes_before, tz), delete on public.email_reminders to authenticated;
grant insert (task_id, minutes_before, tz), update (task_id, minutes_before, tz) on public.email_reminders to authenticated;

create policy "Own email reminders" on public.email_reminders for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- one row per attempt, for the daily limits; nobody but the server can read it
create table public.email_reminder_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index email_reminder_log_at on public.email_reminder_log (at);
alter table public.email_reminder_log enable row level security;
revoke all on public.email_reminder_log from public, anon, authenticated;

-- everything that should go out now
create function public.due_email_reminders()
returns table (task_id uuid, user_id uuid, send_at timestamptz, email text, title text, list_name text, due_at timestamptz, tz text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.task_id, r.user_id, s.send_at, u.email::text, t.title, l.name, t.due_at, r.tz
  from public.email_reminders r
  join public.tasks t on t.id = r.task_id and t.user_id = r.user_id
  join public.lists l on l.id = t.list_id and l.user_id = t.user_id
  join auth.users u on u.id = r.user_id
  join public.profiles p on p.id = r.user_id
  cross join lateral (select t.due_at - make_interval(mins => r.minutes_before) as send_at) s
  where not t.done and t.deleted_at is null and l.deleted_at is null
    and u.email is not null and u.email_confirmed_at is not null
    and p.deletion_requested_at is null
    and s.send_at <= now() and s.send_at > now() - interval '1 hour'
    -- turned on after its moment had passed: don't send straight away
    and s.send_at > r.created_at - interval '1 minute'
    and (r.claimed_for is distinct from s.send_at
      or (r.sent_at is null and r.attempts < 3 and r.claimed_at < now() - interval '2 minutes'));
$$;

create function public.claim_email_reminders()
returns table (task_id uuid, send_at timestamptz, email text, title text, list_name text, due_at timestamptz, tz text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- one claim at a time, so two overlapping runs can't both take a reminder
  perform pg_advisory_xact_lock(hashtext('claim_email_reminders'));
  return query
  with spent as (
    select g.user_id, count(*) as n from public.email_reminder_log g where g.at > now() - interval '1 day' group by g.user_id
  ), ranked as (
    select d.*, row_number() over (partition by d.user_id order by d.send_at) + coalesce(s.n, 0) as mine
    from public.due_email_reminders() d left join spent s on s.user_id = d.user_id
  ), allowed as (
    select k.*, row_number() over (order by k.send_at) + (select coalesce(sum(n), 0) from spent) as everyone
    from ranked k where k.mine <= 10
  ), taken as (
    update public.email_reminders r
      set attempts = case when r.claimed_for is distinct from a.send_at then 1 else r.attempts + 1 end,
          claimed_for = a.send_at, claimed_at = now(), sent_at = null
      from allowed a
      where a.everyone <= 60 and r.task_id = a.task_id
      returning a.task_id, a.user_id, a.send_at, a.email, a.title, a.list_name, a.due_at, a.tz
  ), logged as (
    insert into public.email_reminder_log (user_id) select k.user_id from taken k
  )
  select k.task_id, k.send_at, k.email, k.title, k.list_name, k.due_at, k.tz from taken k;
end;
$$;

create function public.finish_email_reminder(p_task uuid, p_send_at timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_reminders set sent_at = now() where task_id = p_task and claimed_for = p_send_at;
$$;

create function public.kick_email_reminders()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  url text;
  secret text;
begin
  if not exists (select 1 from public.due_email_reminders()) then return false; end if;
  select decrypted_secret into url from vault.decrypted_secrets where name = 'reminders_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'reminders_secret';
  if url is null or secret is null then return false; end if;
  perform net.http_post(url := url, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminders-secret', secret), timeout_milliseconds := 20000);
  return true;
end;
$$;

-- nightly: forget choices whose task is gone, and old log rows
create function public.purge_email_reminders()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.email_reminders r
    where r.created_at < now() - interval '7 days'
      and not exists (select 1 from public.tasks t where t.id = r.task_id and t.user_id = r.user_id);
  delete from public.email_reminder_log where at < now() - interval '7 days';
$$;

revoke all on function public.due_email_reminders() from public, anon, authenticated;
revoke all on function public.claim_email_reminders() from public, anon, authenticated;
revoke all on function public.finish_email_reminder(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.kick_email_reminders() from public, anon, authenticated;
revoke all on function public.purge_email_reminders() from public, anon, authenticated;
grant execute on function public.claim_email_reminders() to service_role;
grant execute on function public.finish_email_reminder(uuid, timestamptz) to service_role;

select cron.schedule('email-reminders', '* * * * *', $$ select public.kick_email_reminders(); $$);
select cron.schedule('purge-email-reminders', '45 3 * * *', $$ select public.purge_email_reminders(); $$);
