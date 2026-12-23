-- Plan & Figure: notes made from a template (trip budget, expenses, home bills, split bill, itinerary). `body` holds the
-- whole note as readable text; this holds what's in its boxes (see src/lib/noteForm.ts). Empty for ordinary and locked
-- notes. Versions of the app from before this column ignore it.

alter table public.notes
  add column form jsonb
  check (form is null or (jsonb_typeof(form) = 'object' and pg_column_size(form) <= 524288));
