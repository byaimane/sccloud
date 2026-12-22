-- The shared Supabase project keeps its own login and user tables.
create schema resumecraft;
revoke all on schema resumecraft from public, anon, authenticated;
grant usage on schema resumecraft to anon, authenticated, service_role;

create table resumecraft.plans (
 id text primary key check(id in ('free','pro','lifetime')),
 name text not null check(length(trim(name)) between 1 and 60),
 price integer not null check(price between 0 and 1000000),
 credits integer not null check(credits between 0 and 1000000),
 "limit" integer not null check("limit" between 0 and 10000),
 enabled boolean not null,
 check(case when id='free' then price=0 and enabled else price>=100 end)
);
insert into resumecraft.plans values
 ('free','Free',0,3,1,true),('pro','Pro',499,100,0,true),('lifetime','Lifetime',2999,100,0,true);
create table resumecraft.methods (
 id text primary key check(id in ('stripe','paypal','bank')),
 label text not null check(length(trim(label)) between 1 and 60),
 enabled boolean not null,
 instructions text not null default '' check(length(instructions)<=480),
 check(id<>'bank' or not enabled or length(trim(instructions))>0)
);
insert into resumecraft.methods(id,label,enabled) values ('stripe','Stripe',false);
create table resumecraft.members (
 id uuid primary key references auth.users(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 60),
 plan text not null default 'free' references resumecraft.plans,
 credits integer not null check(credits>=0),
 used integer not null default 0 check(used>=0),
 suspended boolean not null default false,
 customer text unique, subscription text, renewal bigint not null default 0,
 joined timestamptz not null default now()
);
create table resumecraft.owners (
 email text primary key, account uuid unique references auth.users(id) on delete set null
);
-- Bootstrap the verified owner email separately in the SQL editor. See README.md.
create table resumecraft.drafts (
 owner uuid references resumecraft.members on delete cascade,
 id text check(length(id) between 1 and 180),
 payload jsonb not null check(octet_length(payload::text)<=1100000),
 updated_at timestamptz not null default now(),
 primary key(owner,id)
);
create table resumecraft.payments (
 id text primary key,
 owner uuid references resumecraft.members on delete set null,
 provider text not null check(provider in ('stripe','paypal','bank')),
 amount integer not null check(amount>0),
 plan text not null check(plan in ('pro','lifetime','credits')),
 status text not null check(status in ('Pending','Paid','Declined')),
 at timestamptz not null default now()
);
create index rc_payment_owner on resumecraft.payments(owner);
create unique index rc_unique_pending on resumecraft.payments(owner) where status='Pending' and provider='bank';
create index rc_member_plan on resumecraft.members(plan);
create table resumecraft.events(
 id bigint generated always as identity primary key, actor text not null, title text not null, at timestamptz not null default now()
);
alter table resumecraft.members enable row level security;
alter table resumecraft.drafts enable row level security;
alter table resumecraft.methods enable row level security;
alter table resumecraft.payments enable row level security;
alter table resumecraft.owners enable row level security;
alter table resumecraft.plans enable row level security;
alter table resumecraft.events enable row level security;
revoke all on all tables in schema resumecraft from public, anon, authenticated;
grant select on resumecraft.plans to anon, authenticated;
create policy visible_plans on resumecraft.plans for select to anon,authenticated using(enabled);

create function public.resumecraft_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('plans',jsonb_agg(to_jsonb(p) order by array_position(array['free','pro','lifetime'],id)), 'methods','[]'::jsonb) from resumecraft.plans p where enabled;
$$;
revoke all on function public.resumecraft_catalog() from public;
grant execute on function public.resumecraft_catalog() to anon, authenticated;

create function resumecraft.request(op text, arg jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid(); mail text; owner_access boolean; rec resumecraft.members;
 item jsonb:=arg->'item'; target text:=item->>'id'; action_label text;
 out_data jsonb; quota integer; transfer_owner uuid;
begin
 select lower(email) into mail from auth.users where id=uid and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<now());
 if mail is null then raise exception 'A verified email is required' using errcode='42501'; end if;
 update resumecraft.owners set account=uid where email=mail and account is null;
 owner_access:=exists(select 1 from resumecraft.owners where account=uid and email=mail);
 if op in ('admin','change') and not owner_access then raise exception 'Admin access required' using errcode='42501'; end if;
 insert into resumecraft.members(id,name,credits)
 select uid,left(split_part(mail,'@',1),60),credits from resumecraft.plans where id='free'
 on conflict do nothing;
 select * into strict rec from resumecraft.members where id=uid for update;
 if rec.suspended then raise exception 'Cloud access suspended' using errcode='42501'; end if;
 if rec.subscription is not null and rec.renewal<=extract(epoch from now()) then
  update resumecraft.members set plan='free',credits=0,subscription=null where id=uid returning * into rec;
 end if;
 if op='change' then
  case arg->>'kind'
  when 'plan' then
   update resumecraft.plans set name=trim(item->>'name'),price=(item->>'price')::int,credits=(item->>'credits')::int,
   "limit"=(item->>'limit')::int,enabled=(item->>'enabled')::boolean where id=target;
   if not found then raise exception 'Unknown plan'; end if;
   action_label:='Updated plan · '||target;
  when 'method' then
   insert into resumecraft.methods values(target,trim(item->>'label'),(item->>'enabled')::boolean,case when target='bank' then trim(item->>'instructions') else '' end)
   on conflict(id) do update set label=excluded.label,enabled=excluded.enabled,instructions=excluded.instructions;
   action_label:='Updated '||target||case when (item->>'enabled')::boolean then ' · enabled' else ' · disabled' end;
  when 'user' then
   if target::uuid=uid and (item->>'suspended')::boolean then raise exception 'Cannot suspend yourself'; end if;
   update resumecraft.members set name=trim(item->>'name'),credits=(item->>'credits')::int,plan=item->>'plan',
    suspended=(item->>'suspended')::boolean
   where id=target::uuid and (subscription is null or plan=item->>'plan') and (item->>'credits')::int<=1000000;
   if not found then raise exception 'Member not found or managed subscription'; end if;
   action_label:='Updated user · '||trim(item->>'name');
  when 'transfer' then
   update resumecraft.payments set status=case when (item->>'approved')::boolean then 'Paid' else 'Declined' end,at=now()
   where id=target and status='Pending' and provider='bank' returning owner into transfer_owner;
   if not found then raise exception 'No pending transfer'; end if;
   if (item->>'approved')::boolean then
    update resumecraft.members set plan='lifetime', credits=credits+(select credits from resumecraft.plans where id='lifetime')
    where id=transfer_owner and plan='free' and not suspended;
    if not found then raise exception 'Account not eligible for upgrade'; end if;
   end if;
   action_label:=case when (item->>'approved')::boolean then 'Approved' else 'Declined' end||' transfer · '||target;
  else raise exception 'Unknown admin action';
  end case;
  insert into resumecraft.events(actor,title) values(mail,action_label);
 end if;
 if op in ('admin','change') then
  select jsonb_build_object('email',mail,
   'users',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'email',u.email,'plan',m.plan,'credits',m.credits,'used',m.used,'suspended',m.suspended,'joined',m.joined,'managed',m.subscription is not null) order by m.joined desc) from resumecraft.members m join auth.users u on u.id=m.id),'[]'),
   'plans',(select jsonb_agg(to_jsonb(p) order by array_position(array['free','pro','lifetime'],id)) from resumecraft.plans p),
   'methods',coalesce((select jsonb_agg(to_jsonb(g) order by id) from resumecraft.methods g),'[]'),
   'payments',coalesce((select jsonb_agg(to_jsonb(t) order by at desc) from resumecraft.payments t),'[]'),
   'events',coalesce((select jsonb_agg(to_jsonb(e) order by id desc) from (select * from resumecraft.events order by id desc limit 200)e),'[]')
  ) into out_data;
  return out_data;
 end if;
 case op
 when 'save' then
  if jsonb_typeof(arg->'cv') is distinct from 'object' or (arg->'cv'->>'id') is null or (arg->'cv'->>'template') is null then raise exception 'Invalid resume'; end if;
  if rec.plan='free' and arg->'cv'->>'template' not in ('Modern','Minimalist','ATS') then raise exception 'Free template required'; end if;
  select "limit" into quota from resumecraft.plans where id=rec.plan;
  if quota>0 and not exists(select 1 from resumecraft.drafts where owner=uid and id=arg->'cv'->>'id') and
   (select count(*) from resumecraft.drafts where owner=uid)>=quota then raise exception 'Draft limit reached'; end if;
  insert into resumecraft.drafts(owner,id,payload) values(uid,arg->'cv'->>'id',arg->'cv')
  on conflict(owner,id) do update set payload=excluded.payload,updated_at=now();
 when 'remove' then delete from resumecraft.drafts where owner=uid and id=arg->>'id';
 when 'delete' then
  if rec.subscription is not null or owner_access then raise exception 'Managed account'; end if;
  delete from resumecraft.members where id=uid;
  return '{"deleted":true}';
 when 'bank' then
  if rec.plan<>'free' or not exists(select 1 from resumecraft.methods where id='bank' and enabled) then raise exception 'Bank unavailable'; end if;
  insert into resumecraft.payments(id,owner,provider,amount,plan,status)
  select 'RC-'||gen_random_uuid()::text,uid,'bank',price,id,'Pending' from resumecraft.plans where id='lifetime' and enabled on conflict do nothing;
 when 'status','profile' then null;
 else raise exception 'Invalid action';
 end case;
 select jsonb_build_object('admin',owner_access,'email',mail,'plan',rec.plan,'credits',rec.credits,'managed',rec.subscription is not null,
 'methods',coalesce((select jsonb_agg(to_jsonb(g)) from resumecraft.methods g where enabled),'[]'),
 'plans',(select jsonb_agg(to_jsonb(p)) from resumecraft.plans p where enabled),
 'pending',(select id from resumecraft.payments where owner=uid and provider='bank' and status='Pending'),
 'docs',case when op='profile' then '[]'::jsonb else coalesce((select jsonb_agg(payload order by updated_at desc) from resumecraft.drafts where owner=uid),'[]') end)
 into out_data;
 return out_data;
end;$$;

create function public.resumecraft_request(op text,arg jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$
 select resumecraft.request(op,arg)
$$;
revoke all on function public.resumecraft_request(text,jsonb),resumecraft.request(text,jsonb) from public,anon,authenticated;
grant execute on function public.resumecraft_request(text,jsonb),resumecraft.request(text,jsonb) to authenticated;

-- Only the server can perform credit deductions/refunds and reconcile provider payments.
create function public.resumecraft_service(op text,arg jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=(arg->>'uid')::uuid; rec resumecraft.members; ref text:=arg->>'ref';
 item text:=arg->>'plan'; gateway text:=arg->>'provider'; expires bigint:=coalesce((arg->>'expires')::bigint,0);
 quantity integer; total integer:=(arg->>'amount')::integer;
begin
 if op='cancel' then
  update resumecraft.members set plan='free',credits=0,subscription=null where subscription=arg->>'sub';
  return 'true';
 end if;
 if uid is null and arg->>'customer' is not null then
  select id into uid from resumecraft.members where customer=arg->>'customer';
 end if;
 select * into strict rec from resumecraft.members where id=uid for update;
 case op
 when 'spend' then
  update resumecraft.members set credits=credits-1, used=used+1 where id=uid and credits>0 and not suspended;
  return to_jsonb(found);
 when 'refund' then
  update resumecraft.members set credits=credits+1, used=used-1 where id=uid and used>0;
  return to_jsonb(found);
 when 'customer' then
  update resumecraft.members set customer=coalesce(customer,arg->>'customer') where id=uid returning * into rec;
  return jsonb_build_object('customer',rec.customer);
 when 'settle' then
  if gateway not in ('paypal','stripe') or (gateway='paypal' and item<>'lifetime') then raise exception 'Unexpected method'; end if;
  if item='credits' then quantity:=100;
  else select credits into strict quantity from resumecraft.plans where id=item;
  end if;
  insert into resumecraft.payments(id,owner,provider,amount,plan,status)
  values(ref,uid,gateway,total,item,'Paid') on conflict do nothing;
  if not found then return 'false'; end if;
  if item='pro' then
   if rec.plan<>'lifetime' and expires>rec.renewal and expires>extract(epoch from now()) then
    update resumecraft.members set plan='pro',credits=quantity,subscription=arg->>'sub',renewal=expires where id=uid;
   end if;
  elsif item='credits' then
   update resumecraft.members set credits=credits+quantity where id=uid;
  elsif item='lifetime' and rec.plan='free' then
   update resumecraft.members set plan='lifetime',credits=credits+quantity where id=uid;
  end if;
  return 'true';
 else raise exception 'Unknown service action';
 end case;
end;$$;
revoke all on function public.resumecraft_service(text,jsonb) from public, anon, authenticated;
grant execute on function public.resumecraft_service(text,jsonb) to service_role;
