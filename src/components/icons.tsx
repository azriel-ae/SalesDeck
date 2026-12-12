import type { ReactNode, SVGProps } from "react";

/** Tiny hand-rolled icon set — one stroke weight, 24px grid. */

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 18, ...rest }: P & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    />
  );
}

export const IconGrid = (p: P) =>
  base({ ...p, children: <>
    <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
    <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
    <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
  </> });

export const IconReceipt = (p: P) =>
  base({ ...p, children: <>
    <path d="M5 3h14v18l-2.4-1.6L14.2 21l-2.2-1.6L9.8 21l-2.4-1.6L5 21V3z" />
    <path d="M9 8h6M9 12h6M9 16h3" />
  </> });

export const IconFolder = (p: P) =>
  base({ ...p, children: <>
    <path d="M3 7a2 2 0 0 1 2-2h4l2.2 2.6h7.3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
  </> });

export const IconUsers = (p: P) =>
  base({ ...p, children: <>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.5 19.5c.7-3.2 2.9-5 5.5-5s4.8 1.8 5.5 5" />
    <path d="M16 11.2a3 3 0 1 0 2-5.3M17.2 19.5c-.2-1.7-.7-3.1-1.5-4.2 2.6-.5 4.8 1.2 4.8 4.2" />
  </> });

export const IconCog = (p: P) =>
  base({ ...p, children: <>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.8v2.5M12 18.7v2.5M4.3 12H1.8M22.2 12h-2.5M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18" />
  </> });

export const IconLogout = (p: P) =>
  base({ ...p, children: <>
    <path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9" />
    <path d="M15 8l4 4-4 4M19 12H9" />
  </> });

export const IconPlus = (p: P) =>
  base({ ...p, children: <path d="M12 5v14M5 12h14" /> });

export const IconRefresh = (p: P) =>
  base({ ...p, children: <>
    <path d="M20 12a8 8 0 1 1-2.6-5.9" />
    <path d="M20 3.5V8h-4.5" />
  </> });

export const IconDownload = (p: P) =>
  base({ ...p, children: <>
    <path d="M12 3.5v11M7.5 10 12 14.5 16.5 10" />
    <path d="M4.5 17.5v1.2A1.8 1.8 0 0 0 6.3 20.5h11.4a1.8 1.8 0 0 0 1.8-1.8v-1.2" />
  </> });

export const IconSearch = (p: P) =>
  base({ ...p, children: <>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="m15.5 15.5 5 5" />
  </> });

export const IconTrash = (p: P) =>
  base({ ...p, children: <>
    <path d="M4 6.5h16M9.5 6.5V4.8c0-.7.6-1.3 1.3-1.3h2.4c.7 0 1.3.6 1.3 1.3v1.7" />
    <path d="M6.5 6.5 7.4 20a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-13.5" />
    <path d="M10 10.5v7M14 10.5v7" />
  </> });

export const IconCalendar = (p: P) =>
  base({ ...p, children: <>
    <rect x="3.5" y="5" width="17" height="16" rx="2" />
    <path d="M3.5 9.5h17M8 2.8V6M16 2.8V6" />
  </> });

export const IconX = (p: P) =>
  base({ ...p, children: <path d="M6 6l12 12M18 6 6 18" /> });

export const IconCopy = (p: P) =>
  base({ ...p, children: <>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
  </> });

export const IconCheck = (p: P) =>
  base({ ...p, children: <path d="m4.5 12.5 5 5 10-11" /> });

export const IconAlert = (p: P) =>
  base({ ...p, children: <>
    <path d="M12 3.8 2.8 20h18.4L12 3.8z" />
    <path d="M12 10v4.5M12 17.2v.3" />
  </> });

export const IconWallet = (p: P) =>
  base({ ...p, children: <>
    <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18v2" />
    <rect x="3" y="7.5" width="18" height="13" rx="2.5" />
    <circle cx="16.5" cy="14" r="1.2" />
  </> });

export const IconChart = (p: P) =>
  base({ ...p, children: <path d="M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8" /> });

export const IconTable = (p: P) =>
  base({ ...p, children: <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M3.5 9.5h17M3.5 15h17M9.5 9.5V19.5M15 9.5V19.5" />
  </> });

export const IconMenu = (p: P) =>
  base({ ...p, children: <path d="M4 7h16M4 12h16M4 17h16" /> });

export const IconEye = (p: P) =>
  base({ ...p, children: <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </> });

export const IconArrowUp = (p: P) =>
  base({ ...p, children: <path d="M12 19V5M6 11l6-6 6 6" /> });

export const IconArrowDown = (p: P) =>
  base({ ...p, children: <path d="M12 5v14M6 13l6 6 6-6" /> });

export const IconLink = (p: P) =>
  base({ ...p, children: <>
    <path d="M10 14a4.5 4.5 0 0 0 6.4.4l2.6-2.6a4.5 4.5 0 0 0-6.4-6.4l-1.3 1.3" />
    <path d="M14 10a4.5 4.5 0 0 0-6.4-.4L5 12.2a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3" />
  </> });

export const IconSend = (p: P) =>
  base({ ...p, children: <>
    <path d="M21 3 3 10.5l7 3 3 7L21 3z" />
    <path d="M10 13.5 21 3" />
  </> });

export const IconTarget = (p: P) =>
  base({ ...p, children: <>
    <circle cx="12" cy="12" r="8.6" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.4" />
  </> });

export const IconFlag = (p: P) =>
  base({ ...p, children: <>
    <path d="M5 21V3.8" />
    <path d="M5 4.5h13.5l-2.8 4 2.8 4H5" />
  </> });

export const IconTrophy = (p: P) =>
  base({ ...p, children: <>
    <path d="M7 4h10v6a5 5 0 0 1-10 0V4z" />
    <path d="M7 5.5H4.5v1.8a3 3 0 0 0 3 3M17 5.5h2.5v1.8a3 3 0 0 1-3 3" />
    <path d="M12 15v3.5M8.5 20.5h7" />
  </> });

export const IconContact = (p: P) =>
  base({ ...p, children: <>
    <circle cx="12" cy="12" r="8.6" />
    <circle cx="12" cy="9.5" r="2.9" />
    <path d="M6.8 17.4c.9-2.6 2.9-4 5.2-4s4.3 1.4 5.2 4" />
  </> });
