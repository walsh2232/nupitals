-- Run as postgres against a local Supabase database. Every fixture is rolled back.
begin;
do $$
declare
  member_a uuid := gen_random_uuid(); member_b uuid := gen_random_uuid();
  wa uuid; wb uuid; ha uuid; hb uuid; ga uuid; gb uuid;
  dinner uuid; brunch uuid; other_event uuid; first_arrival timestamptz;
begin
  if has_table_privilege('anon', 'public.event_checkins', 'select,insert,update,delete')
    or has_table_privilege('authenticated', 'public.event_checkins', 'insert,update,delete,truncate')
    or has_function_privilege('anon', 'public.event_checkin_roster(uuid,uuid)', 'execute')
    or has_function_privilege('anon', 'public.set_event_arrival(uuid,uuid,uuid,boolean,integer)', 'execute')
    then raise exception 'unexpected check-in privileges'; end if;

  insert into auth.users(id,email,email_confirmed_at) values
    (member_a,member_a::text||'@example.invalid',now()), (member_b,member_b::text||'@example.invalid',now());
  insert into public.weddings(slug,partner_one,partner_two,created_by)
    values ('arrival-a-'||left(member_a::text,8),'A','B',member_a) returning id into wa;
  insert into public.weddings(slug,partner_one,partner_two,created_by)
    values ('arrival-b-'||left(member_b::text,8),'C','D',member_b) returning id into wb;
  insert into public.wedding_members(wedding_id,user_id) values(wa,member_a),(wb,member_b);
  insert into public.households(wedding_id,name) values (wa,'Family A') returning id into ha;
  insert into public.households(wedding_id,name) values (wb,'Family B') returning id into hb;
  insert into public.guests(wedding_id,household_id,first_name) values (wa,ha,'Alice') returning id into ga;
  insert into public.guests(wedding_id,household_id,first_name) values (wb,hb,'Bob') returning id into gb;
  insert into public.events(wedding_id,name) values (wa,'Dinner') returning id into dinner;
  insert into public.events(wedding_id,name,invite_all) values (wa,'Brunch',false) returning id into brunch;
  insert into public.events(wedding_id,name) values (wb,'Dinner') returning id into other_event;
  insert into public.rsvp_responses(wedding_id,event_id,guest_id,response)
    values (wb,other_event,gb,'attending'),(wa,brunch,ga,'attending');

  -- Invalid references fail even when the writer bypasses RLS.
  begin
    insert into public.event_checkins(wedding_id,event_id,guest_id,revision)
      values(wa,dinner,gb,1);
    raise exception 'mixed wedding guest allowed';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.event_checkins(wedding_id,event_id,guest_id,revision)
      values(wa,other_event,ga,1);
    raise exception 'mixed wedding event allowed';
  exception when foreign_key_violation then null; end;

  perform set_config('request.jwt.claim.sub',member_a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_a)::text,true);
  set local role authenticated;
  if exists(select from public.event_checkin_roster(wb,other_event)) or
     exists(select from public.event_checkin_roster(wa,brunch))
    then raise exception 'uninvited or foreign guest listed'; end if;
  begin
    perform public.set_event_arrival(wb,other_event,gb,true,0);
    raise exception 'cross-wedding arrival allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform public.set_event_arrival(wa,other_event,ga,true,0);
    raise exception 'foreign event allowed';
  exception when raise_exception then if sqlerrm <> 'not_eligible' then raise; end if; end;
  begin
    perform public.set_event_arrival(wa,dinner,gb,true,0);
    raise exception 'foreign guest allowed';
  exception when raise_exception then if sqlerrm <> 'not_eligible' then raise; end if; end;
  begin
    perform public.set_event_arrival(wa,brunch,ga,true,0);
    raise exception 'stale confirmation accepted without current invitation';
  exception when raise_exception then if sqlerrm <> 'not_eligible' then raise; end if; end;
  if not exists(select from public.event_checkin_roster(wa,dinner)
    where guest_id=ga and household='Family A' and reply='pending' and revision=0 and arrival='')
    then raise exception 'pending invite missing'; end if;
  begin
    perform public.set_event_arrival(wa,dinner,ga,true,0);
    raise exception 'missing RSVP allowed';
  exception when raise_exception then if sqlerrm <> 'not_eligible' then raise; end if; end;
  insert into public.rsvp_responses(wedding_id,event_id,guest_id,response) values (wa,dinner,ga,'declined');
  begin
    perform public.set_event_arrival(wa,dinner,ga,true,0);
    raise exception 'declined RSVP allowed';
  exception when raise_exception then if sqlerrm <> 'not_eligible' then raise; end if; end;
  update public.rsvp_responses set response='attending' where event_id=dinner;
  insert into public.event_invites(wedding_id,event_id,guest_id) values (wa,brunch,ga);

  perform public.set_event_arrival(wa,dinner,ga,true,0);
  select arrived_at into strict first_arrival from public.event_checkins where event_id=dinner;
  perform public.set_event_arrival(wa,dinner,ga,true,0);
  if first_arrival is null or not exists(select from public.event_checkin_roster(wa,dinner)
      where guest_id=ga and reply='attending' and arrival::timestamptz=first_arrival and revision=1)
    then raise exception 'repeated arrival changed timestamp or revision'; end if;
  perform public.set_event_arrival(wa,brunch,ga,true,0);
  perform public.set_event_arrival(wa,dinner,ga,false,1);
  perform public.set_event_arrival(wa,dinner,ga,false,1);
  if not exists(select from public.event_checkins where event_id=dinner and arrived_at is null and revision=2)
    or not exists(select from public.event_checkins where event_id=brunch and arrived_at is not null)
    then raise exception 'undo not idempotent or crossed events'; end if;
  begin
    perform public.set_event_arrival(wa,dinner,ga,true,0);
    raise exception 'delayed arrival reversed undo';
  exception when raise_exception then if sqlerrm <> 'arrival_changed' then raise; end if; end;
  perform public.set_event_arrival(wa,dinner,ga,true,2);
  update public.rsvp_responses set response='declined' where event_id=dinner;
  if not exists(select from public.event_checkin_roster(wa,dinner)
      where guest_id=ga and reply='declined' and arrival<>'' and revision=3)
    then raise exception 'changed RSVP hid a recorded arrival'; end if;
  update public.rsvp_responses set response='attending' where event_id=dinner;
  begin
    perform public.set_event_arrival(wa,dinner,ga,false,1);
    raise exception 'delayed undo reversed later arrival';
  exception when raise_exception then if sqlerrm <> 'arrival_changed' then raise; end if; end;
  delete from public.event_invites where event_id=brunch;
  begin
    perform public.set_event_arrival(wa,brunch,ga,false,1);
    raise exception 'revoked invitation allowed undo';
  exception when raise_exception then if sqlerrm <> 'not_eligible' then raise; end if; end;
  begin
    update public.event_checkins set arrived_at=now() where event_id=dinner;
    raise exception 'direct timestamp change allowed';
  exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claim.sub',member_b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_b)::text,true);
  set local role authenticated;
  if exists(select from public.event_checkins where wedding_id=wa)
    or exists(select from public.event_checkin_roster(wa,dinner))
    then raise exception 'other couple can read arrivals'; end if;
  begin
    perform public.set_event_arrival(wa,dinner,ga,false,3);
    raise exception 'other couple can undo arrival';
  exception when insufficient_privilege then null; end;
  reset role;

  set local role anon;
  begin
    perform public.set_event_arrival(wa,dinner,ga,true,0);
    raise exception 'anonymous arrival allowed';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.event_checkin_roster(wa,dinner);
    raise exception 'anonymous roster allowed';
  exception when insufficient_privilege then null; end;
  reset role;
  delete from public.guests where id=ga;
  if exists(select from public.event_checkins where guest_id=ga)
    then raise exception 'orphan arrival'; end if;
end $$;
rollback;
