begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); wa uuid; wb uuid; entry uuid;
  details jsonb:='{"firstName":"Ana","lastName":"L","email":"ana@example.invalid","phone":"","address":"1 Example Road"}';
begin
 if has_table_privilege('anon','public.contact_submissions','select')
    or has_function_privilege('anon','public.import_contact(uuid)','execute')
    or has_function_privilege('authenticated','public.submit_contact(uuid,jsonb)','execute')
    then raise exception 'unexpected contact access'; end if;
 insert into auth.users(id,email,email_confirmed_at) values(a,a||'@example.invalid',now()),(b,b||'@example.invalid',now());
 insert into public.weddings(slug,partner_one,partner_two,published,created_by) values('form-'||a,'X','Y',true,a) returning id into wa;
 insert into public.weddings(slug,partner_one,partner_two,created_by) values('form-'||b,'Y','Z',b) returning id into wb;
 insert into public.wedding_members(wedding_id,user_id) values(wa,a),(wb,b) on conflict do nothing;
 begin
  perform public.submit_contact(wa,details);
  raise exception 'hidden form';
 exception when raise_exception then if sqlerrm<>'closed' then raise; end if; end;
 update public.site_pages set visible=true where wedding_id=wa and type='contact';
 perform public.submit_contact(wa,details);
 select id into strict entry from public.contact_submissions where wedding_id=wa;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b)::text,true);
 set local role authenticated;
 if exists(select 1 from public.contact_submissions where id=entry) then raise exception 'cross-site read'; end if;
 begin
  perform public.import_contact(entry);
  raise exception 'cross-site import';
 exception when raise_exception then if sqlerrm<>'unavailable' then raise; end if; end;
 reset role;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a)::text,true);
 set local role authenticated;
 perform public.import_contact(entry);
 begin
  perform public.import_contact(entry);
  raise exception 'duplicate import';
 exception when raise_exception then if sqlerrm<>'unavailable' then raise; end if; end;
 if (select count(*) from public.guests where wedding_id=wa and email=details->>'email')<>1 then raise exception 'import failed'; end if;
 reset role;
end $$;
rollback;
