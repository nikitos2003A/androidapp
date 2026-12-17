alter table public.luma_android_video_jobs
  drop constraint luma_android_video_jobs_seconds_check,
  add constraint luma_android_video_jobs_seconds_check check (seconds in (5,8,10));

create or replace function public.luma_android_video_start(owner_id uuid, clip_seconds smallint) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  current_balance integer;
  ios_lease timestamptz;
  job public.luma_android_video_jobs%rowtype;
begin
  if clip_seconds is null or clip_seconds not in (5,8,10) then
    raise exception 'invalid duration';
  end if;
  select video_balance, video_until into current_balance, ios_lease
    from public.luma_ios_members where user_id = owner_id for update;
  if not found then return jsonb_build_object('code','balance'); end if;

  select * into job from public.luma_android_video_jobs
    where user_id = owner_id and status in ('starting','queued','in_progress');
  if found then return jsonb_build_object('existing',true,'job',to_jsonb(job)); end if;
  if current_balance <= 0 or ios_lease > now() then
    return jsonb_build_object('code',case when ios_lease > now() then 'busy' else 'balance' end);
  end if;
  update public.luma_ios_members set video_balance = video_balance - 1 where user_id = owner_id;
  insert into public.luma_android_video_jobs(user_id,seconds)
    values(owner_id,clip_seconds) returning * into job;
  return jsonb_build_object('job',to_jsonb(job));
end;
$$;
