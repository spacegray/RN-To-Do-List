-- Note formatting column: optional, a JSON object, size-limited, and untouched by app versions that don't know it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000001', 'format-test@example.com');
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated"}';

insert into public.notes (id, title, body, updated_at) values ('cccccccc-0000-0000-0000-00000000000a', 'Plain', 'hello', now() - interval '3 minutes');
select is((select format from public.notes where title = 'Plain'), null, 'a plain note has no formatting');

select lives_ok(
  $$ update public.notes set format = '{"v":1,"h":"5.x","lines":[{"n":0,"s":[{"f":0,"t":5,"b":1}]}]}', updated_at = now() - interval '2 minutes' where title = 'Plain' $$,
  'the owner can save formatting');
select is((select format->'lines'->0->'s'->0->>'t' from public.notes where title = 'Plain'), '5', 'and read it back');

insert into public.notes (id, title, body, updated_at) values ('cccccccc-0000-0000-0000-00000000000a', 'Plain', 'hello', now() - interval '1 minute')
  on conflict (id) do update set title = excluded.title, body = excluded.body, pinned = true, updated_at = excluded.updated_at;
select ok((select pinned and format is not null from public.notes where title = 'Plain'), 'an older app saving the note keeps its formatting');

select throws_ok($$ insert into public.notes (title, format) values ('bad', '[1]') $$, '23514', null, 'a list is refused');
select throws_ok($$ insert into public.notes (title, format) values ('big', jsonb_build_object('x', repeat('a', 600000))) $$, '23514', null, 'oversized formatting is refused');

set local request.jwt.claims = '{"sub":"cccccccc-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.notes where title = 'Plain'), 0, 'someone else cannot see it');

select * from finish();
rollback;
