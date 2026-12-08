import Link from 'next/link';
import { CheckCircle2, Database, KeyRound, ShieldAlert, Terminal } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase/config';

export default function SetupPage() {
  const configured = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              {configured ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-6 w-6" />
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Panduan Setup Awal Supabase & Database Cancimen
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {configured
                  ? 'Variabel lingkungan Supabase sudah terdeteksi! Anda bisa langsung masuk melalui halaman login.'
                  : 'File .env.local belum terhubung ke project Supabase. Ikuti 4 langkah singkat berikut untuk mengaktifkan aplikasi.'}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-5 text-sm text-slate-700">
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Database className="h-4 w-4 text-rose-600" />
                1. Buat Project Baru di Supabase (Gratis)
              </div>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
                <li>Buka <strong>supabase.com</strong> dan login (bisa pakai akun GitHub).</li>
                <li>Klik <strong>New Project</strong>, pilih Region <strong>Southeast Asia (Singapore)</strong> agar cepat dari Indonesia.</li>
                <li>Setelah siap, buka menu <strong>Project Settings → Data API / API Keys</strong> dan salin <code>Project URL</code> serta <code>anon public key</code>.</li>
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Terminal className="h-4 w-4 text-rose-600" />
                2. Jalankan SQL Schema & Master Data
              </div>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
                <li>Di dashboard Supabase, buka menu <strong>SQL Editor → New Query</strong>.</li>
                <li>Copy-paste dan klik <strong>Run</strong> isi file <code>app/supabase/migrations/001_schema.sql</code>.</li>
                <li>Ulangi dengan isi file <code>app/supabase/migrations/002_seed_masters_and_lpd.sql</code> (memuat master pelanggan, alias, SKU, serta rekap historis 2025–2026).</li>
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-rose-600" />
                3. Buat Akun Login Admin Sales & Direktur
              </div>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-600">
                <li>Buka menu <strong>Authentication → Users → Add user → Create new user</strong>.</li>
                <li>Buat akun untuk Admin Sales dan akun untuk Direktur/Manajer.</li>
                <li>
                  Agar akun Admin memiliki izin upload, jalankan query ini di SQL Editor:
                  <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
{`update public.profiles
set role = 'admin_sales', full_name = 'Admin Sales'
where email = 'email_admin_anda@perusahaan.com';`}
                  </pre>
                </li>
              </ol>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <CheckCircle2 className="h-4 w-4 text-rose-600" />
                4. Pasang .env.local & Muat Data Awal
              </div>
              <p className="mt-2 text-slate-600">
                Salin <code>app/.env.example</code> menjadi <code>app/.env.local</code>, isi URL dan Key Supabase, restart server <code>npm run dev</code>, lalu login sebagai Admin Sales dan klik tombol <strong>&ldquo;Import Data Historis Awal (Agu–Des 2026)&rdquo;</strong> di halaman Upload (atau jalankan <code>npm run seed</code>).
              </p>
            </div>
          </div>

          {configured && (
            <div className="mt-6">
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                Lanjut ke Halaman Login
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
