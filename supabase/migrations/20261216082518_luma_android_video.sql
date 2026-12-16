-- Android video jobs are private and accessed by the authenticated Edge Function only.
-- Video credits are kept separate from image credits.
create table public.luma_android_video_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  seconds smallint not null check (seconds in (5,10)),
  status text not null default 'starting' check (status in ('starting','queued','in_progress','completed','failed')),
  provider_id text check (provider_id ~ '^[A-Za-z0-9_-]{1,160}$'),
  url text check (length(url) <= 4096 and url like 'https://%'),
  created_at timestamptz not null default now(),
  next_poll_at timestamptz not null default '-infinity',
  check ((status = 'completed') = (url is not null))
);
create index luma_android_video_owner_latest on public.luma_android_video_jobs (user_id, created_at desc);
create unique index luma_android_video_owner_active on public.luma_android_video_jobs (user_id)
  where status in ('starting','queued','in_progress');
alter table public.luma_android_video_jobs enable row level security;
revoke all on public.luma_android_video_jobs from public, anon, authenticated;
grant select, insert, update on public.luma_android_video_jobs to service_role;

create function public.luma_android_video_start(owner_id uuid, clip_seconds smallint) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  current_balance integer;
  ios_lease timestamptz;
  job public.luma_android_video_jobs%rowtype;
begin
  if clip_seconds is null or clip_seconds not in (5,10) then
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
revoke all on function public.luma_android_video_start(uuid,smallint) from public, anon, authenticated;
grant execute on function public.luma_android_video_start(uuid,smallint) to service_role;

create function public.luma_android_video_finish(owner_id uuid, job_id uuid, final_status text, result_url text, refund boolean)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if final_status not in ('completed','failed') or (final_status = 'completed') is distinct from (result_url is not null)
    or (refund and final_status <> 'failed') then raise exception 'invalid status'; end if;
  -- Same lock order as submission prevents a concurrent start and refund from deadlocking.
  perform 1 from public.luma_ios_members where user_id = owner_id for update;
  update public.luma_android_video_jobs set status = final_status, url = result_url
    where id = job_id and user_id = owner_id and status in ('starting','queued','in_progress');
  if not found then return false; end if;
  if refund then
    update public.luma_ios_members set video_balance = video_balance + 1 where user_id = owner_id;
  end if;
  return true;
end;
$$;
revoke all on function public.luma_android_video_finish(uuid,uuid,text,text,boolean) from public, anon, authenticated;
grant execute on function public.luma_android_video_finish(uuid,uuid,text,text,boolean) to service_role;
