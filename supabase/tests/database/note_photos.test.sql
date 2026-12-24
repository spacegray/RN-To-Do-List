-- Photos in notes: the note's list, the upload limits, and which files the nightly clear-up may delete.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'photo-test@example.com'), ('eeeeeeee-0000-4000-8000-000000000002', 'photo-other@example.com');
set local role authenticated;
set local request.jwt.claims = '{"sub":"eeeeeeee-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.notes (id, title, body, updated_at) values ('eeeeeeee-0000-4000-8000-00000000000a', 'Trip', 'hello', now() - interval '3 minutes');
select is((select photos from public.notes where title = 'Trip'), null, 'a note starts with no photos');
select lives_ok($$ update public.notes set photos = '[{"id":"eeeeeeee-0000-4000-8000-0000000000f1","w":10,"h":10,"frame":"tape"}]', updated_at = now() - interval '2 minutes' where title = 'Trip' $$, 'the owner can list one');
insert into public.notes (id, title, body, updated_at) values ('eeeeeeee-0000-4000-8000-00000000000a', 'Trip', 'edited', now() - interval '1 minute')
  on conflict (id) do update set title = excluded.title, body = excluded.body, updated_at = excluded.updated_at;
select ok((select body = 'edited' and jsonb_array_length(photos) = 1 from public.notes where title = 'Trip'), 'an older app saving the note keeps the photos');
select throws_ok($$ insert into public.notes (title, photos) values ('bad', '{}') $$, '23514', null, 'anything but a list is refused');
select throws_ok($$ insert into public.notes (title, photos) select 'many', jsonb_agg(i) from generate_series(1, 11) i $$, '23514', null, 'more than ten are refused');

select throws_ok($$ select * from public.photo_files $$, '42501', null, 'people cannot read the list of files');
select throws_ok($$ select public.claim_photo('eeeeeeee-0000-4000-8000-000000000001', gen_random_uuid()) $$, '42501', null, 'or claim an upload themselves');
select throws_ok($$ select public.forget_photos(array[gen_random_uuid()]) $$, '42501', null, 'or forget one');
select throws_ok($$ select * from public.unused_photos() $$, '42501', null, 'or list unused ones');

set local role service_role;
select is(public.claim_photo('eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-0000000000f1'), null, 'the server can claim an upload');
select throws_ok($$ select public.claim_photo('eeeeeeee-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-0000000000f1') $$, '23505', null, 'the same ID only once');

reset role;
insert into public.photo_files (id, user_id) select gen_random_uuid(), 'eeeeeeee-0000-4000-8000-000000000001' from generate_series(1, 39);
select is(public.claim_photo('eeeeeeee-0000-4000-8000-000000000001', gen_random_uuid()), 'today', 'forty a day');
select is(public.claim_photo('eeeeeeee-0000-4000-8000-000000000002', gen_random_uuid()), null, 'someone else is unaffected');
insert into public.photo_files (id, user_id, created_at) select gen_random_uuid(), 'eeeeeeee-0000-4000-8000-000000000002', now() - interval '1 day 1 hour' from generate_series(1, 199);
select is(public.claim_photo('eeeeeeee-0000-4000-8000-000000000002', gen_random_uuid()), 'full', 'two hundred in all');

delete from public.photo_files where id <> 'eeeeeeee-0000-4000-8000-0000000000f1' and user_id::text like 'eeeeeeee%';
update public.photo_files set created_at = now() - interval '3 days' where id = 'eeeeeeee-0000-4000-8000-0000000000f1';
select is((select count(*)::int from public.unused_photos() where user_id::text like 'eeeeeeee%'), 0, 'a photo in a note is kept');
update public.notes set photos = null, updated_at = now() where title = 'Trip';
select is((select count(*)::int from public.unused_photos() where user_id::text like 'eeeeeeee%'), 1, 'one taken out of its note is not');
update public.notes set photos = '[{"id":"eeeeeeee-0000-4000-8000-0000000000f1"}]', updated_at = now() where title = 'Trip';
delete from auth.users where id = 'eeeeeeee-0000-4000-8000-000000000001';
select is((select count(*)::int from public.unused_photos() where user_id::text like 'eeeeeeee%'), 1, 'nor one whose account is gone');
update public.photo_files set created_at = now() where user_id::text like 'eeeeeeee%';
select is((select count(*)::int from public.unused_photos() where user_id::text like 'eeeeeeee%'), 0, 'new uploads get two days for their note to arrive');

select * from finish();
rollback;
