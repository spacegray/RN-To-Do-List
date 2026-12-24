-- Plan & Figure: the folder a note is in (finance, travel, personal; see src/lib/folders.ts), or null for none. Kept as
-- text so more can be added without another change. Versions of the app from before this column ignore it.

alter table public.notes
  add column folder text
  check (folder is null or char_length(folder) between 1 and 40);
