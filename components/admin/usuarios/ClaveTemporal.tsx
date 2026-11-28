"use client";

// «Contraseña temporal»: #mTmp de panel-operacion.html. La clave llega del
// servidor una sola vez y vive solo mientras este diálogo está abierto.

import { Capa } from "./comun";

export default function ClaveTemporal({
  email,
  clave,
  onCerrar,
  onAviso,
}: {
  email: string;
  clave: string;
  onCerrar: () => void;
  onAviso: (texto: string) => void;
}) {
  async function copiar() {
    try {
      await navigator.clipboard.writeText(clave);
      onAviso("Copiada.");
    } catch {
      onAviso("No se pudo copiar: selecciónala a mano.");
    }
  }

  return (
    <Capa id="mTmp" clase="modal sm" tituloId="mTmpT" onCerrar={onCerrar}>
      <div className="m-form">
        <header className="m-head">
          <h2 id="mTmpT">Contraseña temporal</h2>
          <button className="icon-btn" type="button" data-close aria-label="Cerrar" onClick={onCerrar}>
            ✕
          </button>
        </header>
        <div className="m-body">
          <p id="tmpFor">
            Para <b>{email}</b>.
          </p>
          <div className="tmp-box">
            <code className="num" id="tmpPass">
              {clave}
            </code>
            <button className="btn-out sm" type="button" id="tmpCopy" onClick={copiar}>
              Copiar
            </button>
          </div>
          <p className="hint">Se muestra solo esta vez. Envíasela por un canal seguro: al entrar, el sistema le pedirá cambiarla.</p>
        </div>
        <footer className="m-foot">
          <button className="btn-pri" type="button" data-close onClick={onCerrar}>
            Listo
          </button>
        </footer>
      </div>
    </Capa>
  );
}
