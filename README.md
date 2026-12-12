# SalesDeck

Dashboard penerima data penjualan yang **dikirim** dari command di
Drivebase. SalesDeck hanya **menerima** dan **menampilkan** data — ia
tidak bisa mengirim balik apa pun ke Drivebase, dan hapus di SalesDeck
hanya menghapus **salinan data terkirim**, bukan data asli di Drivebase.

```
Drivebase command (tombol Kirim)
        │  server Drivebase menjalankan ulang SQL, hasil masuk ke tabel sales_data
        ▼
   sales_data  ──GET /api/sales/data──▶  SalesDeck (grafik + tabel + export)
        ▲                                        │
        │  kirim ulang = data pulih              │ hapus = soft delete
        └────────────────────────────────────────┘
```

## Fitur

- **Dashboard** — statistik (total, transaksi, rata-rata, hari terbaik),
  filter **per bulan**, grafik dengan pilihan bentuk: **Garis / Area /
  Batang** (dengan tooltip), rincian per kategori, transaksi terbaru.
- **Detail Transaksi** — tabel lengkap dengan pencarian, filter bulan,
  paginasi, dan **export Excel (.xlsx) & CSV** yang rapi (kolom terukur,
  angka tetap angka, ada autofilter).
- **Hapus per bulan** — bukan lagi hanya "hapus semua": pilih bulan lalu
  **Hapus data <bulan>**. Tetap hanya menyentuh salinan SalesDeck.
- **Proyek** — kartu project + tambah project (`id_project` manual).
- **Kelola Akun** (opsional, butuh `DATABASE_URL`) — buat akun untuk
  anggota lain dengan role `admin` atau `staff`. Staff hanya bisa melihat
  & export; admin bisa mengelola.
- **Pengaturan** — ganti password sendiri, tes koneksi ke Drivebase,
  panduan token.

## Arsitektur singkat

- Data penjualan **tidak disimpan di SalesDeck** — dibaca lewat API
  Drivebase (`/api/sales/*`) yang dilindungi token bersama. Arah aliran
  tetap satu: Drivebase → SalesDeck.
- Akun (opsional) disimpan di tabel `sd_users` pada database **SalesDeck
  sendiri** (`DATABASE_URL` — boleh project Neon terpisah, tidak wajib
  sama dengan database Drivebase). Repo Drivebase tidak disentuh.
- Setiap baris terikat ke project lewat `id_project` literal di SQL
  (mis. `'coratcoret' AS id_project`).
- Hapus di SalesDeck = soft delete salinan. Kirim ulang dari Drivebase
  memulihkan baris.

## Env vars

| Var | Wajib | Isi |
| --- | --- | --- |
| `DRIVEBASE_URL` | ya | URL deployment Drivebase, mis. `https://drivebase-xxx.vercel.app` |
| `SALESDECK_TOKEN` | ya | Bearer token — **harus sama** dengan `SALESDECK_API_TOKEN` di Drivebase |
| `SALESDECK_USERNAME` | ya | Username login (default `admin`) |
| `SALESDECK_PASSWORD` | ya | Password login (default `salesdeck123`) — ganti di production |
| `SALESDECK_SECRET` | ya | Secret HMAC cookie sesi (`openssl rand -hex 32`) |
| `DATABASE_URL` | tidak | Postgres (mis. Neon baru) untuk multi-akun. Kosong = satu akun dari env. |

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local   # isi DRIVEBASE_URL dulu
npm run dev
```

## Deploy ke Vercel

1. Import repo `azriel-ae/SalesDeck` di Vercel (framework Next.js
   terdeteksi otomatis).
2. Set env vars di atas (Production + Preview).
3. Deploy — selesai.

Dengan token default (`salesdeck-dev-token`) kedua aplikasi sudah
terhubung tanpa konfigurasi tambahan, tapi **ganti token, password, dan
secret di kedua sisi sebelum dipakai serius**.

## Cara pakai

1. Masuk dengan username + password.
2. Pilih project, klik **Lihat Data**, pilih **bulan** jika mau fokus
   per bulan.
3. Ganti bentuk grafik lewat **Garis / Area / Batang**.
4. Buka **Detail Transaksi** untuk tabel penuh, cari, filter bulan, lalu
   **Excel / CSV** untuk export.
5. Hapus per bulan dari Dashboard (pilih bulan → **Hapus data <bulan>**),
   atau per baris dari Detail Transaksi. Semua hanya menyentuh salinan
   SalesDeck — kirim ulang dari Drivebase memulihkannya.
6. Mau kasih akses ke orang lain? Isi `DATABASE_URL` lalu buka **Kelola
   Akun** dan buat akun `staff`/`admin`.
