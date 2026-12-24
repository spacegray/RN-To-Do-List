-- Note folder column: optional, short text, and untouched by app versions that do not know it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('ffffffff-0000-0000-0000-000000000001', 'folder-test@example.com');
set local role authenticated;
set local request.jwt.claims = '{"sub":"ffffffff-0000-0000-0000-000000000001","role":"authenticated"}';

insert into public.notes (id, title, body, updated_at) values ('ffffffff-0000-0000-0000-00000000000a', 'Plain', 'hello', now() - interval '3 minutes');
select is((select folder from public.notes where title = 'Plain'), null, 'a note starts in no folder');

select lives_ok(
  $$ update public.notes set folder = 'travel', updated_at = now() - interval '2 minutes' where title = 'Plain' $$,
  'the owner can choose a folder');
select is((select folder from public.notes where title = 'Plain'), 'travel', 'and read it back');

insert into public.notes (id, title, body, updated_at) values ('ffffffff-0000-0000-0000-00000000000a', 'Plain', '', now() - interval '1 minute')
  on conflict (id) do update set title = excluded.title, body = excluded.body, pinned = true, updated_at = excluded.updated_at;
select ok((select pinned and folder = 'travel' from public.notes where title = 'Plain'), 'an older app saving the note keeps the folder');

select throws_ok($$ insert into public.notes (title, folder) values ('bad', '') $$, '23514', null, 'an empty name is refused');
select throws_ok($$ insert into public.notes (title, folder) values ('big', repeat('a', 41)) $$, '23514', null, 'a long name is refused');

set local request.jwt.claims = '{"sub":"ffffffff-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.notes where title = 'Plain'), 0, 'someone else cannot see it');

select * from finish();
rollback;
