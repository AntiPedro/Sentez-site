-- Sentez · Supabase kurulumu
-- Supabase panelinde SQL Editor'e yapıştırıp bir kez çalıştır.

-- 1) Sohbetler (her kullanıcı yalnızca kendi satırlarını görür)
create table if not exists public.sentez_conversations (
  id          text   not null,
  user_id     uuid   not null references auth.users(id) on delete cascade,
  data        jsonb  not null,
  updated_at  bigint not null,
  primary key (user_id, id)
);

-- 2) Klasörler, hafıza ve kullanım sayaçları (tek satır / kullanıcı)
create table if not exists public.sentez_meta (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  data        jsonb  not null,
  updated_at  bigint not null
);

-- 3) Paylaşım bağlantıları (herkes okuyabilir, yalnızca sahibi oluşturur / siler)
create table if not exists public.sentez_shares (
  id          text primary key,
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null,
  data        jsonb not null,
  created_at  timestamptz not null default now()
);

alter table public.sentez_conversations enable row level security;
alter table public.sentez_meta          enable row level security;
alter table public.sentez_shares        enable row level security;

drop policy if exists "own conversations" on public.sentez_conversations;
create policy "own conversations" on public.sentez_conversations
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own meta" on public.sentez_meta;
create policy "own meta" on public.sentez_meta
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "read shares" on public.sentez_shares;
create policy "read shares" on public.sentez_shares
  for select to anon, authenticated using (true);

drop policy if exists "create own shares" on public.sentez_shares;
create policy "create own shares" on public.sentez_shares
  for insert to authenticated with check (auth.uid() = owner);

drop policy if exists "delete own shares" on public.sentez_shares;
create policy "delete own shares" on public.sentez_shares
  for delete to authenticated using (auth.uid() = owner);

-- 4) Telefon ↔ bilgisayar arasında anlık eşitleme için gerçek zamanlı yayın
do $$
begin
  alter publication supabase_realtime add table public.sentez_conversations;
exception when duplicate_object then null;
end $$;
