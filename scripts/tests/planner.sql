begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); wa uuid; wb uuid; expense uuid; task uuid;
begin
 if has_table_privilege('anon','public.plans','select') or has_table_privilege('anon','public.plan_payments','insert') then raise exception 'anon access'; end if;
 insert into auth.users(id,email,email_confirmed_at) values(a,a||'@example.invalid',now()),(b,b||'@example.invalid',now());
 insert into public.weddings(slug,partner_one,partner_two,created_by) values('plan-'||a,'X','Y',a) returning id into wa;
 insert into public.weddings(slug,partner_one,partner_two,created_by) values('plan-'||b,'Y','Z',b) returning id into wb;
 insert into public.wedding_members(wedding_id,user_id) values(wa,a),(wb,b) on conflict do nothing;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a)::text,true);
 set local role authenticated;
 insert into public.plans(wedding_id,kind,title,actual_cents) values(wa,'expense','Cake',4500) returning id into expense;
 insert into public.plans(wedding_id,kind,title) values(wa,'task','Invite') returning id into task;
 insert into public.plan_payments(wedding_id,expense_id,amount_cents,paid_on) values(wa,expense,500,current_date);
 begin
  update public.weddings set currency='EUR' where id=wa;
  raise exception 'currency changed';
 exception when raise_exception then if sqlerrm<>'currency_locked' then raise; end if; end;
 begin
  insert into public.plan_payments(wedding_id,expense_id,amount_cents,paid_on) values(wa,task,1,current_date);
  raise exception 'payment against task';
 exception when foreign_key_violation then null; end;
 reset role;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b)::text,true);
 set local role authenticated;
 if exists(select 1 from public.plans) or exists(select 1 from public.plan_payments) then raise exception 'cross-tenant read'; end if;
 delete from public.plans where id=expense;
 if found then raise exception 'cross-tenant delete'; end if;
 begin
  insert into public.plan_payments(wedding_id,expense_id,amount_cents,paid_on) values(wb,expense,500,current_date);
  raise exception 'cross-tenant child';
 exception when foreign_key_violation then null; end;
 reset role;
 delete from public.plans where id=expense;
 if exists(select 1 from public.plan_payments where expense_id=expense) then raise exception 'orphaned payments'; end if;
end $$;
rollback;
