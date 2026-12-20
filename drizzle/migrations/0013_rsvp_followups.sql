alter table public.rsvp_questions add column audience text not null default 'all'
  check (audience in ('all','attending','declined'));
