import Link from "next/link";

/** Un aviso vacío del panel (tp-empty) con el enlace para volver. */
export default function Vacio({ titulo, texto, href, enlace }: { titulo: string; texto?: string; href: string; enlace: string }) {
  return (
    <div className="tp-empty">
      <b>{titulo}</b>
      {texto}
      <Link className="btn-out sm" href={href}>
        {enlace}
      </Link>
    </div>
  );
}
