-- Integration test. Run as postgres. Every test record is rolled back.
begin;
do $$
declare
  owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid();
  wa uuid; wb uuid; gift_a uuid; fund_a uuid; item_b uuid; tok uuid; tok2 uuid; n int;
begin
  if has_function_privilege('anon','public.claim_registry_item(uuid,uuid,jsonb)','execute')
    or has_function_privilege('authenticated','public.claim_registry_item(uuid,uuid,jsonb)','execute')
    or has_function_privilege('anon','public.cancel_registry_claim(uuid,uuid)','execute')
    or has_function_privilege('authenticated','public.cancel_registry_claim(uuid,uuid)','execute')
    or has_function_privilege('anon','public.save_registry_order(uuid,uuid[])','execute')
    or has_table_privilege('anon','public.registry_items','select')
    or has_table_privilege('anon','public.gifts','select')
    then raise exception 'unexpected permissions'; end if;

  insert into auth.users(id,email,email_confirmed_at) values
    (owner_a,owner_a::text||'@example.invalid',now()),(owner_b,owner_b::text||'@example.invalid',now());
  insert into public.weddings(slug,partner_one,partner_two,created_by,published)
    values('reg-a-'||left(owner_a::text,8),'A','B',owner_a,true) returning id into wa;
  insert into public.weddings(slug,partner_one,partner_two,created_by,published)
    values('reg-b-'||left(owner_b::text,8),'C','D',owner_b,true) returning id into wb;
  insert into public.wedding_members(wedding_id,user_id) values(wa,owner_a),(wb,owner_b) on conflict do nothing;
  if (select count(*) from public.site_pages where wedding_id=wa and type='registry' and not visible)<>1
    then raise exception 'new wedding has no hidden registry page'; end if;

  -- Couple A manages their own registry under RLS.
  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_a)::text,true);
  set local role authenticated;
  insert into public.registry_items(wedding_id,kind,title,quantity,price_cents) values(wa,'gift','Mixer',2,24900) returning id into gift_a;
  insert into public.registry_items(wedding_id,kind,title,position) values(wa,'fund','Honeymoon',1) returning id into fund_a;
  begin
    insert into public.registry_items(wedding_id,kind,title) values(wb,'gift','Intruder');
    raise exception 'cross-tenant item insert allowed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.registry_items(wedding_id,kind,title,url) values(wa,'gift','Bad link','javascript:alert(1)');
    raise exception 'unsafe link stored';
  exception when check_violation then null; end;
  perform public.save_registry_order(wa,array[fund_a,gift_a]);
  if (select position from public.registry_items where id=fund_a)<>1 or (select position from public.registry_items where id=gift_a)<>2
    then raise exception 'order not saved'; end if;
  reset role;

  insert into public.registry_items(wedding_id,kind,title) values(wb,'gift','Vase') returning id into item_b;

  -- Couple A cannot see, reorder or attach gifts to couple B's registry.
  set local role authenticated;
  if exists(select from public.registry_items where wedding_id=wb) then raise exception 'cross-tenant read'; end if;
  begin
    perform public.save_registry_order(wb,array[item_b]);
    raise exception 'cross-tenant reorder allowed';
  exception when others then if sqlerrm <> 'registry_changed' then raise; end if; end;
  begin
    insert into public.gifts(wedding_id,item_id,title,kind,giver_name) values(wa,item_b,'Vase','gift','X');
    raise exception 'gift attached to another wedding item';
  exception when others then if sqlerrm <> 'Registry item belongs to another wedding' then raise; end if; end;
  begin
    perform public.claim_registry_item(wa,gift_a,'{"name":"Member"}');
    raise exception 'signed-in user called guest claim';
  exception when insufficient_privilege then null; end;
  reset role;

  -- Guests can only claim while the registry page is visible on a published site.
  begin
    perform public.claim_registry_item(wa,gift_a,'{"name":"Early"}');
    raise exception 'claim allowed on hidden registry';
  exception when others then if sqlerrm <> 'closed' then raise; end if; end;
  update public.site_pages set visible=true where wedding_id in (wa,wb) and type='registry';

  begin
    perform public.claim_registry_item(wa,item_b,'{"name":"Cross"}');
    raise exception 'claimed another wedding item';
  exception when others then if sqlerrm <> 'unavailable' then raise; end if; end;

  tok:=public.claim_registry_item(wa,gift_a,'{"name":" Ana ","quantity":1,"message":"Enjoy"}');
  if not exists(select from public.gifts where cancel_token=tok and giver_name='Ana' and source='guest' and title='Mixer' and wedding_id=wa)
    then raise exception 'claim not recorded'; end if;
  begin
    perform public.claim_registry_item(wa,gift_a,'{"name":"Greedy","quantity":2}');
    raise exception 'over-claim allowed';
  exception when others then if sqlerrm <> 'unavailable' then raise; end if; end;
  tok2:=public.claim_registry_item(wa,gift_a,'{"name":"Ben"}');
  begin
    perform public.claim_registry_item(wa,gift_a,'{"name":"Late"}');
    raise exception 'duplicate claim allowed';
  exception when others then if sqlerrm <> 'unavailable' then raise; end if; end;
  begin
    perform public.claim_registry_item(wa,gift_a,'{"name":"   "}');
    raise exception 'blank name allowed';
  exception when others then if sqlerrm = 'blank name allowed' then raise; end if; end;

  -- Funds need an amount and accept any number of contributions.
  begin
    perform public.claim_registry_item(wa,fund_a,'{"name":"Cy"}');
    raise exception 'fund without amount allowed';
  exception when others then if sqlerrm <> 'amount_required' then raise; end if; end;
  perform public.claim_registry_item(wa,fund_a,'{"name":"Cy","amount_cents":5000}');
  perform public.claim_registry_item(wa,fund_a,'{"name":"Di","amount_cents":2500}');
  select sum(amount_cents) into n from public.gifts where item_id=fund_a;
  if n<>7500 then raise exception 'fund total wrong'; end if;

  -- Undo: only with the right token, on the right site, before the couple records the gift.
  if public.cancel_registry_claim(wb,tok) then raise exception 'cancelled through another wedding'; end if;
  if public.cancel_registry_claim(wa,gen_random_uuid()) then raise exception 'cancelled with unknown token'; end if;
  if not public.cancel_registry_claim(wa,tok) then raise exception 'guest could not undo'; end if;
  update public.gifts set received_at=now() where cancel_token=tok2;
  if public.cancel_registry_claim(wa,tok2) then raise exception 'received gift was undone'; end if;
  perform public.claim_registry_item(wa,gift_a,'{"name":"Eve"}');

  -- The tracker keeps a gift readable after its registry item is deleted.
  delete from public.registry_items where id=gift_a;
  if (select count(*) from public.gifts where wedding_id=wa and title='Mixer' and item_id is null)<>2
    then raise exception 'gift history lost with item'; end if;

  -- Couple B sees none of couple A's gifts.
  perform set_config('request.jwt.claim.sub',owner_b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_b)::text,true);
  set local role authenticated;
  if exists(select from public.gifts where wedding_id=wa) then raise exception 'cross-tenant gift read'; end if;
  update public.gifts set thanked_at=now() where wedding_id=wa;
  if found then raise exception 'cross-tenant gift update'; end if;
  reset role;

  if not public.allow_guest_request('reg-test','client','gift') then raise exception 'gift limiter rejects first request'; end if;
  if public.allow_guest_request('reg-test','client','unknown') then raise exception 'unknown limiter action allowed'; end if;
end $$;
rollback;
