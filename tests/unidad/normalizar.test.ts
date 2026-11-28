import { describe, expect, it } from "vitest";
import { coincide, normalizar } from "@/lib/ui/normalizar";
import { sinTildes } from "@/lib/ui/formato";
import { normV } from "@/components/admin/usuarios/comun";
import { normV as normVChecklist } from "@/components/admin/checklist/modelo";
import { buscarComuna, mapaComunas } from "@/lib/ui/comunas";

// B-01 (docs/bugs.md): una sola normalización para todos los buscadores.
describe("normalizar", () => {
  it("ignora mayúsculas, tildes, diéresis y espacios a los lados", () => {
    expect(normalizar("  Maipú ")).toBe("maipu");
    expect(normalizar("ÑUÑOA")).toBe("nunoa");
    expect(normalizar("Pingüino")).toBe("pinguino");
    expect(normalizar(null)).toBe("");
  });
  it("«maipu» encuentra «Maipú» y al revés", () => {
    expect(coincide("Arauco Maipú", "maipu")).toBe(true);
    expect(coincide("Arauco Maipu", "MAIPÚ")).toBe(true);
    expect(coincide("Providencia", "maipu")).toBe(false);
    expect(coincide("lo que sea", "  ")).toBe(true);
  });
  it("las copias antiguas son la misma función", () => {
    for (const f of [sinTildes, normV, normVChecklist]) expect(f(" Peñalolén ")).toBe(normalizar("Peñalolén"));
  });
});

// B-04: la comuna se reconoce sin tildes y se guarda escrita como en la lista.
describe("buscarComuna", () => {
  const m = mapaComunas([{ comuna: "Maipu", region: "Metropolitana de Santiago" }, { comuna: "Ancud", region: "Los Lagos" }]);
  it("«maipu» → «Maipú» con su región", () => {
    const r = buscarComuna(m, "maipu");
    expect(r?.comuna).toBe("Maipú");
    expect(r?.region).toBeTruthy();
  });
  it("la misma comuna escrita sin tilde en la base no se repite en la lista", () => {
    expect([...m.keys()].filter((c) => normalizar(c) === "maipu")).toEqual(["Maipú"]);
  });
  it("una que no está devuelve null", () => {
    expect(buscarComuna(m, "zzz")).toBeNull();
    expect(buscarComuna(m, "")).toBeNull();
  });
});
