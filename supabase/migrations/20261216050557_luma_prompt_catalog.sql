-- Dedicated Luma catalog; leave shared Auth, membership, generation and other buckets intact.
create table public.luma_prompt_catalog (
  id uuid primary key default gen_random_uuid(),
  rank bigint generated always as identity unique,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 2000),
  object_path text not null unique check (object_path = id::text || '.jpg'),
  content_key text not null check (content_key ~ '^[0-9a-f]{64}$'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (created_by, content_key)
);
alter table public.luma_prompt_catalog enable row level security;
revoke all on public.luma_prompt_catalog from public, anon, authenticated;
revoke all on sequence public.luma_prompt_catalog_rank_seq from public, anon, authenticated;
grant select, insert on public.luma_prompt_catalog to service_role;
grant usage on sequence public.luma_prompt_catalog_rank_seq to service_role;

-- No client Storage policy: the function signs reads after checking membership.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('luma-prompt-covers', 'luma-prompt-covers', false, 1500000, array['image/jpeg']);
