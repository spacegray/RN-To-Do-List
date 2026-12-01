-- Daypad: hand-ordered lists. Each task gets a position (lower first) for "Mine" order; each list remembers whether
-- it shows the smart order (priority, then due time) or the person's own order.

alter table public.tasks
  add column position double precision not null default 0;

alter table public.lists
  add column sort_mode text not null default 'smart' check (sort_mode in ('smart', 'manual'));
