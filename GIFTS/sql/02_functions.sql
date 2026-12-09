-- Gift transition: same rules as before + pool isolation + order snapshot
create or replace function public.rex_v2_gift_transition(p_entitlement uuid, p_action text, p_gift uuid default null, p_order uuid default null)
 returns text language plpgsql set search_path to '' as $function$
declare e public.loyalty_gift_entitlements%rowtype; o public.orders%rowtype; i public.loyalty_gift_inventory%rowtype;
begin
 select * into strict e from public.loyalty_gift_entitlements where id=p_entitlement for update;
 if p_action='reserve' then
   if e.status='reserved' and e.gift_id=p_gift and e.order_id=p_order then return e.status; end if;
   if e.status<>'eligible' or (e.expires_at is not null and e.expires_at<=now()) then raise exception 'Gift not eligible'; end if;
   select * into o from public.orders where id=p_order and user_id=e.user_id and payment_status='paid' and shipping_status is distinct from 'delivered' and shipping_status is distinct from 'cancelled' and (e.gift_type<>'welcome' or rex_loyalty_private.welcome_order_qualifies(total_amount,shipping_amount));
   if not found then raise exception 'Order not eligible'; end if;
   update public.loyalty_gift_inventory set stock_quantity=stock_quantity-1, updated_at=now()
     where id=p_gift and gift_type=e.gift_type and is_active and archived_at is null and stock_quantity>0 and is_test=coalesce(o.is_test,false)
     returning * into i;
   if not found then raise exception 'Gift unavailable'; end if;
   update public.loyalty_gift_entitlements set status='reserved',gift_id=p_gift,order_id=p_order where id=e.id;
   insert into public.order_gift_snapshots(order_id,entitlement_id,user_id,gift_id,gift_type,entitlement_key,internal_name,name_en,name_ar,description_en,description_ar,image_url,unit_cost,status,is_test)
   values(p_order,e.id,e.user_id,i.id,e.gift_type,e.entitlement_key,i.name,i.name_en,i.name_ar,i.description_en,i.description_ar,i.image_url,round(i.unit_cost,2),'reserved',coalesce(o.is_test,false))
   on conflict(entitlement_id,order_id) do update set gift_id=excluded.gift_id,internal_name=excluded.internal_name,name_en=excluded.name_en,name_ar=excluded.name_ar,
     description_en=excluded.description_en,description_ar=excluded.description_ar,image_url=excluded.image_url,unit_cost=excluded.unit_cost,
     status='reserved',reserved_at=now(),released_at=null,release_reason=null,delivered_at=null;
   return 'reserved';
 elsif p_action='deliver' then
   if e.status='delivered' then return e.status; end if;
   if e.status<>'reserved' or not exists(select 1 from public.orders where id=e.order_id and user_id=e.user_id and payment_status='paid' and shipping_status='delivered') then raise exception 'Order not delivered'; end if;
   update public.loyalty_gift_entitlements set status='delivered',delivered_at=now() where id=e.id;
   update public.order_gift_snapshots set status='delivered',delivered_at=now() where entitlement_id=e.id and order_id=e.order_id;
   return 'delivered';
 elsif p_action='release' then
   if e.status='eligible' or e.status='expired' then return e.status; end if;
   if e.status<>'reserved' then raise exception 'Gift cannot be released'; end if;
   select * into o from public.orders where id=e.order_id;
   if o.shipping_status='delivered' then raise exception 'Delivered order cannot be released'; end if;
   update public.loyalty_gift_inventory set stock_quantity=stock_quantity+1, updated_at=now() where id=e.gift_id;
   if not found then raise exception 'Inventory missing'; end if;
   update public.order_gift_snapshots set status='released',released_at=now(),
     release_reason=case when o.shipping_status='cancelled' then 'order_cancelled' else 'payment_'||coalesce(o.payment_status,'unknown') end
     where entitlement_id=e.id and order_id=e.order_id;
   update public.loyalty_gift_entitlements set status=case when expires_at<=now() then 'expired' else 'eligible' end,gift_id=null,order_id=null where id=e.id returning status into e.status;
   return e.status;
 else raise exception 'Invalid action'; end if;
end $function$;

-- Reservation trigger: unchanged rules, only picks stock from the matching pool (test vs live)
create or replace function rex_loyalty_private.reserve_paid_order_gifts()
 returns trigger language plpgsql security definer set search_path to '' as $function$
declare a public.loyalty_accounts%rowtype; e record; g uuid; first_paid boolean;
begin
if not rex_loyalty_private.flag_on('gifts',new.user_id,new.is_test) or new.payment_status is distinct from 'paid' or old.payment_status='paid' or new.user_id is null or new.shipping_status in ('delivered','cancelled') then return new; end if;
insert into public.loyalty_accounts(user_id) values(new.user_id) on conflict(user_id) do nothing;
select * into strict a from public.loyalty_accounts where user_id=new.user_id for update;
select rex_loyalty_private.welcome_order_qualifies(new.total_amount,new.shipping_amount) into first_paid;
if first_paid then
 update public.loyalty_gift_entitlements set status='eligible' where user_id=new.user_id and gift_type='welcome' and entitlement_key='welcome' and status='cancelled' and delivered_at is null and gift_id is null and order_id is null;
end if;
perform public.rex_v2_create_gift_entitlements_staged(new.user_id,first_paid,a.current_tier,new.created_at,null);
for e in select id,gift_type from public.loyalty_gift_entitlements where user_id=new.user_id and status='eligible' and (gift_type<>'welcome' or first_paid) and (expires_at is null or expires_at>now()) order by created_at,id for update loop
select id into g from public.loyalty_gift_inventory where gift_type=e.gift_type and is_active and archived_at is null and stock_quantity>0 and is_test=coalesce(new.is_test,false) order by created_at,id limit 1 for update skip locked;
if found then perform public.rex_v2_gift_transition(e.id,'reserve',g,new.id); end if;
end loop;
return new;
end $function$;

-- Admin "gift not received" correction: also marks the order snapshot
create or replace function rex_loyalty_private.restore_missing_welcome(p_entitlement uuid, p_order uuid, p_reason text, p_stock_returned boolean)
 returns text language plpgsql security definer set search_path to '' as $function$
declare e public.loyalty_gift_entitlements%rowtype; actor_id uuid;
begin
actor_id:=rex_loyalty_private.admin_guard();
if p_reason is null or length(btrim(p_reason)) not between 5 and 500 or p_stock_returned is null then raise exception 'A reason and stock confirmation are required';end if;
select * into strict e from public.loyalty_gift_entitlements where id=p_entitlement and gift_type='welcome' for update;
if exists(select 1 from rex_loyalty_private.welcome_gift_corrections c where c.entitlement_id=p_entitlement and c.order_id=p_order) then return 'already_corrected';end if;
if e.order_id is distinct from p_order or e.status not in ('reserved','delivered') or e.gift_id is null then raise exception 'Gift no longer matches this order';end if;
if not exists(select 1 from public.orders o where o.id=p_order and o.user_id=e.user_id and o.payment_status='paid' and o.shipping_status='delivered') then raise exception 'Order must be delivered';end if;
insert into rex_loyalty_private.welcome_gift_corrections(entitlement_id,order_id,gift_id,actor,stock_restored,reason) values(e.id,p_order,e.gift_id,actor_id,p_stock_returned,btrim(p_reason));
if p_stock_returned then
 update public.loyalty_gift_inventory set stock_quantity=stock_quantity+1, updated_at=now() where id=e.gift_id;
 if not found then raise exception 'Inventory missing';end if;
end if;
update public.order_gift_snapshots set status='not_received',released_at=now(),release_reason='admin_not_received' where entitlement_id=e.id and order_id=p_order;
update public.loyalty_gift_entitlements set status='eligible',gift_id=null,order_id=null,delivered_at=null where id=e.id;
return 'eligible';
end $function$;

-- Cart preview (existing RPC, same signature): only the customer's own pool, never archived stock
create or replace function rex_loyalty_private.cart_gift_preview()
 returns table(gift_type text) language sql stable security definer set search_path to '' as $function$
with member as (select p.id,p.birthday,coalesce(a.current_tier,'member') tier from public.profiles p left join public.loyalty_accounts a on a.user_id=p.id where p.id=auth.uid() and rex_loyalty_private.flag_on('gifts',auth.uid(),false)), candidates as (
select e.gift_type,e.entitlement_key from public.loyalty_gift_entitlements e join member m on m.id=e.user_id where (e.status='eligible' or (e.gift_type='welcome' and e.status='cancelled' and e.delivered_at is null and e.gift_id is null and e.order_id is null)) and (e.expires_at is null or e.expires_at>now())
union
select k.gift_type,k.entitlement_key from member m cross join lateral public.rex_loyalty_v2_gift_keys(true,m.tier,coalesce(public.rex_loyalty_v2_birthday_month(m.birthday,now()),false),now(),null) k where not exists(select 1 from public.loyalty_gift_entitlements e where e.user_id=m.id and e.entitlement_key=k.entitlement_key))
select distinct c.gift_type from candidates c where exists(select 1 from public.loyalty_gift_inventory i where i.gift_type=c.gift_type and i.is_active and i.archived_at is null and i.stock_quantity>0 and i.is_test=rex_loyalty_private.test_lane_active(auth.uid()))
$function$;

-- New: cart/checkout gift details (image + bilingual name) for the same eligible types
create or replace function rex_loyalty_private.cart_gift_details()
 returns table(gift_type text, name_en text, name_ar text, description_en text, description_ar text, image_url text)
 language sql stable security definer set search_path to '' as $function$
select p.gift_type, i.name_en, i.name_ar, i.description_en, i.description_ar, i.image_url
from rex_loyalty_private.cart_gift_preview() p
cross join lateral (select * from public.loyalty_gift_inventory i where i.gift_type=p.gift_type and i.is_active and i.archived_at is null and i.stock_quantity>0
  and i.is_test=rex_loyalty_private.test_lane_active(auth.uid()) order by i.created_at,i.id limit 1) i
$function$;
create or replace function public.rex_v2_my_cart_gift_details()
 returns table(gift_type text, name_en text, name_ar text, description_en text, description_ar text, image_url text)
 language sql stable set search_path to '' as $function$select * from rex_loyalty_private.cart_gift_details()$function$;

-- New: gifts inside the customer's own orders (no cost exposed)
create or replace function rex_loyalty_private.customer_order_gifts(p_order uuid default null)
 returns table(order_id uuid, gift_type text, name_en text, name_ar text, description_en text, description_ar text, image_url text, quantity integer, status text, delivered_at timestamptz)
 language sql stable security definer set search_path to '' as $function$
select s.order_id,s.gift_type,s.name_en,s.name_ar,s.description_en,s.description_ar,s.image_url,s.quantity,s.status,s.delivered_at
from public.order_gift_snapshots s
where auth.uid() is not null and s.user_id=auth.uid() and s.status in ('reserved','delivered') and (p_order is null or s.order_id=p_order)
order by s.reserved_at desc limit 200
$function$;
create or replace function public.rex_v2_my_order_gifts(p_order uuid default null)
 returns table(order_id uuid, gift_type text, name_en text, name_ar text, description_en text, description_ar text, image_url text, quantity integer, status text, delivered_at timestamptz)
 language sql stable set search_path to '' as $function$select * from rex_loyalty_private.customer_order_gifts(p_order)$function$;

-- Admin: save / delete gift, order gift view, cost summary
create or replace function rex_loyalty_private.admin_save_gift(p_id uuid, p jsonb)
 returns uuid language plpgsql security definer set search_path to '' as $function$
declare v_id uuid; v_expected integer;
begin
perform rex_loyalty_private.admin_guard();
if coalesce(btrim(p->>'name'),'')='' then raise exception 'Internal name required'; end if;
if (p->>'stock_quantity')::integer<0 or (p->>'unit_cost')::numeric<0 then raise exception 'Invalid stock or cost'; end if;
if coalesce((p->>'is_active')::boolean,false) and (coalesce(btrim(p->>'name_en'),'')='' or coalesce(btrim(p->>'name_ar'),'')='' or coalesce(p->>'image_url','')='') then
  raise exception 'Active gifts need an image and names in English and Arabic'; end if;
if p_id is null then
  insert into public.loyalty_gift_inventory(name,gift_type,stock_quantity,unit_cost,is_active,name_en,name_ar,description_en,description_ar,image_path,image_url,is_test)
  values(btrim(p->>'name'),p->>'gift_type',(p->>'stock_quantity')::integer,round((p->>'unit_cost')::numeric,2),coalesce((p->>'is_active')::boolean,false),
    nullif(btrim(p->>'name_en'),''),nullif(btrim(p->>'name_ar'),''),nullif(btrim(p->>'description_en'),''),nullif(btrim(p->>'description_ar'),''),
    nullif(p->>'image_path',''),nullif(p->>'image_url',''),coalesce((p->>'is_test')::boolean,false))
  returning id into v_id;
else
  v_expected:=(p->>'expected_stock')::integer;
  update public.loyalty_gift_inventory set name=btrim(p->>'name'),stock_quantity=(p->>'stock_quantity')::integer,unit_cost=round((p->>'unit_cost')::numeric,2),
    is_active=coalesce((p->>'is_active')::boolean,false),name_en=nullif(btrim(p->>'name_en'),''),name_ar=nullif(btrim(p->>'name_ar'),''),
    description_en=nullif(btrim(p->>'description_en'),''),description_ar=nullif(btrim(p->>'description_ar'),''),
    image_path=nullif(p->>'image_path',''),image_url=nullif(p->>'image_url',''),updated_at=now()
  where id=p_id and archived_at is null and (v_expected is null or stock_quantity=v_expected) returning id into v_id;
  if v_id is null then raise exception 'Stock changed since you opened this gift. Refresh and try again.'; end if;
end if;
return v_id;
end $function$;
create or replace function public.rex_v2_admin_save_gift(p_id uuid, p jsonb) returns uuid language sql set search_path to '' as $function$select rex_loyalty_private.admin_save_gift(p_id,p)$function$;

create or replace function rex_loyalty_private.admin_delete_gift(p_id uuid)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare v_path text; v_used boolean;
begin
perform rex_loyalty_private.admin_guard();
select image_path into v_path from public.loyalty_gift_inventory where id=p_id for update;
if not found then raise exception 'Gift not found'; end if;
v_used:=exists(select 1 from public.loyalty_gift_entitlements where gift_id=p_id) or exists(select 1 from public.order_gift_snapshots where gift_id=p_id);
if v_used then
  update public.loyalty_gift_inventory set is_active=false,archived_at=now(),updated_at=now() where id=p_id;
  return jsonb_build_object('result','archived','image_path',null);
end if;
delete from public.loyalty_gift_inventory where id=p_id;
return jsonb_build_object('result','deleted','image_path',v_path);
end $function$;
create or replace function public.rex_v2_admin_delete_gift(p_id uuid) returns jsonb language sql set search_path to '' as $function$select rex_loyalty_private.admin_delete_gift(p_id)$function$;

create or replace function rex_loyalty_private.admin_gift_cost_summary(p_from timestamptz, p_to timestamptz, p_include_test boolean default false)
 returns table(gift_type text, delivered_count bigint, delivered_cost numeric, reserved_count bigint, reserved_cost numeric)
 language plpgsql stable security definer set search_path to '' as $function$
begin
perform rex_loyalty_private.admin_guard();
return query select s.gift_type,
  count(*) filter (where s.status='delivered'), coalesce(sum(s.unit_cost) filter (where s.status='delivered'),0),
  count(*) filter (where s.status='reserved'), coalesce(sum(s.unit_cost) filter (where s.status='reserved'),0)
from public.order_gift_snapshots s
where (p_include_test or not s.is_test) and coalesce(s.delivered_at,s.reserved_at)>=p_from and coalesce(s.delivered_at,s.reserved_at)<p_to
group by s.gift_type order by s.gift_type;
end $function$;
create or replace function public.rex_v2_admin_gift_cost_summary(p_from timestamptz, p_to timestamptz, p_include_test boolean default false)
 returns table(gift_type text, delivered_count bigint, delivered_cost numeric, reserved_count bigint, reserved_cost numeric)
 language sql stable set search_path to '' as $function$select * from rex_loyalty_private.admin_gift_cost_summary(p_from,p_to,p_include_test)$function$;

-- Grants: customer RPCs to authenticated; admin RPCs guarded by admin_guard
revoke all on function rex_loyalty_private.cart_gift_details(), public.rex_v2_my_cart_gift_details(),
  rex_loyalty_private.customer_order_gifts(uuid), public.rex_v2_my_order_gifts(uuid),
  rex_loyalty_private.admin_save_gift(uuid,jsonb), public.rex_v2_admin_save_gift(uuid,jsonb),
  rex_loyalty_private.admin_delete_gift(uuid), public.rex_v2_admin_delete_gift(uuid),
  rex_loyalty_private.admin_gift_cost_summary(timestamptz,timestamptz,boolean), public.rex_v2_admin_gift_cost_summary(timestamptz,timestamptz,boolean)
  from public, anon;
grant execute on function rex_loyalty_private.cart_gift_details(), public.rex_v2_my_cart_gift_details(),
  rex_loyalty_private.customer_order_gifts(uuid), public.rex_v2_my_order_gifts(uuid),
  rex_loyalty_private.admin_save_gift(uuid,jsonb), public.rex_v2_admin_save_gift(uuid,jsonb),
  rex_loyalty_private.admin_delete_gift(uuid), public.rex_v2_admin_delete_gift(uuid),
  rex_loyalty_private.admin_gift_cost_summary(timestamptz,timestamptz,boolean), public.rex_v2_admin_gift_cost_summary(timestamptz,timestamptz,boolean)
  to authenticated;
