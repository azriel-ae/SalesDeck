import LoginForm from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <main className="login-wrap">
      <div className="login-card">
        <div className="brand">
          <span className="brand-mark">SD</span> SalesDeck
        </div>
        <h1>Masuk ke dashboard</h1>
        <p className="lede">
          Lihat data penjualan yang dikirim dari command di Drivebase.
        </p>
        <LoginForm />
        <p className="login-foot">
          Hanya menerima data — penghapusan di sini tidak menyentuh
          Drivebase.
        </p>
      </div>
    </main>
  );
}
