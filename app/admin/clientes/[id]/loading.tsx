import { Esqueleto, Sk, SkDatos, SkKpis, SkListado } from "@/components/ui/Skeleton";

// La ficha del cliente mientras carga, con la grilla de la demo: Actividad (8) y
// Motivos (4); Datos, Marcas y Contactos (4 + 4 + 4); Sus tiendas e Historial (12).
export default function Loading() {
  const tarjeta = (span: number, alto: number, cuerpo: React.ReactNode) => (
    <section className={`pv-card s${span}`} style={{ minHeight: alto }}>
      <Sk w="40%" h={18} r={6} />
      <div style={{ marginTop: 16 }}>{cuerpo}</div>
    </section>
  );
  return (
    <Esqueleto etiqueta="Cliente" className="wrap cd">
      <Sk w={80} h={14} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Sk w={64} h={64} r={18} />
          <div style={{ display: "grid", gap: 10 }}>
            <Sk w={280} h={34} r={10} />
            <Sk w={360} h={13} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Sk w={160} h={40} r={10} />
          <Sk w={140} h={40} r={10} />
        </div>
      </div>
      <SkKpis n={5} />
      <div className="pv-grid">
        {tarjeta(8, 300, <Sk h={180} r={8} />)}
        {tarjeta(4, 300, <SkDatos n={6} />)}
        {tarjeta(4, 260, <SkDatos n={7} />)}
        {tarjeta(4, 260, <SkDatos n={4} />)}
        {tarjeta(4, 260, <SkDatos n={3} />)}
        <section className="pv-card s12">
          <SkListado pestanas={0} filas={6} columnas={[30, 22, 14, 18, 10, 6]} />
        </section>
      </div>
    </Esqueleto>
  );
}
