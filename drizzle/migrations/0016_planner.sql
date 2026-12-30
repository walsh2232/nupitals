-- Private planning workspace. The wedding date and day-of time are venue-local values.
alter table public.weddings add column budget_cents integer check (budget_cents between 0 and 100000000);
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings on delete cascade,
  kind text not null check (kind in ('task','expense','vendor','timeline')),
  title text not null check (length(btrim(title)) between 1 and 200),
  category text not null default '' check (length(category)<=100),
  owner_name text not null default '' check (length(owner_name)<=200),
  notes text not null default '' check (length(notes)<=3000),
  due_date date,
  done boolean not null default false,
  starts_at time,
  location text not null default '' check (length(location)<=300),
  phone text not null default '' check (length(phone)<=60),
  email text not null default '' check (length(email)<=320),
  vendor_status text not null default 'Shortlist' check (vendor_status in ('Shortlist','Contacted','Quoted','Booked','Declined')),
  estimate_cents integer check (estimate_cents between 0 and 100000000),
  actual_cents integer check (actual_cents between 0 and 100000000),
  starter_key text,
  unique (wedding_id,starter_key),
  unique (wedding_id,id,kind),
  check (kind <> 'timeline' or starts_at is not null),
  check (kind <> 'expense' or estimate_cents is not null or actual_cents is not null)
);
create table public.plan_payments (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings on delete cascade,
  expense_id uuid not null,
  expense_kind text generated always as ('expense'::text) stored,
  paid_on date not null,
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  note text not null default '' check (length(note)<=300),
  foreign key(wedding_id,expense_id,expense_kind) references public.plans(wedding_id,id,kind) on delete cascade
);
create index plan_payments_expense on public.plan_payments(wedding_id,expense_id);
alter table public.plans enable row level security;
alter table public.plan_payments enable row level security;
revoke all on public.plans,public.plan_payments from public,anon,authenticated;
grant select,insert,update,delete on public.plans,public.plan_payments to authenticated;
create policy "Couple plans" on public.plans for all to authenticated
 using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));
create policy "Couple payments" on public.plan_payments for all to authenticated
 using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));

-- Existing prices and commitments must retain their original currency.
create function public.guard_currency() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if old.currency <> new.currency and (old.budget_cents is not null
    or exists(select 1 from public.plans where wedding_id=new.id and kind='expense')
    or exists(select 1 from public.gifts where wedding_id=new.id and amount_cents is not null)
    or exists(select 1 from public.registry_items where wedding_id=new.id and price_cents is not null))
  then raise exception 'currency_locked'; end if;
  return new;
end $$;
create trigger guard_currency before update of currency on public.weddings for each row execute function public.guard_currency();
