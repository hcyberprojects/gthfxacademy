-- GTH Trading Academy
-- Apply in the Supabase SQL editor, or with the Supabase CLI:
--   supabase db query --linked -f supabase/migrations/0001_init.sql
-- Service-role routes enforce staff checks. RLS blocks the public anon key
-- from reading private video keys, webinar links, coupons, and other users.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- roles / helpers

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.id_counters (
  key text primary key,
  seq integer not null default 0
);

create or replace function public.next_gth_id()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y text := extract(year from now())::int::text;
  n integer;
begin
  insert into public.id_counters as c (key, seq)
  values ('acc' || y, 1)
  on conflict (key) do update set seq = c.seq + 1
  returning seq into n;
  return 'GTH' || y || lpad(n::text, 4, '0');
end;
$$;

revoke all on function public.next_gth_id() from public, anon, authenticated;
grant execute on function public.next_gth_id() to service_role;

-- ---------------------------------------------------------------- profiles

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text,
  gth_id text,
  role text not null default 'student' check (role in ('student', 'admin', 'superadmin', 'developer')),
  tier text not null default 'free' check (tier in ('free', 'smc', 'vip', 'vvip')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_gth_id_key on public.profiles (gth_id) where gth_id is not null;
create unique index if not exists profiles_email_key on public.profiles (lower(email)) where email is not null;
create index if not exists profiles_role_idx on public.profiles (role);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

-- Role comes only from app_metadata, which the Auth API lets the service role set.
-- A public signup cannot promote itself by sending user_metadata.role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  app_role text := new.raw_app_meta_data->>'role';
  app_tier text := coalesce(new.raw_app_meta_data->>'tier', 'free');
  public_email text;
begin
  if app_role is null or app_role not in ('student', 'admin', 'superadmin', 'developer') then
    app_role := 'student';
  end if;
  if app_tier not in ('free', 'smc', 'vip', 'vvip') then
    app_tier := 'free';
  end if;
  if new.raw_user_meta_data ? 'public_email' then
    public_email := nullif(new.raw_user_meta_data->>'public_email', '');
  else
    public_email := nullif(new.email, '');
  end if;
  insert into public.profiles (id, name, email, gth_id, role, tier, active)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), 'Student'),
    public_email,
    nullif(new.raw_user_meta_data->>'gth_id', ''),
    app_role,
    app_tier,
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- catalog

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  title_ta text,
  description text,
  description_ta text,
  thumbnail text,
  price numeric not null default 0 check (price >= 0),
  discount_percent integer not null default 0 check (discount_percent between 0 and 100),
  offer_ends_at timestamptz,
  tiers text[] not null default '{}' check (tiers <@ array['free', 'smc', 'vip', 'vvip']::text[]),
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists courses_published_created_idx on public.courses (published, created_at);

drop trigger if exists courses_updated_at on public.courses;
create trigger courses_updated_at before update on public.courses
for each row execute function public.set_updated_at();

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  title_ta text,
  pdf_path text,
  v_youtube_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lessons_course_order_idx on public.lessons (course_id, sort_order);

drop trigger if exists lessons_updated_at on public.lessons;
create trigger lessons_updated_at before update on public.lessons
for each row execute function public.set_updated_at();

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons (id) on delete cascade,
  bucket text not null default 'r2',
  object_key text not null,
  created_at timestamptz not null default now()
);

create index if not exists videos_lesson_idx on public.videos (lesson_id);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create index if not exists enrollments_user_active_idx on public.enrollments (user_id) where active;

drop trigger if exists enrollments_updated_at on public.enrollments;
create trigger enrollments_updated_at before update on public.enrollments
for each row execute function public.set_updated_at();

create table if not exists public.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  done_lesson_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, course_id)
);

drop trigger if exists progress_updated_at on public.progress;
create trigger progress_updated_at before update on public.progress
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- commerce / content

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  course text,
  requested_tier text check (requested_tier is null or requested_tier in ('free', 'smc', 'vip', 'vvip')),
  amount numeric,
  coupon text,
  reference text,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_user_idx on public.payments (user_id);
create index if not exists payments_status_created_idx on public.payments (status, created_at desc);

drop trigger if exists payments_updated_at on public.payments;
create trigger payments_updated_at before update on public.payments
for each row execute function public.set_updated_at();

create table if not exists public.signals (
  id uuid primary key default gen_random_uuid(),
  tier text not null default 'free' check (tier in ('free', 'vip', 'vvip')),
  pair text not null,
  direction text check (direction is null or direction in ('BUY', 'SELL')),
  entry text,
  sl text,
  tp text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists signals_tier_created_idx on public.signals (tier, created_at desc);

drop trigger if exists signals_updated_at on public.signals;
create trigger signals_updated_at before update on public.signals
for each row execute function public.set_updated_at();

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists announcements_created_idx on public.announcements (created_at desc);

drop trigger if exists announcements_updated_at on public.announcements;
create trigger announcements_updated_at before update on public.announcements
for each row execute function public.set_updated_at();

create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  logo_url text,
  whatsapp text,
  email text,
  phone text,
  facebook text,
  instagram text,
  youtube text,
  telegram text,
  updated_at timestamptz not null default now()
);

drop trigger if exists settings_updated_at on public.settings;
create trigger settings_updated_at before update on public.settings
for each row execute function public.set_updated_at();

create table if not exists public.contacts (
  id integer primary key default 1 check (id = 1),
  whatsapp text,
  email text,
  phone text,
  facebook text,
  instagram text,
  youtube text,
  telegram text,
  updated_at timestamptz not null default now()
);

drop trigger if exists contacts_updated_at on public.contacts;
create trigger contacts_updated_at before update on public.contacts
for each row execute function public.set_updated_at();

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  percent integer not null check (percent between 1 and 100),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists coupons_updated_at on public.coupons;
create trigger coupons_updated_at before update on public.coupons
for each row execute function public.set_updated_at();

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rating integer not null check (rating between 1 and 5),
  text text not null check (char_length(text) <= 600),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reviews_approved_created_idx on public.reviews (approved, created_at desc);

drop trigger if exists reviews_updated_at on public.reviews;
create trigger reviews_updated_at before update on public.reviews
for each row execute function public.set_updated_at();

create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  q text not null,
  a text not null,
  q_ta text,
  a_ta text,
  sort_order integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists faqs_order_idx on public.faqs (sort_order);

drop trigger if exists faqs_updated_at on public.faqs;
create trigger faqs_updated_at before update on public.faqs
for each row execute function public.set_updated_at();

create table if not exists public.webinars (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  title_ta text,
  details text,
  starts_at timestamptz,
  link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists webinars_starts_idx on public.webinars (starts_at);

drop trigger if exists webinars_updated_at on public.webinars;
create trigger webinars_updated_at before update on public.webinars
for each row execute function public.set_updated_at();

create table if not exists public.webinar_registrations (
  webinar_id uuid not null references public.webinars (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (webinar_id, user_id)
);

create index if not exists webinar_registrations_user_idx on public.webinar_registrations (user_id);

-- Replace a course lesson list in one transaction. Called only by the service role.
create or replace function public.replace_lessons(p_course uuid, p_lessons jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  new_id uuid;
  i integer := 0;
  keep uuid[] := '{}';
  video_key text;
  pdf_key text;
  v_youtube_url text;
begin
  if not exists (select 1 from public.courses where id = p_course) then
    raise exception 'course not found';
  end if;

  for item in select * from jsonb_array_elements(coalesce(p_lessons, '[]'::jsonb))
  loop
    i := i + 1;
    pdf_key := nullif(item->>'pdfKey', '');
    video_key := nullif(item->>'videoKey', '');
    v_youtube_url := nullif(item->>'videoUrl', '');
 if pdf_key is not null and (pdf_key !~ '^pdf/[A-Za-z0-9._/-]+$' or pdf_key like '%..%') then
      raise exception 'invalid pdf key';
    end if;
    if video_key is not null and (video_key !~ '^video/[A-Za-z0-9._/-]+$' or video_key like '%..%') then
      raise exception 'invalid video key';
    end if;

    if coalesce(item->>'_id', '') <> '' then
      new_id := (item->>'_id')::uuid;
      update public.lessons set
        title = coalesce(nullif(item->>'title', ''), title),
        title_ta = nullif(item->>'titleTa', ''),
        pdf_path = pdf_key,
        youtube_url = v_youtube_url,
        sort_order = coalesce((item->>'order')::integer, i - 1)
      where id = new_id and course_id = p_course;
      if not found then
        raise exception 'lesson does not belong to this course';
      end if;
    else
      insert into public.lessons (
  course_id,
  title,
  title_ta,
  pdf_path,
  youtube_url,
  sort_order
)
values (
  p_course,
  coalesce(nullif(item->>'title', ''), 'Lesson'),
  nullif(item->>'titleTa', ''),
  pdf_key,
  v_youtube_url,
  coalesce((item->>'order')::integer, i - 1)
)
returning id into new_id;
    end if;

    keep := array_append(keep, new_id);

    if video_key is null then
      delete from public.videos where lesson_id = new_id;
    else
      insert into public.videos (lesson_id, bucket, object_key)
      values (new_id, 'r2', video_key)
      on conflict (lesson_id) do update set object_key = excluded.object_key, bucket = 'r2';
    end if;
  end loop;

  delete from public.lessons where course_id = p_course and not (id = any (keep));
end;
$$;

revoke all on function public.replace_lessons(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_lessons(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------- row level security

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.lessons enable row level security;
alter table public.videos enable row level security;
alter table public.enrollments enable row level security;
alter table public.progress enable row level security;
alter table public.payments enable row level security;
alter table public.signals enable row level security;
alter table public.announcements enable row level security;
alter table public.settings enable row level security;
alter table public.contacts enable row level security;
alter table public.coupons enable row level security;
alter table public.reviews enable row level security;
alter table public.faqs enable row level security;
alter table public.webinars enable row level security;
alter table public.webinar_registrations enable row level security;
alter table public.id_counters enable row level security;

revoke all on public.profiles, public.courses, public.lessons, public.videos,
  public.enrollments, public.progress, public.payments, public.signals,
  public.announcements, public.settings, public.contacts, public.coupons,
  public.reviews, public.faqs, public.webinars, public.webinar_registrations,
  public.id_counters
from anon, authenticated;

grant select on public.profiles to authenticated;
grant select on public.courses to anon, authenticated;
grant select on public.enrollments to authenticated;
grant select on public.progress to authenticated;
grant select on public.payments to authenticated;
grant select on public.signals to anon, authenticated;
grant select on public.announcements to authenticated;
grant select on public.settings to anon, authenticated;
grant select on public.contacts to anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant select on public.faqs to anon, authenticated;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
for select to authenticated
using (id = auth.uid());

drop policy if exists courses_read_published on public.courses;
create policy courses_read_published on public.courses
for select to anon, authenticated
using (published = true);

drop policy if exists enrollments_select_own on public.enrollments;
create policy enrollments_select_own on public.enrollments
for select to authenticated
using (user_id = auth.uid());

drop policy if exists progress_select_own on public.progress;
create policy progress_select_own on public.progress
for select to authenticated
using (user_id = auth.uid());

drop policy if exists payments_select_own on public.payments;
create policy payments_select_own on public.payments
for select to authenticated
using (user_id = auth.uid());

-- Premium signal rows stay invisible to the anon key. The API returns locked cards itself.
drop policy if exists signals_read_free on public.signals;
create policy signals_read_free on public.signals
for select to anon, authenticated
using (tier = 'free');

drop policy if exists announcements_read_auth on public.announcements;
create policy announcements_read_auth on public.announcements
for select to authenticated
using (true);

drop policy if exists settings_read on public.settings;
create policy settings_read on public.settings
for select to anon, authenticated
using (true);

drop policy if exists contacts_read on public.contacts;
create policy contacts_read on public.contacts
for select to anon, authenticated
using (true);

drop policy if exists reviews_read_approved on public.reviews;
create policy reviews_read_approved on public.reviews
for select to anon, authenticated
using (approved = true);

drop policy if exists faqs_read on public.faqs;
create policy faqs_read on public.faqs
for select to anon, authenticated
using (true);

-- lessons, videos, coupons, webinars, webinar_registrations, id_counters:
-- RLS is on and there is no client policy. Only the service role can read them.
-- That keeps video object keys and webinar join links off the anon key.

-- ---------------------------------------------------------------- storage buckets

insert into storage.buckets (id, name, public)
values ('images', 'images', true), ('documents', 'documents', false)
on conflict (id) do update set public = excluded.public, name = excluded.name;

drop policy if exists gth_images_read on storage.objects;
create policy gth_images_read on storage.objects
for select to anon, authenticated
using (bucket_id = 'images');

-- ---------------------------------------------------------------- sample content

insert into public.settings (id, whatsapp, email, phone)
values (1, '94700000000', 'info@gth.example', '+94 70 000 0000')
on conflict (id) do nothing;

insert into public.contacts (id, whatsapp, email, phone)
values (1, '94700000000', 'info@gth.example', '+94 70 000 0000')
on conflict (id) do nothing;

insert into public.courses (id, title, title_ta, description, price, discount_percent, tiers, published)
values
  ('11111111-1111-4111-8111-111111111111', 'Beginner Forex Course', 'தொடக்க நிலை ஃபோரெக்ஸ் படிப்பு', 'Start from zero: pips, lots, charts and risk.', 0, 0, '{}', true),
  ('22222222-2222-4222-8222-222222222222', 'Trading Basics', 'ட்ரேடிங் அடிப்படைகள்', 'Market structure and trading psychology.', 0, 0, '{}', true),
  ('33333333-3333-4333-8333-333333333333', 'SMC Mastery Course', 'SMC மாஸ்டரி படிப்பு', 'Smart Money Concepts, step by step.', 25000, 20, '{smc,vvip}', true),
  ('44444444-4444-4444-8444-444444444444', 'Forex Advanced Course', 'மேம்பட்ட ஃபோரெக்ஸ் படிப்பு', 'Advanced strategies and trade management.', 35000, 0, '{vip,vvip}', true)
on conflict (id) do nothing;

insert into public.faqs (id, q, a, q_ta, a_ta, sort_order)
values (
  '55555555-5555-4555-8555-555555555555',
  'How do I join a premium package?',
  'Contact us on WhatsApp, pay, and we send your Access ID.',
  'பிரீமியம் தொகுப்பில் எப்படி சேர்வது?',
  'WhatsApp-ல் தொடர்பு கொள்ளுங்கள். பணம் செலுத்திய பின் Access ID வழங்கப்படும்.',
  1
)
on conflict (id) do nothing;
