import { Esqueleto, Sk, SkBarras, SkDatos, SkKpis, SkListado } from "@/components/ui/Skeleton";

// La ficha del mall mientras carga, con la grilla de la demo: Sus tiendas (8),
// Clientes y Visitas por mes (4), Historial (12).
export default function Loading() {
  return (
    <Esqueleto etiqueta="Mall" className="wrap cd md">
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
          <Sk w={100} h={40} r={10} />
          <Sk w={220} h={40} r={10} />
        </div>
      </div>
      <SkKpis n={5} />
      <div className="pv-grid">
        <section className="pv-card s8" style={{ minHeight: 320 }}>
          <Sk w="40%" h={18} r={6} />
          <div style={{ marginTop: 16 }}>
            <SkDatos n={6} />
          </div>
        </section>
        <section className="pv-card s4" style={{ minHeight: 320 }}>
          <Sk w="50%" h={18} r={6} />
          <div style={{ marginTop: 16 }}>
            <SkDatos n={3} />
          </div>
          <div style={{ marginTop: 16 }}>
            <SkBarras n={12} alto={110} />
          </div>
        </section>
        <section className="pv-card s12">
          <SkListado pestanas={0} filas={6} columnas={[14, 14, 26, 18, 16, 12]} />
        </section>
      </div>
    </Esqueleto>
  );
}
