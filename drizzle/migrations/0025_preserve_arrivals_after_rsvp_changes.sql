-- An RSVP change leaves the recorded arrival visible while the guest remains invited.
create or replace function public.event_checkin_roster(site uuid, occasion uuid)
returns table (
  guest_id uuid, first_name text, last_name text, is_plus_one boolean,
  household text, table_name text, reply text, arrival text, revision integer
) language sql stable security invoker set search_path = '' as $$
  select g.id, g.first_name, g.last_name, g.is_plus_one, h.name, coalesce(t.name, ''),
    coalesce(r.response, 'pending'),
    case when c.arrived_at is not null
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
