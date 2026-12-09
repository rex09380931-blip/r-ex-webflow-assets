-- R-EX gift system completion · additive, backward compatible
-- 1) Inventory presentation fields + test/live pools + soft archive
alter table public.loyalty_gift_inventory
  add column if not exists name_en text,
  add column if not exists name_ar text,
  add column if not exists description_en text,
  add column if not exists description_ar text,
  add column if not exists image_path text,
  add column if not exists image_url text,
  add column if not exists is_test boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.loyalty_gift_inventory
  add constraint loyalty_gift_inventory_text_len check (
    coalesce(length(name_en),0)<=120 and coalesce(length(name_ar),0)<=120
    and coalesce(length(description_en),0)<=600 and coalesce(length(description_ar),0)<=600),
  add constraint loyalty_gift_inventory_image_ok check (
    (image_path is null and image_url is null) or
    (image_path ~ '^gifts/[a-z0-9_-]+/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$'
     and image_url = 'https://duokcqcxgveudjtpomho.supabase.co/storage/v1/object/public/rex-gift-images/'||image_path)),
  add constraint loyalty_gift_inventory_archived_inactive check (archived_at is null or not is_active);

-- 2) Historical gift snapshot inside each order
create table if not exists public.order_gift_snapshots (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  entitlement_id uuid not null references public.loyalty_gift_entitlements(id) on delete cascade,
  user_id uuid not null,
  gift_id uuid references public.loyalty_gift_inventory(id) on delete set null,
  gift_type text not null check (gift_type in ('welcome','birthday','gold_upgrade','platinum_upgrade')),
  entitlement_key text not null,
  internal_name text not null,
  name_en text, name_ar text, description_en text, description_ar text, image_url text,
  quantity integer not null default 1 check (quantity = 1),
  unit_price numeric(12,2) not null default 0 check (unit_price = 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  status text not null default 'reserved' check (status in ('reserved','delivered','released','not_received')),
  is_test boolean not null default false,
  reserved_at timestamptz not null default now(),
  delivered_at timestamptz,
  released_at timestamptz,
  release_reason text,
  unique (entitlement_id, order_id)
);
create index if not exists order_gift_snapshots_order_idx on public.order_gift_snapshots(order_id);
create index if not exists order_gift_snapshots_user_idx on public.order_gift_snapshots(user_id);
alter table public.order_gift_snapshots enable row level security;
revoke all on public.order_gift_snapshots from anon, authenticated;
grant select on public.order_gift_snapshots to authenticated;
create policy rex_gift_snap_admin_read on public.order_gift_snapshots for select to authenticated using ((select public.is_admin()));
create policy rex_gift_snap_owner_read on public.order_gift_snapshots for select to authenticated using (user_id = (select auth.uid()) and status in ('reserved','delivered'));

-- 3) Image bucket (public read, admin write)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('rex-gift-images','rex-gift-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy rex_gift_images_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id='rex-gift-images' and (select public.is_admin()));
create policy rex_gift_images_admin_update on storage.objects for update to authenticated
  using (bucket_id='rex-gift-images' and (select public.is_admin()))
  with check (bucket_id='rex-gift-images' and (select public.is_admin()));
create policy rex_gift_images_admin_delete on storage.objects for delete to authenticated
  using (bucket_id='rex-gift-images' and (select public.is_admin()));
