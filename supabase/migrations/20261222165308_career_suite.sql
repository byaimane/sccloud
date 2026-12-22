-- Preserve existing Lifetime accounts and custom prices.
alter table resumecraft.plans drop constraint plans_id_check,
 add check (id in ('free','pro','premium','lifetime'));
alter table resumecraft.payments drop constraint payments_plan_check,
 add check (plan in ('pro','premium','lifetime','credits')),
 add column cadence text check (cadence in ('month','year'));
alter table resumecraft.ai_models drop constraint ai_models_plans_check,
 add check(cardinality(plans) between 1 and 4 and plans <@ array['free','pro','premium','lifetime']::text[]);
update resumecraft.plans set price=999,"limit"=10 where id='pro' and price=499 and "limit"=0;
insert into resumecraft.plans values ('premium','Premium',1999,300,0,true);
alter table resumecraft.members add column bonus integer not null default 0,
 add column trial boolean not null default false,
 add column marketing boolean not null default false,
 add column invitation uuid unique default gen_random_uuid(),
 add column cadence text,
 add column referred uuid references resumecraft.members on delete set null;
create index rc_referred on resumecraft.members(referred);
create table resumecraft.trials(owner uuid primary key references auth.users on delete cascade, started timestamptz default now());
create table resumecraft.settings(id boolean primary key default true check(id),
 brand text not null default 'ResumeCraft' check(length(brand) between 1 and 22),
 color text not null default '#2e5be8' check(color ~ '^#[a-fA-F0-9]{6}$'),
 logo text not null default '' check(logo='' or (length(logo)<100000 and logo ~ '^data:image/(png|jpeg);base64,[a-zA-Z0-9+/=]+$')),
 trial_days integer not null default 0 check(trial_days between 0 and 30),
 trial_credits integer not null default 5 check(trial_credits between 0 and 100),
 reward integer not null default 10 check(reward between 0 and 1000),
 commission integer not null default 10 check(commission between 0 and 50),
 fallback boolean not null default true);
insert into resumecraft.settings default values;
create table resumecraft.codes(code text primary key check(code ~ '^[A-Z0-9_-]{3,24}$'),
 percent int not null check(percent between 1 and 90),expires date not null,enabled boolean not null);
create table resumecraft.rewards(payment text primary key references resumecraft.payments,
 affiliate uuid references resumecraft.members on delete set null,
 buyer uuid unique references resumecraft.members on delete set null,
 cents int not null, credits int not null, paid boolean not null default false);
create index rc_affiliate on resumecraft.rewards(affiliate);
create table resumecraft.tickets(id uuid primary key default gen_random_uuid(),
 owner uuid not null references resumecraft.members on delete cascade, subject text not null check(length(trim(subject)) between 1 and 120),
 body text not null check(length(trim(body)) between 1 and 3000), answer text not null default '' check(length(answer)<=3000),
 closed boolean not null default false,updated timestamptz default now());
create index rc_ticket_owner on resumecraft.tickets(owner);
create table resumecraft.content(id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('post','campaign')),
 title text not null check(length(trim(title)) between 1 and 120),
 body text not null check(length(trim(body)) between 1 and 25000),
 description text not null default '' check(length(description)<=180),
 published boolean not null default false, updated timestamptz default now(), sent int not null default 0);
create table resumecraft.deliveries(campaign uuid references resumecraft.content on delete cascade,
 owner uuid references resumecraft.members on delete cascade, primary key(campaign,owner));
create index rc_delivery_owner on resumecraft.deliveries(owner);
create table resumecraft.links(id uuid primary key default gen_random_uuid(), owner uuid not null references resumecraft.members on delete cascade,
 kind text not null check(kind in ('resume','portfolio')), payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<=1100000),
 created timestamptz default now());
create index rc_link_owner on resumecraft.links(owner);
create table resumecraft.rates(provider text primary key check(provider in ('openai','anthropic','gemini','groq','mistral','deepseek')),
 usd numeric(9,5) not null check(usd between 0 and 100));
alter table resumecraft.ai_usage add column estimate numeric(9,5), add column bonus_spent integer not null default 0;
do $$ declare t text; begin
 foreach t in array array['trials','settings','codes','rewards','tickets','content','deliveries','links','rates'] loop
  execute format('alter table resumecraft.%I enable row level security',t);
  execute format('revoke all on resumecraft.%I from public,anon,authenticated',t);
  execute format('create policy rpc_access_only on resumecraft.%I for all to anon,authenticated using (false) with check (false)',t);
 end loop;
end $$;

create function resumecraft.on_member_update() returns trigger language plpgsql set search_path='' as $$
begin
 if new.plan='free' and old.plan<>'free' then
  new.credits:=greatest(new.credits,old.bonus);
  new.trial:=false;new.cadence:=null;
 end if;
 new.bonus:=least(new.bonus,new.credits);
 return new;
end $$;
create trigger rc_members before update on resumecraft.members for each row execute function resumecraft.on_member_update();

create function resumecraft.on_order() returns trigger language plpgsql set search_path='' as $$
declare sponsor uuid; s resumecraft.settings;
begin
 if new.status<>'Paid' or new.owner is null then return new; end if;
 select referred into sponsor from resumecraft.members where id=new.owner;
 if sponsor is not null and not exists(select from resumecraft.payments where owner=new.owner and id<>new.id and status='Paid') then
  select * into s from resumecraft.settings;
  insert into resumecraft.rewards(payment,affiliate,buyer,cents,credits)
   values(new.id,sponsor,new.owner,round(new.amount*s.commission/100.0),s.reward) on conflict do nothing;
  if found then
   update resumecraft.members set credits=credits+s.reward,bonus=bonus+s.reward where id=sponsor;
  end if;
 end if;
 insert into resumecraft.events(actor,title) values('Billing','Payment confirmed · '||new.provider||' · '||new.plan);
 return new;
end $$;
create trigger rc_order after insert or update of status on resumecraft.payments for each row execute function resumecraft.on_order();

-- Public endpoints return only published fields and explicitly shared snapshots.
create function resumecraft.published(op text,ref uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select case op when 'brand' then (select jsonb_build_object('brand',brand,'logo',logo,'color',color) from resumecraft.settings)
 when 'posts' then (select coalesce(jsonb_agg(to_jsonb(c) order by updated desc),'[]') from (select id,title,description,updated from resumecraft.content where kind='post' and published)c)
 when 'post' then (select jsonb_build_object('title',title,'body',body,'description',description,'updated',updated) from resumecraft.content where kind='post' and published and id=ref)
 when 'share' then (select jsonb_build_object('kind',l.kind,'payload',l.payload) from resumecraft.links l join resumecraft.members m on l.owner=m.id
 where l.id=ref and not m.suspended and (l.kind='resume' or (m.plan in ('premium','lifetime') and (m.subscription is null or m.renewal>extract(epoch from now()))))) end;
$$;
create function public.resumecraft_published(op text,ref uuid default null) returns jsonb language sql stable security invoker set search_path='' as $$ select resumecraft.published(op,ref) $$;
revoke all on function public.resumecraft_published(text,uuid),resumecraft.published(text,uuid) from public;
grant execute on function public.resumecraft_published(text,uuid),resumecraft.published(text,uuid) to anon,authenticated;

create function resumecraft.studio(op text,a jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 profile jsonb:=resumecraft.request('profile','{}'); uid uuid:=auth.uid(); own boolean:=(profile->>'admin')::boolean;
 s resumecraft.settings; m resumecraft.members; sponsor uuid; k text:=a->>'kind'; doc uuid;
begin
 select * into s from resumecraft.settings;
 select * into strict m from resumecraft.members where id=uid;
 if op='discount' then
  return (select to_jsonb(percent) from resumecraft.codes where enabled and expires>=current_date and code=upper(trim(a->>'code')));
 end if;
 if op in ('member','share','revoke','ticket','newsletter','claim','trial') then
  case op
  when 'share' then
   if (select count(*) from resumecraft.links where owner=uid)>=20 then raise exception 'Revoke an existing link first'; end if;
   if k='portfolio' and m.plan not in ('premium','lifetime') then raise exception 'Premium required'; end if;
   if a->>'consent' is distinct from 'true' then raise exception 'Consent required'; end if;
   insert into resumecraft.links(owner,kind,payload) values(uid,k,a->'payload');
  when 'revoke' then delete from resumecraft.links where owner=uid and id=(a->>'id')::uuid;
  when 'ticket' then
   if (select count(*) from resumecraft.tickets where owner=uid and updated>now()-interval '1 day')>=10 then raise exception 'Ticket limit reached'; end if;
   insert into resumecraft.tickets(owner,subject,body) values(uid,a->>'subject',a->>'body');
  when 'newsletter' then update resumecraft.members set marketing=(a->>'enabled')::boolean where id=uid;
  when 'claim' then
   select id into sponsor from resumecraft.members where invitation=(a->>'code')::uuid and id<>uid and not suspended and joined<m.joined;
   if sponsor is null or m.referred is not null or exists(select from resumecraft.payments where owner=uid and status='Paid') then raise exception 'Referral unavailable'; end if;
   update resumecraft.members set referred=sponsor where id=uid;
  when 'trial' then
   if m.plan<>'free' or s.trial_days<=0 or exists(select from resumecraft.payments where owner=uid and status='Paid') then raise exception 'Trial unavailable'; end if;
   insert into resumecraft.trials(owner) values(uid);
   update resumecraft.members set plan='premium',trial=true,renewal=extract(epoch from now()+s.trial_days*interval '1 day')::bigint,
    subscription='trial-'||uid,credits=credits+s.trial_credits where id=uid;
  else null; end case;
  if op<>'member' then insert into resumecraft.events(actor,title) values(profile->>'email','Member · '||op); end if;
  select * into m from resumecraft.members where id=uid;
  return jsonb_build_object('plan',m.plan,'marketing',m.marketing,'invitation',m.invitation,'referred',m.referred is not null,
   'trial',m.trial,'until',m.renewal,'trialDays',case when m.plan='free' and not exists(select from resumecraft.trials where owner=uid) and not exists(select from resumecraft.payments where owner=uid and status='Paid') then s.trial_days else 0 end,
   'trialCredits',s.trial_credits,'reward',s.reward,'commission',s.commission,
   'earnings',coalesce((select sum(cents) from resumecraft.rewards where affiliate=uid and not paid),0),
   'paid',coalesce((select sum(cents) from resumecraft.rewards where affiliate=uid and paid),0),
   'links',coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'created',created,'title',left(payload->>'title',100)) order by created desc) from resumecraft.links where owner=uid),'[]'),
   'tickets',coalesce((select jsonb_agg(to_jsonb(t) order by updated desc) from resumecraft.tickets t where owner=uid),'[]'));
 end if;
 if not own then raise exception 'Admin access required' using errcode='42501'; end if;
 case op
 when 'settings' then
  update resumecraft.settings set brand=trim(a->>'brand'),color=a->>'color',logo=a->>'logo',
   trial_days=(a->>'trial_days')::int,trial_credits=(a->>'trial_credits')::int,reward=(a->>'reward')::int,
   commission=(a->>'commission')::int,fallback=(a->>'fallback')::boolean;
 when 'coupon' then insert into resumecraft.codes values(upper(trim(a->>'code')),(a->>'percent')::int,(a->>'expires')::date,(a->>'enabled')::boolean)
  on conflict(code) do update set percent=excluded.percent,expires=excluded.expires,enabled=excluded.enabled;
 when 'reply' then update resumecraft.tickets set answer=a->>'answer',closed=(a->>'closed')::boolean,updated=now() where id=(a->>'id')::uuid;
 when 'payout' then update resumecraft.rewards set paid=true where payment=a->>'payment';
 when 'rate' then insert into resumecraft.rates values(a->>'provider',(a->>'usd')::numeric) on conflict(provider) do update set usd=excluded.usd;
 when 'content' then
  doc:=coalesce((a->>'id')::uuid,gen_random_uuid());
  insert into resumecraft.content(id,kind,title,body,description,published)
  values(doc,k,a->>'title',a->>'body',a->>'description',k='post' and (a->>'published')::boolean)
  on conflict(id) do update set title=excluded.title,body=excluded.body,description=excluded.description,published=excluded.published,updated=now()
   where resumecraft.content.kind=excluded.kind and resumecraft.content.sent=0;
  if not found then raise exception 'Duplicate a sent campaign to edit it'; end if;
 when 'discard' then delete from resumecraft.content where id=(a->>'id')::uuid and sent=0;
 when 'admin' then null;
 else raise exception 'Unknown operation'; end case;
 if op<>'admin' then insert into resumecraft.events(actor,title) values(profile->>'email','Admin · '||op||coalesce(' · '||k,'')); end if;
 return jsonb_build_object('settings',(select to_jsonb(x) from resumecraft.settings x),
  'codes',coalesce((select jsonb_agg(to_jsonb(c) order by expires desc) from resumecraft.codes c),'[]'),
  'rewards',coalesce((select jsonb_agg(to_jsonb(r)) from resumecraft.rewards r),'[]'),
  'tickets',coalesce((select jsonb_agg(to_jsonb(t) order by updated desc) from resumecraft.tickets t),'[]'),
  'content',coalesce((select jsonb_agg(to_jsonb(c) order by updated desc) from resumecraft.content c),'[]'),
  'audience',(select count(*) from resumecraft.members where marketing and not suspended),
  'rates',coalesce((select jsonb_object_agg(provider,usd) from resumecraft.rates),'{}'),
  'usage',coalesce((select jsonb_agg(to_jsonb(x)) from (select provider,model,count(*) filter(where state='completed') as requests,
    count(*) filter(where state='refunded') as refunds,coalesce(sum(cost) filter(where state='completed'),0) as credits,
    count(*) filter(where state='completed' and estimate is null) as unpriced,
    coalesce(sum(estimate) filter(where state='completed'),0) as spend
    from resumecraft.ai_usage group by provider,model)x),'[]'),
  'subscriptions',coalesce((select jsonb_agg(jsonb_build_object('plan',plan,'cadence',cadence,'trial',trial)) from resumecraft.members where subscription is not null and renewal>extract(epoch from now())),'[]'));
end $$;
create function public.resumecraft_studio(op text,a jsonb default '{}') returns jsonb language sql security invoker set search_path='' as $$select resumecraft.studio(op,a)$$;
revoke all on function public.resumecraft_studio(text,jsonb),resumecraft.studio(text,jsonb) from public,anon,authenticated;
grant execute on function public.resumecraft_studio(text,jsonb),resumecraft.studio(text,jsonb) to authenticated;


-- Replace existing routines in place to preserve their grants.
create or replace function public.resumecraft_catalog() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('plans',jsonb_agg(to_jsonb(p) order by array_position(array['free','pro','premium','lifetime'],id)), 'methods','[]'::jsonb) from resumecraft.plans p where enabled;
$$;
create or replace function resumecraft.request(op text, arg jsonb) returns jsonb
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
 if found then insert into resumecraft.events(actor,title) values(mail,'Verified account created'); end if;
 select * into strict rec from resumecraft.members where id=uid for update;
 if rec.suspended then raise exception 'Cloud access suspended' using errcode='42501'; end if;
 if op='status' and not exists(select from resumecraft.events where actor=mail and title='Verified account access' and at>now()-interval '1 hour') then insert into resumecraft.events(actor,title) values(mail,'Verified account access');end if;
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
   'users',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'email',u.email,'plan',m.plan,'credits',m.credits,'used',m.used,'suspended',m.suspended,'joined',m.joined,'trial',m.trial,'managed',m.subscription is not null) order by m.joined desc) from resumecraft.members m join auth.users u on u.id=m.id),'[]'),
   'plans',(select jsonb_agg(to_jsonb(p) order by array_position(array['free','pro','premium','lifetime'],id)) from resumecraft.plans p),
   'methods',coalesce((select jsonb_agg(to_jsonb(g) order by id) from resumecraft.methods g),'[]'),
   'payments',coalesce((select jsonb_agg(to_jsonb(t) order by at desc) from resumecraft.payments t),'[]'),
   'events',coalesce((select jsonb_agg(to_jsonb(e) order by id desc) from (select * from resumecraft.events order by id desc limit 200)e),'[]')
  ) into out_data;
  return out_data;
 end if;
 if op in ('save','remove','delete','bank') then insert into resumecraft.events(actor,title) values(mail,'Account · '||op);end if;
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
  if (rec.subscription is not null and not rec.trial) or owner_access then raise exception 'Managed account'; end if;
  delete from resumecraft.members where id=uid;
  return '{"deleted":true}';
 when 'bank' then
  if rec.plan<>'free' or not exists(select 1 from resumecraft.methods where id='bank' and enabled) then raise exception 'Bank unavailable'; end if;
  insert into resumecraft.payments(id,owner,provider,amount,plan,status)
  select 'RC-'||gen_random_uuid()::text,uid,'bank',price,id,'Pending' from resumecraft.plans where id='lifetime' and enabled on conflict do nothing;
 when 'status','profile' then null;
 else raise exception 'Invalid action';
 end case;
 select jsonb_build_object('admin',owner_access,'email',mail,'plan',rec.plan,'credits',rec.credits,'managed',rec.subscription is not null and not rec.trial,'trial',rec.trial,
 'methods',coalesce((select jsonb_agg(to_jsonb(g)) from resumecraft.methods g where enabled),'[]'),
 'plans',(select jsonb_agg(to_jsonb(p)) from resumecraft.plans p where enabled),
 'pending',(select id from resumecraft.payments where owner=uid and provider='bank' and status='Pending'),
 'docs',case when op='profile' then '[]'::jsonb else coalesce((select jsonb_agg(payload order by updated_at desc) from resumecraft.drafts where owner=uid),'[]') end)
 into out_data;
 return out_data;
end;$$;
create or replace function public.resumecraft_service(op text,arg jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=(arg->>'uid')::uuid; rec resumecraft.members; ref text:=arg->>'ref';
 item text:=arg->>'plan'; gateway text:=arg->>'provider'; expires bigint:=coalesce((arg->>'expires')::bigint,0);
 quantity integer; total integer:=(arg->>'amount')::integer;
begin
 if op='cancel' then
  update resumecraft.members set plan='free',credits=bonus,subscription=null,renewal=0 where subscription=arg->>'sub';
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
  insert into resumecraft.payments(id,owner,provider,amount,plan,status,cadence)
  values(ref,uid,gateway,total,item,'Paid',arg->>'cadence') on conflict do nothing;
  if not found then return 'false'; end if;
  if item in ('pro','premium') then
   if rec.plan<>'lifetime' and (rec.trial or expires>rec.renewal) and expires>extract(epoch from now()) then
    update resumecraft.members set plan=item,trial=false,cadence=arg->>'cadence',credits=bonus+quantity*case when arg->>'cadence'='year' then 12 else 1 end,subscription=arg->>'sub',renewal=expires where id=uid;
   end if;
  elsif item='credits' then
   update resumecraft.members set credits=credits+quantity,bonus=bonus+quantity where id=uid;
  elsif item='lifetime' and rec.plan='free' then
   update resumecraft.members set plan='lifetime',credits=credits+quantity where id=uid;
  end if;
  return 'true';
 else raise exception 'Unknown service action';
 end case;
end;$$;
create or replace function resumecraft.ai_options(op text, cfg jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 account jsonb; record_id uuid; old_row resumecraft.ai_models; secret_ref uuid;
 key_input text; options jsonb;
begin
 account:=resumecraft.request('profile','{}');
 if op<>'options' and (account->>'admin')::boolean is not true then
  raise exception 'Admin access required' using errcode='42501';
 end if;
 if op in ('save','remove') then
  record_id:=(cfg->>'id')::uuid;
  if record_id is not null then
   select * into strict old_row from resumecraft.ai_models where id=record_id for update;
   if old_row.version is distinct from (cfg->>'version')::uuid then raise exception 'Refresh the provider list'; end if;
   secret_ref:=old_row.secret_id;
  end if;
  if op='remove' then
   if record_id is null then raise exception 'Missing provider'; end if;
   delete from resumecraft.ai_models where id=record_id;
   delete from vault.secrets where id=secret_ref;
  else
   key_input:=nullif(trim(cfg->>'key'),'');
   if key_input is not null and (length(key_input) not between 8 and 2048 or key_input !~ '^[!-~]+$') then
    raise exception 'Invalid API key format';
   end if;
   if record_id is null then
    if key_input is null then raise exception 'API key required'; end if;
    record_id:=gen_random_uuid();
    secret_ref:=vault.create_secret(key_input,'resumecraft-'||record_id::text);
    insert into resumecraft.ai_models(id,provider,model,plans,cost,enabled,secret_id)
     values(record_id,cfg->>'provider',cfg->>'model',array(select jsonb_array_elements_text(cfg->'plans')),
      (cfg->>'cost')::int,(cfg->>'enabled')::boolean,secret_ref);
   else
    -- Never reuse a key at a different provider.
    if old_row.provider is distinct from cfg->>'provider' then raise exception 'Provider cannot change'; end if;
    if key_input is not null then perform vault.update_secret(secret_ref,key_input); end if;
    update resumecraft.ai_models set model=cfg->>'model',plans=array(select jsonb_array_elements_text(cfg->'plans')),
     cost=(cfg->>'cost')::int,enabled=(cfg->>'enabled')::boolean,version=gen_random_uuid(),updated_at=now()
     where id=record_id;
   end if;
  end if;
  insert into resumecraft.events(actor,title) values(account->>'email',
   case when op='remove' then 'Removed AI model · '||old_row.provider
   when old_row.id is null then 'Connected AI model · '||(cfg->>'provider')
   else 'Updated AI model · '||old_row.provider end);
 elsif op not in ('options','admin') or op is null then raise exception 'Invalid request';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'version',m.version,'provider',m.provider,
  'model',m.model,'cost',m.cost)||case when op='options' then '{}'::jsonb else
   jsonb_build_object('plans',m.plans,'enabled',m.enabled,'updatedAt',m.updated_at) end
   order by m.provider,m.model),'[]'::jsonb) into options
 from resumecraft.ai_models m where op<>'options' or (m.enabled and account->>'plan'=any(m.plans));
 if op='options' then
  return jsonb_build_object('models',options,'fallback',(select fallback from resumecraft.settings),'plan',account->>'plan','credits',account->'credits');
 end if;
 return jsonb_build_object('models',options);
end;$$;
create or replace function public.resumecraft_ai_job(op text,uid uuid,ref uuid,revision uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 m resumecraft.members; cfg resumecraft.ai_models; ticket uuid; secret_value text; amount int; paid_back int;
begin
 select * into m from resumecraft.members where id=uid for update;
 if not found then return '{"error":"forbidden"}'; end if;
 -- If the worker was interrupted, restore stale reservations exactly once.
 with expired as (
  update resumecraft.ai_usage set state='refunded'
   where owner=uid and state='reserved' and created_at<now()-interval '3 minutes' returning cost,bonus_spent
 ) select coalesce(sum(cost),0),coalesce(sum(bonus_spent),0) into amount,paid_back from expired;
 if amount>0 then
  update resumecraft.members set credits=credits+amount,bonus=bonus+paid_back where id=uid returning * into m;
 end if;
 if op in ('complete','refund') then
  update resumecraft.ai_usage set state=case when op='complete' then 'completed' else 'refunded' end
    where id=ref and owner=uid and state='reserved' returning cost,bonus_spent into amount,paid_back;
  if found then
   update resumecraft.members set credits=credits+case when op='refund' then amount else 0 end,
    bonus=bonus+case when op='refund' then paid_back else 0 end,used=used+case when op='complete' then amount else 0 end where id=uid returning * into m;
  end if;
  return jsonb_build_object('credits',m.credits,'state',(select state from resumecraft.ai_usage where id=ref and owner=uid));
 end if;
 if op is distinct from 'reserve' or m.suspended or (m.subscription is not null and m.renewal<=extract(epoch from now())) or
  not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null and deleted_at is null and (banned_until is null or banned_until<now()))
 then return '{"error":"forbidden"}'; end if;
 select * into cfg from resumecraft.ai_models where id=ref and version=revision and enabled and m.plan=any(plans) for share;
 if not found then return '{"error":"unavailable"}'; end if;
 if m.credits<cfg.cost then return '{"error":"credits"}'; end if;
 if (select count(*) from resumecraft.ai_usage where owner=uid and created_at>now()-interval '1 minute')>=6 then return '{"error":"rate"}'; end if;
 select decrypted_secret into strict secret_value from vault.decrypted_secrets where id=cfg.secret_id;
 update resumecraft.members set credits=credits-cfg.cost where id=uid;
 insert into resumecraft.ai_usage(owner,provider,model,cost,estimate,bonus_spent) values(uid,cfg.provider,cfg.model,cfg.cost,(select usd from resumecraft.rates where provider=cfg.provider),greatest(m.bonus-(m.credits-cfg.cost),0)) returning id into ticket;
 return jsonb_build_object('ticket',ticket,'key',secret_value,'provider',cfg.provider,'model',cfg.model,'plan',m.plan,'fallback',(select fallback from resumecraft.settings));
end;$$;

-- Opt-in audience is read only by the campaign sender on the server.
alter table resumecraft.members add column unsubscribe uuid unique default gen_random_uuid();
create function public.resumecraft_mail(batch uuid,recipient uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if recipient is not null then
  insert into resumecraft.deliveries values(batch,recipient) on conflict do nothing;
  if found then update resumecraft.content set sent=sent+1 where id=batch and kind='campaign'; end if;
  return 'true';
 end if;
 return (select jsonb_build_object('title',title,'body',body,'audience',
  coalesce((select jsonb_agg(to_jsonb(q)) from
   (select m.id,u.email,m.unsubscribe from resumecraft.members m join auth.users u on u.id=m.id
    where m.marketing and not m.suspended and u.email_confirmed_at is not null and u.deleted_at is null
    and not exists(select from resumecraft.deliveries d where d.campaign=batch and d.owner=m.id)
    order by m.id limit 25)q),'[]')) from resumecraft.content where id=batch and kind='campaign');
end $$;
revoke all on function public.resumecraft_mail(uuid,uuid) from public,anon,authenticated;
grant execute on function public.resumecraft_mail(uuid,uuid) to service_role;
create function resumecraft.optout(token uuid) returns void language sql security definer set search_path='' as $$
 update resumecraft.members set marketing=false,unsubscribe=gen_random_uuid() where unsubscribe=token;
$$;
create function public.resumecraft_optout(token uuid) returns void language sql security invoker set search_path='' as $$select resumecraft.optout(token)$$;
revoke all on function public.resumecraft_optout(uuid),resumecraft.optout(uuid) from public;
grant execute on function public.resumecraft_optout(uuid),resumecraft.optout(uuid) to anon,authenticated;
