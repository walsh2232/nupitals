-- Composite references also prevent reassigning a checked-in guest or event to another site.
create unique index events_id_wedding_idx on public.events(id, wedding_id);
create unique index guests_id_wedding_idx on public.guests(id, wedding_id);
create table public.event_checkins (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  event_id uuid not null,
  guest_id uuid not null,
  arrived_at timestamptz,
  revision integer not null check (revision > 0),
  primary key (event_id, guest_id),
  foreign key (guest_id, wedding_id) references public.guests(id, wedding_id) on delete cascade,
  foreign key (event_id, wedding_id) references public.events(id, wedding_id) on delete cascade
);
create index event_checkins_guest_idx on public.event_checkins(guest_id);
create index event_checkins_wedding_idx on public.event_checkins(wedding_id);

alter table public.event_checkins enable row level security;
revoke all on public.event_checkins from public, anon, authenticated;
grant select on public.event_checkins to authenticated;
create policy "Members read check-ins" on public.event_checkins for select to authenticated
  using (public.is_wedding_member(wedding_id));

-- Read a single event in one snapshot, without household tokens or contact details.
create function public.event_checkin_roster(site uuid, occasion uuid)
returns table (
  guest_id uuid, first_name text, last_name text, is_plus_one boolean,
  household text, table_name text, reply text, arrival text, revision integer
) language sql stable security invoker set search_path = '' as $$
  select g.id, g.first_name, g.last_name, g.is_plus_one, h.name, coalesce(t.name, ''),
    coalesce(r.response, 'pending'),
    case when r.response='attending' and c.arrived_at is not null
      then to_char(c.arrived_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      else '' end, coalesce(c.revision, 0)
  from public.events e
    join public.guests g on g.wedding_id=e.wedding_id
    join public.households h on h.id=g.household_id and h.wedding_id=e.wedding_id
    left join public.rsvp_responses r on r.event_id=e.id and r.guest_id=g.id and r.wedding_id=e.wedding_id
    left join public.event_checkins c on c.event_id=e.id and c.guest_id=g.id and c.wedding_id=e.wedding_id
    left join public.seat_assignments a on a.guest_id=g.id and a.wedding_id=e.wedding_id
    left join public.seating_tables t on t.id=a.table_id and t.wedding_id=e.wedding_id
  where e.wedding_id=site and e.id=occasion and (e.invite_all or exists (
    select 1 from public.event_invites i
      where i.wedding_id=site and i.event_id=e.id and i.guest_id=g.id
  ))
  order by g.last_name, g.first_name, g.id
$$;

-- Only this RPC writes arrival state. Keep the revision on undo so delayed retries from
-- a second device cannot silently reverse a newer decision.
create function public.set_event_arrival(
  site uuid, occasion uuid, guest uuid, arrived boolean, expected_revision integer
) returns void language plpgsql security definer set search_path = '' as $$
declare
  open_invitation boolean;
  previous public.event_checkins;
begin
  perform 1 from public.wedding_members
    where wedding_id=site and user_id=auth.uid() for share;
  if not found then raise insufficient_privilege; end if;
  if arrived is null or expected_revision is null or expected_revision < 0 then
    raise exception 'invalid_arrival';
  end if;

  select invite_all into open_invitation from public.events
    where wedding_id=site and id=occasion for share;
  if not found then raise exception 'not_eligible'; end if;
  -- Serialize even two first arrivals, when there is no check-in row yet.
  perform 1 from public.guests where wedding_id=site and id=guest for no key update;
  if not found then raise exception 'not_eligible'; end if;
  if not open_invitation then
    perform 1 from public.event_invites
      where wedding_id=site and event_id=occasion and guest_id=guest for share;
    if not found then raise exception 'not_eligible'; end if;
  end if;
  perform 1 from public.rsvp_responses
    where wedding_id=site and event_id=occasion and guest_id=guest and response='attending' for share;
  if not found then raise exception 'not_eligible'; end if;

  select * into previous from public.event_checkins
    where wedding_id=site and event_id=occasion and guest_id=guest;
  if arrived = (previous.arrived_at is not null) then return; end if;
  if expected_revision <> coalesce(previous.revision, 0) then raise exception 'arrival_changed'; end if;
  insert into public.event_checkins(wedding_id, event_id, guest_id, arrived_at, revision)
    values (site, occasion, guest, case when arrived then clock_timestamp() end, expected_revision + 1)
    on conflict (event_id, guest_id) do update
      set arrived_at=excluded.arrived_at, revision=excluded.revision;
end $$;

revoke all on function public.event_checkin_roster(uuid,uuid),
  public.set_event_arrival(uuid,uuid,uuid,boolean,integer) from public, anon;
grant execute on function public.event_checkin_roster(uuid,uuid),
  public.set_event_arrival(uuid,uuid,uuid,boolean,integer) to authenticated;
