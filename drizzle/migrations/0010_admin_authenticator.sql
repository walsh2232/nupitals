-- The caller's authenticated session must still be an administrator at creation.
create or replace function public.admin_create_site(
  owner_email text, site_slug text, first_partner text, second_partner text,
  site_date text, site_location text, publish_now boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; site_id uuid;
begin
  if public.has_role(auth.uid(), 'admin') is not true then
    raise exception 'admin_required';
  end if;
  if (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from jsonb_array_elements(auth.jwt()->'amr') as method
    where method->>'method' in ('totp','mfa/totp')
  ) then raise exception 'authenticator_required'; end if;
  select id into owner_id from auth.users
    where lower(email) = lower(trim(owner_email)) and email_confirmed_at is not null
      and deleted_at is null and (banned_until is null or banned_until < now())
      and not is_anonymous and not coalesce(is_sso_user,false)
    for share;
  if owner_id is null then raise exception 'verified_owner_required'; end if;
  if site_slug in ('new','admin','api','demo','www') then raise exception 'reserved_slug'; end if;
  site_id := public.create_wedding(site_slug, first_partner, second_partner,
    nullif(site_date,'')::date, site_location);
  update public.wedding_members set user_id = owner_id where wedding_id = site_id and user_id = auth.uid();
  if not found then raise exception 'assignment_failed'; end if;
  update public.weddings set created_by = owner_id, published = publish_now where id = site_id;
  return site_id;
end $$;
revoke all on function public.admin_create_site(text,text,text,text,text,text,boolean) from public, anon;
grant execute on function public.admin_create_site(text,text,text,text,text,text,boolean) to authenticated;
