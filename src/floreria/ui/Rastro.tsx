import { momento } from "../fechas";
import { numero, pesos, SIN_DATOS } from "../formato";
import type { Comparacion } from "../conciliacion";
import type { Evento, Foto } from "../tipos";
import { cx } from "./piezas";

const ETIQUETA: Record<string, string> = {
  estado: "Estado",
  pareja: "Pareja",
  salon: "Salón",
  fechaEvento: "Fecha",
  unidades: "Unidades",
  hechas: "Unidades hechas",
  importe: "Importe",
  anticipo: "Anticipo",
  costoReal: "Costo real",
  nombre: "Nombre",
  precio: "Precio",
  mermaPct: "Merma %",
  paquete: "Paquete",
  archivado: "Archivado",
  horas: "Horas",
  margenPct: "Margen %",
  paquetes: "Paquetes",
  precioReal: "Precio real",
  tarifaHora: "Hora de taller",
  minimoEncargo: "Encargo mínimo",
  montajeCosto: "Costo de montaje",
  montajePrecio: "Montaje al cliente",
  diasMinimos: "Días mínimos",
  anticipoPct: "Anticipo %",
};
const EN_PESOS = [
  "importe",
  "anticipo",
  "costoReal",
  "precio",
  "precioReal",
  "tarifaHora",
  "minimoEncargo",
  "montajeCosto",
  "montajePrecio",
];
const mostrar = (campo: string, v: Foto[string] | undefined) =>
  v === null || v === undefined
    ? "sin dato"
    : typeof v === "string"
      ? v
      : EN_PESOS.includes(campo)
        ? pesos(v, true)
        : numero(v);

/** Un evento con lo que cambió: valor anterior, valor nuevo, motivo y quién lo hizo. */
export function Rastro({ e, firma = true }: { e: Evento; firma?: boolean }) {
  const cambios = Object.keys(ETIQUETA).filter(
    (k) => e.antes && k in e.despues && e.antes[k] !== e.despues[k],
  );
  return (
    <div>
      <p>{e.efecto}</p>
      {e.motivo && <p className="text-sm">Motivo: {e.motivo}</p>}
      {cambios.map((k) => (
        <p key={k} className="text-sm text-tenue">
          {ETIQUETA[k]}: antes {mostrar(k, e.antes?.[k])}, ahora {mostrar(k, e.despues[k])}
        </p>
      ))}
      {firma && (
        <p className="text-sm text-tenue">
          {momento(e.fecha)}, {e.actor}, {e.rol}
        </p>
      )}
    </div>
  );
}

const valor = (c: Comparacion, v: Comparacion["a"]) =>
  v === null ? SIN_DATOS : typeof v === "string" ? v : c.tipo === "pesos" ? pesos(v) : numero(v);

export function TablaConciliacion({ filas, a, b }: { filas: Comparacion[]; a: string; b: string }) {
  return (
    <table className="w-full text-[0.8rem] tabular-nums sm:text-base">
      <thead>
        <tr className="border-b border-linea text-tenue">
          <th scope="col" className="py-2 text-left font-medium">
            Dato
          </th>
          {[a, b, "Resultado"].map((t) => (
            <th key={t} scope="col" className="py-2 pl-2 text-right font-medium">
              {t}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((c) => (
          <tr key={c.concepto} className="border-b border-linea last:border-0">
            <th scope="row" className="py-2 text-left font-normal">
              {c.concepto}
            </th>
            <td className="py-2 pl-2 text-right text-ocre-tinta">{valor(c, c.a)}</td>
            <td className="py-2 pl-2 text-right text-ocre-tinta">{valor(c, c.b)}</td>
            <td className={cx("py-2 pl-2 text-right", c.coincide ? "text-verde" : "text-vino")}>
              {c.coincide
                ? "Coincide"
                : typeof c.a === "number" && typeof c.b === "number"
                  ? `Difiere en ${c.tipo === "pesos" ? pesos(c.b - c.a, true) : numero(c.b - c.a)}`
                  : "No coincide"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
