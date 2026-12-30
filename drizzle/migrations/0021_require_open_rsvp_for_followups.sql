-- Match the publication and UTC deadline checks used by guest RSVP submission.
create or replace function public.prepare_followup(reminder uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare f public.rsvp_followups; audience_ids uuid[]; has_events boolean; mid uuid;
begin
  select * into f from public.rsvp_followups where id=reminder and due_at<=now() and prepared_at is null for update;
  if not found then raise exception 'unavailable'; end if;
  if not exists (
    select 1 from public.weddings where id=f.wedding_id and published
      and (rsvp_deadline is null or rsvp_deadline >= (now() at time zone 'UTC')::date)
  ) then raise exception 'rsvp_closed'; end if;
  select exists(select 1 from public.events where wedding_id=f.wedding_id) into has_events;
  select array_agg(h.id) into audience_ids from public.households h where h.wedding_id=f.wedding_id and
    (case when not has_events then h.responded_at is null else exists (
      select 1 from public.guests g join public.events e on e.wedding_id=g.wedding_id
        where g.household_id=h.id and g.wedding_id=f.wedding_id
          and (e.invite_all or exists(select 1 from public.event_invites i where i.event_id=e.id and i.guest_id=g.id))
          and not exists(select 1 from public.rsvp_responses r where r.guest_id=g.id and r.event_id=e.id
            and r.response in ('attending','declined'))
    ) end);
  if cardinality(audience_ids)>0 then
    mid:=public.prepare_household_messages(f.wedding_id,
      jsonb_build_object('kind','update','subject',f.subject,'body',f.body,'audience','pending'), audience_ids);
  end if;
  update public.rsvp_followups set prepared_at=now() where id=reminder;
  return mid;
end $$;
