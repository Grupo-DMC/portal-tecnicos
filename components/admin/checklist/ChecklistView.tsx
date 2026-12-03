"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type React from "react";
import { useRouter } from "next/navigation";
import SelectBuscable from "@/components/ui/SelectBuscable";
import { Toast, useToast } from "@/components/ui/Toast";
import { guardarPlantillaChecklistAction } from "@/app/actions/admin";
import { puede, useReferencias } from "@/lib/ui/referencias";
import { plural } from "@/lib/ui/plural";
import type { DatosChecklist, RespuestaGuardarChecklist } from "@/lib/contratos/checklist-panel";
import type { ChecklistPlantilla } from "@/lib/types";
import { CKI } from "./iconos";
import { Celular } from "./celular";
import {
  CK_GES_SUG,
  CK_REQ,
  CK_TABS,
  ckBorrador,
  ckClone,
  ckCount,
  ckDeep,
  ckDesdeDatos,
  ckDesdePlantilla,
  ckDirtyTabs,
  ckEnt,
  ckFind,
  ckFirma,
  ckId,
  ckLbl,
  ckMotOf,
  ckSearch,
  ckSubN,
  ckValidate,
  fechaCorta,
  normV,
  ordenarEstados,
  reqCount,
  type CK,
  type CkEnt,
  type CkEst,
  type CkGrupo,
  type CkMot,
  type CkSec,
  type CkTipo,
  type CkTrab,
  type ListaK,
  type SimpleK,
  type TabK,
} from "./modelo";

// El Checklist del panel, construido desde la demo (panel-operacion.html ›
// section[data-view="checklist"], renderChecklist y el manejador de clics de ckView).
// Igual que la demo, el estado vive en un objeto que se muta y después se vuelve a
// pintar: `render(foco)` repinta y deja el foco en el selector que se le pasa.
// Nada llega a la base hasta «Guardar cambios» (PUT /api/checklist, una transacción).

interface Ui {
  tab: TabK;
  q: string;
  open: Set<string>;
  closed: Set<string>;
  sure: string | null;
  orphan: boolean;
  prev: string | null;
  bad: Set<string>;
  side: boolean;
  dSure: boolean;
  /** El buscador «Agregar un trabajo que ya existe…» abierto: motivo, texto y opción marcada. */
  cb: { mid: string; q: string; i: number; open: boolean } | null;
  drag: string | null;
  saving: boolean;
}

interface Store {
  ck: CK;
  saved: CK;
  tpl: ChecklistPlantilla | null;
  probs: Record<string, number>;
  u: Ui;
}

const esc = (s: string) => s.replace(/"/g, '\\"');

export default function ChecklistView({ datos }: { datos: DatosChecklist }) {
  const router = useRouter();
  const { toast, aviso } = useToast();
  const soloLectura = !puede(useReferencias(), "checklist.editar");
  const S = useRef<Store | null>(null);
  if (!S.current) {
    const ck = ckDesdeDatos(datos);
    S.current = {
      ck,
      saved: ckClone(ck),
      tpl: datos.plantilla,
      probs: datos.problemasPorEstado,
      u: { tab: "mot", q: "", open: new Set(), closed: new Set(), sure: null, orphan: false, prev: null, bad: new Set(), side: false, dSure: false, cb: null, drag: null, saving: false },
    };
  }
  const s = S.current;
  const { ck, u } = s;
  const [, setV] = useState(0);
  const foco = useRef<string | null>(null);
  const flash = useRef<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const timerD = useRef<ReturnType<typeof setTimeout> | null>(null);

  const render = useCallback((f?: string | null) => {
    if (f) foco.current = f;
    setV((v) => v + 1);
  }, []);

  useLayoutEffect(() => {
    const r = root.current;
    if (!r) return;
    if (flash.current) {
      const id = flash.current;
      flash.current = null;
      const el = r.querySelector<HTMLElement>(`#ckMain [data-id="${esc(id)}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.remove("flash");
        void el.offsetWidth;
        el.classList.add("flash");
        el.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
      }
    }
    if (foco.current) {
      const sel = foco.current;
      foco.current = null;
      r.querySelector<HTMLElement>(sel)?.focus();
    }
  });

  const dirty = ckDirtyTabs(ck, s.saved);
  // Con cambios sin guardar, cerrar la pestaña pide confirmación.
  const hayCambios = dirty.length > 0;
  useEffect(() => {
    if (!hayCambios) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [hayCambios]);
  useEffect(() => () => {
    if (timerD.current) clearTimeout(timerD.current);
  }, []);

  // ── Acciones ──────────────────────────────────────────────────────────────

  const ckNewSimple = (k: SimpleK, name = ""): CkEnt => {
    const e: CkEnt = { id: ckId(k[0]), dbId: null, name, code: "" };
    if (k === "est") ck.est.splice(ck.est.length - 1, 0, e);
    else ck[k].push(e);
    return e;
  };
  const ckSecMove = (k: ListaK, id: string, d: number) => {
    const a = ck[k] as { id: string }[];
    const i = a.findIndex((x) => x.id === id);
    const j = i + d;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
  };
  const ckRemoveEnt = (id: string): boolean => {
    const f = ckFind(ck, id);
    if (!f) return false;
    const { k, e } = f;
    if (k === "est") {
      const used = s.probs[(e as CkEst).code] ?? 0;
      if ((e as CkEst).code && used) {
        aviso(`No se puede borrar «${e.name}»: ${plural(used, "problema está", "problemas están")} en ese estado.`);
        return false;
      }
    }
    f.arr.splice(f.arr.indexOf(e), 1);
    if (k === "trab") ck.mot.forEach((m) => (m.tr = m.tr.filter((x) => x !== id)));
    if (k === "secM") ck.mot.forEach((m) => m.sec === id && (m.sec = ""));
    if (k === "secT") ck.trab.forEach((t) => t.sec === id && (t.sec = ""));
    if (k === "catP") ck.tipo.forEach((t) => t.cat === id && (t.cat = ""));
    aviso(`Borraste ${ckLbl[k] === "sección" || ckLbl[k] === "categoría" ? "la" : "el"} ${ckLbl[k]} «${e.name || "sin nombre"}». Se aplica al guardar.`);
    return true;
  };
  const ckReorder = (path: string, ids: string[]) => {
    const [k, a, b] = path.split("|");
    if (k === "mtr") {
      const m = ck.mot.find((x) => x.id === a);
      if (m) m.tr = ids;
      return;
    }
    if (k === "it") {
      const g = ckEnt(ck, a)?.g.find((x) => x.id === b);
      if (!g) return;
      const map = Object.fromEntries(g.items.map((x) => [x.id, x]));
      g.items = ids.map((id) => map[id]);
      return;
    }
    const arr = ck[k as ListaK] as { id: string }[];
    const set = new Set(ids);
    const pos = arr.map((x, i) => (set.has(x.id) ? i : -1)).filter((i) => i >= 0);
    const map = Object.fromEntries(arr.map((x) => [x.id, x]));
    pos.forEach((p, i) => (arr[p] = map[ids[i]]));
    if (k === "est") ck.est = ordenarEstados(ck.est);
  };
  const ckGetIt = (ref: string) => {
    const [e, g, i] = ref.split("|");
    const ent = ckEnt(ck, e)!;
    const grp = ent.g.find((x) => x.id === g)!;
    return { ent, grp, it: grp.items.find((x) => x.id === i)! };
  };
  const irA = (tab: TabK) => {
    u.tab = tab;
    u.q = "";
    u.sure = null;
    u.prev = null;
  };
  const ckAddTr = (mid: string, tid: string) => {
    const m = ck.mot.find((x) => x.id === mid)!;
    const t = ck.trab.find((x) => x.id === tid)!;
    m.tr.push(tid);
    u.cb = { mid, q: "", i: 0, open: true };
    render(`#cb-${mid}`);
    aviso(`Agregaste «${t.name}» a ${m.name}.`);
  };
  const sugerencias = (mid: string, q: string) => {
    const m = ck.mot.find((x) => x.id === mid);
    if (!m) return [];
    const nq = normV(q);
    return ck.trab.filter((t) => !m.tr.includes(t.id) && (!nq || normV(t.name).includes(nq))).slice(0, 12);
  };

  async function ckSaveAll() {
    const d = ckDirtyTabs(ck, s.saved);
    if (!d.length) return aviso("No hay cambios para guardar.");
    if (u.saving) return;
    const { errs, bad } = ckValidate(ck);
    u.bad = bad;
    if (errs.length) {
      const f = errs[0];
      irA(f.tab);
      if (f.open) u.open.add(f.open);
      const x = ckFind(ck, f.id);
      if (x) {
        const e = x.e as { sec?: string; cat?: string };
        if (e.sec) u.closed.delete(e.sec);
        if (e.cat) u.closed.delete(e.cat);
      }
      if (f.open) {
        const o = ckEnt(ck, f.open) as { sec?: string; cat?: string } | undefined;
        if (o) u.closed.delete(o.sec || o.cat || "");
      }
      if (f.tab === "trab") u.orphan = false;
      flash.current = f.id;
      render();
      aviso(`${f.m}. ${errs.length > 1 ? `Hay ${errs.length} cosas por corregir; están marcadas en rojo.` : "Corrígelo o bórralo para guardar."}`);
      return;
    }
    u.saving = true;
    render();
    let r: RespuestaGuardarChecklist;
    try {
      const res = await fetch("/api/checklist", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ borrador: ckBorrador(ck), secciones: ck.req }),
      });
      r = (await res.json().catch(() => ({ ok: false, error: "No se pudo guardar el checklist. Inténtalo otra vez." }))) as RespuestaGuardarChecklist;
    } catch {
      r = { ok: false, error: "Sin conexión. Revisa la red y vuelve a guardar." };
    }
    u.saving = false;
    if (!r.ok) {
      render();
      aviso(r.error);
      return;
    }
    // Los códigos nacen al guardar: el CK se rehace desde la base, con los mismos ids locales.
    s.ck = ckDesdeDatos(r.datos, ck);
    s.saved = ckClone(s.ck);
    s.tpl = r.datos.plantilla;
    s.probs = r.datos.problemasPorEstado;
    u.bad.clear();
    render();
    aviso(
      `Checklist guardado. ${d.some((t) => t.k === "req") ? "Las secciones obligatorias valen para las actas que se cierren desde ahora." : "El celular lo toma en la próxima visita que abra el técnico."}`
    );
    // Lo guardado se usa en el resto del panel (ckApply): motivos de Nueva visita, tipos y
    // estados de Problemas, cargos y pasos; y la campanita muestra el aviso propio.
    router.refresh();
    window.dispatchEvent(new Event("dmc:actividad"));
  }

  async function fijarPlantilla() {
    const r = await guardarPlantillaChecklistAction();
    if (!r.ok) return aviso(r.error ?? "No se pudo fijar la plantilla.");
    s.tpl = r.plantilla ?? null;
    render('[data-act="tplreset"]');
    aviso("Fijaste tu plantilla. «Reiniciar» te devuelve a este estado.");
  }

  const tplCk = () => (s.tpl?.datos ? ckDesdePlantilla(s.tpl.datos, s.saved) : null);

  function onClick(e: React.MouseEvent) {
    const t = e.target as HTMLElement;
    const tab = t.closest<HTMLElement>("[data-tab]");
    if (tab) {
      irA(tab.dataset.tab as TabK);
      render(`#ckt-${u.tab}`);
      return;
    }
    const opt = t.closest<HTMLElement>(".ck-sug li[data-tid]");
    if (opt) {
      ckAddTr(opt.closest(".ck-sug")!.id.slice(3), opt.dataset.tid!);
      return;
    }
    const b = t.closest<HTMLElement>("[data-act]");
    if (!b || b.dataset.act === "grip" || (b as HTMLButtonElement).disabled) return;
    const act = b.dataset.act!;
    const ref = b.dataset.ref ?? "";
    if (act !== "del") u.sure = null;
    if (act !== "discard") u.dSure = false;
    let f: string | null = null;
    switch (act) {
      case "save":
        void ckSaveAll();
        return;
      case "discard":
        if (!u.dSure) {
          u.dSure = true;
          render('#ckBar [data-act="discard"]');
          if (timerD.current) clearTimeout(timerD.current);
          timerD.current = setTimeout(() => {
            if (u.dSure) {
              u.dSure = false;
              render();
            }
          }, 4000);
          return;
        }
        s.ck = ckClone(s.saved);
        u.dSure = false;
        u.bad.clear();
        render();
        aviso("Descartaste los cambios. Las listas quedaron como estaban guardadas.");
        return;
      case "side":
        u.side = !u.side;
        render('[data-act="side"]');
        if (u.side) requestAnimationFrame(() => document.getElementById("ckSide")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        return;
      case "qclear":
        u.q = "";
        render("#ckQ");
        return;
      case "goto": {
        const [tb, id, open] = ref.split("|");
        irA(tb as TabK);
        const fd = ckFind(ck, id);
        if (open) u.open.add(open);
        if (fd && ["secM", "secT", "catP"].includes(fd.k)) u.closed.delete(id);
        const fe = fd?.e as { sec?: string; cat?: string } | undefined;
        if (fe?.sec) u.closed.delete(fe.sec);
        if (fe?.cat) u.closed.delete(fe.cat);
        if (open) {
          const o = ckEnt(ck, open) as { sec?: string; cat?: string } | undefined;
          if (o) {
            u.closed.delete(o.sec || o.cat || "");
            u.prev = open;
          }
        }
        if (tb === "trab") u.orphan = false;
        flash.current = id;
        render();
        return;
      }
      case "col":
        if (!u.closed.delete(ref)) u.closed.add(ref);
        f = `[data-act="col"][data-ref="${ref}"]`;
        break;
      case "sup":
      case "sdn": {
        const fd = ckFind(ck, ref);
        if (fd) ckSecMove(fd.k, ref, act === "sup" ? -1 : 1);
        f = `[data-act="${act}"][data-ref="${ref}"]:not(:disabled), [data-act="${act === "sup" ? "sdn" : "sup"}"][data-ref="${ref}"]`;
        break;
      }
      case "secnew": {
        const sec: CkSec = { id: ckId("x"), name: "" };
        (ck[ref as "secM" | "secT" | "catP"] as CkSec[]).push(sec);
        f = `#sn-${sec.id}`;
        break;
      }
      case "new":
      case "addin": {
        const k = act === "new" ? ref : ({ secM: "mot", secT: "trab", catP: "tipo" } as Record<string, string>)[ckFind(ck, ref)!.k];
        let ent: CkEnt & { sec?: string; cat?: string };
        if (k === "mot") {
          const m: CkMot = { id: ckId("m"), dbId: null, name: "", code: "", sec: act === "addin" ? ref : (ck.secM.at(-1)?.id ?? ""), tr: [] };
          ck.mot.push(m);
          u.open.add(m.id);
          ent = m;
        } else if (k === "trab") {
          const tr: CkTrab = { id: ckId("t"), dbId: null, name: "", code: "", sec: act === "addin" ? ref : (ck.secT.at(-1)?.id ?? ""), g: [] };
          ck.trab.push(tr);
          u.orphan = false;
          ent = tr;
        } else if (k === "tipo") {
          const tp: CkTipo = { id: ckId("p"), dbId: null, name: "", code: "", cat: act === "addin" ? ref : (ck.catP.at(-1)?.id ?? ""), g: [] };
          ck.tipo.push(tp);
          ent = tp;
        } else ent = ckNewSimple(k as SimpleK);
        if (ent.sec) u.closed.delete(ent.sec);
        if (ent.cat) u.closed.delete(ent.cat);
        u.prev = ent.id;
        f = `input[data-f="name"][data-ref="${ent.id}"]`;
        break;
      }
      case "sug":
        if (!ck.ges.some((g) => g.name === ref)) ckNewSimple("ges", ref);
        f = '[data-act="new"][data-ref="ges"]';
        break;
      case "open":
        if (!u.open.delete(ref)) u.open.add(ref);
        u.prev = ref.includes("~") ? ref.split("~")[0] : ref;
        f = `[data-act="open"][data-ref="${ref}"]`;
        break;
      case "clone": {
        const [ctx, id] = ref.includes("~") ? ref.split("~") : ["", ref];
        const fd = ckFind(ck, id)!;
        const src = fd.e as CkEnt & { g?: CkGrupo[]; tr?: string[]; fix?: 1 | 2; app?: boolean };
        const i = fd.arr.indexOf(src);
        const cp = { ...src, id: ckId(fd.k[0]), dbId: null, name: `${src.name} (copia)`, code: "" } as typeof src;
        if (fd.k === "est") {
          delete cp.fix;
          delete cp.app;
        }
        if (src.g) cp.g = ckDeep(src.g);
        if (src.tr) cp.tr = [...src.tr];
        fd.arr.splice(fd.k === "est" && src.fix === 2 ? i : fd.k === "est" && src.fix === 1 ? 1 : i + 1, 0, cp);
        if (ctx) {
          const m = ck.mot.find((x) => x.id === ctx)!;
          m.tr.splice(m.tr.indexOf(id) + 1, 0, cp.id);
        }
        aviso(`Clonaste «${src.name}»${src.g && src.g.length ? " con sus subdetalles" : ""}. Cámbiale el nombre.`);
        f = `input[data-f="name"][data-ref="${cp.id}"]`;
        break;
      }
      case "del": {
        if (ref.startsWith("g|")) {
          if (u.sure !== ref) {
            u.sure = ref;
            f = `[data-act="del"][data-ref="${ref}"]`;
            break;
          }
          const [, eid, gid] = ref.split("|");
          const ent = ckEnt(ck, eid)!;
          ent.g = ent.g.filter((x) => x.id !== gid);
          u.sure = null;
          f = `[data-act="gadd"][data-ref="${eid}"]`;
          break;
        }
        if (u.sure !== ref) {
          u.sure = ref;
          f = `[data-act="del"][data-ref="${ref}"]`;
          break;
        }
        u.sure = null;
        const list = ckFind(ck, ref)?.k;
        ckRemoveEnt(ref);
        f = list && ["secM", "secT", "catP"].includes(list) ? '[data-act="secnew"]' : '[data-act="new"]';
        break;
      }
      case "trout": {
        const [mid, tid] = ref.split("~");
        const m = ck.mot.find((x) => x.id === mid)!;
        const tr = ck.trab.find((x) => x.id === tid)!;
        m.tr = m.tr.filter((x) => x !== tid);
        u.open.delete(ref);
        aviso(
          ckMotOf(ck, tid).length
            ? `Quitaste «${tr.name}» de ${m.name}.`
            : `Quitaste «${tr.name}» de ${m.name}. Quedó sin motivo: lo encuentras en «Todos los trabajos».`
        );
        f = `#cb-${mid}`;
        break;
      }
      case "trnew": {
        const m = ck.mot.find((x) => x.id === ref)!;
        const tr: CkTrab = { id: ckId("t"), dbId: null, name: "", code: "", sec: ck.secT[0]?.id ?? "", g: [{ id: ckId("g"), name: "", items: [] }] };
        ck.trab.push(tr);
        m.tr.push(tr.id);
        u.open.add(`${m.id}~${tr.id}`);
        f = `input[data-f="name"][data-ref="${tr.id}"]`;
        break;
      }
      case "tm": {
        const [tid, mid] = ref.split("|");
        const m = ck.mot.find((x) => x.id === mid)!;
        m.tr = m.tr.includes(tid) ? m.tr.filter((x) => x !== tid) : [...m.tr, tid];
        f = `[data-act="tm"][data-ref="${ref}"]`;
        break;
      }
      case "orph":
        u.orphan = ref === "1";
        f = `[data-act="orph"][data-ref="${ref}"]`;
        break;
      case "gadd": {
        const ent = ckEnt(ck, ref)!;
        const g: CkGrupo = { id: ckId("g"), name: "", items: [] };
        ent.g.push(g);
        u.prev = ref;
        f = `#gn-${g.id}`;
        break;
      }
      case "mq": {
        const p = ref.split("|");
        ckGetIt(p.slice(0, 3).join("|")).it.q = p[3] === "1";
        f = `[data-act="mq"][data-ref="${ref}"]`;
        break;
      }
      case "iclone": {
        const { grp, it } = ckGetIt(ref);
        const cp = { id: ckId("i"), dbId: null, n: `${it.n} (copia)`, q: it.q };
        grp.items.splice(grp.items.indexOf(it) + 1, 0, cp);
        f = `input[data-ref$="|${cp.id}"]`;
        break;
      }
      case "irm": {
        const { grp, it } = ckGetIt(ref);
        grp.items.splice(grp.items.indexOf(it), 1);
        f = `#ga-${grp.id}`;
        break;
      }
      case "tplset":
        void fijarPlantilla();
        return;
      case "tplreset": {
        const nuevo = tplCk();
        if (!nuevo) return;
        s.ck = nuevo;
        u.bad.clear();
        render('[data-act="save"]');
        aviso("Listas reiniciadas a tu plantilla. Revisa y guarda para que valgan.");
        return;
      }
      default:
        return;
    }
    render(f);
  }

  function onInput(e: React.ChangeEvent<HTMLInputElement>) {
    const fl = e.target;
    if (fl.dataset.cb) {
      u.cb = { mid: fl.dataset.cb, q: fl.value, i: 0, open: true };
      render();
      return;
    }
    const d = fl.dataset.f;
    const ref = fl.dataset.ref ?? "";
    if (d === "name") {
      const x = ckFind(ck, ref);
      if (x) x.e.name = fl.value;
      u.bad.delete(ref);
    } else if (d === "gname") {
      const [eid, gid] = ref.split("|");
      const g = ckEnt(ck, eid)?.g.find((x) => x.id === gid);
      if (g) g.name = fl.value;
    } else if (d === "iname") {
      const { it } = ckGetIt(ref);
      it.n = fl.value;
      u.bad.delete(it.id);
    } else return;
    render();
  }

  function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const fl = e.target;
    const d = fl.dataset.f;
    const ref = fl.dataset.ref ?? "";
    if (d === "req") {
      ck.req[ref as keyof CK["req"]] = fl.checked;
      render(`[data-f="req"][data-ref="${ref}"]`);
    }
  }

  /** Lo que se elige en las listas desplegables (sección, categoría, copiar de otro motivo). */
  function elegir(d: "sec" | "cat" | "copyfrom", ref: string, valor: string, txt: string) {
    if (d === "sec" || d === "cat") {
      const x = ckFind(ck, ref)!;
      (x.e as unknown as Record<string, string>)[d] = valor;
      x.arr.splice(x.arr.indexOf(x.e), 1);
      x.arr.push(x.e);
      u.closed.delete(valor);
      flash.current = ref;
      render();
      aviso(`«${x.e.name || "Sin nombre"}» pasó a ${valor ? `«${txt}»` : "sin sección"}.`);
      return;
    }
    if (d === "copyfrom" && valor) {
      const m = ck.mot.find((x) => x.id === ref)!;
      const src = ck.mot.find((x) => x.id === valor)!;
      const add = src.tr.filter((t) => !m.tr.includes(t));
      m.tr.push(...add);
      render(`#cb-${m.id}`);
      aviso(add.length ? `Copiaste ${plural(add.length, "trabajo", "trabajos")} de ${src.name}.` : `${m.name} ya tenía todos los trabajos de ${src.name}.`);
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fm = e.currentTarget;
    const inp = fm.querySelector("input")!;
    const v = inp.value.trim();
    const [eid, gid] = (fm.dataset.add ?? "").split("|");
    const g = ckEnt(ck, eid)!.g.find((x) => x.id === gid)!;
    if (!v) {
      inp.focus();
      aviso("Escribe el nombre antes de agregar.");
      return;
    }
    if (g.items.some((i) => normV(i.n) === normV(v))) {
      aviso(`«${v}» ya está en este grupo.`);
      inp.select();
      return;
    }
    g.items.push({ id: ckId("i"), dbId: null, n: v, q: g.items.at(-1)?.q ?? true });
    inp.value = "";
    u.prev = eid;
    render(`#ga-${gid}`);
  }

  function ckDrop(sort: string, id: string) {
    render(`[data-sort="${sort}"] > [data-id="${id}"] .ck-grip`);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const t = e.target as HTMLElement;
    if (t.dataset?.cb) {
      const mid = t.dataset.cb;
      const cb = u.cb?.mid === mid ? u.cb : { mid, q: (t as HTMLInputElement).value, i: 0, open: false };
      const opts = sugerencias(mid, cb.q);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!opts.length) {
          u.cb = { ...cb, open: true };
          render();
          return;
        }
        const i = cb.open ? (cb.i + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length : 0;
        u.cb = { ...cb, i, open: true };
        render();
        requestAnimationFrame(() => document.getElementById(`so-${mid}-${i}`)?.scrollIntoView({ block: "nearest" }));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (cb.open && opts[cb.i]) ckAddTr(mid, opts[cb.i].id);
      } else if (e.key === "Escape") {
        u.cb = { ...cb, open: false };
        render();
      }
      return;
    }
    // Pestañas con flechas.
    const tb = t.closest<HTMLElement>("[data-tab]");
    if (tb && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      e.preventDefault();
      const i = CK_TABS.findIndex((x) => x.k === tb.dataset.tab);
      const n = CK_TABS[(i + (e.key === "ArrowRight" ? 1 : -1) + CK_TABS.length) % CK_TABS.length];
      irA(n.k);
      render(`#ckt-${n.k}`);
      return;
    }
    // Mover filas con el teclado.
    const g = t.closest<HTMLButtonElement>(".ck-grip");
    if (g && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const li = g.closest<HTMLElement>("[data-id]")!;
      const ul = li.parentElement!;
      const sib = (e.key === "ArrowUp" ? li.previousElementSibling : li.nextElementSibling) as HTMLElement | null;
      if (!sib || sib.querySelector(":scope > .ck-grip:disabled")) return;
      const ids = [...ul.children].map((x) => (x as HTMLElement).dataset.id!);
      const a = ids.indexOf(li.dataset.id!);
      const b = ids.indexOf(sib.dataset.id!);
      [ids[a], ids[b]] = [ids[b], ids[a]];
      ckReorder(ul.dataset.sort!, ids);
      ckDrop(ul.dataset.sort!, li.dataset.id!);
      return;
    }
    if (e.key === "Enter" && t.matches(".ck-nm input, .ck-sh input")) e.preventDefault();
  }

  // Arrastrar con el mouse o el dedo desde el agarrador.
  function onPointerDown(e: React.PointerEvent) {
    const g = (e.target as HTMLElement).closest<HTMLButtonElement>(".ck-grip");
    if (!g || g.disabled || e.button > 0) return;
    const li = g.closest<HTMLElement>("[data-id]")!;
    const ul = li.parentElement!;
    const sort = ul.dataset.sort;
    if (!sort) return;
    e.preventDefault();
    g.setPointerCapture(e.pointerId);
    const id = li.dataset.id!;
    u.drag = id;
    render();
    const orden = () => [...ul.children].map((x) => (x as HTMLElement).dataset.id!);
    const inicio = orden().join();
    const fixed = (x: Element) => !!x.querySelector(":scope > .ck-grip:disabled");
    const move = (ev: PointerEvent) => {
      const kids = [...ul.children] as HTMLElement[];
      const actual = kids.find((x) => x.dataset.id === id);
      if (!actual) return;
      const sibs = kids.filter((x) => x !== actual && !fixed(x));
      const after = sibs.find((x) => {
        const r = x.getBoundingClientRect();
        return ev.clientY < r.top + r.height / 2;
      });
      const last = kids[kids.length - 1];
      const tail = last !== actual && fixed(last) ? last : null;
      const target = after ?? tail;
      if ((actual.nextElementSibling ?? null) === target) return;
      const ids = kids.map((x) => x.dataset.id!).filter((x) => x !== id);
      ids.splice(target ? ids.indexOf(target.dataset.id!) : ids.length, 0, id);
      ckReorder(sort, ids);
      render();
    };
    const up = () => {
      g.removeEventListener("pointermove", move);
      g.removeEventListener("pointerup", up);
      g.removeEventListener("pointercancel", up);
      u.drag = null;
      if (orden().join() !== inicio) ckDrop(sort, id);
      else render();
    };
    g.addEventListener("pointermove", move);
    g.addEventListener("pointerup", up);
    g.addEventListener("pointercancel", up);
  }

  function onFocus(e: React.FocusEvent) {
    const t = e.target as HTMLElement;
    if (t.dataset?.cb && !(u.cb?.mid === t.dataset.cb && u.cb.open)) {
      u.cb = { mid: t.dataset.cb, q: (t as HTMLInputElement).value, i: 0, open: true };
      render();
    }
  }
  function onBlur(e: React.FocusEvent) {
    const t = e.target as HTMLElement;
    const c = t.dataset?.cb;
    if (c)
      setTimeout(() => {
        const ul = document.getElementById(`sg-${c}`);
        if (u.cb?.mid === c && !(ul && ul.contains(document.activeElement))) {
          u.cb = { ...u.cb, open: false };
          render();
        }
      }, 150);
  }

  // ── Piezas ────────────────────────────────────────────────────────────────

  const btn = (act: string, ref: string, ic: ReactNode, label: string, cls = "ck-ic", dis = false, title?: string) => (
    <button className={cls} type="button" data-act={act} data-ref={ref} aria-label={label} title={title ?? label} disabled={dis}>
      {ic}
    </button>
  );
  const ckDel = (ref: string, label: string, warn?: string) =>
    u.sure === ref ? (
      <button className="ck-sure" type="button" data-act="del" data-ref={ref}>
        {warn || "¿Borrar?"}
      </button>
    ) : (
      btn("del", ref, CKI.del, label, "ck-ic del")
    );
  const ckGrip = (name: string, dis = false) => (
    <button className="ck-grip" type="button" data-act="grip" aria-label={`Mover ${name || "fila"}. Usa las flechas arriba y abajo`} disabled={dis}>
      {CKI.grip}
    </button>
  );
  const bad = (id: string) => (u.bad.has(id) ? true : undefined);
  const ckNameCell = (e: CkEnt, kind: ListaK, ph: string, extra?: ReactNode) => (
    <div className="ck-nm">
      <input data-f="name" data-ref={e.id} value={e.name} placeholder={ph} aria-label={`Nombre del ${ckLbl[kind]}`} autoComplete="off" aria-invalid={bad(e.id)} onChange={onInput} />
      <small>
        {e.code ? <span className="ck-code">{e.code}</span> : <span className="ck-code new">Código al guardar</span>}
        {extra}
      </small>
    </div>
  );
  const rowCls = (id: string, open = false) => `ck-row${open ? " open" : ""}${u.drag === id ? " dragging" : ""}`;

  const ckGroups = (ent: CkTrab | CkTipo, kind: "trab" | "tipo") => {
    const word = kind === "tipo" ? "subdetalle" : "subtrabajo";
    return (
      <>
        {ent.g.map((g, gi) => (
          <div className="ck-grp" data-g={g.id} key={g.id}>
            <div className="ck-gh">
              <div className="fr">
                <label htmlFor={`gn-${g.id}`}>{kind === "tipo" ? "Título del subdetalle" : `Grupo ${gi + 1}, nombre`}</label>
                <input
                  id={`gn-${g.id}`}
                  data-f="gname"
                  data-ref={`${ent.id}|${g.id}`}
                  value={g.name}
                  placeholder={kind === "tipo" ? "Ej: Modelo de antena dañado" : "Ej: ¿Tipo de conexión?"}
                  autoComplete="off"
                  onChange={onInput}
                />
              </div>
              {ckDel(`g|${ent.id}|${g.id}`, `Borrar el grupo ${g.name}`, g.items.length ? `¿Borrar con ${g.items.length}?` : "¿Borrar?")}
            </div>
            <ul className="ck-items" data-sort={`it|${ent.id}|${g.id}`}>
              {g.items.map((it) => (
                <li className={`ck-it${u.drag === it.id ? " dragging" : ""}`} data-id={it.id} key={it.id}>
                  {ckGrip(it.n)}
                  <input data-f="iname" data-ref={`${ent.id}|${g.id}|${it.id}`} value={it.n} aria-label={`Nombre del ${word}`} autoComplete="off" aria-invalid={bad(it.id)} onChange={onInput} />
                  <span className="ck-mq" role="group" aria-label="Cómo lo registra el técnico">
                    <button type="button" data-act="mq" data-ref={`${ent.id}|${g.id}|${it.id}|0`} aria-pressed={!it.q}>
                      Marcar
                    </button>
                    <button type="button" data-act="mq" data-ref={`${ent.id}|${g.id}|${it.id}|1`} aria-pressed={it.q}>
                      Cantidad
                    </button>
                  </span>
                  {btn("iclone", `${ent.id}|${g.id}|${it.id}`, CKI.clone, `Clonar ${it.n}`)}
                  {btn("irm", `${ent.id}|${g.id}|${it.id}`, CKI.x, `Quitar ${it.n}`, "ck-ic del")}
                </li>
              ))}
            </ul>
            <form className="ck-add" data-add={`${ent.id}|${g.id}`} onSubmit={onSubmit}>
              <label className="sr" htmlFor={`ga-${g.id}`}>
                Agregar {word}
              </label>
              <input id={`ga-${g.id}`} placeholder="Ej: Tarjeta electrónica" autoComplete="off" />
              <button className="btn-out sm" type="submit">
                {CKI.plus}Agregar
              </button>
            </form>
          </div>
        ))}
        <div className="ck-more">
          <button className="btn-out sm" type="button" data-act="gadd" data-ref={ent.id}>
            {CKI.plus}
            {kind === "tipo" ? "Agregar otro subdetalle" : "Agregar otro grupo de subtrabajos"}
          </button>
        </div>
      </>
    );
  };

  const ckSecHead = (sec: CkSec, k: "secM" | "secT" | "catP", nItems: number, i: number, len: number, addLbl: string, childWord: [string, string]) => {
    const closed = u.closed.has(sec.id);
    return (
      <header className="ck-sh">
        <button className="ck-sbtn col" type="button" data-act="col" data-ref={sec.id} aria-expanded={!closed} aria-label={`${closed ? "Mostrar" : "Ocultar"} ${sec.name}`}>
          {CKI.chev}
        </button>
        <label className="sr" htmlFor={`sn-${sec.id}`}>
          Nombre de la {ckLbl[k]}
        </label>
        <input id={`sn-${sec.id}`} data-f="name" data-ref={sec.id} value={sec.name} placeholder={`Nombre de la ${ckLbl[k]}`} autoComplete="off" aria-invalid={bad(sec.id)} onChange={onInput} />
        <span className="meta num">{plural(nItems, childWord[0], childWord[1])}</span>
        <button className="ck-sbtn" type="button" data-act="sup" data-ref={sec.id} aria-label={`Subir ${sec.name}`} disabled={i === 0}>
          {CKI.up}
        </button>
        <button className="ck-sbtn" type="button" data-act="sdn" data-ref={sec.id} aria-label={`Bajar ${sec.name}`} disabled={i === len - 1}>
          {CKI.down}
        </button>
        <button className="ck-sbtn" type="button" data-act="addin" data-ref={sec.id}>
          {CKI.plus}
          {addLbl}
        </button>
        {u.sure === sec.id ? (
          <button className="ck-sbtn warn" type="button" data-act="del" data-ref={sec.id}>
            {nItems ? `¿Borrar? Sus ${nItems} quedan sin sección` : "¿Borrar?"}
          </button>
        ) : (
          <button className="ck-sbtn" type="button" data-act="del" data-ref={sec.id} aria-label={`Borrar ${sec.name}`}>
            {CKI.del}
          </button>
        )}
      </header>
    );
  };
  const ckSelSec = (e: { id: string }, k: "secM" | "secT" | "catP", secs: CkSec[], field: "sec" | "cat", val: string) => (
    <>
      <label htmlFor={`ss-${e.id}`}>{k === "catP" ? "Categoría" : "Sección"}</label>
      <SelectBuscable
        id={`ss-${e.id}`}
        claseCampo="ck-sel"
        className="!bg-none"
        valor={val}
        opciones={[
          { v: "", t: k === "catP" ? "Sin categoría" : "Sin sección" },
          ...secs.map((x) => ({ v: x.id, t: x.name || "Sin nombre" })),
        ]}
        onChange={(v) => elegir(field, e.id, v, secs.find((x) => x.id === v)?.name || "Sin nombre")}
        buscar={secs.length + 1 > 3}
      />
    </>
  );

  const ckMotRow = (m: CkMot, i: number) => {
    const open = u.open.has(m.id);
    const trs = m.tr.map((id) => ck.trab.find((t) => t.id === id)).filter((x): x is CkTrab => Boolean(x));
    const cb = u.cb?.mid === m.id ? u.cb : null;
    const sug = cb?.open ? sugerencias(m.id, cb.q) : [];
    return (
      <li className={rowCls(m.id, open)} data-id={m.id} key={m.id}>
        {ckGrip(m.name)}
        <span className="ck-n num">{i + 1}</span>
        {ckNameCell(m, "mot", "Ej: Visita de calibración")}
        <div className="ck-tools">
          <button className="ck-open" type="button" data-act="open" data-ref={m.id} aria-expanded={open}>
            {open ? "Ocultar" : "Ver"} trabajos <span className="num">{trs.length}</span>
            {CKI.chev}
          </button>
          {btn("clone", m.id, CKI.clone, `Clonar ${m.name}`)}
          {ckDel(m.id, `Borrar ${m.name}`)}
        </div>
        {open ? (
          <div className="ck-body">
            <div className="ck-inl">{ckSelSec(m, "secM", ck.secM, "sec", m.sec)}</div>
            {trs.length ? (
              <ul className="ck-list" data-sort={`mtr|${m.id}`}>
                {trs.map((t, j) => ckTrRow(t, j, m))}
              </ul>
            ) : (
              <div className="ck-empty">
                <b>Todavía no tiene trabajos.</b>Agrega uno que ya existe, crea uno nuevo o copia los de otro motivo.
              </div>
            )}
            <div className="ck-addtr">
              <div className="ck-cb">
                <label className="sr" htmlFor={`cb-${m.id}`}>
                  Agregar un trabajo que ya existe
                </label>
                <input
                  id={`cb-${m.id}`}
                  data-cb={m.id}
                  value={cb?.q ?? ""}
                  placeholder="Agregar un trabajo que ya existe…"
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={!!cb?.open}
                  aria-controls={`sg-${m.id}`}
                  aria-autocomplete="list"
                  aria-activedescendant={cb?.open && sug.length ? `so-${m.id}-${cb.i}` : undefined}
                  onChange={onInput}
                />
                <ul className="ck-sug" id={`sg-${m.id}`} role="listbox" hidden={!cb?.open}>
                  {cb?.open ? (
                    sug.length ? (
                      sug.map((t, k) => {
                        const nm = ckMotOf(ck, t.id).length;
                        return (
                          <li role="option" id={`so-${m.id}-${k}`} data-tid={t.id} aria-selected={k === cb.i} key={t.id}>
                            {t.name || "Sin nombre"}
                            <small>{nm ? plural(nm, "motivo", "motivos") : "sin motivo"}</small>
                          </li>
                        );
                      })
                    ) : (
                      <li className="none">{cb.q.trim() ? "Ningún trabajo coincide. Usa «Crear trabajo nuevo»." : "Este motivo ya tiene todos los trabajos."}</li>
                    )
                  ) : null}
                </ul>
              </div>
              <button className="btn-out" type="button" data-act="trnew" data-ref={m.id}>
                {CKI.plus}Crear trabajo nuevo
              </button>
              <label className="sr" htmlFor={`cf-${m.id}`}>
                Copiar los trabajos de otro motivo
              </label>
              <SelectBuscable
                id={`cf-${m.id}`}
                claseCampo="ck-sel"
                className="!bg-none"
                valor=""
                placeholder="Copiar los de otro motivo…"
                opciones={ck.mot.filter((x) => x.id !== m.id).map((x) => ({ v: x.id, t: `${x.name} (${x.tr.length})` }))}
                onChange={(v) => elegir("copyfrom", m.id, v, "")}
              />
            </div>
          </div>
        ) : null}
      </li>
    );
  };

  const ckTrRow = (t: CkTrab, j: number, m?: CkMot) => {
    const ref = m ? `${m.id}~${t.id}` : t.id;
    const open = u.open.has(ref);
    const mots = ckMotOf(ck, t.id);
    const sub = ckSubN(t);
    const others = m ? mots.filter((x) => x.id !== m.id) : [];
    const meta = m ? null : mots.length ? (
      <span>en {plural(mots.length, "motivo", "motivos")}</span>
    ) : (
      <span className="ck-flag">Sin motivo: el técnico no lo ve</span>
    );
    return (
      <li className={rowCls(t.id, open)} data-id={t.id} data-ctx={m ? m.id : ""} key={t.id}>
        {ckGrip(t.name)}
        <span className="ck-n num">{j + 1}</span>
        {ckNameCell(t, "trab", "Ej: Cableado local", meta)}
        <div className="ck-tools">
          <button className="ck-open" type="button" data-act="open" data-ref={ref} aria-expanded={open}>
            {open ? "Ocultar" : "Ver"} subtrabajos <span className="num">{sub}</span>
            {CKI.chev}
          </button>
          {btn("clone", ref, CKI.clone, `Clonar ${t.name} con sus subtrabajos`)}
          {m
            ? btn("trout", ref, CKI.x, `Quitar ${t.name} de ${m.name}`, "ck-ic del")
            : ckDel(t.id, `Borrar ${t.name}`, mots.length ? `¿Borrar? Sale de ${plural(mots.length, "motivo", "motivos")}` : "")}
        </div>
        {open ? (
          <div className="ck-body">
            {m && others.length ? (
              <p className="ck-shared">
                También está en {others[0].name}
                {others.length > 1 ? ` y ${plural(others.length - 1, "motivo más", "motivos más")}` : ""}: lo que cambies aquí vale en todos.
              </p>
            ) : null}
            {m ? null : (
              <>
                <div className="ck-inl">{ckSelSec(t, "secT", ck.secT, "sec", t.sec)}</div>
                <span className="ck-cap">Aparece bajo estos motivos</span>
                <div className="ck-chips">
                  {ck.mot.map((x) => (
                    <button className="ck-chip" type="button" data-act="tm" data-ref={`${t.id}|${x.id}`} aria-pressed={x.tr.includes(t.id)} key={x.id}>
                      {x.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            {ckGroups(t, "trab")}
          </div>
        ) : null}
      </li>
    );
  };

  const ckTipoRow = (p: CkTipo, i: number) => {
    const open = u.open.has(p.id);
    const sub = ckSubN(p);
    return (
      <li className={rowCls(p.id, open)} data-id={p.id} key={p.id}>
        {ckGrip(p.name)}
        <span className="ck-n num">{i + 1}</span>
        {ckNameCell(p, "tipo", "Ej: Antena con problema", sub ? null : <span>texto libre</span>)}
        <div className="ck-tools">
          <button className="ck-open" type="button" data-act="open" data-ref={p.id} aria-expanded={open}>
            {open ? "Ocultar" : "Ver"} subdetalles <span className="num">{sub}</span>
            {CKI.chev}
          </button>
          {btn("clone", p.id, CKI.clone, `Clonar ${p.name}`)}
          {ckDel(p.id, `Borrar ${p.name}`)}
        </div>
        {open ? (
          <div className="ck-body">
            <div className="ck-inl">{ckSelSec(p, "catP", ck.catP, "cat", p.cat)}</div>
            {ckGroups(p, "tipo")}
          </div>
        ) : null}
      </li>
    );
  };

  const ckSimpleRow = (e: CkEst, i: number, k: SimpleK) => {
    const fix = k === "est" ? e.fix : undefined;
    const used = k === "est" && e.code ? (s.probs[e.code] ?? 0) : 0;
    const extra = fix ? (
      <span className="ck-flag lock">{fix === 1 ? "Con este nace todo problema" : "Cierra el problema"}</span>
    ) : used ? (
      <span>{plural(used, "problema", "problemas")} hoy</span>
    ) : null;
    const ph = { com: "Ej: Falla de placas", ges: "Ej: Pedir el repuesto", est: "Ej: En cotización", car: "Ej: Jefe de tienda" }[k];
    return (
      <li className={rowCls(e.id)} data-id={e.id} key={e.id}>
        {ckGrip(e.name, !!fix)}
        <span className="ck-n num">{i + 1}</span>
        {ckNameCell(e, k, ph, extra)}
        <div className="ck-tools">
          {btn("clone", e.id, CKI.clone, `Clonar ${e.name}`)}
          {fix
            ? btn("del", e.id, CKI.lock, "Este estado no se puede quitar", "ck-ic", true)
            : k === "est" && e.app
              ? btn("del", e.id, CKI.lock, "La app lo usa al agendar: no se puede quitar", "ck-ic", true)
              : ckDel(e.id, `Borrar ${e.name}`)}
        </div>
      </li>
    );
  };

  function ckSectioned<T extends CkEnt>(
    k: "mot" | "trab" | "tipo",
    secK: "secM" | "secT" | "catP",
    items: T[],
    field: "sec" | "cat",
    rowFn: (x: T, j: number) => ReactNode,
    addLbl: string,
    word: [string, string]
  ) {
    const secs = ck[secK];
    const val = (x: T) => (x as unknown as Record<string, string>)[field] || "";
    const loose = items.filter((x) => !secs.some((sc) => sc.id === val(x)));
    return (
      <>
        {secs.map((sc, i) => {
          const its = items.filter((x) => val(x) === sc.id);
          return (
            <section className="ck-sec" data-id={sc.id} data-closed={u.closed.has(sc.id) ? "" : undefined} key={sc.id}>
              {ckSecHead(sc, secK, its.length, i, secs.length, addLbl, word)}
              {its.length ? (
                <ul className="ck-list" data-sort={`${k}|${sc.id}`}>
                  {its.map((x, j) => rowFn(x, j))}
                </ul>
              ) : (
                <div className="ck-empty">
                  Esta {ckLbl[secK]} está vacía. Usa «{addLbl}» o elige esta {ckLbl[secK]} en una fila.
                </div>
              )}
            </section>
          );
        })}
        {loose.length ? (
          <section className="ck-sec ghost">
            <header className="ck-sh">
              <b>Sin sección</b>
              <span className="meta num">{plural(loose.length, word[0], word[1])}. Elige una sección en cada fila.</span>
            </header>
            <ul className="ck-list" data-sort={`${k}|`}>
              {loose.map((x, j) => rowFn(x, j))}
            </ul>
          </section>
        ) : null}
      </>
    );
  }

  const sideBtn = (
    <button className="btn-out ck-side-tg" type="button" data-act="side" data-ref="1" aria-expanded={u.side}>
      {CKI.phone}
      {u.side ? "Ocultar vista previa" : "Ver como el técnico"}
    </button>
  );

  function ckPanel() {
    const t = CK_TABS.find((x) => x.k === u.tab)!;
    const k = t.k;
    let act: ReactNode = null;
    let body: ReactNode = null;
    if (k === "req") {
      body = (
        <ol className="ck-req">
          {CK_REQ.map(([nm, d, key], i) => {
            const on = !key || ck.req[key];
            return (
              <li className={on ? "on" : ""} key={nm}>
                <span className="st num">{i + 1}</span>
                <span>
                  <b>{nm}</b>
                  <small>{key && !ck.req[key] ? "Opcional." : d}</small>
                </span>
                {key ? (
                  <label className="switch">
                    <input type="checkbox" data-f="req" data-ref={key} checked={ck.req[key]} onChange={onChange} />
                    <span className="sw" aria-hidden="true" />
                    Obligatoria
                  </label>
                ) : (
                  <span className="lock">{CKI.lock}Siempre obligatoria</span>
                )}
              </li>
            );
          })}
        </ol>
      );
    } else if (k === "mot") {
      act = (
        <>
          <button className="btn-out" type="button" data-act="secnew" data-ref="secM">
            {CKI.plus}Nueva sección
          </button>
          <button className="btn-pri" type="button" data-act="new" data-ref="mot">
            {CKI.plus}Nuevo motivo
          </button>
        </>
      );
      body = ckSectioned("mot", "secM", ck.mot, "sec", ckMotRow, "Motivo aquí", ["motivo", "motivos"]);
    } else if (k === "tipo") {
      act = (
        <>
          <button className="btn-out" type="button" data-act="secnew" data-ref="catP">
            {CKI.plus}Nueva categoría
          </button>
          <button className="btn-pri" type="button" data-act="new" data-ref="tipo">
            {CKI.plus}Nuevo tipo
          </button>
        </>
      );
      body = ckSectioned("tipo", "catP", ck.tipo, "cat", ckTipoRow, "Tipo aquí", ["tipo", "tipos"]);
    } else if (k === "trab") {
      const orph = ck.trab.filter((x) => !ckMotOf(ck, x.id).length).length;
      act = (
        <>
          <button className="btn-out" type="button" data-act="secnew" data-ref="secT">
            {CKI.plus}Nueva sección
          </button>
          <button className="btn-pri" type="button" data-act="new" data-ref="trab">
            {CKI.plus}Nuevo trabajo
          </button>
        </>
      );
      const list = u.orphan ? ck.trab.filter((x) => !ckMotOf(ck, x.id).length) : ck.trab;
      body = (
        <>
          <div className="ck-filter">
            <button className="ck-chip" type="button" data-act="orph" data-ref="0" aria-pressed={!u.orphan}>
              Todos <span className="num">{ck.trab.length}</span>
            </button>
            <button className="ck-chip" type="button" data-act="orph" data-ref="1" aria-pressed={u.orphan} disabled={!orph}>
              Sin motivo <span className="num">{orph}</span>
            </button>
          </div>
          {u.orphan && !orph ? (
            <div className="ck-empty">
              <b>Todos los trabajos tienen al menos un motivo.</b>El técnico los ve todos.
            </div>
          ) : (
            ckSectioned("trab", "secT", list, "sec", (x) => ckTrRow(x, ck.trab.filter((y) => y.sec === x.sec).indexOf(x)), "Trabajo aquí", ["trabajo", "trabajos"])
          )}
        </>
      );
    } else {
      const sk = k as SimpleK;
      const word = { com: "Nuevo ítem", ges: "Nuevo paso", est: "Nuevo estado", car: "Nuevo cargo" }[sk];
      act = (
        <button className="btn-pri" type="button" data-act="new" data-ref={sk}>
          {CKI.plus}
          {word}
        </button>
      );
      const lista = ck[sk] as CkEst[];
      const sugs = (l: string[]) => (
        <span className="ck-chips">
          {l.map((x) => (
            <button className="ck-chip" type="button" data-act="sug" data-ref={x} key={x}>
              {CKI.plus}
              {x}
            </button>
          ))}
        </span>
      );
      const miss = sk === "ges" ? CK_GES_SUG.filter((x) => !ck.ges.some((g) => g.name.toLowerCase() === x.toLowerCase())) : [];
      body = (
        <>
          {sk === "est" ? (
            <p className="ck-note">
              {CKI.info}
              <span>Un estado con problemas encima no se puede borrar: primero cámbialos de estado en Problemas.</span>
            </p>
          ) : null}
          {lista.length ? (
            <ul className="ck-list" data-sort={`${sk}|`}>
              {lista.map((e, i) => ckSimpleRow(e, i, sk))}
            </ul>
          ) : sk !== "ges" ? (
            <div className="ck-empty">
              <b>Esta lista está vacía.</b>Usa «{word}» para agregar la primera entrada.
            </div>
          ) : (
            <div className="ck-empty">
              <b>Sin pasos todavía.</b>En Problemas cada falla se ve con su historial, pero sin pasos que marcar. Puedes partir con alguno de estos:
              {sugs(CK_GES_SUG)}
            </div>
          )}
          {sk === "ges" && ck.ges.length && miss.length ? (
            <div className="ck-more">
              <span className="ck-cap">Sugeridos:</span>
              {sugs(miss)}
            </div>
          ) : null}
        </>
      );
    }
    return (
      <section className="ck-panel" role="tabpanel" id={`ckp-${k}`} aria-labelledby={`ckt-${k}`}>
        <header className="ck-ph">
          <div>
            <h2>{t.h}</h2>
            <p>{t.d}</p>
          </div>
          <div className="ck-ph-act">
            {act}
            {sideBtn}
          </div>
        </header>
        {body}
      </section>
    );
  }

  function ckTplCard() {
    const tc = tplCk();
    const same = !!tc && ckFirma(tc) === ckFirma(ck);
    return (
      <section className="ck-tpl">
        <div>
          <b>Tu plantilla</b>
          <p>{s.tpl ? `Fijada el ${fechaCorta(s.tpl.actualizadoEn)}.` : "Todavía no fijas ninguna."}</p>
        </div>
        <div>
          <button className="btn-out sm" type="button" data-act="tplset" disabled={dirty.length > 0 || soloLectura} title={dirty.length ? "Guarda primero los cambios" : undefined}>
            Fijar como mi plantilla
          </button>
          <button className="btn-out sm" type="button" data-act="tplreset" disabled={!tc || same || soloLectura}>
            Reiniciar a mi plantilla
          </button>
        </div>
      </section>
    );
  }

  function ckMain() {
    const q = u.q.trim();
    if (q) {
      const r = ckSearch(ck, q);
      const mark = (txt: string) => {
        const i = normV(txt).indexOf(normV(q));
        return i < 0 ? (
          txt
        ) : (
          <>
            {txt.slice(0, i)}
            <mark>{txt.slice(i, i + q.length)}</mark>
            {txt.slice(i + q.length)}
          </>
        );
      };
      return (
        <section className="ck-panel">
          <header className="ck-ph">
            <div>
              <h2>
                {plural(r.length, "resultado", "resultados")} para «{q}»
              </h2>
              <p>Elige uno para ir a su lista.</p>
            </div>
            <div className="ck-ph-act">
              <button className="btn-out sm" type="button" data-act="qclear">
                Borrar búsqueda
              </button>
            </div>
          </header>
          {r.length ? (
            <ul className="ck-res">
              {r.slice(0, 60).map((x) => (
                <li key={`${x.tab}-${x.id}`}>
                  <button type="button" data-act="goto" data-ref={`${x.tab}|${x.id}|${x.open ?? ""}`}>
                    <b>{mark(x.label)}</b>
                    <small>{x.ctx}</small>
                    <span className="where">{CK_TABS.find((y) => y.k === x.tab)!.t}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ck-empty">
              <b>Nada coincide.</b>Prueba con otra palabra o revisa cómo está escrito.
            </div>
          )}
        </section>
      );
    }
    return (
      <>
        {ckPanel()}
        {ckTplCard()}
      </>
    );
  }

  const nGuardadas = ckCount(s.saved);
  return (
    <div className="dmc pagina">
      <section
        className="wrap ck"
        aria-labelledby="ckTitle"
        ref={root}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onFocus={onFocus}
        onBlur={onBlur}
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest(".ck-sug")) e.preventDefault();
        }}
      >
        <header className="top">
          <div>
            <h1 id="ckTitle">Checklist</h1>
            <p id="ckSub">{plural(nGuardadas, "entrada guardada", "entradas guardadas")} en 8 listas.</p>
          </div>
          <div className="v-actions">
            <label className="v-search ck-search">
              {CKI.search}
              <span className="sr">Buscar en las listas</span>
              <input
                id="ckQ"
                type="search"
                placeholder="Buscar en todas las listas"
                autoComplete="off"
                value={u.q}
                onChange={(e) => {
                  u.q = e.target.value;
                  render();
                }}
              />
            </label>
            {soloLectura ? null : (
              <button className="btn-pri" type="button" id="ckSave" data-act="save" disabled={!dirty.length || u.saving}>
                {CKI.check}
                <span id="ckSaveL">{u.saving ? "Guardando…" : dirty.length ? "Guardar cambios" : "Sin cambios"}</span>
              </button>
            )}
          </div>
        </header>
        <nav className="ck-tabs" role="tablist" aria-label="Listas del checklist" id="ckTabs">
          {CK_TABS.map((t) => {
            const c = t.k === "req" ? reqCount(ck) : (ck[t.k] as unknown[]).length;
            const d = dirty.includes(t);
            return (
              <button
                type="button"
                role="tab"
                id={`ckt-${t.k}`}
                key={t.k}
                aria-selected={!u.q.trim() && u.tab === t.k}
                aria-controls={`ckp-${t.k}`}
                tabIndex={u.tab === t.k ? 0 : -1}
                data-tab={t.k}
              >
                {t.t}
                <span className="n num">{c}</span>
                {d ? (
                  <>
                    <span className="dot" title="Con cambios sin guardar" />
                    <span className="sr">, con cambios sin guardar</span>
                  </>
                ) : null}
              </button>
            );
          })}
        </nav>
        <div className="ck-grid">
          <div className="ck-main" id="ckMain">
            {ckMain()}
          </div>
          <Celular ck={ck} tab={u.tab} prev={u.prev} open={u.open} show={u.side} />
        </div>
        {dirty.length && !soloLectura ? (
          <div className="ck-bar" id="ckBar" role="status">
            <span>
              Cambios sin guardar en {plural(dirty.length, "lista", "listas")}
              <small>{dirty.map((t) => t.t).join(", ")}</small>
            </span>
            <button className={`btn-out sm${u.dSure ? " sure" : ""}`} type="button" data-act="discard">
              {u.dSure ? "¿Descartar todo?" : "Descartar"}
            </button>
            <button className="btn-pri sm" type="button" data-act="save" disabled={u.saving}>
              Guardar cambios
            </button>
          </div>
        ) : null}
        <Toast texto={toast} variante="panel" />
      </section>
    </div>
  );
}
