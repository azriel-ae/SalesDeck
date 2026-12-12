/**
 * Mock Drivebase sales API for local UI testing of SalesDeck.
 * Serves /api/sales/projects and /api/sales/data with fake rows.
 */
const http = require("http");

const PROJECT = "coratcoret";
const PRODUK = ["Custom Design", "Logo Paket", "Banner Cetak", "Stiker Vinyl", "Undangan"];
const PELANGGAN = ["warung kak ros", "bengkel abah", "kafe lampu", "laundry mekar", "toko roti", "pribadi"];

function mulberry(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry(20261212);

const rows = [];
// 2026-11-05 .. 2026-12-12, ~1-3 rows per day
for (let d = new Date(2026, 10, 5); d <= new Date(2026, 11, 12); d.setDate(d.getDate() + 1)) {
  const count = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i += 1) {
    const day = new Date(d);
    day.setHours(9 + Math.floor(rand() * 9), Math.floor(rand() * 59));
    const produk = PRODUK[Math.floor(rand() * PRODUK.length)];
    const qty = 1 + Math.floor(rand() * 3);
    const harga = [15000, 25000, 45000, 60000, 85000][Math.floor(rand() * 5)];
    rows.push({
      id: `row-${rows.length + 1}`,
      idProject: PROJECT,
      payload: {
        no_invoice: `INV-${202611 + rows.length}`,
        tanggal: day.toISOString().slice(0, 10),
        pelanggan: PELANGGAN[Math.floor(rand() * PELANGGAN.length)],
        produk,
        qty,
        harga,
        total: qty * harga,
        status: rand() > 0.2 ? "lunas" : "belum",
      },
      createdAt: day.toISOString(),
    });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost:3200");
  const auth = req.headers.authorization ?? "";
  const send = (data) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ success: true, data }));
  };
  const deny = () => {
    res.writeHead(401, { "content-type": "application/json" });
    res.end(JSON.stringify({ success: false, error: { message: "token salah" } }));
  };
  if (!auth.includes("Bearer ")) return deny();

  if (url.pathname === "/api/sales/projects" && req.method === "GET") {
    return send({
      projects: [
        {
          idProject: PROJECT,
          name: "Corat Coret",
          dataCount: rows.length,
          deletedCount: 2,
          lastDataAt: rows[rows.length - 1].createdAt,
          registered: true,
        },
      ],
    });
  }
  if (url.pathname === "/api/sales/projects" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      return send({
        project: {
          idProject: parsed.idProject,
          name: parsed.name ?? "",
          dataCount: 0,
          deletedCount: 0,
          lastDataAt: null,
          registered: true,
        },
      });
    });
    return;
  }
  if (url.pathname === "/api/sales/data" && req.method === "GET") {
    return send({ project: url.searchParams.get("project"), count: rows.length, rows });
  }
  if (url.pathname.startsWith("/api/sales/data/") && req.method === "DELETE") {
    return send({ id: url.pathname.split("/").pop(), deleted: true });
  }
  if (url.pathname === "/api/sales/data" && req.method === "DELETE") {
    return send({ project: url.searchParams.get("project"), deleted: rows.length });
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ success: false, error: { message: "not found: " + url.pathname } }));
});

server.listen(3200, () => console.log("mock drivebase on :3200 with", rows.length, "rows"));
