// Contrato entre el servidor y el panel del técnico (panel-operacion.html › #tp).
// Solo tipos: la forma en que cada pantalla recibe las visitas, ya resueltas
// (nombres, dirección, horas) para que el navegador no tenga que armarlas.

/** El estado como lo pinta la demo (tpBadge). */
export type TpEstado = "programada" | "en_curso" | "pendiente" | "completada" | "cancelada" | "reagendada";

export interface TpContacto {
  nombre: string;
  cargo: string | null;
  /** «+56 9 6620 1188» o null. */
  tel: string | null;
}

/** Una visita del técnico, para las tarjetas, Inicio, Mis visitas y la página de la visita. */
export interface TpVisita {
  id: number;
  folio: string;
  sucursalId: number;
  /** El día que cuenta, 'AAAA-MM-DD' (con margen de días, el de hoy mientras siga abierta). */
  fecha: string;
  /** 'HH:MM' o null = sin hora. */
  hora: string | null;
  estado: TpEstado;
  cliente: string;
  sucursal: string;
  mall: string | null;
  /** «Av. Kennedy 9001, Las Condes» o «Sin dirección registrada». */
  direccion: string;
  motivos: string[];
  motivosCodigos: string[];
  /** El titular, «Nombre Apellido». */
  tecnico: string;
  ayudante: string | null;
  /** Va de ayudante: la visita es de otro técnico. */
  soyAyudante: boolean;
  /** EN_CURSO y la inició el otro técnico: su nombre. */
  tomadaPor: string | null;
  /** 'HH:MM' de llegada (en curso o completada). */
  inicio: string | null;
  /** Milisegundos (época) de la llegada, para el cronómetro. */
  inicioMs: number | null;
  /** 'HH:MM' de cierre. */
  fin: string | null;
  trabajos: number;
  fotos: number;
  /** Problemas que levantó y siguen sin resolver. */
  problemasAbiertos: number;
  necesita: string;
  contacto: TpContacto | null;
  /** El teléfono del local, si el contacto no trae uno. */
  telLocal: string | null;
  solicitadoPor: string;
  /** PENDIENTE: el técnico avisó que no se pudo. */
  noRealizada: { hora: string; motivo: string } | null;
  cancelMotivo: string | null;
  /** REAGENDADA: para cuándo y por qué. */
  reagendada: { fecha: string | null; hora: string | null; motivo: string } | null;
  /** La cerró este técnico y sigue en plazo: la puede corregir. */
  corregible: boolean;
  /** «27/11/2026 a las 13:40». */
  editHasta: string | null;
}

/** Lo que muestra la cabecera: quién es el técnico. */
export interface TpYo {
  nombre: string;
  corto: string;
  rut: string;
  correo: string;
  telefono: string | null;
  cargo: string;
}

/** Una línea de «Trabajo realizado» o de un problema: «Fuente de poder AM × 2». */
export interface TpItem {
  n: string;
  c: number;
}

/** El acta cerrada, para el panel de solo lectura (#tpDet). */
export interface TpDetalle {
  folio: string;
  sucursal: string;
  cliente: string;
  direccion: string;
  motivos: string[];
  fecha: string;
  inicio: string | null;
  fin: string | null;
  minutos: number;
  necesita: string;
  ayudante: string | null;
  trabajos: { tipo: string; titulo: string; items: TpItem[] }[];
  observacion: string | null;
  problemas: { tipo: string; items: TpItem[]; que: string | null; resuelto: boolean }[];
  fotos: string[];
  videos: { url: string; dur: string }[];
  interno: { items: string[]; texto: string | null; fotos: string[]; videos: string[] } | null;
  firma: { nombre: string; cargo: string; rut: string; hora: string; img: string } | null;
}

/* ---------- Checklist que usa el formulario ---------- */

export interface TfOpcion {
  /** Id de la opción en el catálogo (subtrabajo u opción de problema), como texto. */
  id: string;
  n: string;
  /** Lleva cantidad (− N +) en vez de casilla. */
  q: boolean;
}
export interface TfGrupo {
  name: string | null;
  items: TfOpcion[];
}
export interface TfTrabajo {
  codigo: string;
  name: string;
  g: TfGrupo[];
}
export interface TfTipoProblema {
  codigo: string;
  name: string;
  /** La categoría (sección del catálogo). */
  cat: string;
  g: TfGrupo[];
}
export interface TfChecklist {
  motivos: { codigo: string; name: string; tr: string[] }[];
  trabajos: TfTrabajo[];
  categorias: string[];
  tipos: TfTipoProblema[];
  internos: { codigo: string; name: string }[];
  cargos: string[];
  /** Secciones del acta marcadas como obligatorias en Checklist (p3, p4, p5). */
  req: { p3: boolean; p4: boolean; p5: boolean };
  /** El rol puede grabar video. */
  video: boolean;
}

/** Selección de opciones: id de la opción → cantidad (1 en las casillas). */
export type TfSel = Record<string, number>;

export interface TfMotivo {
  codigo: string;
  name: string;
  agendado: boolean;
  tr: { codigo: string; sel: TfSel }[];
}
export interface TfProblema {
  /** Id en la base, si ya estaba en el acta (al corregir). */
  id?: number | null;
  tipo: string;
  sel: TfSel;
  que: string;
}
export interface TfFoto {
  /** Id de la base, si ya estaba guardada (al corregir). */
  id?: number;
  url: string;
  rot: number;
  hora: string;
}
export interface TfVideo {
  /** Id de la base; negativo mientras se sube. */
  id: number;
  url: string;
  dur: string;
  w: number | string;
  h: number | string;
  mb: string;
  progreso: number | null;
  error: string | null;
}
export interface TfFirma {
  nombre: string;
  rut: string;
  img: string;
  hora: string;
  /** La de la base: al corregir se conserva. */
  original?: boolean;
}
export type TfClave = "s1" | "s2" | "s3" | "s4" | "s5" | "s6";

/** Lo que escribe el técnico (tfNew de la demo). */
export interface TfDatos {
  resp: { nombre: string; rut: string; tel: string; mail: string; cargo: string };
  mot: TfMotivo[];
  det: string;
  probs: TfProblema[];
  /** Problema que venía a resolver (id) → «ok» | «sigue». */
  prev: Record<string, "ok" | "sigue">;
  com: { items: string[]; texto: string; fotos: TfFoto[]; videos: TfVideo[] };
  fotos: TfFoto[];
  videos: TfVideo[];
  firma: TfFirma | null;
  done: Partial<Record<TfClave, boolean>>;
  s5skip?: boolean;
}

/** La visita tal como la necesita el formulario. */
export interface TfVisita {
  id: number;
  folio: string;
  sucursal: string;
  cliente: string;
  direccion: string;
  inicio: string | null;
  motivos: { codigo: string; name: string }[];
  contacto: TpContacto | null;
  /** Personas del local: contactos de la tienda y quienes ya firmaron. */
  personas: { l: string; nombre: string; cargo: string | null; tel: string | null; rut: string | null; mail: string | null }[];
  /** Problemas que la visita venía a resolver. */
  prev: { id: number; tipo: string; quien: string; fecha: string; que: string }[];
  editHasta: string | null;
  /** Al corregir: el acta como quedó y cuántas correcciones tenía. */
  acta: (TfDatos & { ediciones: number }) | null;
  /** Lo que ya se subió de video mientras estaba en curso. */
  videos: { trabajo: TfVideo[]; interno: TfVideo[] };
}
