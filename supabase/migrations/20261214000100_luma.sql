create table public.luma_profiles(
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 32));
create table public.luma_dialogs(
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 messages jsonb not null default '[]' check(jsonb_typeof(messages)='array' and jsonb_array_length(messages)<=80 and octet_length(messages::text)<900000));
alter table public.luma_profiles enable row level security;
alter table public.luma_dialogs enable row level security;
revoke all on public.luma_profiles,public.luma_dialogs from anon,authenticated,public;
grant select,insert,update on public.luma_profiles,public.luma_dialogs to authenticated;
create policy luma_own_profile on public.luma_profiles for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy luma_own_dialog on public.luma_dialogs for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
alter publication supabase_realtime add table public.luma_dialogs;
create table public.luma_usage(
 day date not null, kind text not null, owner_id uuid not null, calls integer not null,
 primary key(day,kind,owner_id));
alter table public.luma_usage enable row level security;
revoke all on public.luma_usage from anon,authenticated,public;
grant select on public.luma_usage to authenticated;
grant select,insert,update on public.luma_usage to service_role;
create policy luma_usage_read on public.luma_usage for select to authenticated using(owner_id=(select auth.uid()));
create function public.luma_reserve(uid uuid,category text) returns boolean language plpgsql security invoker set search_path='' as $$
declare d date:=(now() at time zone 'UTC')::date;
begin
 if category not in ('chat','image') then return false; end if;
 perform pg_advisory_xact_lock(hashtext('luma-'||category));
 if (select coalesce(sum(calls),0) from public.luma_usage where day=d and kind=category)>=(case when category='image' then 5 else 100 end) then return false; end if;
 insert into public.luma_usage values(d,category,uid,1) on conflict(day,kind,owner_id) do update set calls=public.luma_usage.calls+1;
 return true;
end $$;
revoke all on function public.luma_reserve(uuid,text) from public,anon,authenticated;
grant execute on function public.luma_reserve(uuid,text) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('luma-images','luma-images',false,20000000,array['image/png','image/jpeg','image/webp']);
create policy luma_image_read on storage.objects for select to authenticated using(bucket_id='luma-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy luma_image_delete on storage.objects for delete to authenticated using(bucket_id='luma-images' and (storage.foldername(name))[1]=(select auth.uid())::text);
