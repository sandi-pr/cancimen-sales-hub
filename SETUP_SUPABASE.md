# Panduan Setup Supabase, Data Awal & Hosting Online (Vercel)

Aplikasi **Cancimen Sales Hub & Analytics** sudah dibangun di folder `app/` menggunakan **Next.js (TypeScript) + Tailwind CSS + Supabase (PostgreSQL + Auth)**.

Ikuti 5 langkah berikut untuk mengaktifkan database, login, dan data historis:

---

## Langkah 1 — Buat Project Supabase (Gratis)
1. Buka **[https://supabase.com](https://supabase.com)** lalu daftar/login (disarankan via GitHub).
2. Klik **New Project**:
   - **Name:** `cancimen-sales-hub`
   - **Database Password:** buat kata sandi yang kuat dan simpan.
   - **Region:** pilih **Southeast Asia (Singapore)** agar akses dari Indonesia paling cepat.
3. Tunggu ±1–2 menit sampai project berstatus aktif.
4. Masuk ke menu **Project Settings → API Keys / Data API**, lalu salin:
   - `Project URL` (contoh: `https://xyzabc.supabase.co`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

## Langkah 2 — Buat Tabel, RLS Keamanan & Master Data
1. Di dashboard Supabase, buka menu **SQL Editor → New Query**.
2. Buka file `app/supabase/migrations/001_schema.sql`, copy semua isinya, paste ke SQL Editor, lalu klik **Run**.
3. Buat query baru lagi, copy-paste seluruh isi file `app/supabase/migrations/002_seed_masters_and_lpd.sql`, lalu klik **Run**.
   *(Langkah ini otomatis mengisi master pelanggan, alias nama Accurate, daftar SKU/PLU Cancimen & Makarociz, serta rekap historis & target LPD 2025–2026.)*

---

## Langkah 3 — Buat Akun Login (`Admin Sales` & `Direktur`)
Aplikasi ini mewajibkan login (tanpa halaman publik & tanpa daftar mandiri).
1. Di dashboard Supabase, buka menu **Authentication → Users → Add user → Create new user**.
2. Buat minimal 2 akun:
   - Akun **Admin Sales** (misal `admin@antabogapangan.co.id`)
   - Akun **Direktur / Manajer** (misal `direktur@antabogapangan.co.id`)
3. Secara default akun baru otomatis mendapat role `director` (*view-only*). Untuk memberi akses penuh (**Upload / Input / Master Data**) kepada akun Admin Sales, jalankan SQL ini di **SQL Editor**:
   ```sql
   update public.profiles
   set role = 'admin_sales', full_name = 'Admin Sales Cancimen'
   where email = 'admin@antabogapangan.co.id';
   ```
   *(Opsional: ubah juga nama lengkap akun Direktur)*
   ```sql
   update public.profiles
   set full_name = 'Direktur'
   where email = 'direktur@antabogapangan.co.id';
   ```

---

## Langkah 4 — Hubungkan `.env.local` & Muat Data Transaksi Awal
1. Di folder `app/`, salin `.env.example` menjadi `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://PROJECT_ID_ANDA.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=ANON_KEY_ANDA
   ```
2. Jalankan aplikasi secara lokal untuk pengetesan pertama:
   ```bash
   cd app
   npm run dev
   ```
3. Buka **http://localhost:3000** → login menggunakan akun **Admin Sales**.
4. Di Dashboard atau menu **Upload Data**, klik tombol **"Muat Data Awal (Agu–Des 2026)"**.
   Dalam beberapa detik, sistem akan mengimpor:
   - **1.716 PO/SO** & **1.324 Faktur** Accurate (Agustus–7 Desember 2026)
   - **6.064 agregat harian Sell Out** November 2026 (Indomaret 62 DC & Alfamart 28 DC)
   - **840 baris JTD & JTJ Alfamart** (bulanan & mingguan W1–W5)

---

## Langkah 5 — Deploy Online ke Vercel (Bisa Dibuka dari HP)
1. Push folder `app/` ke repository GitHub (private repository).
2. Buka **[https://vercel.com](https://vercel.com)** → **Add New Project** → pilih repo GitHub tersebut (set **Root Directory** ke `app` jika folder `app/` berada di dalam repo induk).
3. Di bagian **Environment Variables** pada Vercel, masukkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Klik **Deploy**. Setelah live (misal `https://cancimen-sales-hub.vercel.app`), buka **Supabase → Authentication → URL Configuration** lalu tambahkan URL Vercel Anda ke **Site URL** dan **Redirect URLs**.
