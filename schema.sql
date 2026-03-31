-- AI Todo Manager - Supabase schema
-- PRD 기준: public.users(프로필), public.todos, RLS(소유자만 읽기/쓰기)

begin;

-- UUID 생성 함수 확장
create extension if not exists pgcrypto;

-- updated_at 자동 갱신 함수
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- auth.users와 1:1 연결되는 사용자 프로필 테이블
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 신규 auth 사용자 생성 시 프로필 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

drop trigger if exists set_public_users_updated_at on public.users;
create trigger set_public_users_updated_at
before update on public.users
for each row execute procedure public.set_updated_at();

-- 각 사용자별 할 일 관리 테이블
create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  due_date timestamptz,
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  category text[] not null default '{}',
  completed boolean not null default false
);

drop trigger if exists set_public_todos_updated_at on public.todos;
create trigger set_public_todos_updated_at
before update on public.todos
for each row execute procedure public.set_updated_at();

-- 인덱스
create index if not exists idx_todos_user_id on public.todos(user_id);
create index if not exists idx_todos_due_date on public.todos(due_date);
create index if not exists idx_todos_priority on public.todos(priority);
create index if not exists idx_todos_completed on public.todos(completed);
create index if not exists idx_todos_created_at on public.todos(created_at);

-- title + description 검색 인덱스(full-text)
create index if not exists idx_todos_search
on public.todos
using gin (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, '')));

-- RLS 활성화
alter table public.users enable row level security;
alter table public.todos enable row level security;

-- 기존 정책 정리(재실행 안전)
drop policy if exists "Users can read own profile" on public.users;
drop policy if exists "Users can insert own profile" on public.users;
drop policy if exists "Users can update own profile" on public.users;
drop policy if exists "Users can delete own profile" on public.users;

drop policy if exists "Users can read own todos" on public.todos;
drop policy if exists "Users can insert own todos" on public.todos;
drop policy if exists "Users can update own todos" on public.todos;
drop policy if exists "Users can delete own todos" on public.todos;

-- users: 소유자만 읽기/쓰기
create policy "Users can read own profile"
on public.users
for select
using (auth.uid() = id);

create policy "Users can insert own profile"
on public.users
for insert
with check (auth.uid() = id);

create policy "Users can update own profile"
on public.users
for update
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "Users can delete own profile"
on public.users
for delete
using (auth.uid() = id);

-- todos: 소유자만 읽기/쓰기
create policy "Users can read own todos"
on public.todos
for select
using (auth.uid() = user_id);

create policy "Users can insert own todos"
on public.todos
for insert
with check (auth.uid() = user_id);

create policy "Users can update own todos"
on public.todos
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Users can delete own todos"
on public.todos
for delete
using (auth.uid() = user_id);

commit;

