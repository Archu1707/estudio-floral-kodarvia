import { useState } from "react";
import { hoy, mesCorto, mesDe, nombreMes } from "../fechas";
import { diferencia, numero, pct, pesos, SIN_DATOS } from "../formato";
import { calcularMetricas, serieMensual, ultimosMeses } from "../metricas";
import { aCsv, conciliarPanel, filasDeExportacion } from "../conciliacion";
import { descargar } from "./archivos";
import { useFloreria } from "./contexto";
import { TablaConciliacion } from "./Rastro";
import { Boton, Campo, CAMPO, ChipEstado, Cifra, cx, Hoja, Titulo } from "./piezas";

export function Metricas() {
  const { ent } = useFloreria();
  const actual = mesDe(hoy());
  const meses = ultimosMeses(actual);
  const [periodo, setPeriodo] = useState(
    () => [...meses].reverse().find((m) => calcularMetricas(ent, [m]).cerrados) ?? actual,
  );
  const rango = periodo === "6" ? meses : [periodo];
  const m = calcularMetricas(ent, rango);
  const serie = serieMensual(ent, actual);
  const horas = (v: number | null) => (v === null ? SIN_DATOS : `${numero(v)} h`);
  const filas: [string, number | null, number | null, (v: number | null) => string, boolean][] = [
    ["Insumos", m.insumosPrevisto, m.insumosReal, pesos, true],
    ["Mano de obra", m.manoObraPrevista, m.manoObraReal, pesos, true],
    ["Montaje", m.montaje, m.montaje, pesos, true],
    ["Ajustes", m.cerrados ? 0 : null, m.ajustes, pesos, true],
    ["Costo total", m.costoPrevisto, m.costoReal, pesos, true],
    ["Margen", m.margenPrevisto, m.margenReal, pesos, false],
    ["Margen %", m.margenPrevistoPct, m.margenRealPct, pct, false],
    ["Horas", m.horasPrevistas, m.horasReales, horas, true],
  ];
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Titulo bajada="Se factura lo cerrado, y cada boda cuenta en el mes de su fecha.">
          Métricas
        </Titulo>
        <div className="w-full sm:w-64">
          <Campo etiqueta="Periodo">
            {(id) => (
              <select
                id={id}
                className={CAMPO}
                value={periodo}
                onChange={(e) => setPeriodo(e.target.value)}
              >
                <option value="6">Últimos 6 meses</option>
                {[...meses].reverse().map((x) => (
                  <option key={x} value={x}>
                    {nombreMes(x)}
                  </option>
                ))}
              </select>
            )}
          </Campo>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Cifra
          etiqueta="Facturación"
          valor={pesos(m.facturacion)}
          nota={`${m.cerrados} ${m.cerrados === 1 ? "boda cerrada" : "bodas cerradas"}`}
        />
        <Cifra etiqueta="Margen real" valor={pesos(m.margenReal)} nota={pct(m.margenRealPct)} />
        <Cifra
          etiqueta="Horas de taller"
          valor={horas(m.horasReales)}
          nota={`Previstas: ${horas(m.horasPrevistas)}`}
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Hoja>
          <h2 className="mb-2 text-xl">Previsto y real</h2>
          <Tabla
            cabeza={["", "Previsto", "Real", "Diferencia"]}
            filas={filas.map(([n, p, r, f, costo]) => {
              const d = p === null || r === null ? null : r - p;
              const mal = d !== null && Math.abs(d) > 0.005 && (costo ? d > 0 : d < 0);
              return [
                n,
                f(p),
                f(r),
                <span key="d" className={cx(mal && "text-vino")}>
                  {d === null
                    ? SIN_DATOS
                    : n === "Margen %"
                      ? `${diferencia(d, (v) => pct(v).replace(/\s%/, ""))} pts`
                      : diferencia(d, f)}
                </span>,
              ];
            })}
          />
        </Hoja>
        <Hoja>
          <h2 className="mb-2 text-xl">
            Encargos del periodo: {m.encargos || SIN_DATOS.toLowerCase()}
          </h2>
          <ul className="grid gap-2">
            {m.porEstado
              .filter((x) => x.cantidad)
              .map((x) => (
                <li key={x.estado} className="flex items-center justify-between">
                  <ChipEstado estado={x.estado} />
                  <span className="font-medium text-ocre-tinta tabular-nums">{x.cantidad}</span>
                </li>
              ))}
          </ul>
        </Hoja>
      </div>

      <Hoja>
        <h2 className="text-xl">Facturado y costo real, últimos 6 meses</h2>
        <Grafica serie={serie} />
        <div className="mt-6">
          <h3 className="text-lg">Encargos por mes</h3>
          <Tabla
            cabeza={["Mes", "Facturado", "Costo real", "Encargos"]}
            filas={serie.map((s) => [
              nombreMes(s.mes),
              pesos(s.facturado),
              pesos(s.costoReal),
              s.encargos ? String(s.encargos) : SIN_DATOS,
            ])}
          />
        </div>
      </Hoja>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Hoja>
          <h2 className="mb-2 text-xl">Margen real por tipo de pieza</h2>
          {m.porTipo.length ? (
            <>
              <Tabla
                cabeza={["Pieza", "Facturado", "Margen", "%"]}
                filas={[
                  ...m.porTipo.map((t) => [
                    `${t.nombre} (${t.piezas})`,
                    pesos(t.ingreso),
                    <span key="m" className={cx(t.margen < 0 && "text-vino")}>
                      {pesos(t.margen)}
                    </span>,
                    pct(t.margenPct),
                  ]),
                  [
                    <strong key="t">Suma</strong>,
                    <strong key="i">{pesos(m.porTipo.reduce((s, t) => s + t.ingreso, 0))}</strong>,
                    <strong key="g">{pesos(m.porTipo.reduce((s, t) => s + t.margen, 0))}</strong>,
                    <strong key="p">{pct(m.margenRealPct)}</strong>,
                  ],
                ]}
              />
              <p className="mt-2 text-sm text-tenue">
                La suma coincide con la facturación y el margen de arriba. Ajustes, horas y
                complementos al mínimo se reparten en proporción a lo previsto.
              </p>
            </>
          ) : (
            <p className="text-tenue">{SIN_DATOS}</p>
          )}
        </Hoja>
        <Hoja>
          <h2 className="mb-2 text-xl">Insumos con más desvío</h2>
          {m.desvios.length ? (
            <Tabla
              cabeza={["Insumo", "Previsto", "Real", "Desvío"]}
              filas={m.desvios.map((d) => [
                d.nombre,
                pesos(d.previsto),
                pesos(d.real),
                <span key="d" className={d.diferencia > 0 ? "text-vino" : "text-verde"}>
                  {diferencia(d.diferencia, pesos)}
                  <span className="block text-sm">
                    {d.diferenciaPct === null ? SIN_DATOS : diferencia(d.diferenciaPct, pct)}
                  </span>
                </span>,
              ])}
            />
          ) : (
            <p className="text-tenue">
              {m.cerrados ? "Todo salió al precio previsto." : SIN_DATOS}
            </p>
          )}
        </Hoja>
      </div>
      <Hoja className="grid gap-3">
        <h2 className="text-xl">Conciliación con los encargos</h2>
        <p className="text-tenue">
          Compara este panel con la suma, encargo por encargo, del archivo que se descarga con el
          mismo periodo.
        </p>
        {m.encargos ? (
          <>
            <TablaConciliacion filas={conciliarPanel(ent, rango)} a="Panel" b="Encargos" />
            <Boton
              tipo="suave"
              className="justify-self-start"
              onClick={() =>
                descargar(
                  // La marca inicial hace que Excel lea bien los acentos.
                  `\uFEFF${aCsv(filasDeExportacion(ent, rango))}`,
                  `encargos-${periodo === "6" ? `${rango[0]}-a-${actual}` : periodo}.csv`,
                  "text/csv;charset=utf-8",
                )
              }
            >
              Descargar encargos (CSV)
            </Boton>
          </>
        ) : (
          <p className="text-tenue">{SIN_DATOS}</p>
        )}
      </Hoja>
    </>
  );
}

function Tabla({ cabeza, filas }: { cabeza: string[]; filas: React.ReactNode[][] }) {
  return (
    <table className="w-full text-[0.8rem] tabular-nums sm:text-base">
      <thead>
        <tr className="border-b border-linea text-tenue">
          {cabeza.map((c, i) => (
            <th
              key={i}
              scope="col"
              className={cx("py-2 font-medium", i ? "pl-2 text-right" : "text-left")}
            >
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i} className="border-b border-linea last:border-0">
            {f.map((c, j) =>
              j ? (
                <td key={j} className="py-2 pl-2 text-right text-ocre-tinta">
                  {c}
                </td>
              ) : (
                <th key={j} scope="row" className="py-2 text-left font-normal">
                  {c}
                </th>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Grafica({ serie }: { serie: ReturnType<typeof serieMensual> }) {
  const [activo, setActivo] = useState<number | null>(null);
  const mayor = Math.max(0, ...serie.flatMap((s) => [s.facturado ?? 0, s.costoReal ?? 0]));
  if (!mayor) return <p className="py-8 text-tenue">{SIN_DATOS}</p>;
  const paso =
    [5000, 10000, 20000, 25000, 50000, 100000, 200000].find((p) => mayor / p <= 4) ??
    Math.ceil(mayor / 4);
  const tope = Math.ceil(mayor / paso) * paso;
  const marcas = Array.from({ length: tope / paso + 1 }, (_, i) => i * paso);
  const visto = activo === null ? null : serie[activo]!;
  return (
    <div>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-2">
          <span className="size-3 rounded-sm bg-verde" />
          Facturado
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-3 rounded-sm bg-ocre" />
          Costo real
        </span>
      </div>
      <p className="mt-2 min-h-12 text-sm sm:min-h-6" aria-live="polite">
        {visto ? (
          <>
            <strong>{nombreMes(visto.mes)}</strong>: facturado {pesos(visto.facturado)}, costo real{" "}
            {pesos(visto.costoReal)}
          </>
        ) : (
          <span className="text-tenue">Pasá o tocá un mes para ver sus cifras.</span>
        )}
      </p>
      <div className="relative ml-10 h-56">
        {marcas.map((v) => (
          <div
            key={v}
            className="absolute inset-x-0 border-t border-linea"
            style={{ bottom: `${(v / tope) * 100}%` }}
          >
            <span className="absolute right-full mr-2 -translate-y-1/2 text-xs text-tenue tabular-nums">
              {v ? `${v / 1000}K` : "0"}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 grid grid-cols-6">
          {serie.map((s, i) => (
            <button
              key={s.mes}
              type="button"
              aria-label={`${nombreMes(s.mes)}: facturado ${pesos(s.facturado)}, costo real ${pesos(s.costoReal)}`}
              onMouseEnter={() => setActivo(i)}
              onMouseLeave={() => setActivo(null)}
              onFocus={() => setActivo(i)}
              onBlur={() => setActivo(null)}
              onClick={() => setActivo(i)}
              className={cx(
                "flex h-full items-end justify-center gap-0.5 px-1",
                activo === i && "bg-tinta/5",
              )}
            >
              {s.facturado === null ? (
                <span className="pb-1 text-xs leading-tight text-tenue">{SIN_DATOS}</span>
              ) : (
                <>
                  <span
                    className="w-full max-w-6 rounded-t bg-verde"
                    style={{ height: `${(s.facturado / tope) * 100}%` }}
                  />
                  <span
                    className="w-full max-w-6 rounded-t bg-ocre"
                    style={{ height: `${((s.costoReal ?? 0) / tope) * 100}%` }}
                  />
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 ml-10 grid grid-cols-6 text-center text-sm text-tenue">
        {serie.map((s) => (
          <span key={s.mes}>{mesCorto(s.mes)}</span>
        ))}
      </div>
    </div>
  );
}
