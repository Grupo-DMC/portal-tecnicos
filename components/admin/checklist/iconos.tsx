import type { ReactNode } from "react";

// Los íconos del Checklist de la demo (CK_IC e IC de panel-operacion.html).

const svg = (d: ReactNode) => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

export const CKI = {
  /** El agarrador va sin la clase `i`: se pinta relleno (.ck-grip svg). */
  grip: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </svg>
  ),
  clone: svg(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  del: svg(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />),
  x: svg(<path d="M6 6l12 12M18 6 6 18" />),
  up: svg(<path d="m6 15 6-6 6 6" />),
  down: svg(<path d="m6 9 6 6 6-6" />),
  lock: svg(
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  phone: svg(
    <>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </>
  ),
  chev: svg(<path d="m6 9 6 6 6-6" />),
  plus: svg(<path d="M12 5v14M5 12h14" />),
  info: svg(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  check: svg(<path d="m5 12.5 4.5 4.5L19 7.5" />),
  search: svg(
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
};
