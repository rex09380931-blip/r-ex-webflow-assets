-- Full gift lifecycle test. Everything runs in ONE transaction that is always rolled back
-- (the block ends by raising TEST_RESULT). No real users, orders, stock or payments are touched.
do $t$
declare
  r jsonb := '[]'::jsonb; ok boolean; v text; n int; x numeric;
  u1 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid(); u3 uuid:=gen_random_uuid(); u4 uuid:=gen_random_uuid(); u5 uuid:=gen_random_uuid();
  gw uuid; gb uuid; gg uuid; gp uuid; glive uuid;
  o1 uuid; o1b uuid; o2 uuid; o2b uuid; o3 uuid; o3b uuid; o4 uuid; o4b uuid; o5 uuid;
  live_before int; live_after int; real_ent_before int; real_orders_before int;
  e uuid;
  procedure_ok boolean;
begin
  select count(*) into real_ent_before from public.loyalty_gift_entitlements;
  select count(*) into real_orders_before from public.orders;

  -- isolated synthetic test members (rolled back)
  insert into auth.users(id,email,aud,role,instance_id) values
   (u1,'gift-test-1@test.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
   (u2,'gift-test-2@test.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
   (u3,'gift-test-3@test.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
   (u4,'gift-test-4@test.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000'),
   (u5,'gift-test-5@test.invalid','authenticated','authenticated','00000000-0000-0000-0000-000000000000');
  insert into public.profiles(id) values(u1),(u2),(u3),(u4),(u5) on conflict(id) do nothing;
  update public.profiles set birthday=(date_trunc('month',now() at time zone 'Asia/Dubai')::date - interval '30 years')::date where id=u2;
  insert into public.loyalty_accounts(user_id,current_tier) values(u1,'member'),(u2,'matt'),(u3,'matt'),(u4,'matt_vip'),(u5,'member') on conflict(user_id) do nothing;
  update public.loyalty_accounts set current_tier='matt' where user_id in (u2,u3);
  update public.loyalty_accounts set current_tier='matt_vip' where user_id=u4;
  insert into rex_loyalty_private.payment_test_lane(user_id,enabled_until) values(u1,now()+interval '1 hour'),(u2,now()+interval '1 hour');

  -- TEST stock (one each) + a LIVE welcome row that test orders must never touch
  insert into public.loyalty_gift_inventory(name,gift_type,stock_quantity,unit_cost,is_active,name_en,name_ar,description_en,description_ar,image_path,image_url,is_test) values
   ('T welcome','welcome',1,18.50,true,'Welcome Pouch','حقيبة الترحيب','A quiet first gift.','هدية أولى هادئة.','gifts/welcome/t.jpg','https://duokcqcxgveudjtpomho.supabase.co/storage/v1/object/public/rex-gift-images/gifts/welcome/t.jpg',true) returning id into gw;
  insert into public.loyalty_gift_inventory(name,gift_type,stock_quantity,unit_cost,is_active,name_en,name_ar,is_test) values('T birthday','birthday',0,22,true,'Birthday Pouch','حقيبة الميلاد',true) returning id into gb;
  insert into public.loyalty_gift_inventory(name,gift_type,stock_quantity,unit_cost,is_active,name_en,name_ar,is_test) values('T gold','gold_upgrade',1,40,true,'Gold Pouch','حقيبة الذهبي',true) returning id into gg;
  insert into public.loyalty_gift_inventory(name,gift_type,stock_quantity,unit_cost,is_active,name_en,name_ar,is_test) values('T platinum','platinum_upgrade',1,65,true,'Platinum Pouch','حقيبة البلاتيني',true) returning id into gp;
  insert into public.loyalty_gift_inventory(name,gift_type,stock_quantity,unit_cost,is_active,name_en,name_ar,is_test) values('LIVE welcome','welcome',5,18.5,true,'Welcome Pouch LIVE','حقيبة الترحيب',false) returning id into glive;

  -- 1 WELCOME: cart preview in test lane shows name + image
  perform set_config('request.jwt.claim.sub',u1::text,true);
  perform set_config('request.jwt.claims',json_build_object('sub',u1,'role','authenticated')::text,true);
  select count(*) into n from public.rex_v2_my_cart_gift_details() d where d.gift_type='welcome' and d.name_ar='حقيبة الترحيب' and d.image_url like '%/rex-gift-images/gifts/welcome/t.jpg';
  r:=r||jsonb_build_object('01 welcome visible in cart with image+AR/EN',n=1);
  -- 1b paid order 300 (shipping 20) reserves welcome from TEST pool only
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u1,300,280,20,'pending','pending',true,'TEST-GIFT-1') returning id into o1;
  update public.orders set payment_status='paid' where id=o1;
  select stock_quantity into n from public.loyalty_gift_inventory where id=gw;
  select stock_quantity into live_after from public.loyalty_gift_inventory where id=glive;
  r:=r||jsonb_build_object('02 welcome reserved, test stock 1->0',n=0 and exists(select 1 from public.loyalty_gift_entitlements where user_id=u1 and gift_type='welcome' and status='reserved' and order_id=o1));
  r:=r||jsonb_build_object('03 live stock untouched by test order',live_after=5);
  r:=r||jsonb_build_object('04 order snapshot stored (name/image/cost/qty/price 0)',exists(select 1 from public.order_gift_snapshots where order_id=o1 and gift_type='welcome' and status='reserved' and name_en='Welcome Pouch' and name_ar='حقيبة الترحيب' and image_url like '%t.jpg' and unit_cost=18.50 and quantity=1 and unit_price=0 and is_test));
  r:=r||jsonb_build_object('05 order totals unchanged by gift',(select total_amount=300 and subtotal_amount=280 from public.orders where id=o1) and not exists(select 1 from public.order_items where order_id=o1));
  -- customer can see own gift, another member cannot
  select count(*) into n from public.rex_v2_my_order_gifts(o1);
  r:=r||jsonb_build_object('06 customer sees gift in order details',n=1);
  perform set_config('request.jwt.claim.sub',u5::text,true); perform set_config('request.jwt.claims',json_build_object('sub',u5)::text,true);
  select count(*) into n from public.rex_v2_my_order_gifts(o1);
  r:=r||jsonb_build_object('07 other member cannot see it',n=0);
  -- snapshot is historical: edit inventory afterwards, snapshot keeps old values
  update public.loyalty_gift_inventory set name_en='Renamed', unit_cost=99, image_path=null, image_url=null where id=gw;
  r:=r||jsonb_build_object('08 snapshot unchanged after inventory edit',exists(select 1 from public.order_gift_snapshots where order_id=o1 and name_en='Welcome Pouch' and unit_cost=18.50 and image_url like '%t.jpg'));
  -- delivery
  update public.orders set shipping_status='delivered' where id=o1;
  r:=r||jsonb_build_object('09 delivery confirms gift',exists(select 1 from public.loyalty_gift_entitlements where user_id=u1 and gift_type='welcome' and status='delivered' and delivered_at is not null) and exists(select 1 from public.order_gift_snapshots where order_id=o1 and status='delivered' and delivered_at is not null));
  r:=r||jsonb_build_object('10 points on paid amount only (gift adds nothing)',(select loyalty_points_awarded from public.orders where id=o1), 'cashback',(select loyalty_cashback_awarded from public.orders where id=o1));
  -- no double redemption
  update public.loyalty_gift_inventory set stock_quantity=3 where id=gw;
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u1,400,380,20,'pending','pending',true,'TEST-GIFT-1B') returning id into o1b;
  update public.orders set payment_status='paid' where id=o1b;
  r:=r||jsonb_build_object('11 second order gets no 2nd welcome',not exists(select 1 from public.order_gift_snapshots where order_id=o1b) and (select stock_quantity from public.loyalty_gift_inventory where id=gw)=3);
  select id into e from public.loyalty_gift_entitlements where user_id=u1 and gift_type='welcome';
  begin perform public.rex_v2_gift_transition(e,'reserve',gw,o1b); ok:=false; exception when others then ok:=true; end;
  r:=r||jsonb_build_object('12 forced re-reserve of used entitlement rejected',ok);
  begin insert into public.loyalty_gift_entitlements(user_id,gift_type,entitlement_key) values(u1,'welcome','welcome'); ok:=false; exception when unique_violation then ok:=true; end;
  r:=r||jsonb_build_object('13 duplicate entitlement blocked by unique key',ok);

  -- 2 BIRTHDAY + OUT OF STOCK
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u2,150,130,20,'pending','pending',true,'TEST-GIFT-2') returning id into o2;
  update public.orders set payment_status='paid' where id=o2;
  r:=r||jsonb_build_object('14 out of stock: birthday entitlement kept eligible, nothing reserved',exists(select 1 from public.loyalty_gift_entitlements where user_id=u2 and gift_type='birthday' and status='eligible') and not exists(select 1 from public.order_gift_snapshots where order_id=o2));
  perform set_config('request.jwt.claim.sub',u2::text,true); perform set_config('request.jwt.claims',json_build_object('sub',u2)::text,true);
  r:=r||jsonb_build_object('15 out-of-stock gift hidden from cart',not exists(select 1 from public.rex_v2_my_cart_gift_details() where gift_type='birthday'));
  update public.loyalty_gift_inventory set stock_quantity=1 where id=gb;
  r:=r||jsonb_build_object('16 restocked birthday shows in cart',exists(select 1 from public.rex_v2_my_cart_gift_details() where gift_type='birthday' and name_en='Birthday Pouch'));
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u2,150,130,20,'pending','pending',true,'TEST-GIFT-2B') returning id into o2b;
  update public.orders set payment_status='paid' where id=o2b;
  update public.orders set shipping_status='delivered' where id=o2b;
  r:=r||jsonb_build_object('17 birthday reserved on next order then delivered',exists(select 1 from public.order_gift_snapshots where order_id=o2b and gift_type='birthday' and status='delivered' and unit_cost=22));
  r:=r||jsonb_build_object('17b welcome NOT given under AED 250',not exists(select 1 from public.order_gift_snapshots where user_id=u2 and gift_type='welcome'));

  -- 3 GOLD LEVEL-UP + CANCEL + RESTORE
  perform rex_loyalty_private.rex_v2_after_tier_change(u3,'matt','{"action":"upgrade","tier":"matt_vip"}'::jsonb,'test','gift-test-gold');
  r:=r||jsonb_build_object('18 gold level-up creates entitlement',exists(select 1 from public.loyalty_gift_entitlements where user_id=u3 and gift_type='gold_upgrade' and status='eligible'));
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u3,120,100,20,'pending','pending',true,'TEST-GIFT-3') returning id into o3;
  update public.orders set payment_status='paid' where id=o3;
  r:=r||jsonb_build_object('19 gold reserved, stock 1->0',(select stock_quantity from public.loyalty_gift_inventory where id=gg)=0 and exists(select 1 from public.order_gift_snapshots where order_id=o3 and status='reserved'));
  update public.orders set shipping_status='cancelled' where id=o3;
  r:=r||jsonb_build_object('20 cancel restores stock 0->1',(select stock_quantity from public.loyalty_gift_inventory where id=gg)=1);
  r:=r||jsonb_build_object('21 cancel restores entitlement to eligible',exists(select 1 from public.loyalty_gift_entitlements where user_id=u3 and gift_type='gold_upgrade' and status='eligible' and order_id is null and gift_id is null));
  r:=r||jsonb_build_object('22 cancelled snapshot kept as history (released)',exists(select 1 from public.order_gift_snapshots where order_id=o3 and status='released' and release_reason='order_cancelled'));
  perform set_config('request.jwt.claim.sub',u3::text,true); perform set_config('request.jwt.claims',json_build_object('sub',u3)::text,true);
  r:=r||jsonb_build_object('23 customer no longer sees released gift',not exists(select 1 from public.rex_v2_my_order_gifts(o3)));
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u3,120,100,20,'pending','pending',true,'TEST-GIFT-3B') returning id into o3b;
  update public.orders set payment_status='paid' where id=o3b;
  update public.orders set shipping_status='delivered' where id=o3b;
  r:=r||jsonb_build_object('24 gold re-used on next order and delivered once',(select count(*) from public.order_gift_snapshots where user_id=u3 and status='delivered')=1 and (select stock_quantity from public.loyalty_gift_inventory where id=gg)=0);
  -- delivered order cannot be released
  begin update public.orders set shipping_status='cancelled' where id=o3b; ok:= exists(select 1 from public.loyalty_gift_entitlements where user_id=u3 and gift_type='gold_upgrade' and status='delivered'); exception when others then ok:=true; end;
  r:=r||jsonb_build_object('25 delivered gift cannot be released afterwards',ok);

  -- 4 PLATINUM LEVEL-UP + PAYMENT FAILURE + REFUND
  perform rex_loyalty_private.rex_v2_after_tier_change(u4,'matt_vip','{"action":"upgrade","tier":"elite"}'::jsonb,'test','gift-test-plat');
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u4,500,480,20,'pending','pending',true,'TEST-GIFT-4') returning id into o4;
  update public.orders set payment_status='failed' where id=o4;
  r:=r||jsonb_build_object('26 payment failure: nothing reserved, stock intact',(select stock_quantity from public.loyalty_gift_inventory where id=gp)=1 and exists(select 1 from public.loyalty_gift_entitlements where user_id=u4 and gift_type='platinum_upgrade' and status='eligible'));
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u4,500,480,20,'pending','pending',true,'TEST-GIFT-4B') returning id into o4b;
  update public.orders set payment_status='paid' where id=o4b;
  r:=r||jsonb_build_object('27 platinum reserved',exists(select 1 from public.order_gift_snapshots where order_id=o4b and gift_type='platinum_upgrade' and status='reserved' and unit_cost=65));
  update public.orders set payment_status='refunded' where id=o4b;
  r:=r||jsonb_build_object('28 refund before delivery restores stock+entitlement',(select stock_quantity from public.loyalty_gift_inventory where id=gp)=1 and exists(select 1 from public.loyalty_gift_entitlements where user_id=u4 and gift_type='platinum_upgrade' and status='eligible') and exists(select 1 from public.order_gift_snapshots where order_id=o4b and status='released' and release_reason='payment_refunded'));

  -- 5 LIVE order (not test) uses live pool only
  perform set_config('request.jwt.claim.sub',u5::text,true); perform set_config('request.jwt.claims',json_build_object('sub',u5)::text,true);
  r:=r||jsonb_build_object('30 non-test member sees only LIVE stock in cart',(select array_agg(name_en) from public.rex_v2_my_cart_gift_details() where gift_type='welcome')=array['Welcome Pouch LIVE']);
  insert into public.orders(user_id,total_amount,subtotal_amount,shipping_amount,payment_status,shipping_status,is_test,order_number) values(u5,300,280,20,'pending','pending',false,'GIFT-LIVE-SIM') returning id into o5;
  update public.orders set payment_status='paid' where id=o5;
  r:=r||jsonb_build_object('29 live order reserves from live pool only',(select stock_quantity from public.loyalty_gift_inventory where id=glive)=4 and exists(select 1 from public.order_gift_snapshots where order_id=o5 and gift_id=glive and not is_test));

  -- 6 ADMIN guards + cost ledger
  begin perform public.rex_v2_admin_save_gift(null,'{"name":"x","gift_type":"welcome","stock_quantity":1,"unit_cost":1}'); ok:=false; exception when others then ok:=true; end;
  r:=r||jsonb_build_object('31 non-admin cannot create gifts',ok);
  begin perform public.rex_v2_admin_delete_gift(gw); ok:=false; exception when others then ok:=true; end;
  r:=r||jsonb_build_object('32 non-admin cannot delete gifts',ok);
  begin update public.loyalty_gift_inventory set is_active=true, archived_at=now() where id=gb; ok:=false; exception when check_violation then ok:=true; end;
  r:=r||jsonb_build_object('33 archived gift can never be active',ok);
  select sum(unit_cost) into x from public.order_gift_snapshots where user_id in (u1,u2,u3,u4) and status='delivered';
  r:=r||jsonb_build_object('34 delivered gift cost recorded (18.50+22+40=80.50)',x=80.50);

  select count(*) into n from public.loyalty_gift_entitlements where user_id not in (u1,u2,u3,u4,u5);
  r:=r||jsonb_build_object('35 real entitlements untouched',n=real_ent_before);
  raise exception 'TEST_RESULT:%', r::text;
end $t$;
