-- API keys stay in Vault. Only the trusted Edge Function can retrieve a key,
-- after an atomic entitlement check and credit reservation.
create table resumecraft.ai_models (
 id uuid primary key default gen_random_uuid(),
 provider text not null check(provider in ('openai','anthropic','gemini','groq','mistral','deepseek')),
 model text not null check(model ~ '^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$'),
 plans text[] not null check(cardinality(plans) between 1 and 3 and plans <@ array['free','pro','lifetime']::text[]),
 cost integer not null check(cost between 1 and 1000),
 enabled boolean not null,
 secret_id uuid not null unique,
 version uuid not null default gen_random_uuid(),
 updated_at timestamptz not null default now(),
 unique(provider,model)
);
create table resumecraft.ai_usage (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references resumecraft.members on delete cascade,
 provider text not null, model text not null,
 cost integer not null check(cost>0),
 state text not null check(state in ('reserved','completed','refunded')) default 'reserved',
 created_at timestamptz not null default now()
);
create index rc_ai_usage_member on resumecraft.ai_usage(owner,created_at);
alter table resumecraft.ai_models enable row level security;
alter table resumecraft.ai_usage enable row level security;
revoke all on resumecraft.ai_models,resumecraft.ai_usage from public,anon,authenticated;

create function resumecraft.ai_options(op text, cfg jsonb) returns jsonb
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
  return jsonb_build_object('models',options,'plan',account->>'plan','credits',account->'credits');
 end if;
 return jsonb_build_object('models',options);
end;$$;

create function public.resumecraft_ai_options(op text,cfg jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select resumecraft.ai_options(op,cfg) $$;
revoke all on function resumecraft.ai_options(text,jsonb),public.resumecraft_ai_options(text,jsonb) from public,anon,authenticated;
grant execute on function resumecraft.ai_options(text,jsonb),public.resumecraft_ai_options(text,jsonb) to authenticated;

create function public.resumecraft_ai_job(op text,uid uuid,ref uuid,revision uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 m resumecraft.members; cfg resumecraft.ai_models; ticket uuid; secret_value text; amount int;
begin
 select * into m from resumecraft.members where id=uid for update;
 if not found then return '{"error":"forbidden"}'; end if;
 -- If the worker was interrupted, restore stale reservations exactly once.
 with expired as (
  update resumecraft.ai_usage set state='refunded'
   where owner=uid and state='reserved' and created_at<now()-interval '3 minutes' returning cost
 ) select coalesce(sum(cost),0) into amount from expired;
 if amount>0 then
  update resumecraft.members set credits=credits+amount where id=uid returning * into m;
 end if;
 if op in ('complete','refund') then
  update resumecraft.ai_usage set state=case when op='complete' then 'completed' else 'refunded' end
    where id=ref and owner=uid and state='reserved' returning cost into amount;
  if found then
   update resumecraft.members set credits=credits+case when op='refund' then amount else 0 end,
    used=used+case when op='complete' then amount else 0 end where id=uid returning * into m;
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
 insert into resumecraft.ai_usage(owner,provider,model,cost) values(uid,cfg.provider,cfg.model,cfg.cost) returning id into ticket;
 return jsonb_build_object('ticket',ticket,'key',secret_value,'provider',cfg.provider,'model',cfg.model);
end;$$;
revoke all on function public.resumecraft_ai_job(text,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.resumecraft_ai_job(text,uuid,uuid,uuid) to service_role;
