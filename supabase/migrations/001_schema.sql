-- ============================================================================
-- CANCIMEN SALES HUB & ANALYTICS - DATABASE SCHEMA (SUPABASE / POSTGRESQL)
-- Fase 1 MVP: Auth RBAC, Master Data, Smart Importer, Sell In/Out, JTD/JTJ
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES & ROLE-BASED ACCESS CONTROL
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default 'User Cancimen',
  role text not null default 'director' check (role in ('admin_sales', 'director')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin_sales()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin_sales'
  );
$$;

-- Trigger: otomatis buat profil saat user dibuat di Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'User'), '@', 1)),
    case
      when new.raw_user_meta_data->>'role' in ('admin_sales', 'director')
        then new.raw_user_meta_data->>'role'
      else 'director'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. MASTER PELANGGAN, ALIAS, & PRODUK
-- ----------------------------------------------------------------------------
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  canonical_name text unique not null,
  channel text not null check (channel in ('Indomaret', 'Alfamart', 'Distributor Daerah', 'Direct / Lainnya', 'Non-Komersial')),
  is_active boolean not null default true,
  sort_order integer not null default 100,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.customer_aliases (
  id uuid primary key default gen_random_uuid(),
  alias_name text unique not null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku_code text unique not null,
  brand text not null check (brand in ('CANCIMEN', 'MAKAROCIZ', 'LAINNYA')),
  product_name text not null,
  alfa_plu text,
  idm_code text,
  unit_conversion text,
  price_list numeric(14,2),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. LOG BATCH IMPORT (AUDIT & ROLLBACK)
-- ----------------------------------------------------------------------------
create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  file_type text not null check (file_type in ('xlsx', 'csv', 'manual', 'seed')),
  source_kind text not null check (
    source_kind in (
      'accurate_po',
      'accurate_invoice',
      'idm_sell_out',
      'alfa_sell_out',
      'distributor_summary',
      'historical_seed'
    )
  ),
  period_start date,
  period_end date,
  row_count integer not null default 0,
  total_value numeric(18,2) not null default 0,
  notes text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. TRANSAKSI SELL IN (ACCURATE PO/SO & FAKTUR PENJUALAN)
-- ----------------------------------------------------------------------------
create table if not exists public.sell_in_orders (
  so_number text primary key,
  po_number text,
  order_date date not null,
  month_key text not null,
  raw_customer_name text not null,
  customer_id uuid references public.customers(id) on delete set null,
  total_amount numeric(18,2) not null default 0,
  status text not null,
  import_batch_id uuid references public.import_batches(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create index if not exists idx_sell_in_orders_month on public.sell_in_orders(month_key);
create index if not exists idx_sell_in_orders_customer on public.sell_in_orders(customer_id);
create index if not exists idx_sell_in_orders_batch on public.sell_in_orders(import_batch_id);

create table if not exists public.sell_in_invoices (
  invoice_number text primary key,
  invoice_date date not null,
  month_key text not null,
  raw_customer_name text not null,
  customer_id uuid references public.customers(id) on delete set null,
  total_amount numeric(18,2) not null default 0,
  import_batch_id uuid references public.import_batches(id) on delete cascade,
  updated_at timestamptz not null default now()
);

create index if not exists idx_sell_in_invoices_month on public.sell_in_invoices(month_key);
create index if not exists idx_sell_in_invoices_customer on public.sell_in_invoices(customer_id);

-- ----------------------------------------------------------------------------
-- 5. SELL OUT HARIAN PER CHANNEL / DC / SKU (IDM & ALFA PRE-AGREGAT)
-- ----------------------------------------------------------------------------
create table if not exists public.sell_out_daily (
  id bigserial primary key,
  sale_date date not null,
  month_key text not null,
  channel text not null check (channel in ('Indomaret', 'Alfamart', 'Distributor Daerah')),
  customer_id uuid references public.customers(id) on delete set null,
  branch text not null,
  sku_code text not null,
  product_name text not null,
  brand text not null,
  qty_pcs integer not null default 0,
  value_reported numeric(18,2) not null default 0,
  value_ex_ppn numeric(18,2) not null default 0,
  value_inc_ppn numeric(18,2) not null default 0,
  import_batch_id uuid references public.import_batches(id) on delete cascade,
  unique (sale_date, channel, branch, sku_code)
);

create index if not exists idx_sell_out_daily_month on public.sell_out_daily(month_key, channel);
create index if not exists idx_sell_out_daily_batch on public.sell_out_daily(import_batch_id);

-- ----------------------------------------------------------------------------
-- 6. ALFAMART JTD & JTJ (MINGGUAN & BULANAN PER DC & GRUP PRODUK)
-- ----------------------------------------------------------------------------
create table if not exists public.alfa_jtd_jtj (
  id bigserial primary key,
  period_type text not null check (period_type in ('weekly', 'monthly')),
  period_label text not null,
  period_start date not null,
  period_end date not null,
  product_group text not null,
  branch text not null,
  jtd_count integer not null default 0,
  jtj_count integer not null default 0,
  jtj_pct numeric(7,2) generated always as (
    case when jtd_count > 0 then round((jtj_count::numeric / jtd_count::numeric) * 100, 2) else 0 end
  ) stored,
  total_value_reported numeric(18,2) not null default 0,
  import_batch_id uuid references public.import_batches(id) on delete cascade,
  unique (period_type, period_label, product_group, branch)
);

create index if not exists idx_alfa_jtd_jtj_period on public.alfa_jtd_jtj(period_type, period_label, product_group);

-- ----------------------------------------------------------------------------
-- 7. REKAP BULANAN & TARGET PER DISTRIBUTOR / CHANNEL (LPD + TRANSISI)
-- ----------------------------------------------------------------------------
create table if not exists public.channel_monthly_recap (
  id bigserial primary key,
  year integer not null,
  month integer not null check (month between 1 and 12),
  month_key text not null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  sell_out_value numeric(18,2) not null default 0,
  target_value numeric(18,2) not null default 0,
  source text not null default 'manual' check (source in ('lpd_seed', 'manual', 'auto_import')),
  notes text,
  import_batch_id uuid references public.import_batches(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (year, month, customer_id)
);

create index if not exists idx_channel_monthly_recap_ym on public.channel_monthly_recap(year, month);

create table if not exists public.annual_targets (
  id bigserial primary key,
  year integer not null,
  customer_id uuid not null references public.customers(id) on delete cascade,
  target_amount numeric(18,2) not null default 0,
  notes text,
  unique (year, customer_id)
);

-- ----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (WAJIB LOGIN UNTUK SEMUA AKSES)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.customer_aliases enable row level security;
alter table public.products enable row level security;
alter table public.import_batches enable row level security;
alter table public.sell_in_orders enable row level security;
alter table public.sell_in_invoices enable row level security;
alter table public.sell_out_daily enable row level security;
alter table public.alfa_jtd_jtj enable row level security;
alter table public.channel_monthly_recap enable row level security;
alter table public.annual_targets enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (auth.uid() = id or public.is_admin_sales());

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin" on public.profiles
  for update to authenticated
  using (public.is_admin_sales())
  with check (public.is_admin_sales());

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'customers',
    'customer_aliases',
    'products',
    'import_batches',
    'sell_in_orders',
    'sell_in_invoices',
    'sell_out_daily',
    'alfa_jtd_jtj',
    'channel_monthly_recap',
    'annual_targets'
  ] loop
    execute format('drop policy if exists "%s_select_auth" on public.%I', tbl, tbl);
    execute format('create policy "%s_select_auth" on public.%I for select to authenticated using (true)', tbl, tbl);

    execute format('drop policy if exists "%s_write_admin" on public.%I', tbl, tbl);
    execute format('create policy "%s_write_admin" on public.%I for all to authenticated using (public.is_admin_sales()) with check (public.is_admin_sales())', tbl, tbl);
  end loop;
end $$;
