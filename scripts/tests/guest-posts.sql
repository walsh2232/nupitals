-- Integration test. Run as postgres. Every test record is rolled back.
begin;
do $$
declare
  owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid();
  wa uuid; wb uuid; note_a uuid; state text; n int;
begin
  if has_function_privilege('anon','public.add_guest_post(uuid,jsonb)','execute')
    or has_function_privilege('authenticated','public.add_guest_post(uuid,jsonb)','execute')
    or has_table_privilege('anon','public.guest_posts','select')
    or has_table_privilege('authenticated','public.guest_posts','insert')
    then raise exception 'unexpected permissions'; end if;

  insert into auth.users(id,email,email_confirmed_at) values
    (owner_a,owner_a::text||'@example.invalid',now()),(owner_b,owner_b::text||'@example.invalid',now());
  insert into public.weddings(slug,partner_one,partner_two,created_by,published)
    values('gp-a-'||left(owner_a::text,8),'A','B',owner_a,true) returning id into wa;
  insert into public.weddings(slug,partner_one,partner_two,created_by,published)
    values('gp-b-'||left(owner_b::text,8),'C','D',owner_b,true) returning id into wb;
  insert into public.wedding_members(wedding_id,user_id) values(wa,owner_a),(wb,owner_b) on conflict do nothing;
  if (select count(*) from public.site_pages where wedding_id=wa and type in ('guestbook','songs') and not visible)<>2
    then raise exception 'new wedding has no hidden guest pages'; end if;

  -- Hidden pages and closed photo sharing refuse posts.
  begin perform public.add_guest_post(wa,'{"kind":"note","name":"G","body":"Hi"}'); raise exception 'post to hidden guestbook';
  exception when raise_exception then if sqlerrm<>'closed' then raise; end if; end;
  insert into public.site_pages(wedding_id,type,title,position,visible) values(wa,'photos','Photos',5,true) on conflict (wedding_id,type) do nothing;
  update public.site_pages set visible=true where wedding_id=wa and type in ('guestbook','songs','photos');
  begin perform public.add_guest_post(wa,jsonb_build_object('kind','photo','name','G','photo_path',wa::text||'/x.webp')); raise exception 'photo while sharing is off';
  exception when raise_exception then if sqlerrm<>'closed' then raise; end if; end;
  begin perform public.add_guest_post(wa,'{"kind":"other","name":"G","body":"Hi"}'); raise exception 'unknown kind';
  exception when raise_exception then if sqlerrm<>'closed' then raise; end if; end;
  begin perform public.add_guest_post(wb,'{"kind":"note","name":"G","body":"Hi"}'); raise exception 'post to other hidden site';
  exception when raise_exception then if sqlerrm<>'closed' then raise; end if; end;

  -- Posts wait for approval by default.
  state:=public.add_guest_post(wa,'{"kind":"note","name":" Maya ","body":" Congratulations "}');
  if state<>'pending' then raise exception 'note not held'; end if;
  select id into note_a from public.guest_posts where wedding_id=wa and kind='note';
  if (select name||'|'||body from public.guest_posts where id=note_a)<>'Maya|Congratulations' then raise exception 'not trimmed'; end if;
  begin perform public.add_guest_post(wa,'{"kind":"note","name":"  ","body":"Hi"}'); raise exception 'blank name';
  exception when check_violation then null; end;
  begin perform public.add_guest_post(wa,'{"kind":"song","name":"G","body":""}'); raise exception 'blank song';
  exception when check_violation then null; end;
  update public.weddings set guest_posts_need_approval=false, guest_photos_open=true where id=wa;
  if public.add_guest_post(wa,'{"kind":"song","name":"Leo","body":"September","artist":"EWF"}')<>'approved' then raise exception 'song not shown'; end if;
  if public.add_guest_post(wa,jsonb_build_object('kind','photo','name','G','photo_path',wa::text||'/x.webp'))<>'approved' then raise exception 'photo refused'; end if;
  -- A photo must sit in this wedding's own folder.
  begin perform public.add_guest_post(wa,jsonb_build_object('kind','photo','name','G','photo_path',wb::text||'/x.webp')); raise exception 'foreign photo path';
  exception when check_violation then null; end;
  begin perform public.add_guest_post(wa,'{"kind":"photo","name":"G"}'); raise exception 'photo without file';
  exception when check_violation then null; end;
  update public.weddings set published=false where id=wa;
  begin perform public.add_guest_post(wa,'{"kind":"note","name":"G","body":"Hi"}'); raise exception 'post to unpublished site';
  exception when raise_exception then if sqlerrm<>'closed' then raise; end if; end;

  -- Couple A moderates; couple B sees and changes nothing.
  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_a)::text,true);
  set local role authenticated;
  if (select count(*) from public.guest_posts)<>3 then raise exception 'couple cannot read posts'; end if;
  update public.guest_posts set status='approved' where id=note_a;
  begin
    insert into public.guest_posts(wedding_id,kind,name,body) values(wa,'note','Couple','Hi');
    raise exception 'couple inserted a guest post directly';
  exception when insufficient_privilege then null; end;
  reset role;
  perform set_config('request.jwt.claim.sub',owner_b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_b)::text,true);
  set local role authenticated;
  if exists(select 1 from public.guest_posts) then raise exception 'cross-tenant read'; end if;
  update public.guest_posts set status='hidden' where id=note_a;
  get diagnostics n = row_count; if n<>0 then raise exception 'cross-tenant update'; end if;
  delete from public.guest_posts where id=note_a;
  get diagnostics n = row_count; if n<>0 then raise exception 'cross-tenant delete'; end if;
  update public.guest_posts set wedding_id=wb where id=note_a;
  reset role;
  if (select status from public.guest_posts where id=note_a)<>'approved' then raise exception 'moderation lost'; end if;

  if not public.allow_guest_request('gp-test','client','post') or not public.allow_guest_request('gp-test','client','photo')
    then raise exception 'limiter rejects first request'; end if;
  for n in 1..10 loop perform public.allow_guest_request('gp-test','client2','post'); end loop;
  if public.allow_guest_request('gp-test','client2','post') then raise exception 'post limit not enforced'; end if;
end $$;
rollback;
