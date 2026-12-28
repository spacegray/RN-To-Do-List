-- Sharing a copy: only through the server, only while the note is there, and only with your own link.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

insert into auth.users (id, email) values ('dddddddd-0000-0000-0000-000000000001', 'share-a@example.com'), ('dddddddd-0000-0000-0000-000000000002', 'share-b@example.com');
insert into public.notes (id, user_id, title, body) values ('dddddddd-0000-0000-0000-00000000000a', 'dddddddd-0000-0000-0000-000000000001', 'Trip', 'x');
create temp table t (k text primary key, v text);

select is(public.share_save('dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-00000000000a', '{}', '[]'), 'sync', 'nobody can share someone else''s note');
select is(public.share_save('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', '{"v":1}',
  '[{"row_no":1,"name":"Riley","email":"riley@example.com"},{"row_no":2,"name":"Alex","email":""}]'), null, 'the owner can');
insert into t select name, token from public.share_guests;
select is((select count(distinct v)::int from t where length(v) = 64), 2, 'each person has a long link of their own');

select is(public.share_open((select v from t where k = 'Riley'))->>'name', 'Riley', 'a link opens the copy as that person');
select is(public.share_open('nope'), null, 'a made-up link opens nothing');
select is(public.share_open(null), null, 'nor does no link');
select isnt((select opened_at from public.share_guests where name = 'Riley'), null, 'and the owner can tell');

select is(public.share_say((select v from t where k = 'Riley'), null, null, 'all', '', 'Can''t wait', ''), null, 'a guest can comment');
select is(public.share_say((select v from t where k = 'Alex'), null, null, 'd0', 'Day 1', '', '🎉'), null, 'and react');
select is(public.share_say(null, 'dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', 'all', '', 'Me too', ''), null, 'the owner can answer');
select is(public.share_say(null, 'dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-00000000000a', 'all', '', 'Hi', ''), 'gone', 'another account cannot');
select is(jsonb_array_length(public.share_mine('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a')->'replies'), 3, 'the owner sees all three');
select is(public.share_mine('dddddddd-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-00000000000a')->'guests', '[]'::jsonb, 'another account sees none of the people');
select is(position('example.com' in public.share_open((select v from t where k = 'Alex'))::text), 0, 'a guest never sees an address');

select public.share_unsay((select v from t where k = 'Alex'), null, null, (select id from public.share_replies where body = 'Can''t wait'));
select is((select count(*)::int from public.share_replies), 3, 'a guest cannot take away someone else''s comment');
select public.share_say((select v from t where k = 'Alex'), null, null, 'd0', 'Day 1', '', '🎉');
select is((select count(*)::int from public.share_replies where emoji <> ''), 0, 'the same reaction again takes it back');

select is(jsonb_array_length(public.share_claim_invites('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', '{1,2}')->'list'), 1, 'only people with an address are emailed');
update public.share_guests set invited_at = now() where name = 'Riley';
select is(jsonb_array_length(public.share_claim_invites('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', '{1}')->'list'), 0, 'and not twice within the hour');
update public.share_guests set invited_at = null where name = 'Riley';
insert into public.share_log (user_id, what) select 'dddddddd-0000-0000-0000-000000000001', 'email' from generate_series(1, 14);
select is(public.share_claim_invites('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', '{1}')->>'limit', 'today', 'fifteen a day is the most');
delete from public.share_log;
select public.share_mute((select v from t where k = 'Riley'));
select is(jsonb_array_length(public.share_claim_invites('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', '{1}')->'list'), 0, 'nobody who asked to be left alone is emailed');

-- Riley is taken off, so Alex moves up a place
select public.share_save('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a', '{"v":1}', '[{"row_no":1,"name":"Alex","email":"alex@example.com"}]');
select is(public.share_open((select v from t where k = 'Riley')), null, 'someone taken off loses their link');
select is(public.share_open((select v from t where k = 'Alex'))->>'name', 'Alex', 'and the others keep theirs');

update public.notes set locked = '{"v":1}' where id = 'dddddddd-0000-0000-0000-00000000000a';
select is(public.share_open((select v from t where k = 'Alex')), null, 'a locked note closes its copy');
update public.notes set locked = null, deleted_at = now() where id = 'dddddddd-0000-0000-0000-00000000000a';
select is(public.share_open((select v from t where k = 'Alex')), null, 'and so does a deleted one');
update public.notes set deleted_at = null where id = 'dddddddd-0000-0000-0000-00000000000a';
select public.share_stop('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.share_guests), 0, 'stopping takes every link away');

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$ select * from public.share_guests $$, '42501', null, 'the app cannot read the tables');
select throws_ok($$ select public.share_open('x') $$, '42501', null, 'nor call the functions');
select throws_ok($$ select public.share_mine('dddddddd-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-00000000000a') $$, '42501', null, 'not even for its own note');
set local role anon;
select throws_ok($$ select public.share_open('x') $$, '42501', null, 'and neither can a visitor');

select * from finish();
rollback;
