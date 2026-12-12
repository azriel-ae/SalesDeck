/**
 * Logo SalesDeck — tumpukan kartu (deck) dengan grafik penjualan naik
 * di kartu depan. Dipakai di sidebar, halaman login, dan favicon.
 */
export default function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      style={{ flex: "none", display: "block" }}
    >
      <rect width="64" height="64" rx="15" fill="#0e1512" />
      <g transform="rotate(-13 27.5 33)">
        <rect
          x="15"
          y="16"
          width="25"
          height="34"
          rx="5.5"
          fill="#123729"
          stroke="#1c7d5a"
          strokeWidth="2.5"
        />
      </g>
      <rect
        x="20"
        y="15"
        width="25"
        height="34"
        rx="5.5"
        fill="#173f2f"
        stroke="#219a72"
        strokeWidth="2.5"
      />
      <g transform="rotate(13 39 32)">
        <rect x="26.5" y="15" width="25" height="34" rx="5.5" fill="#16855c" />
        <rect x="31" y="39" width="3.8" height="5" rx="1.3" fill="#fffdf8" />
        <rect x="36.6" y="34" width="3.8" height="10" rx="1.3" fill="#fffdf8" />
        <rect x="42.2" y="28" width="3.8" height="16" rx="1.3" fill="#fffdf8" />
        <circle cx="44.1" cy="24.5" r="2.2" fill="#f2c94c" />
      </g>
    </svg>
  );
}
