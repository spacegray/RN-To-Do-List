-- Plan & Figure: locked notes. The text, formatting and calculation of a locked note are encrypted on the person's device
-- (see src/lib/noteLock.ts) and only the result is kept here; body, format and calc are empty for these notes. The
-- password and the recovery code never reach the server. Versions of the app from before this column ignore it.

alter table public.notes
  add column locked jsonb
  check (locked is null or (jsonb_typeof(locked) = 'object' and pg_column_size(locked) <= 2097152));
