-- Integration test. Run as postgres. Every test record is rolled back.
begin;
do $$
declare
  actor uuid:=gen_random_uuid(); customer uuid:=gen_random_uuid();
  mail text:=customer::text||'@example.invalid'; wid uuid; hid uuid; tok uuid;
  gid uuid; eid uuid; payload jsonb; other uuid:=gen_random_uuid(); second_guest uuid;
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
  perform public.save_guest_households(wid,'[{"name":"Test Family","guests":[{"first_name":"First","last_name":"Last","tags":["test"]}]}]');
  if not exists(select from public.guests where wedding_id=wid and first_name='First') then raise exception 'missing import'; end if;
  perform public.save_site_design(wid,'{"theme":"noir","accent":"default","font_pair":"default"}',
    (select jsonb_agg(jsonb_build_object('id',id,'title',title,'visible',visible,'pos',position,'content',content))
      from public.site_pages where wedding_id=wid));
  perform public.prepare_household_messages(wid,'{"kind":"update","subject":"Test","body":"Test","audience":"all"}',array[hid]);
  begin
    perform public.prepare_household_messages(wid,'{"kind":"update","subject":"Invalid","body":"Test","audience":"all"}',array[hid,gen_random_uuid()]);
    raise exception 'unknown recipient allowed';
  exception when others then if sqlerrm <> 'Household belongs to another wedding' then raise; end if; end;
  if (select count(*) from public.messages where wedding_id=wid)<>1 then raise exception 'orphaned message'; end if;
  perform public.save_event_invitations(wid,jsonb_build_object('id',eid,'name','Private','venue','','address','','description','','meal_options','[]'::jsonb,'invite_all',false),array[gid]);
  if not exists(select from public.event_invites where wedding_id=wid and guest_id=gid) then raise exception 'invite missing'; end if;
  insert into public.seating_tables(wedding_id,name) values(wid,'Family') returning id into other;
  select id into strict second_guest from public.guests where wedding_id=wid and first_name='First';
  begin
    insert into public.seat_assignments(wedding_id,table_id,guest_id)
      values(wid,other,gid),(wid,other,second_guest);
    raise exception 'placed uninvited guest';
  exception when raise_exception then if sqlerrm <> 'guest_unavailable' then raise; end if; end;
  insert into public.event_invites(wedding_id,event_id,guest_id) values(wid,eid,second_guest);
  update public.seating_tables set capacity=1 where id=other;
  begin
    insert into public.seat_assignments(wedding_id,table_id,guest_id)
      values(wid,other,gid),(wid,other,second_guest);
    raise exception 'overfilled table';
  exception when raise_exception then if sqlerrm <> 'table_full' then raise; end if; end;
  if exists(select from public.seat_assignments where table_id=other)
    then raise exception 'partially applied seating plan'; end if;
  insert into public.rsvp_responses(wedding_id,event_id,guest_id,response) values(wid,eid,second_guest,'declined');
  begin
    insert into public.seat_assignments(wedding_id,table_id,guest_id) values(wid,other,second_guest);
    raise exception 'placed declined guest';
  exception when raise_exception then if sqlerrm <> 'guest_unavailable' then raise; end if; end;
  delete from public.rsvp_responses where guest_id=second_guest;
  delete from public.event_invites where guest_id=second_guest;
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
