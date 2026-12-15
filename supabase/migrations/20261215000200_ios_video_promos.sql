alter table public.luma_ios_members add column video_balance integer not null default 0 check(video_balance>=0);
alter table public.luma_ios_charges add column is_video boolean not null default false;
create table public.luma_ios_promos (
 code text primary key default upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),
 photos integer not null check(photos between 0 and 10000),
 videos integer not null check(videos between 0 and 10000),
 created_at timestamptz not null default now(),
 issued_by uuid references auth.users(id) on delete set null,
 used_by uuid references auth.users(id) on delete set null,
 used_at timestamptz,
 disabled boolean not null default false,
 check (photos+videos>0)
);
alter table public.luma_ios_promos enable row level security;
revoke all on public.luma_ios_promos from public,anon,authenticated;
grant select,insert,update on public.luma_ios_promos to service_role;
create function public.luma_ios_video_debit(uid uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare ticket uuid;
begin
 update public.luma_ios_members set video_balance=video_balance-1,revision=revision+1 where user_id=uid and video_balance>0;
 if not found then return null; end if;
 insert into public.luma_ios_charges(member,is_video) values(uid,true) returning id into ticket;
 return ticket;
end $$;
create or replace function public.luma_ios_refund(ticket uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare uid uuid; movie boolean;
begin
 update public.luma_ios_charges set refunded=true where id=ticket and not refunded returning member,is_video into uid,movie;
 if not found then return false; end if;
 update public.luma_ios_members set
 balance=balance+case when movie then 0 else 1 end,
 video_balance=video_balance+case when movie then 1 else 0 end,
 revision=revision+1 where user_id=uid;
 return true;
end $$;
create function public.luma_ios_manage_v2(actor uuid,operation text,address text default null,target uuid default null,amount integer default null,expected bigint default null,videos integer default null)
returns table(user_id uuid,email text,balance integer,revision bigint,is_admin boolean,video_balance integer)
language plpgsql security invoker set search_path='' as $$
begin
 if operation='set' and videos is not null then
  if videos not between 0 and 1000000 or amount is null or amount not between 0 and 1000000 then raise exception 'amount'; end if;
  if not exists(select 1 from public.luma_ios_members m where m.user_id=actor and m.is_admin) then raise insufficient_privilege; end if;
  update public.luma_ios_members m set balance=amount,video_balance=videos,revision=m.revision+1 where m.user_id=target and m.revision=expected;
  if not found then raise exception 'stale'; end if;
  operation:='list';
 end if;
 if operation is distinct from 'list' then perform public.luma_ios_manage(actor,operation,address,target,amount,expected); end if;
 return query select l.user_id,l.email,l.balance,l.revision,l.is_admin,m.video_balance
 from public.luma_ios_manage(actor,'list') l join public.luma_ios_members m on m.user_id=l.user_id order by lower(l.email);
end $$;
create function public.luma_ios_promo(actor uuid,operation text,entered text default null,photo_count integer default null,video_count integer default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare p public.luma_ios_promos%rowtype;
begin
 if operation='redeem' then
  update public.luma_ios_promos set used_at=now(),used_by=actor
   where code=upper(trim(entered)) and used_at is null and not disabled returning * into p;
  if not found then raise exception 'invalid_code'; end if;
  update public.luma_ios_members set balance=balance+p.photos,video_balance=video_balance+p.videos,revision=revision+1 where user_id=actor;
  if not found then raise insufficient_privilege; end if;
  return jsonb_build_object('photos',p.photos,'videos',p.videos);
 end if;
 if not exists(select 1 from public.luma_ios_members m where m.user_id=actor and m.is_admin) then raise insufficient_privilege; end if;
 if operation='issue' then
  insert into public.luma_ios_promos(photos,videos,issued_by) values(photo_count,video_count,actor);
 elsif operation='disable' then
  update public.luma_ios_promos set disabled=true where code=entered and used_at is null and not disabled;
  if not found then raise exception 'invalid_code'; end if;
 elsif operation is distinct from 'codes' then raise exception 'invalid_operation'; end if;
 return jsonb_build_object('codes',coalesce((select jsonb_agg(c order by c.created_at desc) from
 (select code,photos,videos,created_at,used_at,disabled from public.luma_ios_promos order by created_at desc limit 200) c),'[]'::jsonb));
end $$;
revoke execute on function public.luma_ios_video_debit(uuid),public.luma_ios_manage_v2(uuid,text,text,uuid,integer,bigint,integer),public.luma_ios_promo(uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.luma_ios_video_debit(uuid),public.luma_ios_manage_v2(uuid,text,text,uuid,integer,bigint,integer),public.luma_ios_promo(uuid,text,text,integer,integer) to service_role;
