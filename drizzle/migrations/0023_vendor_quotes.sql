-- A quote belongs to one vendor. It is a comparison price, never a payable expense.
alter table public.weddings add constraint weddings_id_currency_key unique (id, currency);

create table public.vendor_quotes (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null,
  vendor_id uuid not null,
  vendor_kind text generated always as ('vendor'::text) stored,
  name text not null check (length(name) between 1 and 200 and name ~ '[^[:space:]]'),
  price_cents integer not null check (price_cents between 0 and 100000000),
  currency text not null,
  status text not null default 'Received' check (status in ('Received','Shortlisted','Declined')),
  inclusions text not null default '' check (length(inclusions) <= 3000),
  expires_on date check (expires_on between date '0001-01-01' and date '9999-12-31'),
  reference_url text not null default '' check (reference_url = '' or (
    length(reference_url) <= 2000 and reference_url !~ '[[:space:][:cntrl:]\\]'
    and reference_url ~* '^https://[^/?#@:]+(:[0-9]{1,5})?([/?#]|$)'
  )),
  selected boolean not null default false check (not selected or status <> 'Declined'),
  foreign key (wedding_id,vendor_id,vendor_kind) references public.plans(wedding_id,id,kind) on delete cascade,
  -- Also protects a concurrent first quote against a currency change in Registry.
  constraint vendor_quotes_currency_fkey foreign key (wedding_id,currency)
    references public.weddings(id,currency) on delete cascade
);
create index vendor_quotes_by_vendor on public.vendor_quotes(wedding_id,vendor_id);
create unique index vendor_quotes_choice on public.vendor_quotes(wedding_id,vendor_id) where selected;
alter table public.vendor_quotes enable row level security;
revoke all on public.vendor_quotes from public, anon, authenticated;
grant select, insert, update, delete on public.vendor_quotes to authenticated;
create policy "Couple vendor quotes" on public.vendor_quotes for all to authenticated
  using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));

-- Serialize replacements on the vendor, including when neither partner has picked a quote yet.
create function public.select_vendor_quote(p_wedding uuid, p_vendor uuid, p_quote uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.plans
    where wedding_id=p_wedding and id=p_vendor and kind='vendor' for update;
  if not found then raise exception 'vendor_changed'; end if;
  update public.vendor_quotes set selected=false
    where wedding_id=p_wedding and vendor_id=p_vendor and selected and id<>p_quote;
  update public.vendor_quotes set selected=true
    where wedding_id=p_wedding and vendor_id=p_vendor and id=p_quote and status<>'Declined';
  if not found then raise exception 'quote_changed'; end if;
end $$;
revoke all on function public.select_vendor_quote(uuid,uuid,uuid) from public, anon;
grant execute on function public.select_vendor_quote(uuid,uuid,uuid) to authenticated;
