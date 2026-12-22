create table public.members (
 id uuid primary key references auth.users on delete cascade,
 plan text not null default 'free' check(plan in ('free','pro','lifetime')),
 credits int not null default 3 check(credits>=0),
 used int not null default 0,
 customer text unique,
 subscription text,
 renewal bigint default 0,
 created_at timestamptz not null default now()
);
create table public.drafts (
 owner uuid references public.members on delete cascade,
 id text check(length(id)<=180),
 payload jsonb not null check(octet_length(payload::text)<=1100000),
 updated_at timestamptz not null default now(),
 primary key(owner,id)
);
create table public.receipts (
 event text primary key,
 owner uuid references public.members on delete cascade,
 amount int not null,
 paid_at timestamptz not null default now()
);
alter table public.members enable row level security;
alter table public.drafts enable row level security;
alter table public.receipts enable row level security;
revoke all on public.members,public.drafts,public.receipts from public, anon, authenticated;
grant select on public.members,public.drafts to authenticated;
grant all on public.members,public.drafts,public.receipts to service_role;
create policy own_membership on public.members for select to authenticated using ((select auth.uid())=id);
create policy own_resume on public.drafts for select to authenticated using ((select auth.uid())=owner);
create index receipt_owner on public.receipts(owner);
create function public.store_draft(uid uuid,doc jsonb) returns boolean language plpgsql set search_path='' as $$
declare tier text;
begin
 select plan into strict tier from public.members where id=uid for update;
 if tier='free' and exists(select 1 from public.drafts where owner=uid and id<>doc->>'id') then return false; end if;
 insert into public.drafts(owner,id,payload) values(uid,doc->>'id',doc)
 on conflict(owner,id) do update set payload=excluded.payload,updated_at=now();
 return true;
end;$$;
create function public.spend_credit(uid uuid,refund boolean default false) returns boolean language plpgsql set search_path='' as $$
begin
 if refund then update public.members set credits=credits+1, used=used-1 where id=uid and used>0;
 else update public.members set credits=credits-1,used=used+1 where id=uid and credits>0; end if;
 return found;
end;$$;
create function public.record_payment(buyer text,reference text,amount_paid int,kind text,sub text,period_end bigint) returns void language plpgsql set search_path='' as $$
declare uid uuid;
begin
 select id into strict uid from public.members where customer=buyer for update;
 insert into public.receipts(event,owner,amount) values(reference,uid,amount_paid) on conflict do nothing;
 if not found then return; end if;
 if kind='credits' then update public.members set credits=credits+100 where id=uid;
 elsif kind='lifetime' then update public.members set plan='lifetime',credits=credits+100 where id=uid and plan<>'lifetime';
 elsif kind='pro' then update public.members set plan='pro',credits=100,subscription=sub,renewal=period_end where id=uid and renewal<period_end and plan<>'lifetime' and period_end>extract(epoch from now());
 end if;
end;$$;
revoke execute on function public.store_draft(uuid,jsonb),public.spend_credit(uuid,boolean),public.record_payment(text,text,int,text,text,bigint) from public,anon,authenticated;
grant execute on function public.store_draft(uuid,jsonb),public.spend_credit(uuid,boolean),public.record_payment(text,text,int,text,text,bigint) to service_role;
