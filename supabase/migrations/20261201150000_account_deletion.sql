-- Daypad: delete my account, with a 7-day grace period.
--
--   * request_account_deletion() marks the caller's own account; nothing is erased yet.
--   * cancel_account_deletion() clears the mark ("Keep my account" when signing back in).
--   * purge_deleted_accounts() runs nightly and erases accounts marked more than 7 days ago. Deleting the auth user
--     cascades to the profile, settings, lists, tasks and notes.
-- Each function only ever touches the caller's own row (auth.uid()); the purge can only be run by the scheduler.

alter table public.profiles add column deletion_requested_at timestamptz;
comment on column public.profiles.deletion_requested_at is
  'Set when the person asks to delete their account; the account is erased 7 days later unless they cancel.';

create function public.request_account_deletion()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  at timestamptz := now();
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  update public.profiles set deletion_requested_at = at, updated_at = at where id = auth.uid();
  return at + interval '7 days';
end;
$$;

create function public.cancel_account_deletion()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  update public.profiles set deletion_requested_at = null, updated_at = now() where id = auth.uid();
end;
$$;

create function public.purge_deleted_accounts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from auth.users u
    using public.profiles p
    where p.id = u.id and p.deletion_requested_at < now() - interval '7 days';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.request_account_deletion() from public, anon;
revoke all on function public.cancel_account_deletion() from public, anon;
revoke all on function public.purge_deleted_accounts() from public, anon, authenticated;
grant execute on function public.request_account_deletion() to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;

select cron.schedule('purge-deleted-accounts', '30 3 * * *', $$ select public.purge_deleted_accounts(); $$);
