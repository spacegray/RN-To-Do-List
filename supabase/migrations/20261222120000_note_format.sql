-- Plan & Figure: formatting for notes (bold, color, alignment and so on). The text itself stays in `body`; this says
-- which characters are formatted (see src/lib/noteFormat.ts). Empty for plain notes. Versions of the app from before
-- this column ignore it.

alter table public.notes
  add column format jsonb
  check (format is null or (jsonb_typeof(format) = 'object' and pg_column_size(format) <= 524288));
