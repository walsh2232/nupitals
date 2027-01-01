begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); wa uuid; wb uuid; entry uuid; future uuid;
 h uuid; g uuid; e uuid; hid uuid; mid uuid;
begin
 if has_table_privilege('anon','public.rsvp_followups','select') or has_function_privilege('anon','public.prepare_followup(uuid)','execute')
    then raise exception 'unexpected follow-up access'; end if;
 insert into auth.users(id,email,email_confirmed_at) values(a,a||'@example.invalid',now()),(b,b||'@example.invalid',now());
 insert into public.weddings(slug,partner_one,partner_two,created_by) values('follow-'||a,'X','Y',a) returning id into wa;
 update public.weddings set published=true,rsvp_deadline=(now() at time zone 'UTC')::date where id=wa;
 insert into public.weddings(slug,partner_one,partner_two,created_by) values('other-'||b,'Y','Z',b) returning id into wb;
 insert into public.wedding_members(wedding_id,user_id) values(wa,a),(wb,b) on conflict do nothing;
 insert into public.rsvp_followups(wedding_id,due_at,subject,body) values(wa,now(),'Reminder','Reply') returning id into entry;
 insert into public.rsvp_followups(wedding_id,due_at,subject,body) values(wa,now()+interval '1 day','Next','Reply') returning id into future;
 insert into public.events(wedding_id,name,invite_all) values(wa,'Reception',true) returning id into e;
 insert into public.households(wedding_id,name) values(wa,'Replied') returning id into h;
 insert into public.guests(wedding_id,household_id,first_name) values(wa,h,'Ana') returning id into g;
 insert into public.rsvp_responses(wedding_id,guest_id,event_id,response) values(wa,g,e,'declined');
 insert into public.households(wedding_id,name,responded_at) values(wa,'Partial',now()) returning id into hid;
 insert into public.guests(wedding_id,household_id,first_name) values(wa,hid,'Bea');
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b)::text,true);
 set local role authenticated;
 begin
  perform public.prepare_followup(entry);
  raise exception 'cross-site follow-up';
 exception when raise_exception then if sqlerrm<>'unavailable' then raise; end if; end;
 reset role;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a)::text,true);
 set local role authenticated;
 begin
  perform public.prepare_followup(future);
  raise exception 'early follow-up';
 exception when raise_exception then if sqlerrm<>'unavailable' then raise; end if; end;
 update public.weddings set rsvp_deadline=(now() at time zone 'UTC')::date-1 where id=wa;
 begin
  perform public.prepare_followup(entry);
  raise exception 'expired follow-up';
 exception when raise_exception then if sqlerrm<>'rsvp_closed' then raise; end if; end;
 if exists(select 1 from public.rsvp_followups where id=entry and prepared_at is not null)
    then raise exception 'closed reminder marked prepared'; end if;
 update public.weddings set published=false,rsvp_deadline=null where id=wa;
 begin
  perform public.prepare_followup(entry);
  raise exception 'unpublished follow-up';
 exception when raise_exception then if sqlerrm<>'rsvp_closed' then raise; end if; end;
 update public.weddings set published=true,rsvp_deadline=(now() at time zone 'UTC')::date where id=wa;
 mid:=public.prepare_followup(entry);
 if (select array_agg(household_id) from public.message_recipients where message_id=mid) is distinct from array[hid] then raise exception 'wrong recipients'; end if;
 begin
  perform public.prepare_followup(entry);
  raise exception 'duplicate follow-up';
 exception when raise_exception then if sqlerrm<>'unavailable' then raise; end if; end;
 reset role;
end $$;
rollback;
