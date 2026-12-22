# Cancimen Sales Hub & Analytics — Project Concept & Handoff Brief

> **Konteks Singkat:** Proyek sistem web terpisah untuk membantu operasional *solo sales* FMCG produk makanan instan **Cancimen** (distribusi ke ritel modern Indomaret, Alfamart, dan distributor daerah), memotong waktu rekap harian/mingguan dari **berjam-jam menjadi hitungan menit** sekaligus menyajikan dashboard eksekutif bagi Manajer & Direktur.

---

## 1. Gambaran Tampilan & Alur Program (User Flow)

Sistem ini berbasis **Website (Responsive Desktop & Mobile)** dengan **2 sudut pandang pengguna (*Role*)**:

```text
                     ┌────────────────────────────────────────┐
                     │       CANCIMEN SALES HUB & ANALYTICS   │
                     └───────────────────┬────────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
     [Halaman Admin Sales]                          [Dashboard Direktur & Manager]
     • Smart Excel/CSV Importer                     • Kartu KPI (Sell In, Sell Out, %)
     • Input Cepat Transaksi/PO                     • Grafik Tren Sell In vs Sell Out
     • Tracker Retur & Klaim                        • Performa Indomaret vs Alfamart
     • Repositori Dokumen/Pajak & Price List        • Tombol Export PDF Laporan
```

### A. Sisi Direktur & Manajer (Dashboard Eksekutif — View Only)
Tampilan bersih dan *to-the-point* saat dibuka dari HP maupun laptop:
* **Kartu Angka Kunci (Top Metrics):**
  * **Total Sell In (Omzet Masuk):** contoh Rp 3,23 Miliar
  * **Total Sell Out (Terjual di Ritel):** contoh 39.161 Pcs/Karton
  * **Pencapaian Target (%):** contoh 85% *(serta metrik internal seperti JTD, JTJ, & Growth)*
* **Grafik Interaktif:**
  * **Tren Sell In vs Sell Out:** Garis perbandingan barang masuk ke ritel vs barang terjual ke konsumen akhir (mendeteksi penumpukan stok di rak/DC).
  * **Perbandingan Channel:** Diagram kontribusi penjualan (*Indomaret vs Alfamart vs Distributor Daerah*).
* **Tabel Rekap Otomatis:**
  * Tabel rekap bulanan (Jan–Des) terisi otomatis dari data yang diunggah tanpa rumus Excel manual, plus opsi **Export PDF Laporan** untuk rapat.

### B. Sisi Admin Sales (Pusat Otomasi)
Kunci utamanya adalah **Smart Excel/CSV Importer**:
* **Alur Sebelumnya (Manual):** Download dari Accurate / portal B2B Indomaret & Alfamart → copy-paste per baris di Excel → buat VLOOKUP & Pivot Table manual → buat grafik manual (*2–3 jam/siklus*).
* **Alur Baru (Otomatis):**
  1. Download data mentah (`CSV`/`Excel`) dari Accurate dan portal B2B ritel.
  2. Klik **"Upload Data Penjualan"** di web *Cancimen Sales Hub*.
  3. Sistem otomatis membaca kolom, membersihkan baris kotor/kosong, menormalkan format, lalu memperbarui grafik & tabel di Dashboard Direktur dalam **~2 menit**.

---

## 2. Fitur Tambahan (Di Luar Monitoring Sell In & Sell Out)

Berdasarkan catatan kerja harian (*sticky notes* `WORK!!` & `DAILY!!`), terdapat **3 modul operasional tambahan** yang paling meringankan beban administrasi:

### 1. Tracker Status PO & Piutang (*PO & Payment Tracker*)
* **Masalah:** Pencatatan status pembayaran pelanggan/ritel (contoh: `Sri rezeki: Lunas (Rp 962.280)` vs `PT FAJAR MITRA INDAH: Belum Lunas`) masih dikelola manual di Excel.
* **Solusi di Web:**
  * Daftar PO dengan filter cepat: **`[Semua]` `[Belum Lunas]` `[Lunas]`**.
  * Pelacakan tanggal jatuh tempo pembayaran (misal tempo ritel 30 hari) dengan penanda warna merah otomatis sejak **H-3** agar penagihan tidak terlewat.

### 2. Log Klaim & Retur B2B (*Retur & Claim Management*)
* **Masalah:** Catatan harian mencakup *B2B Retur Alfa & Idm*, *Retur Klaim*, *Report Klaim weekly all distributor*, *DBA FP*, *PPh 23 Wealixindo & Cakra*, serta *Scan Klaim distributor*. Pemotongan tagihan sepihak oleh ritel sering menyulitkan pencocokan nota.
* **Solusi di Web:**
  * Form input cepat: Nama Toko/Distributor, Jenis Klaim (*Retur / Listing Fee / Promo / PPh 23*), Nilai Potongan, lampiran scan nota, serta status penyelesaian (**`Pending` → `Approved Gudang` → `Selesai`**).

### 3. Katalog Harga & SKU Quick Finder (*Price List Tool*)
* **Masalah:** Kebutuhan *Price list all sku* dan *Price list Update daily* dengan variasi satuan karton (*MC = 2 CTN, S = 1 CTN*) serta skema harga berbeda per ritel/distributor.
* **Solusi di Web:**
  * Halaman referensi harga resmi seluruh varian Cancimen (harga modal, Indomaret, Alfamart, Distributor) yang responsif dibuka cepat lewat HP saat dihubungi *buyer*.

---

## 3. Roadmap Pengembangan Bertahap

* **Fase 1 (MVP Inti — Estimasi 1–2 Minggu):**
  * Autentikasi Login & Role-Based Access (`Admin Sales` vs `Direktur/Manajer` View-Only).
  * Fitur **Upload Excel/CSV mentah** + parser otomatis (*Auto-Pivot*) untuk Sell In & Sell Out.
  * Halaman **Dashboard Direktur** (KPI Cards + Grafik Tren Sell In vs Sell Out + Perbandingan Channel + Tabel Rekap Bulanan + Export PDF).
* **Fase 2 (Operasional Tambahan — Estimasi 1–2 Minggu berikutnya):**
  * Tracker PO & Piutang Ritel (*Lunas / Belum Lunas / Jatuh Tempo*).
  * Modul Pencatatan Retur, PPh 23, DBA FP, & Klaim B2B.
  * Halaman Referensi *Price List* SKU (mobile-friendly).

---

## 4. Lampiran: Konteks Bisnis & Checklist Pertanyaan Sebelum Coding

Agar implementasi di project baru langsung akurat terhadap file nyata perusahaan, kumpulkan jawaban atas poin berikut saat sesi *discovery*:

### Kamus Istilah Operasional (Dari Catatan Harian)
* **Sell In / PO Customer:** Penjualan & pesanan dari Cancimen ke gudang ritel/distributor (biasanya ditarik dari **Accurate**).
* **Sell Out:** Penjualan riil dari rak toko ritel ke konsumen akhir (ditarik berkala dari portal **B2B Alfamart** & **B2B Indomaret**).
* **Report Listing:** Pemantauan biaya sewa slot rak (*listing fee*) ritel baru terhadap performa penjualannya.
* **DBA FP:** Daftar Berita Acara penerimaan barang & kecocokannya dengan Faktur Pajak.
* **PPh 23 (`Wealixindo`, `Cakra`):** Bukti potong pajak 2% atas jasa distribusi/promo dengan mitra distributor.
* **JTD / JTJ / %:** Target & rasio pencapaian internal pada sheet laporan bulanan.

### Pertanyaan Teknis Kunci Sebelum Memulai MVP
1. **Contoh File Mentah:** Dapatkan sampel export asli Excel/CSV dari **Accurate** dan portal **B2B Indomaret & Alfamart** (untuk memetakan nama kolom, sel *merged*, & format tanggal).
2. **Definisi Rumus:** Pastikan rumus persis untuk **JTD**, **JTJ**, **% Target**, dan **Growth** yang selama ini dipakai di Excel.
3. **Granularitas Data:** Apakah data perlu dipecah per **SKU/varian rasa**, per **wilayah/DC**, dan apakah Direktur lebih sering memantau lewat **HP** (*mobile-first*) atau **Laptop**?
4. **Infrastruktur & Keamanan:** Kepastian target domain/hosting (misal Firebase Hosting / Vercel + database & autentikasi) serta siapa saja pemegang akun (`Sales`, `Manajer`, `Direktur`).
