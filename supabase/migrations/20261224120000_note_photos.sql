-- Photos in notes. The picture files live in Cloudinary as private ("authenticated") files; a note only lists which
-- photos it has and how they look (see src/lib/photos.ts). Versions of the app from before this column ignore it.
--   * photo_files is the server's own list of uploads, for the limits and for clearing up. It has no foreign keys on
--     purpose: the rows must outlive a deleted note or account until the files themselves are gone.
--   * claim_photo() is called by the photos function before each upload.
--   * kick_photo_cleanup() runs nightly and asks the function to delete files no note uses any more. It borrows the
--     reminder sender's two Vault secrets, and does nothing until they exist.

alter table public.notes
  add column photos jsonb
  check (photos is null or (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 10 and pg_column_size(photos) <= 16384));

create table public.photo_files (
  id uuid primary key,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index photo_files_user on public.photo_files (user_id, created_at);
alter table public.photo_files enable row level security;
revoke all on public.photo_files from public, anon, authenticated;

-- null when it's fine to upload, otherwise which limit was reached
create function public.claim_photo(p_user uuid, p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- one claim at a time, so a burst can't slip past a limit
  perform pg_advisory_xact_lock(hashtext('claim_photo'));
  if (select count(*) from public.photo_files where user_id = p_user) >= 200 then return 'full'; end if;
  if (select count(*) from public.photo_files where user_id = p_user and created_at > now() - interval '1 day') >= 40 then return 'today'; end if;
  if (select count(*) from public.photo_files) >= 20000 then return 'closed'; end if;
  insert into public.photo_files (id, user_id) values (p_id, p_user);
  return null;
end;
$$;

-- uploads no note of their owner lists. Two days' grace: the note may not have synced yet.
create function public.unused_photos()
returns table (id uuid, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select f.id, f.user_id from public.photo_files f
  where f.created_at < now() - interval '2 days'
    and not exists (
      select 1 from public.notes n
      where n.user_id = f.user_id and n.photos @> jsonb_build_array(jsonb_build_object('id', f.id)))
  order by f.created_at
  limit 100;
$$;

create function public.forget_photos(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.photo_files where id = any (p_ids);
$$;

create function public.kick_photo_cleanup()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  url text;
  secret text;
begin
  if not exists (select 1 from public.unused_photos()) then return false; end if;
  select replace(decrypted_secret, '/send-reminders', '/photos') into url from vault.decrypted_secrets where name = 'reminders_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'reminders_secret';
  if url is null or secret is null then return false; end if;
  perform net.http_post(url := url, body := '{"do":"clean"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminders-secret', secret), timeout_milliseconds := 60000);
  return true;
end;
$$;

revoke all on function public.claim_photo(uuid, uuid) from public, anon, authenticated;
revoke all on function public.unused_photos() from public, anon, authenticated;
revoke all on function public.forget_photos(uuid[]) from public, anon, authenticated;
revoke all on function public.kick_photo_cleanup() from public, anon, authenticated;
grant execute on function public.claim_photo(uuid, uuid) to service_role;
grant execute on function public.unused_photos() to service_role;
grant execute on function public.forget_photos(uuid[]) to service_role;

-- every ten minutes for an hour, so a big clear-out finishes in one night
select cron.schedule('photo-cleanup', '*/10 4 * * *', $$ select public.kick_photo_cleanup(); $$);
