import { encargosDeSemana, listaDeCompras } from "../calculo";
import { diaSemana, diaYMes, diasEntre, hoy, lunesDe } from "../fechas";
import type { Entidades } from "../tipos";

const unir = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
const paquetes = (n: number) => `${n} ${n === 1 ? "paquete" : "paquetes"}`;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Para este sábado faltan 3 paquetes de rosas y 1 de ranúnculos.» */
export function fraseDeCompras(
  ent: Entidades,
  semana: string,
): { listo: boolean; texto: string } | null {
  const fechas = encargosDeSemana(ent, semana)
    .map((e) => e.fechaEvento)
    .sort();
  if (!fechas.length) return null;
  const f = fechas.find((x) => diaSemana(x) === 5) ?? fechas[0]!;
  const dias = diasEntre(hoy(), f);
  const cuando =
    dias === 0
      ? "hoy"
      : dias === 1
        ? "mañana"
        : dias > 1 && dias < 7
          ? `este ${diaYMes(f).split(" ")[0]}`
          : `el ${diaYMes(f)}`;
  const faltan = listaDeCompras(ent, semana).filter((l) => !l.comprado);
  if (!faltan.length)
    return {
      listo: true,
      texto: `${mayuscula(`para ${cuando}`)} ya está todo comprado. A trabajar.`,
    };
  faltan.sort((a, b) => b.faltan - a.faltan);
  const [a, b, ...resto] = faltan;
  const partes = [`${paquetes(a!.faltan)} de ${a!.insumo.plural}`];
  if (b) partes.push(`${b.faltan} de ${b.insumo.plural}`);
  if (resto.length) partes.push(`${resto.length} ${resto.length === 1 ? "insumo" : "insumos"} más`);
  const verbo = a!.faltan === 1 && faltan.length === 1 ? "falta" : "faltan";
  return { listo: false, texto: `Para ${cuando} ${verbo} ${unir(partes)}.` };
}

/** La semana de la próxima boda activa; si no hay ninguna, la actual. */
export function semanaProxima(ent: Entidades): string {
  const f = ent.encargos
    .filter(
      (e) => (e.estado === "Confirmado" || e.estado === "En producción") && e.fechaEvento >= hoy(),
    )
    .map((e) => e.fechaEvento)
    .sort()[0];
  return lunesDe(f ?? hoy());
}
