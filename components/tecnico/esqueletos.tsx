import { Sk } from "@/components/ui/Skeleton";

// Siluetas de carga del panel de técnico: misma forma que cada pantalla, dentro
// del marco (barra y pestañas siguen visibles). Nunca «Cargando…».

function Tarjeta() {
  return (
    <li className="tp-card" aria-hidden="true">
      <span className="tp-when">
        <Sk w={38} h={16} />
        <Sk w={24} h={9} />
      </span>
      <span className="tp-cb">
        <Sk w={130} h={16} r={6} />
        <Sk w="80%" h={15} />
        <Sk w="55%" h={11} />
        <Sk w="65%" h={11} />
      </span>
    </li>
  );
}

function Lista({ n = 3 }: { n?: number }) {
  return (
    <ul className="tp-list">
      {Array.from({ length: n }, (_, i) => (
        <Tarjeta key={i} />
      ))}
    </ul>
  );
}

const Marco = ({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) => (
  <div role="status" aria-busy="true" aria-label={etiqueta} style={{ display: "contents" }}>
    {children}
  </div>
);

export function SkInicio() {
  return (
    <Marco etiqueta="Inicio">
      <div className="tp-home">
        <div className="tp-col">
          <header className="tp-hello" style={{ display: "grid", gap: 8 }}>
            <Sk w={110} h={34} r={8} />
            <Sk w={170} h={40} r={8} />
            <Sk w={200} h={13} />
            <Sk w={260} h={12} />
          </header>
          <div className="tp-kpis">
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ display: "grid", gap: 6, padding: "14px 14px 12px" }}>
                <Sk w={32} h={30} r={6} />
                <Sk w={70} h={11} />
              </span>
            ))}
          </div>
          <Sk h={210} r={20} />
          <section className="tp-sec">
            <Sk w={170} h={22} r={6} />
            <Lista n={2} />
          </section>
        </div>
        <aside className="tp-aside">
          <Sk w={110} h={22} r={6} />
          <Lista n={2} />
          <Sk h={54} r={16} />
        </aside>
      </div>
    </Marco>
  );
}

export function SkVisitas() {
  return (
    <Marco etiqueta="Mis visitas">
      <Sk w={180} h={32} r={8} />
      <div className="tp-wide">
        <div className="tp-col">
          <div className="tp-tools">
            <Sk h={36} r={999} />
            <Sk w={44} h={44} r={14} />
          </div>
          <Sk w={190} h={13} />
          <Lista n={3} />
        </div>
        <div className="tp-col">
          <Sk w={100} h={22} r={6} />
          <Sk h={46} r={12} />
          <Lista n={2} />
        </div>
      </div>
    </Marco>
  );
}

export function SkCuenta() {
  return (
    <Marco etiqueta="Mi cuenta">
      <header className="tp-me">
        <Sk w={64} h={64} r={18} />
        <span style={{ display: "grid", gap: 8 }}>
          <Sk w={190} h={24} r={6} />
          <Sk w={120} h={12} />
        </span>
      </header>
      <div className="tp-wide">
        <div className="tp-col">
          <Sk h={130} r={16} />
          <Sk h={56} r={16} />
        </div>
        <div className="tp-col">
          <Sk w={200} h={22} r={6} />
          <Sk h={46} r={12} />
          <div className="tp-stats">
            {[0, 1, 2, 3].map((i) => (
              <Sk key={i} h={70} r={14} />
            ))}
          </div>
        </div>
      </div>
    </Marco>
  );
}

export function SkVisita() {
  return (
    <Marco etiqueta="Visita">
      <div className="tp-vpage">
        <header className="tp-vh">
          <Sk w={150} h={14} />
          <Sk w="70%" h={34} r={8} />
          <Sk w={120} h={14} />
        </header>
        <Sk h={52} r={16} />
        <div className="tp-2">
          <Sk h={50} r={14} />
          <Sk h={50} r={14} />
        </div>
        <Sk h={84} r={16} />
        <Sk h={52} r={16} />
        <Sk h={58} r={16} />
      </div>
    </Marco>
  );
}

export function SkActa() {
  return (
    <Marco etiqueta="Formulario">
      <div className="tf">
        <header className="tf-head">
          <Sk w={160} h={14} />
          <Sk w="65%" h={32} r={8} />
          <Sk w="80%" h={13} />
          <Sk h={6} r={3} />
        </header>
        <div className="tf-secs">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Sk key={i} h={68} r={18} />
          ))}
        </div>
        <Sk h={54} r={14} />
      </div>
    </Marco>
  );
}
