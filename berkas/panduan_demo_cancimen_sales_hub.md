# Panduan & Skrip Demo — Cancimen Sales Hub & Analytics

Dokumen ini berisi panduan langkah demi langkah, narasi penjelasan demo, urutan uji coba upload multi-file, serta penjelasan fungsi setiap modul pada aplikasi **Cancimen Sales Hub & Analytics (Fase 1 MVP)**.

---

## 0. Persiapan 1 Menit Sebelum Mulai Demo

1. **Server Lokal / Link Online Aktif:**
   * Lokal di laptop: buka terminal di folder `app/`, jalankan `npm run dev`, lalu buka `http://localhost:3000`.
   * Online (Vercel): buka URL aplikasi Anda.
2. **Siapkan 2 Jendela Browser Berdampingan:**
   * **Browser Utama:** login dengan akun **Admin Sales** (`admin@cancimen.local`) di `/dashboard` (kondisi awal sebelum klik *"Muat Data Historis Awal"*, sehingga `TOTAL SELL IN` masih `Rp 0`).
   * **Jendela Incognito / Private:** buka `/login` dan siapkan akun **Direktur** (`direktur@cancimen.local`).
3. **Siapkan File Bahan di Folder Project:**
   * `daftar_pesanan_penjualan_ptantabogapanga_261207110805.xlsx` *(PO Accurate 1–7 Des 2026)*
   * `data sell in agustus-nov.xlsx` *(Rekap PO & Faktur Agu–Nov 2026)*
   * `1-30 NOV IDM.xlsx` *(Sell Out Indomaret Nov 2026)*
   * `detail_performance_Selling_Out_Value_BRANCH_NASIONAL_All_Store_SNACK_FAST_FOOD_All_Item_A-0753_2026-11-01_sd_2026-11-30 (1).csv` *(CSV B2B Alfamart Makarociz 130.615 baris)*
   * `1-30 nov ALFA.xlsx` *(Excel gabungan B2B Alfamart MC + Cancimen 810.167 baris)*

> **Catatan Reset Demo:** Jika sebelumnya Anda sudah mengklik *"Muat Data Historis Awal"* atau sempat menguji upload, masuk ke **Master & Riwayat → Riwayat Upload**, lalu klik **Rollback** pada batch yang ingin dihapus agar Dashboard kembali ke kondisi awal sebelum presentasi.

---

## 1. Skrip Demo Cepat (Durasi ±5 Menit)

### Bagian 1 — Pembukaan: Masalah & Tujuan Sistem (±30 detik)
**Posisi Layar:** `/dashboard` (Akun Admin Sales).

> "Ini adalah **Cancimen Sales Hub & Analytics**. Masalah yang mau dipecahkan simpel: selama ini rekap penjualan harus tarik file terpisah dari Accurate, portal B2B Indomaret, dan B2B Alfamart, lalu digabung manual pakai Excel VLOOKUP dan Pivot sampai file-nya puluhan MB dan makan waktu 2–3 jam.
>
> Di sistem web ini, prosesnya dipotong jadi hitungan menit. Aksesnya wajib login dengan 2 role: **Admin Sales** (untuk upload & olah data) dan **Direktur/Manajer** (khusus pantau dashboard & export laporan).
>
> Di kondisi awal ini, database baru terisi rekap historis dari file `sales lpd.xlsx` 2025–2026 (`Rp 16,54 M`), sementara data transaksi PO Sell In-nya masih **`Rp 0`**."

---

### Bagian 2 — Demo Smart Upload File Mentah Accurate (±1,5 menit)
**Aksi Klik:**
1. Klik menu **`Upload Data`**.
2. Biarkan dropdown pada **`Deteksi Otomatis (Disarankan)`**.
3. Pilih **`daftar_pesanan_penjualan_ptantabogapanga_261207110805.xlsx`**.

**Narasi Saat Preview Validasi Muncul (< 0,5 detik):**
> "Admin tidak perlu merapikan Excel-nya lebih dulu. File export asli dari Accurate ini formatnya berhalaman-halaman (6 halaman), penuh *merged cell*, plus header dan footer berulang di setiap halaman.
>
> Sistem otomatis mengenali ini sebagai **Accurate PO/SO**, membuang 61 baris header/footer, dan menyisakan **115 PO** periode `1–7 Des 2026` senilai **Rp 925,66 Juta**."

*(Tunjuk kotak info peringatan & baris `SO.2026.12.00009` di tabel preview)*
> "Bahkan di file Accurate asli ini ada kasus nyata: nomor PO `1SZ1POK26009` terpotong oleh batas halaman dan sisa 3 digitnya `942` nyasar ke halaman berikutnya. Parser kita mendeteksi dan menyambungkannya otomatis kembali menjadi **`1SZ1POK26009942`**."

**Aksi Klik:**
4. Klik **`Simpan ke Database`** → tunggu kotak hijau notifikasi sukses → klik **`Dashboard`**.

**Narasi Perubahan di Dashboard:**
> "Begitu disimpan, angka di Dashboard langsung berubah: **`TOTAL SELL IN`** naik dari `Rp 0` menjadi **`Rp 925,66 Jt`**, status PO langsung terlihat (**`71 Terproses`** dan **`44 Proses/Menunggu`**), batang bulan **Des** muncul di grafik tren, dan tab **`Sell In PO (Accurate)`** di tabel bawah terisi."

---

### Bagian 3 — Demo Data Historis Lengkap, SKU, & JTD/JTJ (±1,5 menit)
**Aksi Klik:**
1. Klik tombol oranye **`Muat Data Historis Awal`** di banner kuning atas Dashboard → tunggu ±3–5 detik sampai banner hilang dan seluruh kartu/grafik menyala.

**Narasi Sambil Scroll dari Atas ke Bawah:**
1. **Kartu KPI & Grafik Tren:**
   > "Sekarang seluruh paket data Agu–Des 2026 langsung terisi (**±Rp 14,52 M** Sell In PO, **203.983 Pcs** Sell Out ritel). Grafik ini membandingkan barang masuk (**Sell In**) dengan penyerapan ke konsumen (**Sell Out**) untuk memantau stok."
2. **Klik tombol `Harian Ritel (30h)` di kanan atas grafik tren:**
   > "Untuk memantau penjualan harian Indomaret vs Alfamart sepanjang November, tinggal klik tab harian ini."
3. **Top 10 DC & Performa per SKU:**
   > "Manajemen langsung bisa melihat 10 DC terbesar (tab **Indomaret** & **Alfamart**) serta kontribusi penjualan per varian rasa Cancimen dan Makarociz."
4. **Panel `Monitoring JTD & JTJ Alfamart` (Highlight Utama):**
   > "Ini bagian yang biasanya paling berat di Excel karena file mentah B2B Alfamart ratusan ribu baris. Sistem otomatis menghitung **JTD** (toko unik yang mendisplay produk) vs **JTJ** (toko unik yang mencatat penjualan `> 0`) per DC.
   >
   > Contohnya Cancimen November **72,9%** (**8.519** laku dari **11.692** toko terdisplay). Filternya bisa langsung diganti ke **Mingguan (`W1–W5`)**, pindah ke **Makarociz**, atau per kode **PLU**."
5. **Menu Admin Lain (30 detik):**
   * **`Distributor & Target`**: *"Untuk input cepat rekap bulanan dan target distributor daerah sebelum file mentahnya seragam."*
   * **`Master & Riwayat`**: *"Untuk mapping Alias Pelanggan (supaya variasi penulisan nama dari Accurate masuk ke channel yang benar) dan Riwayat Upload dengan tombol **Rollback**."*

---

### Bagian 4 — Demo Tampilan Direktur (*View-Only*) & Export PDF (±1 menit)
**Aksi Klik:**
1. Pindah ke jendela **Incognito** → login menggunakan **`direktur@cancimen.local`**.

**Narasi:**
> "Ini tampilan jika yang login adalah **Direktur/Manajer**. Sistem wajib login dan khusus role ini tampilannya murni **View-Only** — menu Upload, Distributor, dan Master otomatis hilang agar aman dari salah ubah data."

**Aksi Klik:**
2. Tekan **`F12`** → aktifkan **Toggle Device Toolbar (HP/Tablet)** untuk memperlihatkan tampilan responsif di HP.
3. Klik **`Export PDF`** lalu buka file PDF hasil unduhannya (2 halaman: KPI + rekap Jan–Des, serta tabel JTD/JTJ per DC).

---

### Bagian 5 — Penutup & Roadmap Fase 2 (±15 detik)
> "Yang kita lihat sekarang adalah **Fase 1 (MVP Inti)** untuk otomasi rekap Sell In, Sell Out, dan JTD/JTJ. Untuk **Fase 2** berikutnya siap ditambah 3 modul operasional: **Tracker Status PO & Piutang jatuh tempo (H-3)**, **Log Retur/Klaim/DBA FP/PPh 23**, dan **Katalog Price List SKU** untuk cek harga cepat dari HP."

---

## 2. Urutan Uji Coba Upload Bertahap Semua File (Tanpa Tombol Seed)

Jika Anda ingin menguji fitur **Upload Data** untuk seluruh file bahan satu per satu mulai dari kondisi kosong (`TOTAL SELL IN = Rp 0`, `Qty Ritel = 0 Pcs`) sampai penuh 100%, ikuti urutan berikut:

| Urutan | File yang Di-upload | Setting Dropdown | Hasil Preview | Perubahan yang Terlihat di Dashboard |
| :---: | :--- | :--- | :--- | :--- |
| **#1** | `daftar_pesanan_penjualan_ptantabogapanga_261207110805.xlsx` | `Deteksi Otomatis` | `115 PO` (`1–7 Des 2026`), PO terpotong otomatis jadi `1SZ1POK26009942` | `TOTAL SELL IN` naik dari `Rp 0` → **`Rp 925,66 Jt`**, lencana `71 Terproses` & `44 Proses/Menunggu`, batang **Des** muncul. |
| **#2** | `data sell in agustus-nov.xlsx` | `Deteksi Otomatis` *(baca `PO PERBULAN`)* | `1.601 PO` (`Agu–Nov 2026`, `Rp 13,59 M`) | `TOTAL SELL IN` naik menjadi **`±Rp 14,52 M`**, batang **Agu–Nov** muncul lengkap di grafik. |
| **#3** | `data sell in agustus-nov.xlsx` *(file sama)* | Pilih manual **`Accurate Faktur Penjualan (.xlsx)`** *(baca `faktur penjualan`)* | `1.324 Faktur` (`Rp 11,22 M`) | Angka kecil **`Faktur: Rp 0`** di kartu Sell In berubah menjadi **`Faktur: Rp 11,22 M`**. |
| **#4** | `1-30 NOV IDM.xlsx` | `Deteksi Otomatis` | `3.544` baris (`62 DC`, `2 SKU`, `154.361 Pcs`, `Rp 2,76 M`) | `Qty Ritel` naik ke **`154.361 Pcs`**, **`Harian Ritel (30h)`** aktif, **Top 10 DC Indomaret** & **2 SKU Cancimen** muncul. |
| **#5** | `detail_performance_...csv` *(opsional)* | `Deteksi Otomatis` | `130.615` baris → `840` harian + `336` JTD/JTJ (`Rp 171,26 Jt`, `12.639 Pcs`, ~2 detik) | `Qty Ritel` naik ke **`167.000 Pcs`**, tab **Alfamart** di Top 10 DC & JTD **Makarociz (`4.546 / 3.128`)** muncul. *(Catatan: karena CSV ini hanya Makarociz, rekap Alfamart Nov sementara tampil Rp 171,26 Jt sampai langkah #6).* |
| **#6** | `1-30 nov ALFA.xlsx` *(atau klik **"Muat Data Historis Awal"**)* | `Deteksi Otomatis` *(streaming ~25–35 detik untuk 810.167 baris)* | `810.167` baris → `2.520` harian + `840` JTD/JTJ (`Rp 820,7 Jt`, `49.622 Pcs`) | `Qty Ritel` genap **`203.983 Pcs`**, rekap Alfamart Nov utuh **`Rp 820,7 Jt`**, semua **5 SKU** & **JTD/JTJ Cancimen (`72,9%` — `8.519 / 11.692`)** terisi penuh. |

> **File yang tidak untuk `/upload`:** `sales lpd.xlsx` (51,3 MB) adalah workbook rekap PivotTable & Power Pivot, bukan file transaksi mentah. Datanya sudah masuk otomatis lewat migrasi SQL awal (`002_seed_masters_and_lpd.sql`).

---

## 3. Penjelasan Tab `Distributor & Target` (`/distributor-target`)

### Fungsi Utama
* Sebagai **jembatan transisi pengganti ketik manual di sheet `laporan` (`sales lpd.xlsx`)** khusus untuk **Distributor Daerah** (DBA, APS, Dios, ADM, Cakra, Weilixindo, Arjuna) yang format file mentahnya belum seragam.
* Kolom `Target [Tahun] (Rp)` digunakan untuk mengisi target tahunan, sedangkan kolom `Jan–Des` diisi total *Sell Out* bulanan dalam Rupiah penuh.
* Untuk **Indomaret** & **Alfamart**, tidak perlu diketik manual di tab ini — cukup upload file di menu **Upload Data** maka nilainya otomatis tersinkronisasi.

### Dampak ke Dashboard & PDF Setelah Klik `Simpan Perubahan`
Perubahan angka di halaman ini langsung memperbarui **6 bagian**:
1. **Kartu KPI `TOTAL SELL OUT`:** Total Sell Out tahun/bulan terpilih ikut berubah.
2. **Kartu KPI `PENCAPAIAN TARGET DIST.`:** Nilai Realisasi, Target (untuk filter 1 bulan = `Target Tahunan ÷ 12`), Persentase Pencapaian (`%`), dan Selisih (`vs target`) otomatis dihitung ulang.
3. **Grafik `Tren Sell In vs Sell Out`:** Titik pada garis merah `Sell Out` di bulan terkait langsung berubah.
4. **Grafik Donut `Kontribusi Channel`:** Persentase kontribusi **Distributor Daerah** ikut menyesuaikan.
5. **Tabel Rekap Bulanan Otomatis (tab `Sell Out`):** Angka bulanan, `Total`, `Target`, dan `Ach %` per distributor langsung ter-update.
6. **File `Export PDF`:** Laporan PDF otomatis memakai angka & target terbaru.

*(Tab ini tidak memengaruhi `TOTAL SELL IN`, `Qty Ritel Pcs`, `Top 10 DC`, `Performa SKU`, dan `JTD/JTJ Alfamart`.)*

---

## 4. Lampiran FAQ (Tanya-Jawab Cepat Saat Demo)

* **Apa kepanjangan "LPD" yang muncul di dropdown nilai?**
  Istilah `"Nilai LPD"` merujuk pada file acuan `sales lpd.xlsx` milik perusahaan (umumnya di distribusi FMCG berarti *Laporan Penjualan Distributor*). Mode ini menampilkan angka persis sesuai laporan Excel yang berjalan, sedangkan opsi **`Est. Inc. PPN 11%`** mengonversi nilai transaksi Alfamart non-Batam ke estimasi harga termasuk PPN.
* **Kenapa CSV Alfamart 130.615 baris diringkas jadi 840 baris saat disimpan?**
  Sekitar ~92,5% baris hariannya bernilai `0` dan datanya bertingkat per toko per hari. Sistem menghitung JTD & JTJ terlebih dahulu dari seluruh 4.546 toko (`336` baris JTD/JTJ mingguan & bulanan), lalu meringkas omzet hariannya per `28 DC × 30 hari = 840 baris` agar database hemat dan grafik instan tanpa mengubah total rupiah sedikit pun.
* **Bagaimana jika Admin tidak sengaja upload file bulan yang sama dua kali?**
  Sistem menggunakan *upsert* berbasis kunci unik (Nomor SO, Nomor Faktur, Tanggal+Channel+DC+SKU, Periode JTD), sehingga data diperbarui tanpa pernah menjadi ganda (*double*).
* **Apakah bisa dibuka dari HP di luar kantor?**
  Bisa — setelah folder `app/` di-deploy ke **Vercel** dan dihubungkan ke **Supabase**, aplikasi langsung online dengan URL HTTPS yang wajib login.
