-- Run as postgres against a local database. All fixture data is rolled back.
begin;
do $$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); wa uuid; wb uuid;
  vendor uuid; other_vendor uuid; foreign_vendor uuid; task uuid; expense uuid;
  first_quote uuid; second_quote uuid; other_quote uuid; bad_url text;
begin
  if has_table_privilege('anon','public.vendor_quotes','select, insert, update, delete')
     or has_function_privilege('anon','public.select_vendor_quote(uuid,uuid,uuid)','execute')
    then raise exception 'anonymous access granted'; end if;
  insert into auth.users(id,email,email_confirmed_at)
    values(a,a||'@example.invalid',now()),(b,b||'@example.invalid',now());
  insert into public.weddings(slug,partner_one,partner_two,created_by)
    values('quotes-'||a,'A','B',a) returning id into wa;
  insert into public.weddings(slug,partner_one,partner_two,created_by)
    values('quotes-'||b,'C','D',b) returning id into wb;
  insert into public.wedding_members(wedding_id,user_id) values(wa,a),(wb,b) on conflict do nothing;
  insert into public.plans(wedding_id,kind,title) values(wb,'vendor','Elsewhere') returning id into foreign_vendor;
  perform set_config('request.jwt.claim.sub',a::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a)::text,true);
  set local role authenticated;
  insert into public.plans(wedding_id,kind,title) values(wa,'vendor','Florist') returning id into vendor;
  insert into public.plans(wedding_id,kind,title) values(wa,'vendor','Bakery') returning id into other_vendor;
  insert into public.plans(wedding_id,kind,title) values(wa,'task','Call florist') returning id into task;
  insert into public.vendor_quotes(wedding_id,vendor_id,name,price_cents,currency,inclusions,expires_on,reference_url)
    values(wa,vendor,'Bouquets',25050,'USD','Delivery',current_date,'https://example.org/q?ref=abc')
    returning id into first_quote;
  insert into public.vendor_quotes(wedding_id,vendor_id,name,price_cents,currency,status)
    values(wa,vendor,'Full package',40000,'USD','Shortlisted') returning id into second_quote;
  insert into public.vendor_quotes(wedding_id,vendor_id,name,price_cents,currency)
    values(wa,other_vendor,'Included',0,'USD') returning id into other_quote;
  begin
    update public.weddings set currency='EUR' where id=wa;
    raise exception 'currency changed with existing quotes';
  exception when foreign_key_violation then null; end;
  begin
    update public.vendor_quotes set vendor_id=task where id=first_quote;
    raise exception 'quote attached to a task';
  exception when foreign_key_violation then null; end;
  begin
    update public.vendor_quotes set vendor_id=foreign_vendor where id=first_quote;
    raise exception 'quote attached to another wedding vendor';
  exception when foreign_key_violation then null; end;
  begin
    update public.vendor_quotes set name=E' \t' where id=first_quote;
    raise exception 'blank quote name';
  exception when check_violation then null; end;
  begin
    update public.vendor_quotes set price_cents=-1 where id=first_quote;
    raise exception 'negative quote price';
  exception when check_violation then null; end;
  begin
    update public.vendor_quotes set price_cents=100000001 where id=first_quote;
    raise exception 'oversized quote price';
  exception when check_violation then null; end;
  begin
    update public.vendor_quotes set status='unknown' where id=first_quote;
    raise exception 'invalid quote status';
  exception when check_violation then null; end;
  foreach bad_url in array array['http://example.org','javascript:alert(1)','https://user:pass@example.org',
      'https:///bad','https://bad link','https://x\example.org','https://','https://x/'||repeat('a',2000)] loop
    begin
      update public.vendor_quotes set reference_url=bad_url where id=first_quote;
      raise exception 'bad link allowed %', bad_url;
    exception when check_violation then null; end;
  end loop;

  -- Only the explicit expense and payment contribute to the budget.
  insert into public.plans(wedding_id,kind,title,actual_cents)
    values(wa,'expense','Flowers',30000) returning id into expense;
  insert into public.plan_payments(wedding_id,expense_id,amount_cents,paid_on) values(wa,expense,500,current_date);
  perform public.select_vendor_quote(wa,other_vendor,other_quote);
  perform public.select_vendor_quote(wa,vendor,first_quote);
  begin
    update public.vendor_quotes set selected=true where id=second_quote;
    raise exception 'two selections allowed for a single vendor';
  exception when unique_violation then null; end;
  perform public.select_vendor_quote(wa,vendor,second_quote);
  perform public.select_vendor_quote(wa,vendor,second_quote);
  update public.vendor_quotes set price_cents=39000, name='Premium' where id=second_quote;
  update public.vendor_quotes set status='Declined' where id=first_quote;
  begin
    perform public.select_vendor_quote(wa,vendor,first_quote);
    raise exception 'selected declined quote';
  exception when raise_exception then if sqlerrm <> 'quote_changed' then raise; end if; end;
  begin
    perform public.select_vendor_quote(wa,vendor,other_quote);
    raise exception 'selected different vendor quote';
  exception when raise_exception then if sqlerrm <> 'quote_changed' then raise; end if; end;
  if not exists(select from public.vendor_quotes where id=second_quote and selected and price_cents=39000)
    or not exists(select from public.vendor_quotes where id=other_quote and selected)
    then raise exception 'selection lost after edit or invalid switch'; end if;
  begin
    update public.vendor_quotes set status='Declined' where id=second_quote;
    raise exception 'declined selection retained';
  exception when check_violation then null; end;

  reset role;
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',b)::text,true);
  set local role authenticated;
  if exists(select from public.vendor_quotes where wedding_id=wa) then raise exception 'cross-tenant read'; end if;
  update public.vendor_quotes set selected=false where id=second_quote;
  if found then raise exception 'cross-tenant update'; end if;
  delete from public.vendor_quotes where wedding_id=wa;
  if found then raise exception 'cross-tenant delete'; end if;
  begin
    insert into public.vendor_quotes(wedding_id,vendor_id,name,price_cents,currency)
      values(wa,vendor,'Intruder',100,'USD');
    raise exception 'cross-tenant insert';
  exception when insufficient_privilege then null; end;
  begin
    perform public.select_vendor_quote(wa,vendor,second_quote);
    raise exception 'cross-tenant selection';
  exception when raise_exception then if sqlerrm <> 'vendor_changed' then raise; end if; end;
  reset role;
  delete from public.vendor_quotes where id=second_quote;
  if exists(select from public.vendor_quotes where vendor_id=vendor and selected)
    then raise exception 'implicit fallback after deletion'; end if;
  delete from public.plans where id in (vendor,other_vendor);
  if exists(select from public.vendor_quotes where wedding_id=wa) then raise exception 'orphan quote'; end if;
  if (select count(*) from public.plans where wedding_id=wa and kind='expense')<>1
    or not exists(select from public.plans where id=expense and actual_cents=30000)
    or (select sum(amount_cents) from public.plan_payments where wedding_id=wa) is distinct from 500
    then raise exception 'quotes changed expense or payments'; end if;
end $$;
rollback;
