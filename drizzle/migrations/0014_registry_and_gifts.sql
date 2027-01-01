-- Built-in registry: gifts and cash funds listed on the site, guest claims and a gift tracker.
alter table public.weddings add column currency text not null default 'USD'
  check (currency in ('USD','EUR','GBP','AUD','CAD','NZD','CHF','SEK','NOK','DKK','SGD','ZAR'));

alter table public.site_pages drop constraint site_pages_type_check;
alter table public.site_pages add constraint site_pages_type_check
  check (type in ('home','story','schedule','travel','party','photos','faq','rsvp','registry'));

-- Hidden until the couple turns it on from the registry dashboard.
insert into public.site_pages(wedding_id,type,title,position,visible,content)
  select id,'registry','Registry',8,false,jsonb_build_object('intro','') from public.weddings
  on conflict (wedding_id,type) do nothing;

create function public.add_registry_page() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_pages(wedding_id,type,title,position,visible,content)
    values(new.id,'registry','Registry',8,false,jsonb_build_object('intro',''))
    on conflict (wedding_id,type) do nothing;
  return new;
end $$;
revoke all on function public.add_registry_page() from public,anon,authenticated;
create trigger add_registry_page after insert on public.weddings
  for each row execute function public.add_registry_page();

create table public.registry_items (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  kind text not null check (kind in ('gift','fund')),
  title text not null check (btrim(title) <> '' and char_length(title) <= 200),
  description text not null default '' check (char_length(description) <= 2000),
  -- A gift's shop page, or where guests send a fund contribution.
  url text not null default '' check (url = '' or (url ~ '^https://' and char_length(url) <= 2000)),
  photo_path text,
  -- A gift's price or a fund's goal, in minor units of the wedding currency.
  price_cents integer check (price_cents between 0 and 100000000),
  quantity integer not null default 1 check (quantity between 1 and 999),
  payment_note text not null default '' check (char_length(payment_note) <= 1000),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index registry_items_wedding_idx on public.registry_items (wedding_id);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  item_id uuid references public.registry_items(id) on delete set null,
  -- Kept on the gift so the tracker still reads well after an item is removed.
  title text not null check (btrim(title) <> '' and char_length(title) <= 200),
  kind text not null check (kind in ('gift','fund','other')),
  giver_name text not null check (btrim(giver_name) <> '' and char_length(giver_name) <= 200),
  giver_email text not null default '' check (char_length(giver_email) <= 320),
  quantity integer not null default 1 check (quantity between 1 and 999),
  amount_cents integer check (amount_cents between 1 and 100000000),
  message text not null default '' check (char_length(message) <= 2000),
  source text not null default 'couple' check (source in ('guest','couple')),
  cancel_token uuid not null default gen_random_uuid() unique,
  received_at timestamptz,
  thanked_at timestamptz,
  created_at timestamptz not null default now()
);
create index gifts_wedding_idx on public.gifts (wedding_id);
create index gifts_item_idx on public.gifts (item_id);

do $$ declare t text; begin
  foreach t in array array['registry_items','gifts'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Members manage %s" on public.%I for all to authenticated using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id))', t, t);
  end loop;
end $$;

create function public.check_gift_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.item_id is not null and not exists (
    select 1 from public.registry_items where id = new.item_id and wedding_id = new.wedding_id
  ) then raise exception 'Registry item belongs to another wedding'; end if;
  return new;
end $$;
create trigger check_child before insert or update on public.gifts
  for each row execute function public.check_gift_item();

-- Guest claims run with the server's privileged client after it has checked site access.
create function public.claim_registry_item(site uuid, item uuid, giver jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare i public.registry_items; taken int; wanted int; cents int; token uuid;
begin
  perform 1 from public.weddings w where w.id = site and w.published and exists (
    select 1 from public.site_pages p where p.wedding_id = site and p.type = 'registry' and p.visible);
  if not found then raise exception 'closed'; end if;
  select * into i from public.registry_items where id = item and wedding_id = site for update;
  if not found then raise exception 'unavailable'; end if;
  if i.kind = 'gift' then
    wanted := coalesce((giver->>'quantity')::int, 1);
    select coalesce(sum(quantity),0) into taken from public.gifts where item_id = i.id;
    if wanted < 1 or taken + wanted > i.quantity then raise exception 'unavailable'; end if;
  else
    wanted := 1;
    cents := (giver->>'amount_cents')::int;
    if cents is null or cents < 1 then raise exception 'amount_required'; end if;
  end if;
  insert into public.gifts(wedding_id,item_id,title,kind,giver_name,giver_email,quantity,amount_cents,message,source)
    values(site,i.id,i.title,i.kind,btrim(giver->>'name'),coalesce(btrim(giver->>'email'),''),wanted,cents,
      coalesce(giver->>'message',''),'guest')
    returning cancel_token into token;
  return token;
end $$;

-- A guest can undo their own claim until the couple marks the gift as received.
create function public.cancel_registry_claim(site uuid, token uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.gifts where wedding_id = site and cancel_token = token
    and source = 'guest' and received_at is null and thanked_at is null;
  return found;
end $$;

revoke all on function public.claim_registry_item(uuid,uuid,jsonb),public.cancel_registry_claim(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_registry_item(uuid,uuid,jsonb),public.cancel_registry_claim(uuid,uuid) to service_role;

create function public.save_registry_order(site uuid, ordered uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare saved int;
begin
  update public.registry_items r set position = o.pos
    from unnest(ordered) with ordinality o(id,pos) where r.id = o.id and r.wedding_id = site;
  get diagnostics saved = row_count;
  if saved <> coalesce(cardinality(ordered),0) then raise exception 'registry_changed'; end if;
end $$;
revoke all on function public.save_registry_order(uuid,uuid[]) from public,anon;
grant execute on function public.save_registry_order(uuid,uuid[]) to authenticated;

create or replace function public.allow_guest_request(site text, client text, action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m bigint := floor(extract(epoch from clock_timestamp())/60);
  k text; n int; cap int;
begin
  if action not in ('password','lookup','reply','gift') then return false; end if;
  if random() < 0.02 then delete from nupitals_private.guest_windows where minute < m-5; end if;
  foreach k in array array['client:' || client, 'site:' || site] loop
    cap := case when k like 'site:%' then 300 when action in ('password','gift') then 20 else 90 end;
    insert into nupitals_private.guest_windows as w values(action || ':' || k,m,1)
      on conflict(bucket) do update set hits = case when w.minute=m then least(w.hits+1,cap+1) else 1 end,
      minute=m returning hits into n;
    if n > cap then return false; end if;
  end loop;
  return true;
end $$;
