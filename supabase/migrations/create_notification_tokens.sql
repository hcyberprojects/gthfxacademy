create table if not exists public.notification_tokens (
  id uuid primary key default gen_random_uuid(),

  user_id uuid not null references public.profiles(id) on delete cascade,

  token text not null unique,

  created_at timestamptz not null default now(),

  updated_at timestamptz not null default now()
);


create index if not exists notification_tokens_user_idx
on public.notification_tokens(user_id);


alter table public.notification_tokens enable row level security;


revoke all on public.notification_tokens
from anon, authenticated;


grant select, insert, delete
on public.notification_tokens
to authenticated;

