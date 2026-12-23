-- Email reminders: private to their owner, sent once at the right time, retried, and capped.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, email_confirmed_at) values
  ('dddddddd-0000-0000-0000-000000000001', 'remind-a@example.com', now()),
  ('dddddddd-0000-0000-0000-000000000002', 'remind-b@example.com', now());
select set_config('test.list', (select id::text from public.lists where user_id = 'dddddddd-0000-0000-0000-000000000001'), true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000001","role":"authenticated"}';
insert into public.tasks (id, list_id, title, due_at) values
  ('dddddddd-0000-0000-0000-00000000000a', current_setting('test.list')::uuid, 'Due now', now()),
  ('dddddddd-0000-0000-0000-00000000000b', current_setting('test.list')::uuid, 'In an hour', now() + interval '60 minutes'),
  ('dddddddd-0000-0000-0000-00000000000c', current_setting('test.list')::uuid, 'Tomorrow', now() + interval '20 hours');
select lives_ok($$ insert into public.email_reminders (task_id, minutes_before, tz) values
  ('dddddddd-0000-0000-0000-00000000000a', 0, 'America/New_York'), ('dddddddd-0000-0000-0000-00000000000b', 60, 'America/New_York'), ('dddddddd-0000-0000-0000-00000000000c', 60, 'America/New_York') $$, 'the owner can turn reminders on');
select lives_ok($$ insert into public.email_reminders (task_id, minutes_before, tz) values ('dddddddd-0000-0000-0000-00000000000c', 0, 'UTC') on conflict (task_id) do update set minutes_before = excluded.minutes_before, tz = excluded.tz $$, 'and change one the way the app does');
select throws_ok($$ insert into public.email_reminders (task_id, minutes_before) values (gen_random_uuid(), 7) $$, '23514', null, 'only the offered times are allowed');
select throws_ok($$ update public.email_reminders set sent_at = null $$, '42501', null, 'nobody can rewrite what was sent');
select throws_ok($$ select public.claim_email_reminders() $$, '42501', null, 'people cannot run the sender');
select throws_ok($$ select * from public.due_email_reminders() $$, '42501', null, 'or see who is due');
select throws_ok($$ select * from public.email_reminder_log $$, '42501', null, 'or read the log');

set local request.jwt.claims = '{"sub":"dddddddd-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.email_reminders), 0, 'someone else sees none of them');
select throws_ok($$ insert into public.email_reminders (task_id, minutes_before) values ('dddddddd-0000-0000-0000-00000000000a', 60) on conflict (task_id) do update set minutes_before = 60 $$, '42501', null, 'and cannot take one over');
delete from public.email_reminders;

reset role;
select is((select count(*)::int from public.email_reminders where user_id = 'dddddddd-0000-0000-0000-000000000001'), 3, 'or delete one');
-- another person's task: the owner is checked again when sending
insert into public.email_reminders (task_id, user_id, minutes_before) values ('dddddddd-0000-0000-0000-0000000000ff', 'dddddddd-0000-0000-0000-000000000002', 0);

create temp table first_run as select * from public.claim_email_reminders();
select set_eq('select title from first_run', array['Due now', 'In an hour'], 'reminders that are due go out, later ones wait');
select is((select email from first_run where title = 'Due now'), 'remind-a@example.com', 'to the owner');
select is((select count(*)::int from public.claim_email_reminders()), 0, 'and only once');

update public.email_reminders set claimed_at = now() - interval '3 minutes' where claimed_for is not null;
select public.finish_email_reminder(task_id, send_at) from first_run where title = 'In an hour';
select set_eq('select title from public.claim_email_reminders()', array['Due now'], 'one that failed is tried again, one that arrived is not');
update public.email_reminders set claimed_at = now() - interval '3 minutes', attempts = 3 where claimed_for is not null;
select is((select count(*)::int from public.claim_email_reminders()), 0, 'three tries at most');

update public.tasks set due_at = now() - interval '5 minutes' where title = 'Due now';
update public.email_reminders set created_at = now() - interval '1 day';
select set_eq('select title from public.claim_email_reminders()', array['Due now'], 'a new due time sends again');
update public.tasks set due_at = now() - interval '4 minutes', done = true where title = 'Due now';
select is((select count(*)::int from public.claim_email_reminders()), 0, 'finished tasks stay quiet');
update public.tasks set due_at = now() - interval '2 hours', done = false where title = 'Due now';
select is((select count(*)::int from public.claim_email_reminders()), 0, 'nothing goes out more than an hour late');

update public.tasks set due_at = now() - interval '3 minutes' where title = 'Due now';
insert into public.email_reminder_log (user_id) select 'dddddddd-0000-0000-0000-000000000001' from generate_series(1, 10);
select is((select count(*)::int from public.claim_email_reminders()), 0, 'ten a day per person');
select is(public.kick_email_reminders(), false, 'without its secrets the scheduler does nothing');

select * from finish();
rollback;
