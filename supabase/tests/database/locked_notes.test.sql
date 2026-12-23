-- Locked notes column: optional, a JSON object, size-limited, and untouched by app versions that don't know it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('dddddddd-0000-0000-0000-000000000001', 'lock-test@example.com');
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}';

insert into public.notes (id, title, body, updated_at) values ('dddddddd-0000-0000-0000-00000000000a', 'Plain', 'hello', now() - interval '3 minutes');
select is((select locked from public.notes where title = 'Plain'), null, 'a plain note is not locked');

select lives_ok(
  $$ update public.notes set body = '', locked = '{"v":1,"kid":"k","d":"c2VjcmV0"}', updated_at = now() - interval '2 minutes' where title = 'Plain' $$,
  'the owner can lock a note');
select is((select locked->>'d' from public.notes where title = 'Plain'), 'c2VjcmV0', 'and read it back');

insert into public.notes (id, title, body, updated_at) values ('dddddddd-0000-0000-0000-00000000000a', 'Plain', '', now() - interval '1 minute')
  on conflict (id) do update set title = excluded.title, body = excluded.body, pinned = true, updated_at = excluded.updated_at;
select ok((select pinned and locked is not null from public.notes where title = 'Plain'), 'an older app saving the note keeps it locked');

select throws_ok($$ insert into public.notes (title, locked) values ('bad', '[1]') $$, '23514', null, 'a list is refused');
select throws_ok($$ insert into public.notes (title, locked) values ('big', jsonb_build_object('x', repeat('a', 2200000))) $$, '23514', null, 'an oversized one is refused');

set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.notes where title = 'Plain'), 0, 'someone else cannot see it');

select * from finish();
rollback;
