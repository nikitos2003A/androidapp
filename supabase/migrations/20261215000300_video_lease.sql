alter table public.luma_ios_members add column video_until timestamptz not null default '-infinity';
create function public.luma_ios_video_finish(uid uuid, deadline timestamptz, succeeded boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 update public.luma_ios_members set video_until='-infinity' where user_id=uid and video_until=deadline;
 if found and succeeded then return public.luma_ios_video_debit(uid); end if;
 return null;
end $$;
revoke execute on function public.luma_ios_video_finish(uuid,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.luma_ios_video_finish(uuid,timestamptz,boolean) to service_role;
