-- Sharing a copy of an itinerary or a split bill with people who may not have an account.
--   * shared_docs holds the copy, one per note, from when it was last sent. Changing the note doesn't change it.
--   * share_guests holds who was invited. `token` is the only way in: 64 random characters in that person's own link.
--   * share_replies holds comments and reactions, from guests and from the owner (no guest).
--   * Nobody can reach these tables from the app; the share function calls the functions below with the server's key.
--   * A copy opens only while its note is still there and unlocked, and the owner's account isn't being deleted.
--   * Limits: 20 people a note; 15 invitation emails a day per person and 30 in all, since sign-in codes and reminders
--     share the same daily allowance; 200 replies a note; 60 replies an hour per person; 40 booking links a day.

create table public.shared_docs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  note_id uuid not null unique,
  copy jsonb not null check (jsonb_typeof(copy) = 'object' and pg_column_size(copy) <= 262144),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_docs_user on public.shared_docs (user_id);

create table public.share_guests (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.shared_docs (id) on delete cascade,
  row_no integer not null check (row_no between 1 and 100),
  name text not null check (char_length(name) <= 40),
  email text not null default '' check (char_length(email) <= 120),
  token text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  tries integer not null default 0,
  invited_at timestamptz,
  opened_at timestamptz
);
create index share_guests_share on public.share_guests (share_id, row_no);

create table public.share_replies (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references public.shared_docs (id) on delete cascade,
  guest_id uuid references public.share_guests (id) on delete cascade,
  spot text not null check (char_length(spot) <= 42),
  about text not null default '' check (char_length(about) <= 80),
  body text not null default '' check (char_length(body) <= 500),
  emoji text not null default '' check (char_length(emoji) <= 8),
  created_at timestamptz not null default now(),
  check ((body = '') <> (emoji = ''))
);
create index share_replies_share on public.share_replies (share_id, created_at);
create index share_replies_guest on public.share_replies (guest_id);

-- addresses that asked for no more invitations, kept only as fingerprints
create table public.share_mutes (hash text primary key, at timestamptz not null default now());

-- one row per invitation email and per booking link read, for the daily limits
create table public.share_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  what text not null check (what in ('email', 'look')),
  at timestamptz not null default now()
);
create index share_log_at on public.share_log (what, at);
create index share_log_user on public.share_log (user_id);

alter table public.shared_docs enable row level security;
alter table public.share_guests enable row level security;
alter table public.share_replies enable row level security;
alter table public.share_mutes enable row level security;
alter table public.share_log enable row level security;
revoke all on public.shared_docs, public.share_guests, public.share_replies, public.share_mutes, public.share_log from public, anon, authenticated;

create function public.share_hash(p_email text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(lower(p_email), 'sha256'), 'hex');
$$;

-- the shared copy this person may use, and which guest they are (null for the owner)
create function public.share_find(p_token text, p_user uuid, p_note uuid)
returns table (share_id uuid, guest_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, g.id
  from public.shared_docs s
  join public.notes n on n.id = s.note_id and n.user_id = s.user_id and n.deleted_at is null and n.locked is null
  join public.profiles p on p.id = s.user_id and p.deletion_requested_at is null
  left join public.share_guests g on g.share_id = s.id and g.token = p_token
  where (p_token is not null and g.id is not null)
     or (p_token is null and s.user_id = p_user and s.note_id = p_note);
$$;

-- null when saved, otherwise why not
create function public.share_save(p_user uuid, p_note uuid, p_copy jsonb, p_guests jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
  gid uuid;
  kept uuid[] := '{}';
  x record;
begin
  if not exists (select 1 from public.notes n where n.id = p_note and n.user_id = p_user and n.deleted_at is null and n.locked is null) then return 'sync'; end if;
  if jsonb_array_length(p_guests) > 20 then return 'people'; end if;
  insert into public.shared_docs as d (user_id, note_id, copy) values (p_user, p_note, p_copy)
    on conflict (note_id) do update set copy = excluded.copy, updated_at = now() where d.user_id = p_user
    returning d.id into sid;
  if sid is null then return 'sync'; end if;
  -- a person is found again by their address, or else by their name, never by their place in the list: when someone is
  -- taken off, the next person mustn't get their link
  for x in select * from jsonb_to_recordset(p_guests) as r(row_no integer, name text, email text) loop
    select g.id into gid from public.share_guests g
      where g.share_id = sid and g.id <> all (kept)
        and ((x.email <> '' and g.email = x.email) or ((x.email = '' or g.email = '') and lower(g.name) = lower(x.name)))
      order by (g.email = x.email) desc, g.row_no limit 1;
    if gid is null then
      insert into public.share_guests (share_id, row_no, name, email) values (sid, x.row_no, x.name, x.email) returning id into gid;
    else
      update public.share_guests set row_no = x.row_no, name = x.name, email = coalesce(nullif(x.email, ''), email) where id = gid;
    end if;
    kept := kept || gid;
  end loop;
  -- someone taken off the doc loses their link
  delete from public.share_guests g where g.share_id = sid and g.id <> all (kept);
  return null;
end;
$$;

create function public.share_replies_for(p_token text, p_user uuid, p_note uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'spot', r.spot, 'about', r.about, 'body', r.body, 'emoji', r.emoji,
      'by', coalesce(g.name, ''), 'mine', r.guest_id is not distinct from f.guest_id, 'at', r.created_at) order by r.created_at), '[]'::jsonb)
  from public.share_find(p_token, p_user, p_note) f
  join public.share_replies r on r.share_id = f.share_id
  left join public.share_guests g on g.id = r.guest_id;
$$;

-- what an invited person sees; null when there's nothing to see any more
create function public.share_open(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
begin
  if p_token is null then return null; end if;
  select * into f from public.share_find(p_token, null, null);
  if f.guest_id is null then return null; end if;
  update public.share_guests set opened_at = now() where id = f.guest_id;
  return (select jsonb_build_object('copy', s.copy, 'owner', s.user_id, 'name', g.name, 'row', g.row_no, 'updated_at', s.updated_at, 'replies', public.share_replies_for(p_token, null, null))
    from public.shared_docs s join public.share_guests g on g.share_id = s.id where g.id = f.guest_id);
end;
$$;

-- what the owner sees: who was invited, their links, and what everyone said
create function public.share_mine(p_user uuid, p_note uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'updatedAt', (select s.updated_at from public.shared_docs s where s.id = f.share_id),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('row', g.row_no, 'name', g.name, 'email', g.email, 'token', g.token, 'invitedAt', g.invited_at, 'openedAt', g.opened_at) order by g.row_no)
      from public.share_guests g where g.share_id = f.share_id), '[]'::jsonb),
    'replies', public.share_replies_for(null, p_user, p_note))
  from (select (select x.share_id from public.share_find(null, p_user, p_note) x) as share_id) f;
$$;

create function public.share_stop(p_user uuid, p_note uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.shared_docs where user_id = p_user and note_id = p_note;
$$;

-- adds a comment, or turns a reaction on or off. Null when done, otherwise why not
create function public.share_say(p_token text, p_user uuid, p_note uuid, p_spot text, p_about text, p_body text, p_emoji text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
begin
  select * into f from public.share_find(p_token, p_user, p_note);
  if f.share_id is null then return 'gone'; end if;
  perform pg_advisory_xact_lock(hashtext('share_say' || f.share_id::text));
  if p_emoji <> '' then
    delete from public.share_replies r where r.share_id = f.share_id and r.guest_id is not distinct from f.guest_id and r.spot = p_spot and r.emoji = p_emoji;
    if found then return null; end if;
  end if;
  if (select count(*) from public.share_replies r where r.share_id = f.share_id) >= 200 then return 'full'; end if;
  if (select count(*) from public.share_replies r where r.share_id = f.share_id and r.guest_id is not distinct from f.guest_id and r.created_at > now() - interval '1 hour') >= 60 then return 'slow'; end if;
  insert into public.share_replies (share_id, guest_id, spot, about, body, emoji) values (f.share_id, f.guest_id, p_spot, p_about, p_body, p_emoji);
  return null;
end;
$$;

-- people take back their own; the owner can take away anyone's
create function public.share_unsay(p_token text, p_user uuid, p_note uuid, p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  f record;
begin
  select * into f from public.share_find(p_token, p_user, p_note);
  if f.share_id is null then return 'gone'; end if;
  delete from public.share_replies r where r.id = p_id and r.share_id = f.share_id and (p_token is null or r.guest_id = f.guest_id);
  return null;
end;
$$;

-- who to email now, within the limits. The same person at most once an hour and three times in all
create function public.share_claim_invites(p_user uuid, p_note uuid, p_rows integer[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
  room integer;
  wanted integer;
  out_list jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('share_claim_invites'));
  select x.share_id into sid from public.share_find(null, p_user, p_note) x;
  if sid is null then return jsonb_build_object('list', '[]'::jsonb, 'limit', 'sync'); end if;
  room := least(
    15 - (select count(*) from public.share_log l where l.what = 'email' and l.user_id = p_user and l.at > now() - interval '1 day'),
    30 - (select count(*) from public.share_log l where l.what = 'email' and l.at > now() - interval '1 day'));
  with ok as (
    select g.id, g.row_no from public.share_guests g
    where g.share_id = sid and g.row_no = any (p_rows) and g.email <> '' and g.tries < 3
      and (g.invited_at is null or g.invited_at < now() - interval '1 hour')
      and not exists (select 1 from public.share_mutes m where m.hash = public.share_hash(g.email))
  ), taken as (
    update public.share_guests g set tries = g.tries + 1
      from (select id from ok order by row_no limit greatest(room, 0)) k where g.id = k.id
      returning g.id, g.name, g.email, g.token, g.tries
  ), logged as (
    insert into public.share_log (user_id, what) select p_user, 'email' from taken
  )
  select (select count(*) from ok), (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'email', t.email, 'token', t.token, 'tries', t.tries)), '[]'::jsonb) from taken t)
    into wanted, out_list;
  return jsonb_build_object('list', out_list, 'limit', case when wanted > greatest(room, 0) then 'today' when wanted < cardinality(p_rows) then 'some' end);
end;
$$;

create function public.share_invited(p_guest uuid)
returns void language sql security definer set search_path = '' as $$
  update public.share_guests set invited_at = now() where id = p_guest;
$$;

create function public.share_mute(p_token text)
returns void language sql security definer set search_path = '' as $$
  insert into public.share_mutes (hash) select public.share_hash(g.email) from public.share_guests g where g.token = p_token and g.email <> '' on conflict do nothing;
$$;

create function public.share_claim_look(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('share_look' || p_user::text));
  if (select count(*) from public.share_log l where l.what = 'look' and l.user_id = p_user and l.at > now() - interval '1 day') >= 40 then return 'today'; end if;
  insert into public.share_log (user_id, what) values (p_user, 'look');
  return null;
end;
$$;

-- nightly: copies whose note is gone, and old log rows
create function public.purge_shares()
returns void language sql security definer set search_path = '' as $$
  delete from public.shared_docs s where not exists (select 1 from public.notes n where n.id = s.note_id and n.user_id = s.user_id and n.deleted_at is null);
  delete from public.share_log where at < now() - interval '7 days';
$$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'share\_%' or p.proname = 'purge_shares') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end;
$$;

select cron.schedule('purge-shares', '50 3 * * *', $$ select public.purge_shares(); $$);
