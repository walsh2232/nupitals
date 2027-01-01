begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); wa uuid; wb uuid; k uuid; site text:='count-'||a;
begin
 if has_table_privilege('anon','public.site_views','select') or has_table_privilege('authenticated','public.site_views','update')
    or has_function_privilege('authenticated','public.count_site_view(text,uuid,text)','execute')
    then raise exception 'unexpected analytics access'; end if;
 insert into auth.users(id,email,email_confirmed_at) values(a,a||'@example.invalid',now()),(b,b||'@example.invalid',now());
 insert into public.weddings(slug,partner_one,partner_two,published,created_by) values(site,'X','Y',true,a) returning id,view_key into wa,k;
 insert into public.weddings(slug,partner_one,partner_two,created_by) values('other-'||b,'Y','Z',b) returning id into wb;
 insert into public.wedding_members(wedding_id,user_id) values(wa,a),(wb,b) on conflict do nothing;
 perform public.count_site_view(site,k,'contact');
 update public.site_pages set visible=true where wedding_id=wa and type='contact';
 perform public.count_site_view(site,gen_random_uuid(),'contact');
 perform public.count_site_view(site,k,'contact');
 perform public.count_site_view(site,k,'contact');
 update public.weddings set published=false where id=wa;
 perform public.count_site_view(site,k,'contact');
 update public.weddings set published=true where id=wa;
 perform public.count_site_view(site,k,'contact');
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a)::text,true);
 set local role authenticated;
 if (select sum(views) from public.site_views where wedding_id=wa) is distinct from 2::bigint then raise exception 'wrong count'; end if;
 reset role;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b)::text,true);
 set local role authenticated;
 if exists(select 1 from public.site_views where wedding_id=wa) then raise exception 'cross-site views'; end if;
 reset role;
end $$;
rollback;
