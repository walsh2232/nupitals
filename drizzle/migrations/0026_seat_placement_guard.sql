-- A second planner may have taken the last seat since the preview was opened.
-- Serialize reservations at the table and validate each row in the batch under caller RLS.
create function public.check_seat_placement()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  seat_limit integer;
  invited_count integer;
  replies integer;
  attending boolean;
begin
  select capacity into seat_limit from public.seating_tables
    where id = new.table_id and wedding_id = new.wedding_id for no key update;
  if not found then raise exception 'table_changed'; end if;
  if (select count(*) from public.seat_assignments
      where table_id = new.table_id and guest_id <> new.guest_id) >= seat_limit then
    raise exception 'table_full';
  end if;

  -- Before any events are set up, all guests can be seated.
  if exists (select from public.events where wedding_id = new.wedding_id) then
    select count(*), count(r.response), bool_or(r.response = 'attending')
      into invited_count, replies, attending
      from public.events e
      left join public.rsvp_responses r on r.event_id = e.id
        and r.wedding_id = e.wedding_id and r.guest_id = new.guest_id
      where e.wedding_id = new.wedding_id and (e.invite_all or exists (
        select from public.event_invites i where i.wedding_id = e.wedding_id
          and i.event_id = e.id and i.guest_id = new.guest_id
      ));
    if invited_count = 0 or (replies > 0 and not attending) then
      raise exception 'guest_unavailable';
    end if;
  end if;
  return new;
end $$;

create trigger check_seat_placement before insert or update of table_id, guest_id, wedding_id
on public.seat_assignments for each row execute function public.check_seat_placement();
