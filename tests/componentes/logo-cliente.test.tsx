import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LogoCliente, { urlLogoCliente } from "@/components/admin/clientes/LogoCliente";

// El cuadrado del cliente en Clientes: el logo de sys_clientes si hay, y si no
// (o si la imagen no llega) las iniciales de siempre.

describe("LogoCliente", () => {
  it("sin logo muestra las iniciales, sin pedir imagen", () => {
    const { container } = render(<LogoCliente clienteId={7} nombre="Ripley Chile" version={null} />);
    const caja = container.querySelector(".cl-mono")!;
    expect(caja.textContent).toBe("RC");
    expect(caja.querySelector("img")).toBeNull();
    expect(caja.classList.contains("con-logo")).toBe(false);
  });

  it("con logo pide la imagen versionada y no muestra las iniciales", () => {
    const { container } = render(<LogoCliente clienteId={7} nombre="Ripley Chile" version="2026-11-24T10:00:00" tamano="lg" />);
    const caja = container.querySelector(".cl-mono")!;
    expect(caja.className).toBe("cl-mono lg con-logo");
    expect(caja.querySelector("img")?.getAttribute("src")).toBe("/api/cliente/logo/7?v=2026-11-24T10%3A00%3A00");
    expect(caja.textContent).toBe("");
  });

  it("si la imagen falla vuelve a las iniciales", () => {
    const { container } = render(<LogoCliente clienteId={7} nombre="Ripley Chile" version="2026-11-24T10:00:00" />);
    fireEvent.error(container.querySelector("img")!);
    const caja = container.querySelector(".cl-mono")!;
    expect(caja.querySelector("img")).toBeNull();
    expect(caja.textContent).toBe("RC");
  });

  it("urlLogoCliente: null sin versión", () => {
    expect(urlLogoCliente(3, null)).toBeNull();
    expect(urlLogoCliente(3, undefined)).toBeNull();
  });
});
