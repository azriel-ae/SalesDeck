# SalesDeck

Dashboard penerima data penjualan yang **dikirim** dari command di
Drivebase. SalesDeck hanya **menerima** dan **menampilkan** data — ia
tidak bisa mengirim balik apa pun ke Drivebase, dan hapus di SalesDeck
hanya menghapus **salinan data terkirim**, bukan data asli di Drivebase.

```
Drivebase command (tombol Kirim)
        │  server Drivebase menjalankan ulang SQL, hasil masuk ke tabel sales_data
        ▼
   sales_data  ──GET /api/sales/data──▶  SalesDeck (grafik + tabel)
        ▲                                        │
        │  kirim ulang = data pulih              │ hapus = soft delete
        └────────────────────────────────────────┘
```

## Arsitektur singkat

- **SalesDeck tidak punya database sendiri.** Semua data dibaca lewat API
  Drivebase (`/api/sales/*`) yang dilindungi token bersama, jadi database
  Neon milik Drivebase tetap satu-satunya database di seluruh sistem.
- Setiap baris data terikat ke project lewat `id_project` yang ditulis
  manual (mis. `'coratcoret' AS id_project` di SQL command) — data project
  A tidak akan pernah tercampur ke project B.
- Hapus di SalesDeck = soft delete di tabel `sales_data` saja. Data asli,
  command, dan semuanya di Drivebase tidak tersentuh. Kalau command yang
  sama dikirim ulang dari Drivebase, baris yang terhapus otomatis pulih.

## Env vars

| Var | Isi |
| --- | --- |
| `DRIVEBASE_URL` | URL deployment Drivebase, mis. `https://drivebase-xxx.vercel.app` |
| `SALESDECK_TOKEN` | Bearer token — **harus sama** dengan `SALESDECK_API_TOKEN` di Drivebase |
| `SALESDECK_USERNAME` | Username login dashboard (default `admin`) |
| `SALESDECK_PASSWORD` | Password login dashboard (default `salesdeck123`) — ganti di production |
| `SALESDECK_SECRET` | Secret penandatanganan cookie sesi (`openssl rand -base64 32`) |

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
2. Pilih project di dropdown, klik **Lihat Data**.
3. Grafik **Total Penjualan** (agregat harian) dan **Detail Penjualan**
   (per kategori) terhitung otomatis dari data terkirim.
4. Belum ada project? Klik **+ Tambah project**, tulis `id_project`
   secara manual (harus sama dengan literal di SQL command, mis.
   `coratcoret`), beri nama, simpan.
5. Hapus satu baris dengan tombol hapus di tabel, atau hapus seluruh
   data project dengan **Hapus semua data**. Semua hanya menyentuh
   salinan di SalesDeck — kirim ulang dari Drivebase memulihkannya.
