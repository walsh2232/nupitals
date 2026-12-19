-- The caller's authenticated session must still be an administrator at creation.
create function public.admin_create_site(
  owner_email text, site_slug text, first_partner text, second_partner text,
  site_date text, site_location text, publish_now boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; site_id uuid;
begin
  if public.has_role(auth.uid(), 'admin') is not true then
    raise exception 'admin_required';
  end if;
  select id into owner_id from auth.users
    where lower(email) = lower(trim(owner_email)) and email_confirmed_at is not null
      and deleted_at is null and (banned_until is null or banned_until < now())
      and not is_anonymous and not coalesce(is_sso_user,false)
    for share;
  if owner_id is null then raise exception 'verified_owner_required'; end if;
  if site_slug in ('new','admin','api','demo','www') then raise exception 'reserved_slug'; end if;
  site_id := public.create_wedding(site_slug, first_partner, second_partner,
    nullif(site_date,'')::date, site_location);
  update public.wedding_members set user_id = owner_id where wedding_id = site_id and user_id = auth.uid();
  if not found then raise exception 'assignment_failed'; end if;
  update public.weddings set created_by = owner_id, published = publish_now where id = site_id;
  return site_id;
end $$;
revoke all on function public.admin_create_site(text,text,text,text,text,text,boolean) from public, anon;
grant execute on function public.admin_create_site(text,text,text,text,text,text,boolean) to authenticated;

-- Fixed one-minute windows. No raw addresses, guest names or tokens retained.
create table nupitals_private.guest_windows (
  bucket text primary key, minute bigint not null, hits int not null
);
alter table nupitals_private.guest_windows enable row level security;
create index guest_window_expiry on nupitals_private.guest_windows(minute);
create function public.allow_guest_request(site text, client text, action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m bigint := floor(extract(epoch from clock_timestamp())/60);
  k text; n int; cap int;
begin
  if action not in ('password','lookup','reply') then return false; end if;
  if random() < 0.02 then delete from nupitals_private.guest_windows where minute < m-5; end if;
  foreach k in array array['client:' || client, 'site:' || site] loop
    cap := case when k like 'site:%' then 300 when action='password' then 20 else 90 end;
    insert into nupitals_private.guest_windows as w values(action || ':' || k,m,1)
      on conflict(bucket) do update set hits = case when w.minute=m then least(w.hits+1,cap+1) else 1 end,
      minute=m returning hits into n;
    if n > cap then return false; end if;
  end loop;
  return true;
end $$;
revoke all on function public.allow_guest_request(text,text,text) from public,anon,authenticated;
grant execute on function public.allow_guest_request(text,text,text) to service_role;

create function public.save_household_reply(site_id uuid, invitation uuid, payload jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare hid uuid; expected int; saved int;
begin
  perform 1 from public.weddings where id=site_id and published and
    (rsvp_deadline is null or rsvp_deadline >= (now() at time zone 'UTC')::date) for share;
  if not found then raise exception 'closed'; end if;
  select id into strict hid from public.households where wedding_id=site_id and rsvp_token=invitation for update;
  perform 1 from public.guests where household_id=hid order by id for update;
  select count(*) into expected from public.events e join public.guests g on g.wedding_id=e.wedding_id
    where e.wedding_id=site_id and g.household_id=hid and (e.invite_all or exists(
      select 1 from public.event_invites i where i.event_id=e.id and i.guest_id=g.id));
  insert into public.rsvp_responses(wedding_id,event_id,guest_id,response,meal_choice)
    select site_id,e.id,g.id,r.response,case when r.response='attending' and r.meal_choice=any(e.meal_options) then r.meal_choice end
    from jsonb_to_recordset(payload->'rows') r(event_id uuid,guest_id uuid,response text,meal_choice text)
    join public.guests g on g.id=r.guest_id and g.household_id=hid and g.wedding_id=site_id
    join public.events e on e.id=r.event_id and e.wedding_id=site_id
    where e.invite_all or exists(select 1 from public.event_invites i where i.event_id=e.id and i.guest_id=g.id)
    on conflict(event_id,guest_id) do update set response=excluded.response,meal_choice=excluded.meal_choice,updated_at=now();
  get diagnostics saved = row_count;
  if saved <> expected or saved <> jsonb_array_length(payload->'rows') then raise exception 'invitation_changed'; end if;
  update public.guests g set dietary=r.dietary,
    first_name=case when g.is_plus_one then trim(r."firstName") else g.first_name end,
    last_name=case when g.is_plus_one then trim(r."lastName") else g.last_name end
    from jsonb_to_recordset(payload->'guests') r(id uuid,dietary text,"firstName" text,"lastName" text)
    where g.id=r.id and g.household_id=hid and g.wedding_id=site_id;
  get diagnostics saved = row_count;
  if saved <> jsonb_array_length(payload->'guests') then raise exception 'invalid_guest'; end if;
  insert into public.rsvp_answers(wedding_id,household_id,question_id,answer)
    select site_id,hid,q.id,r.answer from jsonb_to_recordset(payload->'answers') r("questionId" uuid,answer text)
    join public.rsvp_questions q on q.id=r."questionId" and q.wedding_id=site_id
    on conflict(question_id,household_id) do update set answer=excluded.answer;
  get diagnostics saved = row_count;
  if saved <> jsonb_array_length(payload->'answers') then raise exception 'invalid_question'; end if;
  update public.households set note=payload->>'note',responded_at=now() where id=hid;
end $$;
revoke all on function public.save_household_reply(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_household_reply(uuid,uuid,jsonb) to service_role;
