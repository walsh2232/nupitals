-- SECURITY INVOKER keeps membership RLS and all child consistency triggers active.
create function public.save_site_design(site uuid, design jsonb, pages jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare saved int;
begin
  update public.weddings set theme=design->>'theme',accent=design->>'accent',
    font_pair=design->>'font_pair',hero_image_url=design->>'hero_image_url' where id=site;
  if not found then raise exception 'site_unavailable'; end if;
  update public.site_pages p set title=v.title,visible=v.visible,position=v.pos,content=v.content
    from jsonb_to_recordset(pages) v(id uuid,title text,visible boolean,pos int,content jsonb)
    where p.id=v.id and p.wedding_id=site;
  get diagnostics saved = row_count;
  if saved <> jsonb_array_length(pages) then raise exception 'page_changed'; end if;
end $$;

create function public.save_event_invitations(site uuid, details jsonb, invited uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare e public.events; eid uuid;
begin
  e:=jsonb_populate_record(null::public.events,details);
  if e.id is null then
    insert into public.events(wedding_id,name,starts_at,venue,address,description,meal_options,invite_all,position)
      values(site,e.name,e.starts_at,e.venue,e.address,e.description,e.meal_options,e.invite_all,e.position)
      returning id into eid;
  else
    update public.events set name=e.name,starts_at=e.starts_at,venue=e.venue,address=e.address,
      description=e.description,meal_options=e.meal_options,invite_all=e.invite_all
      where id=e.id and wedding_id=site returning id into strict eid;
    delete from public.event_invites where event_id=eid and wedding_id=site;
  end if;
  if not e.invite_all then
    insert into public.event_invites(wedding_id,event_id,guest_id)
      select site,eid,g from unnest(invited) g;
  end if;
end $$;

create function public.prepare_household_messages(site uuid, draft jsonb, recipients uuid[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare mid uuid;
begin
  if coalesce(cardinality(recipients),0)=0 then raise exception 'empty_audience'; end if;
  insert into public.messages(wedding_id,kind,subject,body,audience)
    values(site,draft->>'kind',draft->>'subject',draft->>'body',draft->>'audience') returning id into mid;
  insert into public.message_recipients(wedding_id,message_id,household_id,email,status)
    select site,mid,h.id,g.email,case when g.email is null then 'no_email' else 'ready' end
    from (select distinct unnest(recipients) as id) h
    left join lateral (select email from public.guests where household_id=h.id and wedding_id=site
      and nullif(email,'') is not null order by created_at,id limit 1) g on true;
  return mid;
end $$;

create function public.save_guest_households(site uuid, families jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare family jsonb; hid uuid; guest public.guests;
begin
  for family in select * from jsonb_array_elements(families) loop
    if coalesce(jsonb_array_length(family->'guests'),0)=0 then raise exception 'missing_guests'; end if;
    hid:=(family->>'id')::uuid;
    if hid is null then
      insert into public.households(wedding_id,name) values(site,family->>'name') returning id into hid;
    else
      update public.households set name=family->>'name' where wedding_id=site and id=hid;
      if not found then raise exception 'household_changed'; end if;
      delete from public.guests where wedding_id=site and household_id=hid and
        id in (select value::uuid from jsonb_array_elements_text(family->'removed'));
    end if;
    for guest in select * from jsonb_populate_recordset(null::public.guests,family->'guests') loop
      if guest.id is null then
        insert into public.guests(wedding_id,household_id,first_name,last_name,email,tags,is_child,is_plus_one)
          values(site,hid,guest.first_name,guest.last_name,guest.email,guest.tags,
            coalesce(guest.is_child,false),coalesce(guest.is_plus_one,false));
      else
        update public.guests set first_name=guest.first_name,last_name=guest.last_name,email=guest.email,
          tags=guest.tags,is_child=guest.is_child,is_plus_one=guest.is_plus_one
          where wedding_id=site and household_id=hid and id=guest.id;
        if not found then raise exception 'guest_changed'; end if;
      end if;
    end loop;
  end loop;
end $$;

revoke all on function public.save_site_design(uuid,jsonb,jsonb),public.save_event_invitations(uuid,jsonb,uuid[]),
  public.prepare_household_messages(uuid,jsonb,uuid[]),public.save_guest_households(uuid,jsonb) from public,anon;
grant execute on function public.save_site_design(uuid,jsonb,jsonb),public.save_event_invitations(uuid,jsonb,uuid[]),
  public.prepare_household_messages(uuid,jsonb,uuid[]),public.save_guest_households(uuid,jsonb) to authenticated;
