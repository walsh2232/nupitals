-- A page-view key can only increment a counter. It has no read or dashboard privileges.
alter table public.weddings add column view_key uuid not null default gen_random_uuid();
alter table public.gifts add column thank_you_draft text not null default '' check(length(thank_you_draft)<=4000);
create table public.site_views(
  wedding_id uuid not null references public.weddings on delete cascade,
  day date not null default (now() at time zone 'UTC')::date,
  page text not null,
  views integer not null default 1 check(views>0),
  primary key(wedding_id,day,page)
);
alter table public.site_views enable row level security;
revoke all on public.site_views from public,anon,authenticated;
grant select on public.site_views to authenticated;
create policy "Couple reads page views" on public.site_views for select to authenticated
  using (public.is_wedding_member(wedding_id));

create function public.count_site_view(site_slug text, view_key_input uuid, page_type text)
returns void language sql security invoker set search_path='' as $$
  insert into public.site_views(wedding_id,page)
  select w.id,p.type from public.weddings w join public.site_pages p on p.wedding_id=w.id
    where w.slug=site_slug and w.published and w.view_key=view_key_input and p.visible and p.type=page_type
  on conflict(wedding_id,day,page) do update set views=public.site_views.views+1;
$$;
revoke all on function public.count_site_view(text,uuid,text) from public,anon,authenticated;
grant execute on function public.count_site_view(text,uuid,text) to service_role;

create function public.rotate_view_key() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.guest_password_hash is distinct from old.guest_password_hash or new.privacy<>old.privacy or new.published<>old.published then
    new.view_key:=gen_random_uuid();
  end if;
  return new;
end $$;
create trigger rotate_view_key before update of guest_password_hash,privacy,published on public.weddings
  for each row execute function public.rotate_view_key();
