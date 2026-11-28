import { describe, expect, it } from "vitest";
import { gruposDeSubtrabajos } from "@/lib/ui/subtrabajos";
import { ckBorrador, ckDesdeDatos, ckValidate, type CK } from "@/components/admin/checklist/modelo";
import type { DatosChecklist } from "@/lib/contratos/checklist-panel";
import { borradorChecklist } from "@/lib/validacion/checklist";
import type { CatalogoTrabajo, CatalogoTrabajoSubtrabajo } from "@/lib/types";

let id = 0;
const sub = (etiqueta: string, grupo: string | null = null): CatalogoTrabajoSubtrabajo => ({
  id: (id += 1),
  trabajoId: 1,
  etiqueta,
  grupo,
  orden: id,
  permiteCantidad: false,
  activo: true,
});

const trabajo = (subtrabajos: CatalogoTrabajoSubtrabajo[], grupoLabel: string | null = "Antenas"): CatalogoTrabajo => ({
  id: 1,
  codigo: "CAMBIO",
  nombre: "Cambio de equipos",
  grupoLabel,
  singular: null,
  orden: 1,
  activo: true,
  subtrabajos,
  motivosCodigos: [],
  ordenEnMotivo: {},
});

describe("gruposDeSubtrabajos", () => {
  it("sin grupos adicionales devuelve uno solo, titulado con grupoLabel", () => {
    const g = gruposDeSubtrabajos(trabajo([sub("Pórtico 1"), sub("Pórtico 2")]));
    expect(g).toHaveLength(1);
    expect(g[0].titulo).toBe("Antenas");
    expect(g[0].subtrabajos.map((s) => s.etiqueta)).toEqual(["Pórtico 1", "Pórtico 2"]);
  });

  it("reparte por grupo, con el primero siempre arriba", () => {
    const g = gruposDeSubtrabajos(
      trabajo([sub("Cable UTP", "Cables"), sub("Pórtico 1"), sub("Fuente", "Energía"), sub("Cable coaxial", "cables ")])
    );
    expect(g.map((x) => x.titulo)).toEqual(["Antenas", "Cables", "Energía"]);
    expect(g[1].subtrabajos.map((s) => s.etiqueta)).toEqual(["Cable UTP", "Cable coaxial"]);
  });

  it("sin grupoLabel usa el título por defecto", () => {
    expect(gruposDeSubtrabajos(trabajo([sub("A")], null))[0].titulo).toBe("Subtrabajos");
  });
});

const datos = (trabajos: CatalogoTrabajo[]): DatosChecklist => ({
  secciones: { problemas: false, interno: false, fotos: true },
  seccionesMotivo: [],
  motivos: [],
  seccionesTrabajo: [],
  trabajos,
  seccionesProblema: [],
  tipos: [],
  internos: [],
  gestion: [],
  estados: [],
  problemasPorEstado: {},
  cargos: [],
  plantilla: null,
});

describe("editor del checklist: grupos de subtrabajos", () => {
  it("ida y vuelta: lo que se lee se vuelve a mandar con el mismo grupo y en bloque", () => {
    const ck = ckDesdeDatos(datos([trabajo([sub("Pórtico 1"), sub("Cable UTP", "Cables"), sub("Pórtico 2"), sub("Fuente", "Energía")])]));
    expect(ck.trab[0].g.map((g) => g.name)).toEqual(["Antenas", "Cables", "Energía"]);
    const [t] = ckBorrador(ck).trabajos;
    expect(t.grupoLabel).toBe("Antenas");
    expect(t.subtrabajos.map((x) => [x.etiqueta, x.grupo])).toEqual([
      ["Pórtico 1", null],
      ["Pórtico 2", null],
      ["Cable UTP", "Cables"],
      ["Fuente", "Energía"],
    ]);
  });

  it("no deja guardar un grupo con subtrabajos y sin nombre, ni dos grupos con el mismo nombre", () => {
    const con = (nombres: string[]): CK => {
      const ck = ckDesdeDatos(datos([trabajo([sub("Base")])]));
      nombres.forEach((name, i) => ck.trab[0].g.push({ id: `g${i}`, name, items: [{ id: `i${i}`, dbId: null, n: `Op ${i}`, q: false }] }));
      return ck;
    };
    expect(ckValidate(con(["Cables", "Energía"])).errs).toEqual([]);
    expect(ckValidate(con([" "])).errs[0].m).toMatch(/sin nombre/);
    expect(ckValidate(con(["Cables", "cables"])).errs[0].m).toMatch(/dos grupos/);
    expect(ckValidate(con(["antenas"])).errs[0].m).toMatch(/dos grupos/);
    // Un grupo vacío no se guarda: no molesta.
    const vacio = con(["Cables"]);
    vacio.trab[0].g.push({ id: "vacio", name: "", items: [] });
    expect(ckValidate(vacio).errs).toEqual([]);
  });

  it("una opción repetida dentro del mismo trabajo no se guarda: el acta la guarda por su nombre", () => {
    const ck = con2();
    expect(ckValidate(ck).errs[0].m).toMatch(/repetido/);
  });

  it("la validación del servidor acepta el grupo y lo limita a 60 caracteres", () => {
    const borrador = (grupo: string | null) => ({
      motivos: [],
      problemas: [],
      trabajos: [
        { id: null, nombre: "T", grupoLabel: null, subtrabajos: [{ id: null, etiqueta: "A", permiteCantidad: false, grupo }] },
      ],
    });
    expect(borradorChecklist.safeParse(borrador("Cables")).success).toBe(true);
    expect(borradorChecklist.safeParse(borrador(null)).success).toBe(true);
    expect(borradorChecklist.safeParse(borrador("x".repeat(61))).success).toBe(false);
  });
});

function con2(): CK {
  const ck = ckDesdeDatos(datos([trabajo([sub("1 m")])]));
  ck.trab[0].g.push({ id: "g2", name: "Desde la caja", items: [{ id: "i2", dbId: null, n: "1 m", q: false }] });
  return ck;
}
