-- Daypad: multiple lists and the shelf. Each list gets a colour, an optional emoji, a kind (which drawer it sits in
-- on the file-cabinet shelf) and an archived time (saved to the shelf). Existing lists become violet personal lists.

alter table public.lists
  add column color text not null default 'violet'
    check (color in ('violet', 'coral', 'pink', 'lime', 'sky', 'mint', 'sun', 'taupe')),
  add column emoji text check (char_length(emoji) <= 8),
  add column kind text not null default 'personal' check (kind in ('personal', 'work', 'school')),
  add column archived_at timestamptz;
