import { describe, expect, it } from "vitest";
import { cuandoSeVio, detalleEquipo, equipoDe } from "@/lib/ui/equipo";
import {
  MENSAJE,
  digitosTelefono,
  fuerzaClave,
  reglasClave,
  telefonoLegible,
  telefonoParaGuardar,
  validarDatosCuenta,
} from "@/lib/contratos/cuenta";
import { dimensionesImagen } from "@/lib/imagen";
import { firmarToken, verificarToken } from "@/lib/session";

// Mi cuenta (panel-operacion.html › section[data-view="cuenta"]): reglas de la demo.

const CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const SAFARI_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const EDGE_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

describe("equipo de una sesión", () => {
  it("nombra el equipo y el navegador como la demo", () => {
    expect(detalleEquipo(CHROME_WIN, "Santiago")).toBe("Chrome en Windows, Santiago");
    expect(equipoDe(SAFARI_IOS)).toEqual({ nombre: "iPhone", navegador: "Safari en iOS 18", tipo: "phone" });
    expect(detalleEquipo(EDGE_WIN, null)).toBe("Edge en Windows");
    expect(equipoDe(ANDROID).tipo).toBe("phone");
    expect(equipoDe(null).nombre).toBe("Equipo desconocido");
  });

  it("dice cuándo se vio: min, horas, ayer y fecha", () => {
    const ahora = new Date(2026, 10, 28, 14, 0);
    expect(cuandoSeVio("2026-11-28T13:59:40", ahora)).toBe("Hace un momento");
    expect(cuandoSeVio("2026-11-28T13:48:00", ahora)).toBe("Hace 12 min");
    expect(cuandoSeVio("2026-11-28T12:00:00", ahora)).toBe("Hace 2 horas");
    expect(cuandoSeVio("2026-11-27T18:10:00", ahora)).toBe("Ayer, 18:10");
    expect(cuandoSeVio("2026-11-24T09:05:00", ahora)).toBe("24 nov, 09:05");
  });
});

describe("datos de la cuenta", () => {
  it("valida nombre, correo y teléfono de 9 dígitos con los textos de la demo", () => {
    expect(validarDatosCuenta({ nombre: "H", email: "malo@", telefono: "2234 5678" })).toEqual({
      nombre: MENSAJE.nombre,
      email: MENSAJE.email,
      telefono: MENSAJE.telefono,
    });
    expect(validarDatosCuenta({ nombre: "Harold", email: "h@grupodmc.cl", telefono: "2 2345 6789" })).toEqual({});
    expect(validarDatosCuenta({ nombre: "Harold", email: "h@grupodmc.cl", telefono: "" })).toEqual({});
  });

  it("guarda el teléfono con el formato del sistema y lo muestra sin el +56", () => {
    expect(telefonoParaGuardar("922345678")).toBe("+56 9 2234 5678");
    expect(telefonoParaGuardar("2 2345 6789")).toBe("+56 2 2345 6789");
    expect(telefonoParaGuardar("")).toBeNull();
    expect(telefonoLegible("+56 9 1234 5678")).toBe("9 1234 5678");
    expect(digitosTelefono("+56912345678")).toBe("912345678");
    // Un valor de antes con otra forma se muestra tal cual.
    expect(telefonoLegible("anexo 204")).toBe("anexo 204");
  });
});

describe("contraseña", () => {
  const correo = "hperalta@grupodmc.cl";
  const ok = (a: string, n: string, r: string) => reglasClave(a, n, r, correo).map(([x]) => x);

  it("las cuatro reglas, una por una", () => {
    expect(ok("", "", "")).toEqual([false, false, false, false]);
    expect(ok("vieja", "corta", "")).toEqual([false, true, true, false]);
    expect(ok("vieja", "hperalta-2026", "")).toEqual([true, false, true, false]);
    expect(ok("Nueva-clave-1", "Nueva-clave-1", "")).toEqual([true, true, false, false]);
    expect(ok("vieja", "Nueva-clave-1", "Nueva-clave-1")).toEqual([true, true, true, true]);
  });

  it("el medidor: Débil, Aceptable y Fuerte", () => {
    expect(fuerzaClave("")).toBe(0);
    expect(fuerzaClave("abcdefghij")).toBe(1);
    expect(fuerzaClave("Abcdefghij1")).toBe(2);
    expect(fuerzaClave("Abcdefghij1234-x")).toBe(3);
  });
});

describe("medidas de una imagen", () => {
  it("lee ancho y alto de un PNG y de un JPEG", () => {
    const png = Buffer.alloc(24);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
    png.write("IHDR", 12, "latin1");
    png.writeUInt32BE(256, 16);
    png.writeUInt32BE(128, 20);
    expect(dimensionesImagen(png)).toEqual({ ancho: 256, alto: 128 });

    // SOI, APP0 (largo 4) y SOF0 con alto 256 y ancho 256.
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x00, 0x01, 0x00, 0x03, 0, 0, 0, 0]);
    expect(dimensionesImagen(jpeg)).toEqual({ ancho: 256, alto: 256 });
    expect(dimensionesImagen(Buffer.from("no es imagen"))).toBeNull();
  });
});

describe("token con sesión de equipo", () => {
  it("lleva el sid firmado y rechaza uno con otra forma", async () => {
    const sid = "a".repeat(32);
    const t = await verificarToken(await firmarToken(4, 2, Date.now(), undefined, sid));
    expect(t).toMatchObject({ uid: 4, sv: 2, sid });
    const sinSid = await verificarToken(await firmarToken(4, 2));
    expect(sinSid?.sid).toBeUndefined();
  });
});
