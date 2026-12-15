create table public.luma_ios_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_admin boolean not null default false,
  balance integer not null default 0 check(balance >= 0),
  revision bigint not null default 0
);
create table public.luma_ios_charges (
  id uuid primary key default gen_random_uuid(),
  member uuid not null references public.luma_ios_members(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  refunded boolean not null default false
);
alter table public.luma_ios_members enable row level security;
alter table public.luma_ios_charges enable row level security;
revoke all on public.luma_ios_members, public.luma_ios_charges from public, anon, authenticated;
grant select,insert,update on public.luma_ios_members, public.luma_ios_charges to service_role;
create function public.luma_ios_debit(uid uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare ticket uuid;
begin
  update public.luma_ios_members set balance=balance-1,revision=revision+1 where user_id=uid and balance>0;
  if not found then return null; end if;
  insert into public.luma_ios_charges(member) values(uid) returning id into ticket;
  return ticket;
end $$;
create function public.luma_ios_refund(ticket uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare uid uuid;
begin
  update public.luma_ios_charges set refunded=true where id=ticket and not refunded returning member into uid;
  if not found then return false; end if;
  update public.luma_ios_members set balance=balance+1,revision=revision+1 where user_id=uid;
  return true;
end $$;
create function public.luma_ios_manage(actor uuid, operation text, address text default null, target uuid default null, amount integer default null, expected bigint default null)
returns table(user_id uuid,email text,balance integer,revision bigint,is_admin boolean)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.luma_ios_members m where m.user_id=actor and m.is_admin) then
    raise insufficient_privilege;
  end if;
  if operation='enroll' then
    insert into public.luma_ios_members(user_id)
    select u.id from auth.users u where lower(u.email)=lower(trim(address)) and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous
      and (target is null or target=u.id)
    on conflict do nothing;
    if not found then raise exception 'not_available'; end if;
  elsif operation='set' then
    if amount is null or amount not between 0 and 1000000 then raise exception 'invalid_amount'; end if;
    update public.luma_ios_members m set balance=amount,revision=m.revision+1
      where m.user_id=target and m.revision=expected;
    if not found then raise exception 'stale'; end if;
  elsif operation is distinct from 'list' then
    raise exception 'invalid_operation';
  end if;
  return query select m.user_id,u.email::text,m.balance,m.revision,m.is_admin from public.luma_ios_members m join auth.users u on u.id=m.user_id order by lower(u.email);
end $$;
revoke execute on function public.luma_ios_debit(uuid),public.luma_ios_refund(uuid),public.luma_ios_manage(uuid,text,text,uuid,integer,bigint) from public,anon,authenticated;
grant execute on function public.luma_ios_debit(uuid),public.luma_ios_refund(uuid),public.luma_ios_manage(uuid,text,text,uuid,integer,bigint) to service_role;
