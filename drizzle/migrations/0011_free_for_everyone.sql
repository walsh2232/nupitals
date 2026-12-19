-- Preserve wedding membership and cross-wedding foreign-key checks.
drop policy "Premium members add seating tables" on public.seating_tables;
drop policy "Premium members edit seating tables" on public.seating_tables;
drop policy "Premium members add seats" on public.seat_assignments;
drop policy "Premium members edit seats" on public.seat_assignments;
create policy "Members add seating tables" on public.seating_tables for insert to authenticated
  with check (public.is_wedding_member(wedding_id));
create policy "Members edit seating tables" on public.seating_tables for update to authenticated
  using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));
create policy "Members add seats" on public.seat_assignments for insert to authenticated
  with check (public.is_wedding_member(wedding_id));
create policy "Members edit seats" on public.seat_assignments for update to authenticated
  using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));

-- Retire unused billing objects only on an installation with no plan history.
lock table public.wedding_plans in access exclusive mode;
do $$ begin
  if exists(select from public.wedding_plans) then raise exception 'preserve_existing_plan_history'; end if;
end $$;
drop function public.is_premium(uuid);
drop table public.wedding_plans;
