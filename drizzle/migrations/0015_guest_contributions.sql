-- Guest contributions: guestbook notes, song requests and guest photos, with couple moderation.
alter table public.weddings add column guest_posts_need_approval boolean not null default true;
alter table public.weddings add column guest_photos_open boolean not null default false;

alter table public.site_pages drop constraint site_pages_type_check;
alter table public.site_pages add constraint site_pages_type_check
  check (type in ('home','story','schedule','travel','party','photos','faq','rsvp','registry','guestbook','songs'));

insert into public.site_pages(wedding_id,type,title,position,visible,content)
  select w.id,v.type,v.title,v.pos,false,jsonb_build_object('intro','')
  from public.weddings w cross join (values ('guestbook','Guestbook',9),('songs','Song requests',10)) v(type,title,pos)
  on conflict (wedding_id,type) do nothing;

create function public.add_guest_pages() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_pages(wedding_id,type,title,position,visible,content) values
    (new.id,'guestbook','Guestbook',9,false,jsonb_build_object('intro','')),
    (new.id,'songs','Song requests',10,false,jsonb_build_object('intro',''))
    on conflict (wedding_id,type) do nothing;
  return new;
end $$;
revoke all on function public.add_guest_pages() from public,anon,authenticated;
create trigger add_guest_pages after insert on public.weddings
  for each row execute function public.add_guest_pages();

create table public.guest_posts (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  kind text not null check (kind in ('note','song','photo')),
  name text not null check (btrim(name) <> '' and char_length(name) <= 120),
  -- A guestbook message, a song title, or a photo caption.
  body text not null default '' check (char_length(body) <= 2000),
  artist text not null default '' check (char_length(artist) <= 200),
  photo_path text,
  status text not null default 'pending' check (status in ('pending','approved','hidden')),
  created_at timestamptz not null default now(),
  check ((kind = 'photo') = (photo_path is not null)),
  check (kind = 'photo' or btrim(body) <> ''),
  check (photo_path is null or photo_path like wedding_id::text || '/%')
);
create index guest_posts_wedding_idx on public.guest_posts (wedding_id, kind, status, created_at desc);

revoke all on public.guest_posts from anon, authenticated;
grant select, update, delete on public.guest_posts to authenticated;
grant all on public.guest_posts to service_role;
alter table public.guest_posts enable row level security;
create policy "Members moderate guest_posts" on public.guest_posts for all to authenticated
  using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));

-- Guests post through the server's privileged client after it has checked site access.
create function public.add_guest_post(site uuid, post jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
declare w public.weddings; k text := post->>'kind'; page text; total int; state text;
begin
  select * into w from public.weddings where id = site and published;
  if not found then raise exception 'closed'; end if;
  page := case k when 'note' then 'guestbook' when 'song' then 'songs' when 'photo' then 'photos' end;
  if page is null or (k = 'photo' and not w.guest_photos_open) or not exists (
    select 1 from public.site_pages p where p.wedding_id = site and p.type = page and p.visible
  ) then raise exception 'closed'; end if;
  -- Serialise posts per wedding so the cap cannot be raced past.
  perform pg_advisory_xact_lock(hashtextextended(site::text || ':' || k, 0));
  select count(*) into total from public.guest_posts where wedding_id = site and kind = k;
  if total >= (case when k = 'photo' then 2000 else 1000 end) then raise exception 'full'; end if;
  state := case when w.guest_posts_need_approval then 'pending' else 'approved' end;
  insert into public.guest_posts(wedding_id,kind,name,body,artist,photo_path,status)
    values(site,k,btrim(post->>'name'),btrim(coalesce(post->>'body','')),btrim(coalesce(post->>'artist','')),
      post->>'photo_path',state);
  return state;
end $$;
revoke all on function public.add_guest_post(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.add_guest_post(uuid,jsonb) to service_role;

create or replace function public.allow_guest_request(site text, client text, action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m bigint := floor(extract(epoch from clock_timestamp())/60);
  k text; n int; cap int;
begin
  if action not in ('password','lookup','reply','gift','post','photo') then return false; end if;
  if random() < 0.02 then delete from nupitals_private.guest_windows where minute < m-5; end if;
  foreach k in array array['client:' || client, 'site:' || site] loop
    cap := case when k like 'site:%' then 300 when action in ('password','gift','photo') then 20 when action = 'post' then 10 else 90 end;
    insert into nupitals_private.guest_windows as w values(action || ':' || k,m,1)
      on conflict(bucket) do update set hits = case when w.minute=m then least(w.hits+1,cap+1) else 1 end,
      minute=m returning hits into n;
    if n > cap then return false; end if;
  end loop;
  return true;
end $$;
