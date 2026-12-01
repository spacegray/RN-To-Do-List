-- Delete my account: scheduling, cancelling, and the nightly purge after 7 days. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'cleo@example.test', '{}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'dev@example.test', '{}');
insert into public.notes (user_id, title) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Cleo''s note');

-- Cleo asks to delete her account.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select ok(public.request_account_deletion() > now() + interval '6 days', 'asking to delete returns a date a week away');
select isnt((select deletion_requested_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), null,
  'the account is marked, not erased');
select throws_ok($$ update public.profiles set deletion_requested_at = null where id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  '42501', null, 'the mark can only be changed through the functions');

-- Dev can't touch Cleo's mark, and can't run the purge.
select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-0000-0000-0000-000000000002", "role": "authenticated"}', true);
select lives_ok($$ select public.cancel_account_deletion() $$, 'cancelling only affects your own account');
select throws_ok($$ select public.purge_deleted_accounts() $$, '42501', null, 'nobody signed in can run the purge');
reset role;
select isnt((select deletion_requested_at from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), null,
  'Cleo''s account is still marked after Dev cancels his own');

-- Signed-out visitors can't call either function.
set local role anon;
select throws_ok($$ select public.request_account_deletion() $$, '42501', null, 'signed-out visitors cannot ask to delete');
reset role;

-- Within the 7 days nothing is erased; after them, everything is.
select is(public.purge_deleted_accounts(), 0, 'nothing is erased during the grace period');
update public.profiles set deletion_requested_at = now() - interval '8 days' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(public.purge_deleted_accounts(), 1, 'after 7 days the account is erased');
select is((select count(*)::int from public.notes where user_id = 'aaaaaaaa-0000-0000-0000-000000000001')
  + (select count(*)::int from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 0,
  'its notes and profile go with it');

select * from finish();
rollback;
