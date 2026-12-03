"use client";

// El formulario del acta del técnico (tfForm, tfS1…tfS6, tfReview, tfDone y
// tfCommit de panel-operacion.html). Un acordeón de seis secciones con su
// estado, el borrador guardado en el dispositivo (dmc-acta-<folio>), la
// revisión antes de guardar y la pantalla final. Corregir un acta cerrada usa
// el mismo formulario: parte con todo listo y pide el motivo al confirmar.

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { abrirVideoAction, borrarVideoAction, cerrarVideoAction, subirTrozoVideoAction } from "@/app/actions/videos";
import type { ActaEntrada, EdicionActaEntrada, FotoGirada, ProblemaActa, ProblemaEdicion, TrabajoActa } from "@/lib/contratos/acta";
import type { TfChecklist, TfClave, TfDatos, TfFoto, TfSel, TfVideo, TfVisita } from "@/lib/contratos/tecnico";
import { ajustarFotos, comprimirFoto, girarFoto } from "@/lib/ui/imagen";
import { ajustarVideo, medirVideo, trozoBase64, VIDEO_TROZO_BYTES } from "@/lib/ui/video";
import { ocultarRut } from "@/lib/ui/reservado";
import { useUsuarioLocal } from "@/lib/ui/usuario-local";
import Espera from "@/components/ui/Espera";
import SelectBuscable from "@/components/ui/SelectBuscable";
import { Ic, ahoraHM, pad, rutaVisita } from "@/components/tecnico/comun";
import { useTp } from "@/components/tecnico/TpShell";
import { HojaFirma, HojaProblema, HojaTrabajos } from "@/components/tecnico/acta/Hojas";
import {
  TF_SECS,
  borrarLocal,
  estadoSeccion,
  guardarLocal,
  itemDe,
  leerLocal,
  nuevoBorrador,
  pendientes,
  plural,
  req,
  restaurar,
  revisar,
  rutFormat,
  rutValido,
  selCount,
  telDigitos,
  telFmt,
  tipoDe,
  trabajoDe,
  type Errores,
  type Modo,
} from "@/components/tecnico/acta/modelo";

export interface SiguienteVisita {
  folio: string;
  hora: string | null;
  sucursal: string;
}

type Vista = "form" | "review" | "done";

function Tags({ g, sel }: { g: Parameters<typeof itemDe>[0]; sel: TfSel }) {
  const tags = Object.entries(sel)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ it: itemDe(g, id), n }))
    .filter((x) => x.it);
  if (!tags.length) return null;
  return (
    <span className="tp-tags">
      {tags.map(({ it, n }) => (
        <span key={it!.id}>
          {it!.n}
          {it!.q && n > 1 ? <em>× {n}</em> : null}
        </span>
      ))}
    </span>
  );
}

const leerDataUrl = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error("No se pudo leer la foto"));
    r.readAsDataURL(f);
  });
const pesoTexto = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
const durTexto = (s: number) => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
let idTemporal = 0;

/** La foto con su giro aplicado, como data URL. */
async function fotoGirada(f: TfFoto): Promise<string> {
  let src = f.url;
  const vueltas = ((f.rot % 360) + 360) % 360;
  if (vueltas === 270) return girarFoto(src, -90);
  for (let g = 0; g < vueltas; g += 90) src = await girarFoto(src, 90);
  return src;
}
const blobDe = async (dataUrl: string) => (await fetch(dataUrl)).blob();

export default function Acta({
  v,
  ck,
  modo,
  siguiente,
}: {
  v: TfVisita;
  ck: TfChecklist;
  modo: Modo;
  siguiente: SiguienteVisita | null;
}) {
  const { aviso, abrirDetalle } = useTp();
  const uid = useUsuarioLocal();
  const edit = modo === "corregir";
  const [d, setD] = useState<TfDatos>(() => (edit && v.acta ? v.acta : nuevoBorrador(v, ck)));
  const [cargado, setCargado] = useState(edit);
  const [open, setOpen] = useState<TfClave | null>(() => (edit ? null : "s1"));
  const [vista, setVista] = useState<Vista>("form");
  const [err, setErr] = useState<Errores>({});
  const [cambios, setCambios] = useState<Set<TfClave>>(new Set());
  const [why, setWhy] = useState("");
  const [hojaTrab, setHojaTrab] = useState<number | null>(null);
  const [hojaProb, setHojaProb] = useState<number | "nuevo" | null>(null);
  const [hojaFirma, setHojaFirma] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fin, setFin] = useState<string | null>(null);
  const [foco, setFoco] = useState<string | null>(null);
  const raiz = useRef<HTMLDivElement>(null);

  // El borrador del dispositivo: se recupera al volver (tfLoad).
  useEffect(() => {
    if (edit) return;
    const s = leerLocal(v.folio, uid);
    if (s) {
      const r = restaurar(nuevoBorrador(v, ck), s);
      setD(r);
      setOpen(TF_SECS.find(([k, , q]) => !r.done[k] && req(ck, q))?.[0] ?? "s1");
      setTimeout(() => aviso("Recuperamos lo que llevabas en este celular. Las fotos y la firma hay que volver a hacerlas."), 50);
    }
    setCargado(true);
    // Solo al abrir el formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // …y se guarda con cada cambio.
  useEffect(() => {
    if (!edit && cargado && vista !== "done") guardarLocal(v.folio, uid, d);
  }, [d, edit, cargado, vista, v.folio, uid]);
  // El foco va a donde lo pidió la última acción.
  useEffect(() => {
    if (!foco) return;
    const el = raiz.current?.querySelector<HTMLElement>(foco);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: foco.includes("aria-invalid") || foco.includes("tf-err") ? "center" : "start", behavior: "smooth" });
    }
    setFoco(null);
  }, [foco, open, vista, d, err]);

  const set = (cambio: (x: TfDatos) => TfDatos) => setD(cambio);
  const deshacer = (k: TfClave) =>
    setD((x) => {
      if (!x.done[k]) return x;
      setCambios((c) => new Set(c).add(k));
      return { ...x, done: { ...x.done, [k]: false } };
    });
  const pend = pendientes(d, ck, v);
  const listas = TF_SECS.filter(([k]) => d.done[k]).length;

  /* ---------- Guardar una sección ---------- */
  function guardarSeccion(k: TfClave) {
    const { d: nd, e } = revisar(k, d, ck, v);
    setErr(e);
    if (Object.keys(e).length) {
      setD(nd);
      setFoco("[aria-invalid], .tf-err");
      return;
    }
    const nuevo: TfDatos = { ...nd, done: { ...nd.done } };
    const okFotos = nuevo.fotos.length > 0 && (!ck.video || nuevo.videos.length > 0);
    if (k === "s5" && req(ck, "p5") && !okFotos) {
      nuevo.done.s5 = false;
      nuevo.s5skip = true;
    } else {
      nuevo.done[k] = true;
      if (k === "s5") nuevo.s5skip = false;
    }
    setD(nuevo);
    setCambios((c) => {
      const n = new Set(c);
      n.delete(k);
      return n;
    });
    const i = TF_SECS.findIndex((x) => x[0] === k);
    const nxt = TF_SECS.find(([kk, , r], j) => !nuevo.done[kk] && kk !== k && (req(ck, r) || j > i));
    setOpen(nxt ? nxt[0] : null);
    setFoco(nxt ? `#tf-${nxt[0]} .tf-sh` : '[data-tfa="review"]');
  }

  /* ---------- Fotos ---------- */
  async function agregarFotos(e: ChangeEvent<HTMLInputElement>, destino: "trabajo" | "interno") {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    const nuevas: TfFoto[] = [];
    const ya = destino === "trabajo" ? d.fotos.length : d.com.fotos.length;
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        aviso(`«${file.name}» no es una foto.`);
        continue;
      }
      if (file.size > 20 * 1048576) {
        aviso(`«${file.name}» pesa más de 20 MB.`);
        continue;
      }
      if (ya + nuevas.length >= 12) {
        aviso("Máximo 12 fotos por sección.");
        break;
      }
      try {
        nuevas.push({ url: await comprimirFoto(await leerDataUrl(file)), rot: 0, hora: ahoraHM() });
      } catch {
        aviso(`«${file.name}» no se pudo leer.`);
      }
    }
    if (!nuevas.length) return;
    set((x) =>
      destino === "trabajo"
        ? { ...x, fotos: [...x.fotos, ...nuevas], done: { ...x.done, s5: false } }
        : { ...x, com: { ...x.com, fotos: [...x.com.fotos, ...nuevas] } }
    );
    aviso(`${plural(nuevas.length, "foto agregada", "fotos agregadas")}.`);
  }

  /* ---------- Videos: se suben por partes en cuanto se eligen ---------- */
  const marcarVideo = (id: number, cambio: Partial<TfVideo>) =>
    setD((x) => {
      const m = (l: TfVideo[]) => l.map((y) => (y.id === id ? { ...y, ...cambio } : y));
      return { ...x, videos: m(x.videos), com: { ...x.com, videos: m(x.com.videos) } };
    });

  async function subir(blob: Blob, mime: string, medida: { duracionSeg: number; ancho: number; alto: number }, tmp: number) {
    try {
      const abierto = await abrirVideoAction(v.folio, {
        mime,
        bytes: blob.size,
        duracionSeg: Math.round(medida.duracionSeg),
        ancho: medida.ancho,
        alto: medida.alto,
        grabadoEn: new Date().toISOString(),
      });
      if (!abierto.ok || !abierto.videoId) return marcarVideo(tmp, { progreso: null, error: abierto.error ?? "No se pudo subir el video." });
      const videoId = abierto.videoId;
      let subido = 0;
      while (subido < blob.size) {
        const hasta = Math.min(subido + VIDEO_TROZO_BYTES, blob.size);
        const r = await subirTrozoVideoAction({ folio: v.folio, videoId, desde: subido, trozoBase64: await trozoBase64(blob, subido, hasta) });
        if (!r.ok) return marcarVideo(tmp, { progreso: null, error: r.error ?? "No se pudo subir el video." });
        subido = r.recibidos ?? hasta;
        marcarVideo(tmp, { progreso: Math.round((subido / blob.size) * 100) });
      }
      const c = await cerrarVideoAction(v.folio, videoId);
      if (!c.ok) return marcarVideo(tmp, { progreso: null, error: c.error ?? "El video no terminó de guardarse." });
      marcarVideo(tmp, { id: videoId, progreso: null, error: null });
    } catch {
      marcarVideo(tmp, { progreso: null, error: "Se cortó la subida del video. Vuelve a grabarlo." });
    }
  }

  async function agregarVideo(e: ChangeEvent<HTMLInputElement>, destino: "trabajo" | "interno") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("video/")) return aviso("Ese archivo no es un video.");
    const m = await medirVideo(file);
    if (m.duracionSeg > 61) {
      return aviso(`El video dura ${durTexto(m.duracionSeg)}. El máximo es 1 minuto; graba uno más corto.`);
    }
    let clip: { blob: Blob; mime: string; medida: typeof m };
    try {
      clip = await ajustarVideo(file, undefined, { duracionSeg: m.duracionSeg });
    } catch {
      clip = { blob: file, mime: file.type.split(";")[0], medida: m };
    }
    const tmp = -++idTemporal;
    const video: TfVideo = {
      id: tmp,
      url: URL.createObjectURL(clip.blob),
      dur: durTexto(clip.medida.duracionSeg || m.duracionSeg),
      w: clip.medida.ancho || "?",
      h: clip.medida.alto || "?",
      mb: pesoTexto(clip.blob.size),
      progreso: 0,
      error: null,
    };
    set((x) =>
      destino === "trabajo"
        ? { ...x, videos: [...x.videos, video], done: { ...x.done, s5: false } }
        : { ...x, com: { ...x.com, videos: [...x.com.videos, video] } }
    );
    aviso("Video agregado.");
    void subir(clip.blob, clip.mime, { ...clip.medida, duracionSeg: clip.medida.duracionSeg || m.duracionSeg }, tmp);
  }

  function quitarVideo(destino: "trabajo" | "interno", i: number) {
    const lista = destino === "trabajo" ? d.videos : d.com.videos;
    const x = lista[i];
    if (x && x.id > 0 && !edit) void borrarVideoAction(v.folio, x.id).catch(() => {});
    set((y) =>
      destino === "trabajo"
        ? { ...y, videos: y.videos.filter((_, j) => j !== i), done: { ...y.done, s5: false } }
        : { ...y, com: { ...y.com, videos: y.com.videos.filter((_, j) => j !== i) } }
    );
  }

  /* ---------- Guardar el acta (tfCommit) ---------- */
  async function commit() {
    if (edit && why.trim().length < 5) {
      setErr({ why: "Cuenta por qué corriges el acta." });
      setFoco("#tfWhy");
      return;
    }
    const todos = [...d.videos, ...d.com.videos];
    if (todos.some((x) => x.progreso !== null)) return aviso("Espera a que termine de subir el video.");
    if (todos.some((x) => x.error)) return aviso("Un video no se pudo subir. Quítalo y vuelve a grabarlo.");
    setEnviando(true);
    try {
      const items = (g: Parameters<typeof itemDe>[0], sel: TfSel) =>
        Object.entries(sel)
          .filter(([, n]) => n > 0)
          .map(([id, n]) => ({ etiqueta: itemDe(g, id)?.n ?? "", cantidad: n }))
          .filter((x) => x.etiqueta);
      const trabajos: TrabajoActa[] = d.mot.flatMap((m) =>
        m.tr.map((t) => ({ codigo: t.codigo, motivoCodigo: m.codigo, detalle: null, subtrabajos: items(trabajoDe(ck, t.codigo)?.g ?? [], t.sel) }))
      );
      const r = d.resp;
      const comun = {
        responsableNombre: r.nombre.trim(),
        responsableRut: r.rut ? rutFormat(r.rut) : null,
        responsableTelefono: r.tel ? `+56 ${telFmt(r.tel)}` : null,
        responsableEmail: r.mail.trim() || null,
        responsableCargo: r.cargo || null,
        motivosCodigos: d.mot.map((m) => m.codigo),
        observaciones: d.det.trim() || null,
        comentarioInterno: d.com.texto.trim() || null,
        internosCodigos: d.com.items,
        trabajos,
      };
      const form = new FormData();
      // Fotos nuevas, ya giradas y dentro del presupuesto del envío.
      const nuevas = [...d.fotos.map((f) => ({ f, interno: false })), ...d.com.fotos.map((f) => ({ f, interno: true }))].filter((x) => !x.f.id);
      const listas = await ajustarFotos(await Promise.all(nuevas.map(async (x) => ({ ...x, src: await fotoGirada(x.f) }))));
      for (const [i, x] of listas.entries()) form.append(`foto${i}`, await blobDe(x.src), `foto${i}.jpg`);
      const meta = listas.map((x) => ({ etiqueta: null, interno: x.interno }));
      const firmaNueva = d.firma && !d.firma.original ? d.firma : null;
      if (firmaNueva) form.append("firma", await blobDe(firmaNueva.img), "firma.png");
      const videosIds = todos.map((x) => x.id).filter((id) => id > 0);
      const videosInternosIds = d.com.videos.map((x) => x.id).filter((id) => id > 0);

      let datos: Omit<ActaEntrada, "fotos" | "firma"> | Omit<EdicionActaEntrada, "fotosNuevas">;
      if (!edit) {
        const problemas: ProblemaActa[] = d.probs.map((p) => ({
          tipoCodigo: p.tipo,
          estado: "ABIERTO",
          descripcion: p.que || null,
          solucion: null,
          items: items(tipoDe(ck, p.tipo)?.g ?? [], p.sel),
        }));
        datos = {
          folio: v.folio,
          ...comun,
          problemas,
          resoluciones: v.prev.map((p) => ({ problemaId: p.id, resuelto: d.prev[String(p.id)] === "ok" })),
          videosIds,
          videosInternosIds,
          dispositivo: navigator.userAgent.slice(0, 60),
          capturadaEn: new Date().toISOString(),
        };
      } else {
        const problemas: ProblemaEdicion[] = d.probs.map((p) => ({
          id: p.id ?? null,
          tipoCodigo: p.tipo,
          descripcion: p.que || null,
          items: items(tipoDe(ck, p.tipo)?.g ?? [], p.sel),
        }));
        const guardadas = [...d.fotos, ...d.com.fotos].filter((f) => f.id);
        const fotosGiradas: FotoGirada[] = [];
        for (const f of guardadas) if (f.rot % 360) fotosGiradas.push({ id: f.id!, dataUrl: await fotoGirada(f) });
        datos = {
          folio: v.folio,
          motivoEdicion: why.trim(),
          edicionesVistas: v.acta?.ediciones ?? 0,
          ...comun,
          problemas,
          fotosConservadas: guardadas.map((f) => f.id!),
          fotosGiradas,
          videosIds,
          videosInternosIds,
        };
      }
      form.append(
        "datos",
        JSON.stringify({
          ...datos,
          [edit ? "fotosNuevas" : "fotos"]: meta,
          firma: edit ? (firmaNueva ? { nombre: firmaNueva.nombre, rut: firmaNueva.rut } : null) : { nombre: d.firma!.nombre, rut: d.firma!.rut },
        })
      );
      const res = await fetch(`/api/visitas/${encodeURIComponent(v.folio)}/acta`, { method: edit ? "PUT" : "POST", body: form, credentials: "same-origin" });
      const j = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string; horaTermino?: string };
      if (!j.ok) {
        setEnviando(false);
        return aviso(j.error ?? "No se pudo guardar en el servidor. Revisa la conexión e inténtalo otra vez.");
      }
      if (!edit) borrarLocal(v.folio);
      setFin(j.horaTermino ? j.horaTermino.slice(11, 16) : ahoraHM());
      setEnviando(false);
      setVista("done");
      window.scrollTo(0, 0);
      setFoco("h1");
    } catch {
      setEnviando(false);
      aviso("No se pudo guardar en el servidor. Revisa la conexión e inténtalo otra vez.");
    }
  }

  /* ---------- Cuerpos de las secciones ---------- */
  const poner = (path: "nombre" | "rut" | "tel" | "mail" | "cargo", val: string) => {
    setErr((x) => ({ ...x, [path]: undefined }));
    deshacer("s1");
    set((x) => ({ ...x, resp: { ...x.resp, [path]: val } }));
  };
  const campo = (path: "nombre" | "rut" | "tel" | "mail") => (e: ChangeEvent<HTMLInputElement>) => poner(path, e.target.value);
  // Los desplegables son «buscables»: con 3 opciones o menos no hay nada que filtrar y
  // no se abre el teclado del celular.
  const buscable = (n: number) => n > 3;
  const msg = (t?: string) =>
    t ? (
      <p className="msg">
        <span>{t}</span>
      </p>
    ) : null;
  const go = (k: TfClave, children: React.ReactNode, soft?: boolean) => (
    <button className={`tf-go${soft ? " soft" : ""}`} type="button" data-tfa="save" data-ref={k} onClick={() => guardarSeccion(k)}>
      {children}
      <Ic n="check" />
    </button>
  );

  function S1() {
    const r = d.resp;
    return (
      <>
        <div className="fr">
          <label htmlFor="tfPer">Personas del local</label>
          <SelectBuscable
            id="tfPer"
            valor=""
            opciones={v.personas.map((p, i) => ({ v: String(i), t: p.l }))}
            placeholder={v.personas.length ? "Elige a quien recibe" : "No hay personas guardadas para este local"}
            buscar={buscable(v.personas.length)}
           
            onChange={(val) => {
              if (val === "") return;
              const p = v.personas[Number(val)];
              deshacer("s1");
              set((x) => ({
                ...x,
                resp: {
                  ...x.resp,
                  nombre: p.nombre || "",
                  rut: p.rut || x.resp.rut,
                  cargo: p.cargo && ck.cargos.includes(p.cargo) ? p.cargo : "",
                  tel: telDigitos(p.tel) || x.resp.tel,
                  mail: p.mail || x.resp.mail,
                },
              }));
              setErr({});
              setFoco(p.rut ? "#tfTel" : "#tfRut");
            }}
          />
        </div>
        <div className="fr">
          <label htmlFor="tfNom">Responsable de tienda</label>
          <input className="input" id="tfNom" value={r.nombre} placeholder="Nombre y apellido" autoComplete="off" aria-invalid={err.nombre ? true : undefined} onChange={campo("nombre")} />
          {msg(err.nombre)}
        </div>
        <div className="tf-row2">
          <div className="fr">
            <label htmlFor="tfRut">RUT</label>
            <input
              className="input"
              id="tfRut"
              value={r.rut}
              placeholder="11.111.111-1"
              autoComplete="off"
              aria-invalid={err.rut ? true : undefined}
              onChange={campo("rut")}
              onBlur={(e) => rutValido(e.target.value) && set((x) => ({ ...x, resp: { ...x.resp, rut: rutFormat(e.target.value) } }))}
            />
            {msg(err.rut)}
          </div>
          <div className="fr">
            <label htmlFor="tfTel">
              Teléfono <small>opcional</small>
            </label>
            <div className="tf-tel">
              <span>+56</span>
              <input
                className="input"
                id="tfTel"
                value={telFmt(r.tel)}
                inputMode="numeric"
                placeholder="9 1234 5678"
                autoComplete="off"
                aria-invalid={err.tel ? true : undefined}
                onChange={campo("tel")}
              />
            </div>
            {msg(err.tel)}
          </div>
        </div>
        <div className="fr">
          <label htmlFor="tfMail">
            Correo <small>opcional</small>
          </label>
          <input className="input" id="tfMail" type="email" value={r.mail} placeholder="nombre@empresa.cl" autoComplete="off" aria-invalid={err.mail ? true : undefined} onChange={campo("mail")} />
          {msg(err.mail)}
        </div>
        <div className="fr">
          <label htmlFor="tfCargo">
            Cargo <small>opcional</small>
          </label>
          <SelectBuscable
            id="tfCargo"
            valor={r.cargo}
            opciones={[{ v: "", t: "Sin cargo" }, ...ck.cargos.map((c) => ({ v: c, t: c }))]}
            placeholder="Sin cargo"
            buscar={buscable(ck.cargos.length + 1)}
           
            onChange={(val) => poner("cargo", val)}
          />
        </div>
        {go("s1", <>Guardar y seguir</>)}
      </>
    );
  }

  function S2() {
    const otros = ck.motivos.filter((m) => !d.mot.some((x) => x.codigo === m.codigo));
    return (
      <>
        <span className="tp-lbl">Motivo de la visita</span>
        {d.mot.map((m, mi) => (
          <div className="tf-mot" key={m.codigo}>
            <div className="tf-mh">
              <b>{m.name}</b>
              <span className="tag">{m.agendado ? "Agendado" : "Agregado en terreno"}</span>
              {!m.agendado && d.mot.length > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    deshacer("s2");
                    set((x) => ({ ...x, mot: x.mot.filter((_, j) => j !== mi), done: { ...x.done, s2: false } }));
                    aviso(`Quitaste «${m.name}» del acta.`);
                    setFoco('[data-tfa="trab"]');
                  }}
                >
                  Quitar
                </button>
              ) : null}
            </div>
            {m.tr.length ? (
              <ul className="tf-tr">
                {m.tr.map((t) => {
                  const ent = trabajoDe(ck, t.codigo);
                  return ent ? (
                    <li key={t.codigo}>
                      <b>{ent.name}</b>
                      <button type="button" aria-label={`Editar ${ent.name}`} onClick={() => setHojaTrab(mi)}>
                        Editar
                      </button>
                      {selCount(t.sel) ? <Tags g={ent.g} sel={t.sel} /> : null}
                    </li>
                  ) : null;
                })}
              </ul>
            ) : null}
            <button className="tf-addw" type="button" data-tfa="trab" data-ref={mi} onClick={() => setHojaTrab(mi)}>
              <Ic n="plus" />
              {m.tr.length ? "Agregar o cambiar trabajos" : "Agregar trabajo realizado"}
            </button>
          </div>
        ))}
        {otros.length ? (
          <div className="tf-other">
            <label className="sr" htmlFor="tfOtro">
              La visita fue también por otro motivo
            </label>
            <SelectBuscable
              id="tfOtro"
              valor=""
              opciones={otros.map((m) => ({ v: m.codigo, t: m.name }))}
              placeholder="+ Agregar otro motivo"
              buscar={buscable(otros.length)}
             
              onChange={(codigo) => {
                const m = ck.motivos.find((x) => x.codigo === codigo);
                if (!m) return;
                deshacer("s2");
                set((x) => ({ ...x, mot: [...x.mot, { codigo: m.codigo, name: m.name, agendado: false, tr: [] }], done: { ...x.done, s2: false } }));
                setHojaTrab(d.mot.length);
              }}
            />
          </div>
        ) : null}
        <div className="fr">
          <label htmlFor="tfDet">
            Detalle del trabajo <small>opcional · la ve el cliente</small>
          </label>
          <textarea
            className="input"
            id="tfDet"
            rows={3}
            placeholder="Lo que no calce con la lista: pórtico 2 quedó midiendo 1,1 m, detalles del local, del acceso o del equipo"
            value={d.det}
            onChange={(e) => {
              const t = e.target.value;
              deshacer("s2");
              set((x) => ({ ...x, det: t }));
            }}
          />
        </div>
        {err.s2 ? (
          <p className="tf-err" tabIndex={-1}>
            {err.s2}
          </p>
        ) : null}
        {go("s2", <>Guardar y seguir</>)}
      </>
    );
  }

  function S3() {
    return (
      <>
        {v.prev.length ? (
          <div className="tf-prev">
            <b>Problemas que venías a resolver ({v.prev.length})</b>
            {v.prev.map((o) => {
              const k = String(o.id);
              return (
                <div className="it" key={k}>
                  <p>
                    {o.tipo}
                    <small>
                      Lo levantó {o.quien} el {o.fecha}
                      {o.que ? `: ${o.que}` : ""}
                    </small>
                  </p>
                  <div className="tf-seg" role="group" aria-label={`¿Quedó resuelto ${o.tipo}?`}>
                    {(
                      [
                        ["ok", "Lo resolví"],
                        ["sigue", "Sigue abierto"],
                      ] as const
                    ).map(([val, l]) => (
                      <button
                        key={val}
                        type="button"
                        data-ref={`${k}|${val}`}
                        aria-pressed={d.prev[k] === val}
                        onClick={() => {
                          setErr((x) => ({ ...x, s3: undefined }));
                          set((x) => ({ ...x, prev: { ...x.prev, [k]: val }, done: { ...x.done, s3: false } }));
                        }}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
        {d.probs.length ? (
          <div className="tf-pl">
            {d.probs.map((p, i) => {
              const t = tipoDe(ck, p.tipo);
              return (
                <div className="tf-pi" key={i}>
                  <b>{t ? t.name : "Problema"}</b>
                  <div>
                    <button type="button" onClick={() => setHojaProb(i)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        set((x) => ({ ...x, probs: x.probs.filter((_, j) => j !== i), done: { ...x.done, s3: false } }));
                        setFoco('[data-tfa="prob"]');
                      }}
                    >
                      Quitar
                    </button>
                  </div>
                  {t && selCount(p.sel) ? <Tags g={t.g} sel={p.sel} /> : null}
                  {p.que ? <p>{p.que}</p> : null}
                </div>
              );
            })}
          </div>
        ) : null}
        <button className="tf-addw box" type="button" data-tfa="prob" onClick={() => setHojaProb("nuevo")}>
          <Ic n="plus" />
          Agregar un problema
        </button>
        {err.s3 ? (
          <p className="tf-err" tabIndex={-1}>
            {err.s3}
          </p>
        ) : null}
        {go("s3", <>{d.probs.length ? `Guardar ${plural(d.probs.length, "problema", "problemas")} y seguir` : "Sin problemas · seguir"}</>)}
      </>
    );
  }

  const pickers = (destino: "trabajo" | "interno") => (
    <>
      <label className="tf-pick cam">
        <Ic n="cam" />
        Cámara
        <input type="file" accept="image/*" capture="environment" data-tfm={destino === "trabajo" ? "wf-cam" : "cf-cam"} onChange={(e) => void agregarFotos(e, destino)} />
      </label>
      <label className="tf-pick gal">
        <Ic n="img" />
        Galería
        <input type="file" accept="image/*" multiple data-tfm={destino === "trabajo" ? "wf-gal" : "cf-gal"} onChange={(e) => void agregarFotos(e, destino)} />
      </label>
    </>
  );
  const thumbs = (destino: "trabajo" | "interno") => {
    const arr = destino === "trabajo" ? d.fotos : d.com.fotos;
    const cambiar = (fn: (l: TfFoto[]) => TfFoto[]) =>
      set((x) => (destino === "trabajo" ? { ...x, fotos: fn(x.fotos), done: { ...x.done, s5: false } } : { ...x, com: { ...x.com, fotos: fn(x.com.fotos) } }));
    return (
      <>
        {arr.map((f, i) => (
          <div className="tf-thumb" key={`${f.id ?? "n"}-${i}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={`Foto ${i + 1}`} style={{ transform: `rotate(${f.rot || 0}deg)` }} />
            <button className="x" type="button" aria-label={`Quitar foto ${i + 1}`} onClick={() => cambiar((l) => l.filter((_, j) => j !== i))}>
              ✕
            </button>
            {destino === "trabajo" ? (
              <span className="rot">
                <button type="button" data-ref={`${i}|-90`} aria-label="Girar a la izquierda" onClick={() => cambiar((l) => l.map((x, j) => (j === i ? { ...x, rot: (x.rot - 90 + 360) % 360 } : x)))}>
                  <Ic n="rotL" />
                </button>
                <button type="button" data-ref={`${i}|90`} aria-label="Girar a la derecha" onClick={() => cambiar((l) => l.map((x, j) => (j === i ? { ...x, rot: (x.rot + 90) % 360 } : x)))}>
                  <Ic n="rotR" />
                </button>
              </span>
            ) : null}
          </div>
        ))}
      </>
    );
  };
  const vids = (destino: "trabajo" | "interno") => {
    const arr = destino === "trabajo" ? d.videos : d.com.videos;
    return (
      <>
        {arr.map((x, i) => (
          <div className="tf-vid" key={x.id}>
            <video src={x.url} controls playsInline preload="metadata" />
            <div>
              <span>
                {x.dur} · {x.w}x{x.h} · {x.mb}
                {x.progreso !== null ? ` · ${x.progreso} %` : ""}
                {x.error ? ` · ${x.error}` : ""}
              </span>
              <button className="ck-ic" type="button" aria-label="Quitar video" onClick={() => quitarVideo(destino, i)}>
                ✕
              </button>
            </div>
          </div>
        ))}
      </>
    );
  };

  function S4() {
    const c = d.com;
    const hay = c.items.length || c.texto.trim() || c.fotos.length || c.videos.length;
    return (
      <>
        <p className="tf-int-tag">
          <span>No lo ve el cliente</span>
        </p>
        <div className="tf-checks">
          {ck.internos.map((x) => (
            <label className="tf-ck" key={x.codigo}>
              <input
                type="checkbox"
                checked={c.items.includes(x.codigo)}
                onChange={(e) => {
                  const on = e.target.checked;
                  setErr((y) => ({ ...y, s4: undefined }));
                  set((y) => ({
                    ...y,
                    com: { ...y.com, items: on ? [...y.com.items, x.codigo] : y.com.items.filter((z) => z !== x.codigo) },
                    done: { ...y.done, s4: false },
                  }));
                }}
              />
              {x.name}
            </label>
          ))}
        </div>
        <div className="fr">
          <label htmlFor="tfCom">
            Descripción <small>opcional · no la ve el cliente</small>
          </label>
          <textarea
            className="input"
            id="tfCom"
            rows={3}
            placeholder="Algo que coordinación deba saber del local, del acceso o del equipo"
            value={c.texto}
            onChange={(e) => {
              const t = e.target.value;
              setErr((y) => ({ ...y, s4: undefined }));
              deshacer("s4");
              set((y) => ({ ...y, com: { ...y.com, texto: t } }));
            }}
          />
        </div>
        <span className="tp-lbl">Fotos y video internos</span>
        <div className="tf-media">
          {thumbs("interno")}
          {pickers("interno")}
        </div>
        {ck.video ? (
          <>
            {vids("interno")}
            <label className="tf-rec">
              <Ic n="vid" />
              Grabar video interno
              <input type="file" accept="video/*" capture="environment" data-tfm="cv" onChange={(e) => void agregarVideo(e, "interno")} />
            </label>
          </>
        ) : null}
        {err.s4 ? (
          <p className="tf-err" tabIndex={-1}>
            {err.s4}
          </p>
        ) : null}
        {go("s4", <>{hay ? "Guardar y seguir" : "Sin comentario · seguir"}</>)}
      </>
    );
  }

  function S5() {
    const r = req(ck, "p5");
    const ok = d.fotos.length > 0 && (!ck.video || d.videos.length > 0);
    const falta = !d.fotos.length && ck.video && !d.videos.length ? "al menos una foto y un video" : !d.fotos.length ? "al menos una foto" : "al menos un video";
    return (
      <>
        <div className="tf-media">
          {thumbs("trabajo")}
          {pickers("trabajo")}
        </div>
        {ck.video ? (
          <>
            <div className="tf-vh">
              <b>Video del trabajo</b>
              <span>máx. 1 min</span>
            </div>
            {vids("trabajo")}
            <label className="tf-rec">
              <Ic n="vid" />
              {d.videos.length ? "Grabar otro video" : "Grabar video"}
              <input type="file" accept="video/*" capture="environment" data-tfm="wv" onChange={(e) => void agregarVideo(e, "trabajo")} />
            </label>
          </>
        ) : null}
        {r && !ok ? (
          <p className="tf-rule">
            <b>Obligatorio:</b> falta {falta} del trabajo.
          </p>
        ) : null}
        {go("s5", <>
          {ok
            ? ck.video
              ? `Guardar ${plural(d.fotos.length, "foto", "fotos")} y ${plural(d.videos.length, "video", "videos")}`
              : `Guardar ${plural(d.fotos.length, "foto", "fotos")}`
            : r
              ? "Seguir y dejarlo para después"
              : "Seguir sin fotos"}
        </>, r && !ok)}
      </>
    );
  }

  function S6() {
    const f = d.firma, r = d.resp;
    return (
      <>
        <div className="tf-sigcard">
          <header>
            <span>Responsable de tienda</span>
            <span className={`tf-st${f ? " ok" : ""}`}>{f ? `Firmó a las ${f.hora}` : "Sin firmar"}</span>
          </header>
          <b>{f ? f.nombre : r.nombre || "Falta el responsable (sección 1)"}</b>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f ? <img src={f.img} alt={`Firma de ${f.nombre}`} /> : null}
          <button className="tf-go" type="button" data-tfa="sign" onClick={() => setHojaFirma(true)}>
            {f ? "Volver a firmar" : "Firmar"}
            <Ic n="sign" />
          </button>
        </div>
        {edit && f?.original ? <p className="tf-rule">La firma original se conserva. Solo vuelve a firmar si quien recibió cambió algo con el técnico presente.</p> : null}
      </>
    );
  }

  const CUERPO: Record<TfClave, () => React.ReactNode> = { s1: S1, s2: S2, s3: S3, s4: S4, s5: S5, s6: S6 };

  /* ---------- Pantallas ---------- */
  let pantalla: React.ReactNode;
  if (vista === "done") {
    pantalla = (
      <div className="tf-done">
        <span className="ok">
          <Ic n="check" />
        </span>
        <h1 tabIndex={-1}>{edit ? "Acta corregida" : "Visita guardada"}</h1>
        <p>
          {v.folio} · {v.sucursal} · {fin}
        </p>
        <p className="tf-note">{edit ? "Guardamos la corrección y el motivo. Coordinación ve el acta actualizada." : "Quedó completada. Coordinación ya la ve en el panel."}</p>
        <div className="tf-links">
          {siguiente ? (
            <Link className="tf-go" href={rutaVisita(siguiente.folio)}>
              <span className="tf-nx">
                <small>Siguiente visita{siguiente.hora ? `, ${siguiente.hora}` : ""}</small>
                {siguiente.sucursal}
              </span>
              <Ic n="arrow" />
            </Link>
          ) : (
            <Link className="tf-go" href="/tecnico">
              No te quedan visitas hoy. Ir al inicio
              <Ic n="home" />
            </Link>
          )}
          <button className="tp-btn" type="button" onClick={() => abrirDetalle(v.folio)}>
            Ver el acta
            <Ic n="arrow" />
          </button>
          <Link className="tp-btn" href={`${rutaVisita(v.folio)}/corregir`}>
            Corregir el acta
            <Ic n="edit" />
          </Link>
        </div>
      </div>
    );
  } else if (vista === "review") {
    const r = d.resp;
    const trs = d.mot.flatMap((m) => m.tr.map((t) => ({ m, t, ent: trabajoDe(ck, t.codigo) }))).filter((x) => x.ent);
    const ci = d.com.items.map((c) => ck.internos.find((x) => x.codigo === c)?.name).filter(Boolean) as string[];
    const resueltos = Object.values(d.prev).filter((x) => x === "ok").length;
    pantalla = (
      <div className="tf">
        <header className="tf-head">
          <h1 tabIndex={-1}>
            {edit ? (
              "Revisa los cambios"
            ) : (
              <>
                Revisa lo que
                <br />
                se va a guardar
              </>
            )}
          </h1>
          <p>{edit ? "Así queda el acta corregida." : "Lee cada punto con el encargado de la tienda antes de confirmar."}</p>
        </header>
        <section className="tf-rv">
          <header>
            Acta de visita <span className="tp-bd">{edit ? "Corrección" : "Quedará completada"}</span>
          </header>
          <dl>
            <div>
              <dt>Cliente</dt>
              <dd>{v.cliente}</dd>
            </div>
            <div>
              <dt>Sucursal</dt>
              <dd>
                {v.sucursal} · {v.direccion}
              </dd>
            </div>
            <div>
              <dt>Motivo de la visita</dt>
              <dd>{d.mot.map((m) => m.name).join(", ")}</dd>
            </div>
            <div>
              <dt>Responsable de tienda</dt>
              <dd>
                {r.nombre}, RUT {r.rut ? ocultarRut(r.rut) : "***"}
                {r.cargo ? (
                  <>
                    <br />
                    <small style={{ color: "var(--muted)" }}>{r.cargo}</small>
                  </>
                ) : null}
              </dd>
            </div>
            {r.tel || r.mail ? (
              <div>
                <dt>Contacto</dt>
                <dd>
                  {r.tel ? `+56 ${telFmt(r.tel)}` : ""}
                  {r.tel && r.mail ? <br /> : null}
                  {r.mail}
                </dd>
              </div>
            ) : null}
            <div>
              <dt>Trabajo realizado</dt>
              <dd>
                <ol className="tp-work">
                  {trs.map((x, i) => (
                    <li key={i}>
                      <small>{x.m.name}</small>
                      <b>{x.ent!.name}</b>
                      {selCount(x.t.sel) ? <Tags g={x.ent!.g} sel={x.t.sel} /> : null}
                    </li>
                  ))}
                </ol>
              </dd>
            </div>
            <div>
              <dt>Detalle del trabajo</dt>
              <dd>{d.det.trim() || "Sin detalle escrito."}</dd>
            </div>
            <div>
              <dt>Problemas detectados</dt>
              <dd>
                {d.probs.length
                  ? d.probs.map((p, i) => {
                      const t = tipoDe(ck, p.tipo);
                      return (
                        <div className="tp-prob" style={{ marginTop: 6 }} key={i}>
                          <b>{t ? t.name : ""}</b>
                          {t && selCount(p.sel) ? <Tags g={t.g} sel={p.sel} /> : null}
                          {p.que ? <p>{p.que}</p> : null}
                        </div>
                      );
                    })
                  : "Sin problemas."}
                {resueltos ? (
                  <p style={{ margin: "8px 0 0", fontSize: ".8125rem", color: "var(--green)" }}>
                    Quedó resuelto: {plural(resueltos, "problema anterior", "problemas anteriores")}.
                  </p>
                ) : null}
              </dd>
            </div>
            <div>
              <dt>Fotos ({d.fotos.length})</dt>
              <dd>
                {d.fotos.length ? (
                  <div className="tp-media">
                    {d.fotos.map((f, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={f.url} alt={`Foto ${i + 1}`} style={{ transform: `rotate(${f.rot || 0}deg)` }} />
                    ))}
                  </div>
                ) : (
                  "Sin fotos."
                )}
              </dd>
            </div>
            <div>
              <dt>Videos ({d.videos.length})</dt>
              <dd>
                {d.videos.length
                  ? d.videos.map((x) => (
                      <span className="tp-bd off" key={x.id} style={{ marginRight: 4 }}>
                        <Ic n="vid" /> {x.dur} · {x.w}x{x.h}
                      </span>
                    ))
                  : "Sin videos."}
              </dd>
            </div>
            <div>
              <dt>Firma</dt>
              <dd className="tf-rvsig">
                {d.firma ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.firma.img} alt="Firma" />
                    <br />
                    <small>
                      {d.firma.nombre}, {r.cargo || "Responsable de tienda"}
                    </small>
                  </>
                ) : null}
              </dd>
            </div>
          </dl>
        </section>
        {ci.length || d.com.texto.trim() || d.com.fotos.length ? (
          <section className="tf-rv">
            <header>
              Comentario interno <span className="tp-bd warn">No sale en el acta</span>
            </header>
            <dl>
              <div>
                <dd>
                  {ci.length ? (
                    <span className="tp-tags">
                      {ci.map((c) => (
                        <span key={c}>{c}</span>
                      ))}
                    </span>
                  ) : null}
                  {d.com.texto.trim() ? <p style={{ margin: "6px 0 0" }}>{d.com.texto}</p> : null}
                  {d.com.fotos.length || d.com.videos.length ? (
                    <small style={{ color: "var(--muted)" }}>
                      {plural(d.com.fotos.length, "foto", "fotos")} · {plural(d.com.videos.length, "video", "videos")} internos
                    </small>
                  ) : null}
                </dd>
              </div>
            </dl>
          </section>
        ) : null}
        {edit ? (
          <div className="fr">
            <label htmlFor="tfWhy">
              Por qué corriges el acta <small>queda en el historial de la visita</small>
            </label>
            <textarea
              className="input"
              id="tfWhy"
              rows={3}
              placeholder="Ej: Me faltó anotar el cambio de placa RX"
              value={why}
              aria-invalid={err.why ? true : undefined}
              onChange={(e) => {
                setWhy(e.target.value);
                setErr((x) => ({ ...x, why: undefined }));
              }}
            />
            {err.why ? (
              <p className="msg">
                <span>{err.why}</span>
              </p>
            ) : null}
          </div>
        ) : null}
        <button className="tf-go" type="button" data-tfa="commit" disabled={enviando} onClick={() => void commit()}>
          <Espera activo={enviando}>{edit ? "Guardar corrección" : "Guardar visita"}</Espera>
          <Ic n="check" />
        </button>
        <button
          className="tp-btn"
          type="button"
          data-tfa="back"
          onClick={() => {
            setVista("form");
            window.scrollTo(0, 0);
          }}
        >
          Volver a corregir
        </button>
        <p className="tp-note">{edit ? "Coordinación ve qué cambió y por qué." : "Al confirmar, la visita queda cerrada y coordinación la ve completada al instante."}</p>
      </div>
    );
  } else {
    pantalla = (
      <div className="tf">
        <header className="tf-head">
          <span className="tp-ct">
            <span className="tp-folio">{v.folio}</span>
            <span className={`tp-bd${edit ? "" : " run"}`}>{edit ? "Editando acta cerrada" : "En curso"}</span>
          </span>
          <h1>{v.sucursal}</h1>
          <p>
            {v.cliente} · {d.mot.map((m) => m.name).join(", ")}
            {edit ? "" : ` · desde las ${v.inicio ?? "—"}`}
          </p>
          <div className="tf-prog">
            <div className="tf-bars" aria-hidden="true">
              {TF_SECS.map(([k, , r]) => (
                <i key={k} className={d.done[k] ? "on" : req(ck, r) ? "" : "opt"} />
              ))}
            </div>
            <small>
              <span>{listas} de 6 secciones listas</span>
              <span>
                {edit ? (
                  "Los cambios se guardan al final"
                ) : (
                  <>
                    <i />
                    Se guarda en este celular
                  </>
                )}
              </span>
            </small>
          </div>
        </header>
        {edit ? (
          <p className="tf-note">
            <b>Corrigiendo un acta cerrada.</b> Nada cambia hasta que confirmes y escribas el motivo. Puedes editarla hasta el {v.editHasta}.
          </p>
        ) : null}
        <div className="tf-secs">
          {TF_SECS.map(([k, t, r], i) => {
            let [st, cls] = estadoSeccion(k, d, ck, v, modo);
            if (cambios.has(k) && !d.done[k]) [st, cls] = ["Con cambios", "warn"];
            const abierta = open === k;
            return (
              <section className={`tf-sec${abierta ? " open" : ""}${d.done[k] ? " done" : ""}`} id={`tf-${k}`} key={k}>
                <button
                  className="tf-sh"
                  type="button"
                  aria-expanded={abierta}
                  aria-controls={`tfb-${k}`}
                  onClick={() => {
                    setOpen(abierta ? null : k);
                    setErr({});
                    setFoco(`#tf-${k} .tf-sh`);
                  }}
                >
                  <span className="tf-num">{d.done[k] && !abierta ? <Ic n="check" /> : i + 1}</span>
                  <span>
                    <b>{t}</b>
                    {req(ck, r) ? <small>Obligatorio</small> : <small className="tf-o">Opcional</small>}
                  </span>
                  <span className={`tf-st${cls ? ` ${cls}` : ""}`}>{st}</span>
                </button>
                {abierta ? (
                  <div className="tf-sb" id={`tfb-${k}`}>
                    {CUERPO[k]()}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
        <button
          className="tf-go"
          type="button"
          data-tfa="review"
          disabled={pend.length > 0}
          onClick={() => {
            setVista("review");
            setErr({});
            window.scrollTo(0, 0);
            setFoco("h1");
          }}
        >
          {edit ? "Revisar los cambios" : "Revisar y guardar"}
          <Ic n="arrow" />
        </button>
        <p className="tp-note">
          {pend.length
            ? `Para revisar el acta falta: ${pend.join(", ")}.`
            : edit
              ? "Vas a ver el acta completa antes de guardar nada."
              : "Vas a ver el acta completa con el encargado antes de cerrarla."}
        </p>
      </div>
    );
  }

  return (
    <div ref={raiz} style={{ display: "contents" }}>
      {pantalla}
      {hojaTrab !== null && d.mot[hojaTrab] ? (
        <HojaTrabajos
          motivo={d.mot[hojaTrab]}
          ck={ck}
          onCerrar={() => setHojaTrab(null)}
          onGuardar={(tr) => {
            const mi = hojaTrab;
            const nombre = d.mot[mi].name;
            set((x) => ({ ...x, mot: x.mot.map((m, j) => (j === mi ? { ...m, tr } : m)), done: { ...x.done, s2: false } }));
            setErr((x) => ({ ...x, s2: undefined }));
            setHojaTrab(null);
            aviso(`${plural(tr.length, "trabajo", "trabajos")} en «${nombre}».`);
            setFoco(`[data-tfa="trab"][data-ref="${mi}"]`);
          }}
        />
      ) : null}
      {hojaProb !== null ? (
        <HojaProblema
          inicial={hojaProb === "nuevo" ? null : d.probs[hojaProb]}
          ck={ck}
          onCerrar={() => setHojaProb(null)}
          onGuardar={(p) => {
            const i = hojaProb;
            set((x) => ({ ...x, probs: i === "nuevo" ? [...x.probs, p] : x.probs.map((q, j) => (j === i ? p : q)), done: { ...x.done, s3: false } }));
            setHojaProb(null);
            aviso(i === "nuevo" ? `Agregaste «${tipoDe(ck, p.tipo)?.name ?? "el problema"}».` : "Problema actualizado.");
            setFoco('[data-tfa="save"][data-ref="s3"]');
          }}
        />
      ) : null}
      {hojaFirma ? (
        <HojaFirma
          nombre={d.firma?.nombre || d.resp.nombre}
          rut={d.firma?.rut || d.resp.rut}
          pendientes={TF_SECS.filter(([k, , r]) => k !== "s6" && req(ck, r) && !d.done[k]).map(([, t]) => t)}
          onCerrar={() => setHojaFirma(false)}
          onGuardar={(f) => {
            set((x) => ({ ...x, firma: f, done: { ...x.done, s6: true } }));
            setHojaFirma(false);
            setOpen(null);
            aviso("Firma guardada.");
            setFoco('[data-tfa="review"]');
          }}
        />
      ) : null}
    </div>
  );
}
