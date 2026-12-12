import LoginForm from "@/components/LoginForm";
import Logo from "@/components/Logo";

export const metadata = {
  title: "Masuk",
};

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

        <p className="sub">Grafik, detail transaksi, dan export rapi — data langsung dari Drivebase.</p>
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
        </div>
      </section>
    </main>
  );
}
