-- AI allowance per user: 100 free described photos a month, then trip pack photos.
-- Same rules as supabase/functions/_shared/quota.ts. Only the Edge Functions (service role) change these rows.

create table public.ai_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  month text not null default '',
  free_used int not null default 0 check (free_used >= 0),
  pack_photos_left int not null default 0 check (pack_photos_left >= 0),
  packs_bought int not null default 0 check (packs_bought >= 0),
  updated_at timestamptz not null default now()
);

create table public.sort_counts (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

-- One row per Google Play purchase token, so a purchase is never counted twice.
create table public.purchases (
  purchase_token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id text not null,
  photos int not null,
  created_at timestamptz not null default now()
);

alter table public.ai_usage enable row level security;
alter table public.sort_counts enable row level security;
alter table public.purchases enable row level security;

-- A signed-in phone may read its own allowance. No write policies: writes go through the functions below.
create policy "read own usage" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));
create policy "read own purchases" on public.purchases for select to authenticated using (user_id = (select auth.uid()));

create function public.consume_ai_photos(p_user uuid, p_count int, p_month text, p_free int)
returns table (granted int, month text, free_used int, pack_photos_left int, packs_bought int)
language plpgsql security definer set search_path = '' as $$
declare
  u public.ai_usage;
  want int := greatest(0, p_count);
  base_free int;
  from_free int;
  from_pack int;
begin
  insert into public.ai_usage (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into u from public.ai_usage a where a.user_id = p_user for update;
  base_free := case when u.month = p_month then u.free_used else 0 end;
  from_free := least(want, greatest(0, p_free - base_free));
  from_pack := least(want - from_free, u.pack_photos_left);
  update public.ai_usage a
     set month = p_month, free_used = base_free + from_free,
         pack_photos_left = u.pack_photos_left - from_pack, updated_at = now()
   where a.user_id = p_user;
  return query select from_free + from_pack, p_month, base_free + from_free, u.pack_photos_left - from_pack, u.packs_bought;
end $$;

create function public.refund_ai_photos(p_user uuid, p_count int, p_month text)
returns table (month text, free_used int, pack_photos_left int, packs_bought int)
language plpgsql security definer set search_path = '' as $$
declare
  u public.ai_usage;
  back int := greatest(0, p_count);
  to_free int;
begin
  select * into u from public.ai_usage a where a.user_id = p_user for update;
  if not found then
    return;
  end if;
  to_free := case when u.month = p_month then least(back, u.free_used) else 0 end;
  update public.ai_usage a
     set free_used = u.free_used - to_free, pack_photos_left = u.pack_photos_left + (back - to_free), updated_at = now()
   where a.user_id = p_user;
  return query select u.month, u.free_used - to_free, u.pack_photos_left + (back - to_free), u.packs_bought;
end $$;

create function public.add_trip_pack(p_user uuid, p_token text, p_product text, p_photos int)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.purchases (purchase_token, user_id, product_id, photos) values (p_token, p_user, p_product, p_photos)
  on conflict (purchase_token) do nothing;
  if not found then
    return; -- already counted
  end if;
  insert into public.ai_usage (user_id, pack_photos_left, packs_bought) values (p_user, p_photos, 1)
  on conflict (user_id) do update
    set pack_photos_left = public.ai_usage.pack_photos_left + p_photos,
        packs_bought = public.ai_usage.packs_bought + 1, updated_at = now();
end $$;

create function public.count_sort(p_user uuid, p_day date)
returns int
language sql security definer set search_path = '' as $$
  insert into public.sort_counts (user_id, day, count) values (p_user, p_day, 1)
  on conflict (user_id, day) do update set count = public.sort_counts.count + 1
  returning count;
$$;

revoke execute on function public.consume_ai_photos(uuid, int, text, int) from public, anon, authenticated;
revoke execute on function public.refund_ai_photos(uuid, int, text) from public, anon, authenticated;
revoke execute on function public.add_trip_pack(uuid, text, text, int) from public, anon, authenticated;
revoke execute on function public.count_sort(uuid, date) from public, anon, authenticated;
grant execute on function public.consume_ai_photos(uuid, int, text, int) to service_role;
grant execute on function public.refund_ai_photos(uuid, int, text) to service_role;
grant execute on function public.add_trip_pack(uuid, text, text, int) to service_role;
grant execute on function public.count_sort(uuid, date) to service_role;
