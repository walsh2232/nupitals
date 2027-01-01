create or replace function public.allow_guest_request(site text, client text, action text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare m bigint := floor(extract(epoch from clock_timestamp())/60);
  k text; n int; cap int;
begin
  if action not in ('password','lookup','reply','gift','post','photo','view') then return false; end if;
  if random() < 0.02 then delete from nupitals_private.guest_windows where minute < m-5; end if;
  foreach k in array array['client:' || client, 'site:' || site] loop
    cap := case when k like 'site:%' then 300 when action in ('password','gift','photo') then 20 when action = 'post' then 10 else 90 end;
    insert into nupitals_private.guest_windows as w values(action || ':' || k,m,1)
      on conflict(bucket) do update set hits = case when w.minute=m then least(w.hits+1,cap+1) else 1 end,
      minute=m returning hits into n;
    if n > cap then return false; end if;
  end loop;
  return true;
end $$;
