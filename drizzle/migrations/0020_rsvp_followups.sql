-- Reminders create a review queue for the couple. Preparing a batch is explicitly user initiated.
create table public.rsvp_followups (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings on delete cascade,
  due_at timestamptz not null,
  subject text not null check(length(btrim(subject)) between 1 and 200),
  body text not null check(length(btrim(body)) between 1 and 4000),
  prepared_at timestamptz
);
create index open_followups on public.rsvp_followups(wedding_id,due_at) where prepared_at is null;
alter table public.rsvp_followups enable row level security;
revoke all on public.rsvp_followups from public,anon,authenticated;
grant select,insert,delete,update on public.rsvp_followups to authenticated;
create policy "Couple follow-ups" on public.rsvp_followups for all to authenticated
  using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));

alter table public.message_recipients add column shared_at timestamptz;

-- Re-evaluate household replies at preparation, including partial replies and event-specific invitations.
create function public.prepare_followup(reminder uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare f public.rsvp_followups; audience_ids uuid[]; has_events boolean; mid uuid;
begin
  select * into f from public.rsvp_followups where id=reminder and due_at<=now() and prepared_at is null for update;
  if not found then raise exception 'unavailable'; end if;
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
revoke all on function public.prepare_followup(uuid) from public,anon;
grant execute on function public.prepare_followup(uuid) to authenticated;
