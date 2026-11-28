// Contraseñas generadas: la del botón «Generar» de una cuenta y la temporal de
// «Contraseñas pedidas». Las mismas reglas que la demo: 12 caracteres sin los
// que se confunden al dictarlos (0/O, 1/l/I) y un símbolo en la sexta posición.
// Sirve en el navegador y en el servidor (crypto.getRandomValues existe en los dos).

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const SIMBOLOS = "#$%&*+?";
export const LARGO_CLAVE_GENERADA = 12;

export function generarClave(): string {
  const azar = globalThis.crypto.getRandomValues(new Uint32Array(LARGO_CLAVE_GENERADA));
  let clave = "";
  azar.forEach((x, i) => {
    clave += i === 5 ? SIMBOLOS[x % SIMBOLOS.length] : LETRAS[x % LETRAS.length];
  });
  return clave;
}
