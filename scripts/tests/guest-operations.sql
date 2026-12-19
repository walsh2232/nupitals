-- Integration test. Run as postgres. Every test record is rolled back.
begin;
do $$
declare
  actor uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid();
  mail text:=customer::text||'@example.invalid'; wid uuid; hid uuid; tok uuid;
  gid uuid; eid uuid; payload jsonb; other uuid:=gen_random_uuid();
begin
  if has_function_privilege('anon','public.admin_create_site(text,text,text,text,text,text,boolean)','execute')
    or has_function_privilege('authenticated','public.save_household_reply(uuid,uuid,jsonb)','execute')
    or has_function_privilege('anon','public.allow_guest_request(text,text,text)','execute')
    then raise exception 'unexpected permissions'; end if;
  insert into auth.users(id,email,email_confirmed_at) values
    (actor,actor::text||'@example.invalid',now()),(customer,mail,now());
  perform set_config('request.jwt.claim.sub',actor::text,true);
  begin
    perform public.admin_create_site(mail,customer::text,'A','B','','',false);
    raise exception 'ordinary account created site';
  exception when others then if sqlerrm <> 'admin_required' then raise; end if; end;
  insert into public.user_roles(user_id,role) values(actor,'admin');
  set local role authenticated;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal1')::text,true);
  begin
    perform public.admin_create_site(mail,customer::text,'A','B','','',false);
    raise exception 'admin without authenticator created site';
  exception when others then if sqlerrm <> 'authenticator_required' then raise; end if; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'aal','aal2',
    'amr',jsonb_build_array(jsonb_build_object('method','totp')))::text,true);
  wid:=public.admin_create_site(mail,customer::text,'A','B','','',true);
  if exists(select from public.weddings where id=wid) then raise exception 'admin has tenant access'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  if not exists(select from public.weddings where id=wid) then raise exception 'owner cannot see site'; end if;
  reset role;
  if exists(select from public.wedding_members where wedding_id=wid and user_id=actor)
    or not exists(select from public.wedding_members where wedding_id=wid and user_id=customer)
    then raise exception 'incorrect assignment'; end if;
  insert into public.households(wedding_id,name) values(wid,'Household') returning id,rsvp_token into hid,tok;
  insert into public.guests(wedding_id,household_id,first_name) values(wid,hid,'Guest') returning id into gid;
  select id into strict eid from public.events where wedding_id=wid;
  perform set_config('request.jwt.claim.sub',customer::text,true);
  set local role authenticated;
  insert into public.seating_tables(wedding_id,name) values(wid,'Family') returning id into other;
  insert into public.seat_assignments(wedding_id,table_id,guest_id) values(wid,other,gid);
  update public.seating_tables set capacity=9 where id=other;
  if not found then raise exception 'member cannot edit seating'; end if;
  perform set_config('request.jwt.claim.sub',actor::text,true);
  if exists(select from public.seat_assignments where table_id=other) then raise exception 'foreign seating visible'; end if;
  begin
    insert into public.seating_tables(wedding_id,name) values(wid,'Denied');
    raise exception 'foreign seating write';
  exception when insufficient_privilege then null; end;
  reset role;
  set local role service_role;
  payload:=jsonb_build_object('rows',jsonb_build_array(jsonb_build_object('event_id',eid,'guest_id',gid,'response','attending')),
    'guests','[]'::jsonb,'answers','[]'::jsonb,'note','accepted');
  begin
    perform public.save_household_reply(wid,tok,payload||jsonb_build_object('guests',jsonb_build_array(jsonb_build_object('id',other))));
    raise exception 'foreign guest accepted';
  exception when others then if sqlerrm <> 'invalid_guest' then raise; end if; end;
  if exists(select from public.rsvp_responses where guest_id=gid) then raise exception 'partial save'; end if;
  perform public.save_household_reply(wid,tok,payload);
  perform public.save_household_reply(wid,tok,payload);
  if (select count(*) from public.rsvp_responses where guest_id=gid)<>1 then raise exception 'retry failed'; end if;
  reset role;
  for i in 1..21 loop
    if public.allow_guest_request(wid::text,actor::text,'password') <> (i<=20) then raise exception 'incorrect limit'; end if;
  end loop;
end $$;
rollback;
