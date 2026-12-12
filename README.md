# SalesDeck

Dashboard penerima data penjualan yang dikirim dari command di Drivebase.
Arah aliran data satu arah: **Drivebase → SalesDeck**. Hapus di SalesDeck
hanya menghapus salinan terkirim — data asli di Drivebase aman, kirim
ulang akan memulihkan baris.

## Fitur

- **Dashboard** — statistik, filter per bulan, grafik Garis / Area / Batang,
  rincian kategori, transaksi terbaru.
- **Detail Transaksi** — tabel lengkap: cari, filter, paginasi, export
  Excel (.xlsx) & CSV.
- **Proyek** — kartu project + tambah project.
- **Kelola Akun** — multi-akun `admin` / `staff` (butuh `DATABASE_URL`).
- **Pengaturan** — ganti password sendiri, tes koneksi ke Drivebase.

## Database akun (sd_users)

Buat **project baru di Drivebase** khusus untuk SalesDeck, salin
connection string-nya, lalu tempel sebagai `DATABASE_URL` di Vercel
project SalesDeck (**Settings → Environment Variables**) dan redeploy.
Tabel `sd_users` dibuat otomatis saat halaman Kelola Akun dibuka.

## Env vars

| Var | Isi |
| --- | --- |
| `DRIVEBASE_URL` | URL deployment Drivebase |
| `SALESDECK_TOKEN` | token bersama — sama dengan `SALESDECK_API_TOKEN` di Drivebase |
| `SALESDECK_SECRET` | secret cookie sesi (`openssl rand -hex 32`) |
| `DATABASE_URL` | connection string Postgres untuk akun (opsional) |

Login admin diatur lewat `SALESDECK_USERNAME` / `SALESDECK_PASSWORD`.

## Menjalankan lokal

```bash
npm install
npm run dev
```

## Deploy ke Vercel

1. Import repo ini di Vercel (framework Next.js terdeteksi otomatis).
2. Set env vars di atas (Production + Preview).
3. Deploy — selesai.

## Cara pakai

1. Masuk dengan username + password.
2. Pilih project, klik **Lihat Data**, pilih bulan bila perlu.
3. Ganti bentuk grafik lewat **Garis / Area / Batang**.
4. Buka **Detail Transaksi** untuk tabel penuh dan export.
5. Mau kasih akses ke orang lain? Aktifkan `DATABASE_URL` lalu buka
   **Kelola Akun**.
