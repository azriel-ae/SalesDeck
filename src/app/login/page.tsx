import LoginForm from "@/components/LoginForm";
import Logo from "@/components/Logo";

export const metadata = {
  title: "Masuk",
};

function ChartIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8" />
    </svg>
  );
}

export default function LoginPage() {
  return (
    <main className="login-grid">
      <section className="login-hero">
        <div className="brand">
          <Logo size={38} /> SalesDeck
        </div>

        <h1>
          Pantau penjualan <em>tanpa</em> spreadsheet.
        </h1>

        <ul className="points">
          <li>
            <span className="pt-ico"><ChartIcon /></span>
            <span>
              <b>Grafik siap pakai</b>
              Total, tren naik-turun, dan rincian per kategori — pilih bentuk garis, area,
              atau batang.
            </span>
          </li>
          <li>
            <span className="pt-ico">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5v11M7.5 10 12 14.5 16.5 10"/><path d="M4.5 17.5v1.2A1.8 1.8 0 0 0 6.3 20.5h11.4a1.8 1.8 0 0 0 1.8-1.8v-1.2"/></svg>
            </span>
            <span>
              <b>Export rapi</b>
              Detail transaksi bisa diekspor ke Excel (.xlsx) atau CSV — kolom dan angka
              terformat.
            </span>
          </li>
          <li>
            <span className="pt-ico">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c.7-3.2 2.9-5 5.5-5s4.8 1.8 5.5 5"/><path d="M16 11.2a3 3 0 1 0 2-5.3M17.2 19.5c-.2-1.7-.7-3.1-1.5-4.2 2.6-.5 4.8 1.2 4.8 4.2"/></svg>
            </span>
            <span>
              <b>Multi-akun</b>
              Buat akun staff untuk anggota tim — mereka lihat data, kamu yang mengelola.
            </span>
          </li>
          <li>
            <span className="pt-ico">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/></svg>
            </span>
            <span>
              <b>Target &amp; laporan bulanan</b>
              Pasang target per bulan dan unduh rekap penjualan siap laporan.
            </span>
          </li>
        </ul>

        <div className="foot">
          SalesDeck hanya menerima data dari Drivebase — penghapusan di sini tidak
          menyentuh data asli.
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="brand" style={{ color: "var(--ink)", fontSize: 16, fontWeight: 700 }}>
            <Logo size={34} />
            SalesDeck
          </div>
          <h2>Selamat datang kembali</h2>
          <p className="lede">Masuk untuk melihat data penjualan terbaru.</p>
          <LoginForm />
          <p className="login-foot">
            Akun dibuat oleh admin di halaman Kelola Akun.
          </p>
        </div>
      </section>
    </main>
  );
}
