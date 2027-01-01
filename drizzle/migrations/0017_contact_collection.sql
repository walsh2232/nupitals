alter table public.site_pages drop constraint site_pages_type_check;
alter table public.site_pages add constraint site_pages_type_check check (type in
  ('home','story','schedule','travel','party','photos','faq','rsvp','registry','guestbook','songs','contact'));
insert into public.site_pages(wedding_id,type,title,position,visible)
  select id,'contact','Share your details',11,false from public.weddings;
create function public.add_contact_page() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.site_pages(wedding_id,type,title,position,visible)
    values(new.id,'contact','Share your details',11,false);
  return new;
end $$;
revoke all on function public.add_contact_page() from public,anon,authenticated;
create trigger add_contact_page after insert on public.weddings for each row execute function public.add_contact_page();

create table public.contact_submissions (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings on delete cascade,
  first_name text not null check(length(btrim(first_name)) between 1 and 100),
  last_name text not null check(length(last_name)<=100),
  email text not null check(length(email) between 3 and 254),
  phone text not null check(length(phone)<=60),
  mailing_address text not null check(length(mailing_address)<=500),
  imported_at timestamptz,
  created_at timestamptz not null default now()
);
create index contacts_by_wedding on public.contact_submissions(wedding_id,created_at desc);
alter table public.contact_submissions enable row level security;
revoke all on public.contact_submissions from public,anon,authenticated;
grant select,delete,update(imported_at) on public.contact_submissions to authenticated;
create policy "Couple contacts" on public.contact_submissions for all to authenticated
 using (public.is_wedding_member(wedding_id)) with check (public.is_wedding_member(wedding_id));

create function public.submit_contact(site uuid, details jsonb) returns void
language plpgsql security invoker set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(site::text || ':contact',0));
  if not exists(select 1 from public.weddings w join public.site_pages p on p.wedding_id=w.id
    where w.id=site and w.published and p.type='contact' and p.visible)
    or (select count(*) from public.contact_submissions where wedding_id=site)>=3000
    then raise exception 'closed'; end if;
  insert into public.contact_submissions(wedding_id,first_name,last_name,email,phone,mailing_address)
    values(site,details->>'firstName',details->>'lastName',details->>'email',details->>'phone',details->>'address');
end $$;
revoke all on function public.submit_contact(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.submit_contact(uuid,jsonb) to service_role;

create function public.import_contact(entry uuid) returns void
language plpgsql security invoker set search_path='' as $$
declare c public.contact_submissions;
begin
  select * into c from public.contact_submissions where id=entry and imported_at is null for update;
  if not found then raise exception 'unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c.wedding_id::text || ':contact',0));
  if exists(select 1 from public.guests where wedding_id=c.wedding_id and lower(email)=lower(c.email))
    then raise exception 'email_exists'; end if;
  perform public.save_guest_households(c.wedding_id,jsonb_build_array(jsonb_build_object(
    'name',btrim(c.first_name||' '||c.last_name),'guests',jsonb_build_array(jsonb_build_object(
      'first_name',c.first_name,'last_name',c.last_name,'email',c.email,'tags',jsonb_build_array())))));
  update public.contact_submissions set imported_at=now() where id=entry;
end $$;
revoke all on function public.import_contact(uuid) from public,anon;
grant execute on function public.import_contact(uuid) to authenticated;
