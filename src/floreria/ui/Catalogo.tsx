import { useState } from "react";
import { costoPieza, precioSugerido, unidadesPara, type Contexto } from "../calculo";
import { momento } from "../fechas";
import { numero, pesos } from "../formato";
import type {
  CambiosCatalogo,
  Costeo,
  Insumo,
  Receta,
  UnidadInventario,
  UnidadReceta,
} from "../tipos";
import { nuevoId, useBorrador, useComando, useFloreria } from "./contexto";
import { FichaPropuesta } from "./FichaPropuesta";
import { Aviso, Boton, Campo, CAMPO, CampoNumero, cx, Hoja, Titulo } from "./piezas";

const PESTAÑAS = ["Insumos", "Recetas", "Costeo"] as const;
const SIN_CAMBIOS: CambiosCatalogo = {
  insumos: [],
  recetas: [],
  costeo: null,
};
const activos = (xs: Insumo[]) => xs.filter((i) => !i.archivado);
const poner = <T extends { id: string }>(xs: T[], x: T) =>
  xs.some((y) => y.id === x.id) ? xs.map((y) => (y.id === x.id ? x : y)) : [...xs, x];
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function Catalogo() {
  const { ent } = useFloreria();
  const [pestaña, setPestaña] = useState<(typeof PESTAÑAS)[number]>("Insumos");
  // El borrador guarda solo lo que cambió, así convive con cambios hechos en otra pestaña.
  const [borrador, setBorrador] = useBorrador<CambiosCatalogo>("catalogo");
  const { enviar, error, setError } = useComando();
  const c = borrador ?? SIN_CAMBIOS;
  const guardarBorrador = (n: CambiosCatalogo) => setBorrador(igual(n, SIN_CAMBIOS) ? null : n);

  const insumos = [
    ...ent.insumos.map((i) => c.insumos.find((x) => x.id === i.id) ?? i),
    ...c.insumos.filter((x) => !ent.insumos.some((i) => i.id === x.id)),
  ];
  const recetas = ent.recetas.map((r) => c.recetas.find((x) => x.id === r.id) ?? r);
  const ctx: Contexto = { insumos, recetas, costeo: c.costeo ?? ent.costeo };

  const cambiarInsumo = (i: Insumo) => {
    const original = ent.insumos.find((x) => x.id === i.id);
    guardarBorrador({
      ...c,
      insumos: igual(original, i) ? c.insumos.filter((x) => x.id !== i.id) : poner(c.insumos, i),
    });
  };
  // Uno que todavía no se guardó se descarta; uno guardado se archiva y conserva su historial.
  const quitarInsumo = (i: Insumo) =>
    ent.insumos.some((x) => x.id === i.id)
      ? cambiarInsumo({ ...i, archivado: true })
      : guardarBorrador({ ...c, insumos: c.insumos.filter((x) => x.id !== i.id) });
  const cambiarReceta = (r: Receta) =>
    guardarBorrador({
      ...c,
      recetas: igual(
        ent.recetas.find((x) => x.id === r.id),
        r,
      )
        ? c.recetas.filter((x) => x.id !== r.id)
        : poner(c.recetas, r),
    });
  const cambiarCosteo = (x: Costeo) =>
    guardarBorrador({ ...c, costeo: igual(x, ent.costeo) ? null : x });

  return (
    <>
      <Titulo bajada="Lo que cambies acá mueve los encargos cotizados. Los confirmados conservan sus precios.">
        Catálogo
      </Titulo>
      <Propuestas />
      <div
        role="group"
        aria-label="Sección del catálogo"
        className="flex gap-1 border-b border-linea"
      >
        {PESTAÑAS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={p === pestaña}
            onClick={() => setPestaña(p)}
            className={cx(
              "min-h-11 border-b-4 px-3 font-medium sm:px-5",
              p === pestaña
                ? "border-verde text-verde"
                : "border-transparent text-tenue hover:text-tinta",
            )}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_19rem]">
        <div className="min-w-0">
          {pestaña === "Insumos" && (
            <Insumos ctx={ctx} onCambio={cambiarInsumo} onQuitar={quitarInsumo} />
          )}
          {pestaña === "Recetas" && <Recetas ctx={ctx} onCambio={cambiarReceta} />}
          {pestaña === "Costeo" && <ValoresCosteo v={ctx.costeo} onCambio={cambiarCosteo} />}
        </div>
        <aside className="lg:sticky lg:top-4">
          <Impacto antes={ent} despues={ctx} />
        </aside>
      </div>
      {(borrador || error) && (
        <div className="sticky bottom-0 z-10 -mx-4 grid gap-3 border-t-2 border-ocre bg-papel px-4 py-3">
          {error && <Aviso>{error}</Aviso>}
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto">Hay cambios sin guardar.</p>
            <Boton
              tipo="suave"
              onClick={() => {
                setBorrador(null);
                setError(null);
              }}
            >
              Descartar
            </Boton>
            <Boton
              disabled={!borrador}
              onClick={() => {
                if (enviar("GuardarCatalogo", c)) setBorrador(null);
              }}
            >
              Guardar cambios
            </Boton>
          </div>
        </div>
      )}
    </>
  );
}

function Propuestas() {
  const { ent } = useFloreria();
  const precios = ent.propuestas.filter((p) => p.tipo === "precio");
  const abiertas = precios.filter((p) => p.estado === "Pendiente");
  const resueltas = precios.filter((p) => p.estado !== "Pendiente").reverse();
  if (!precios.length) return null;
  return (
    <Hoja className="grid gap-3">
      <h2 className="text-xl">Precios por revisar</h2>
      {!abiertas.length && <p className="text-tenue">No hay precios pendientes de revisión.</p>}
      {abiertas.map((p) => (
        <FichaPropuesta key={p.id} p={p} />
      ))}
      {resueltas.length > 0 && (
        <details>
          <summary className="py-2 text-verde underline underline-offset-4">
            Ver las ya resueltas ({resueltas.length})
          </summary>
          <div className="grid gap-3">
            {resueltas.map((p) => (
              <FichaPropuesta key={p.id} p={p} />
            ))}
          </div>
        </details>
      )}
    </Hoja>
  );
}

const seguro = (f: () => number) => {
  try {
    return f();
  } catch {
    return NaN;
  }
};

/** Costo y precio de cada pieza con los cambios sin guardar: es lo que se mueve mientras se escribe. */
function Impacto({ antes, despues }: { antes: Contexto; despues: Contexto }) {
  return (
    <Hoja>
      <h2 className="text-xl">Costo por pieza</h2>
      <p className="text-sm text-tenue">Se recalcula mientras escribís.</p>
      <ul className="mt-2 divide-y divide-linea" aria-live="polite">
        {despues.recetas.map((r) => {
          const costo = seguro(() => costoPieza(r, despues));
          const previo = antes.recetas.find((x) => x.id === r.id)!;
          const cambio = costo - costoPieza(previo, antes);
          return (
            <li key={r.id} className="flex items-baseline justify-between gap-3 py-2">
              <span className="min-w-0">
                {r.nombre}
                <span className="block text-sm text-tenue">
                  Precio sugerido {pesos(precioSugerido(costo, r.margenPct))}
                </span>
              </span>
              <span className="text-right font-medium text-ocre-tinta tabular-nums">
                {pesos(costo, true)}
                {Math.abs(cambio) > 0.005 && (
                  <span className={cx("block text-sm", cambio > 0 ? "text-vino" : "text-verde")}>
                    {cambio > 0 ? "+" : ""}
                    {pesos(cambio, true)}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </Hoja>
  );
}

function Insumos({
  ctx,
  onCambio,
  onQuitar,
}: {
  ctx: Contexto;
  onCambio: (i: Insumo) => void;
  onQuitar: (i: Insumo) => void;
}) {
  const archivados = ctx.insumos.filter((i) => i.archivado);
  return (
    <div className="grid gap-4">
      <ul className="divide-y divide-linea rounded-lg border border-linea bg-papel">
        {activos(ctx.insumos).map((i) => {
          const usos = ctx.recetas.filter((r) => r.lineas.some((l) => l.insumoId === i.id)).length;
          return (
            <li
              key={i.id}
              className="grid grid-cols-2 items-end gap-3 px-4 py-4 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"
            >
              <div className="col-span-2 sm:col-span-1">
                <Campo etiqueta="Insumo">
                  {(id) => (
                    <input
                      id={id}
                      className={CAMPO}
                      value={i.nombre}
                      onChange={(e) =>
                        onCambio({
                          ...i,
                          nombre: e.target.value,
                          ...(i.id.startsWith("ins-")
                            ? { plural: e.target.value.toLowerCase() || "insumo nuevo" }
                            : {}),
                        })
                      }
                    />
                  )}
                </Campo>
              </div>
              <Campo etiqueta={`Precio por ${i.unidad}`}>
                {(id) => (
                  <CampoNumero
                    id={id}
                    valor={i.precio}
                    onCambio={(precio) => onCambio({ ...i, precio })}
                  />
                )}
              </Campo>
              <Campo etiqueta="Merma %">
                {(id) => (
                  <CampoNumero
                    id={id}
                    valor={i.mermaPct}
                    onCambio={(mermaPct) => onCambio({ ...i, mermaPct })}
                  />
                )}
              </Campo>
              <Campo etiqueta={`Paquete (${i.unidad})`}>
                {(id) => (
                  <CampoNumero
                    id={id}
                    valor={i.paquete}
                    onCambio={(paquete) => onCambio({ ...i, paquete })}
                  />
                )}
              </Campo>
              {usos ? (
                <p className="min-h-11 content-center text-sm text-tenue sm:w-20">
                  En {usos} {usos === 1 ? "receta" : "recetas"}
                </p>
              ) : (
                <button
                  type="button"
                  className="min-h-11 text-left text-sm text-vino underline underline-offset-4 sm:w-20"
                  onClick={() => onQuitar(i)}
                >
                  Archivar<span className="sr-only"> {i.nombre}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {archivados.length > 0 && (
        <div className="grid gap-1">
          <h2 className="text-xl">Archivados</h2>
          <p className="text-sm text-tenue">
            No aparecen en recetas ni listas. Sus compras y cierres se conservan.
          </p>
          <ul>
            {archivados.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3">
                {i.nombre}
                <button
                  type="button"
                  className="min-h-11 text-sm text-verde underline underline-offset-4"
                  onClick={() => onCambio({ ...i, archivado: false })}
                >
                  Recuperar<span className="sr-only"> {i.nombre}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-tenue">Agregar insumo que se compra por</span>
        {(["tallo", "pieza", "m", "kg"] as UnidadInventario[]).map((unidad) => (
          <Boton
            key={unidad}
            tipo="suave"
            onClick={() =>
              onCambio({
                id: `ins-${nuevoId()}`,
                nombre: "Insumo nuevo",
                plural: "insumo nuevo",
                unidad,
                precio: 1,
                mermaPct: 0,
                paquete: 1,
              })
            }
          >
            + {unidad}
          </Boton>
        ))}
      </div>
    </div>
  );
}

function Recetas({ ctx, onCambio }: { ctx: Contexto; onCambio: (r: Receta) => void }) {
  return (
    <div className="grid gap-3">
      {ctx.recetas.map((r) => {
        const linea = (k: number, cambio: Partial<Receta["lineas"][number]>) =>
          onCambio({ ...r, lineas: r.lineas.map((l, j) => (j === k ? { ...l, ...cambio } : l)) });
        const libre = activos(ctx.insumos).find((i) => !r.lineas.some((l) => l.insumoId === i.id));
        return (
          <details key={r.id} className="rounded-lg border border-linea bg-papel">
            <summary className="min-h-11 px-4 py-3">
              <span className="font-titulo text-lg font-semibold">{r.nombre}</span>
              <span className="ml-2 text-sm text-tenue">
                {r.lineas.length} insumos, {numero(r.horas)} h, margen {numero(r.margenPct)} %
              </span>
            </summary>
            <div className="grid gap-4 border-t border-linea p-4">
              <div className="grid max-w-sm grid-cols-2 gap-3">
                <Campo etiqueta="Horas por pieza">
                  {(id) => (
                    <CampoNumero
                      id={id}
                      valor={r.horas}
                      onCambio={(horas) => onCambio({ ...r, horas })}
                    />
                  )}
                </Campo>
                <Campo etiqueta="Margen %">
                  {(id) => (
                    <CampoNumero
                      id={id}
                      valor={r.margenPct}
                      onCambio={(margenPct) => onCambio({ ...r, margenPct })}
                    />
                  )}
                </Campo>
              </div>
              <ul className="grid gap-3">
                {r.lineas.map((l, k) => {
                  const i = ctx.insumos.find((x) => x.id === l.insumoId);
                  if (!i) return null;
                  return (
                    <li
                      key={l.insumoId}
                      className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1.6fr_6rem_8rem_auto]"
                    >
                      <select
                        aria-label="Insumo"
                        className={cx(CAMPO, "col-span-3 sm:col-span-1")}
                        value={l.insumoId}
                        onChange={(e) => {
                          const n = ctx.insumos.find((x) => x.id === e.target.value)!;
                          linea(k, {
                            insumoId: n.id,
                            unidad: unidadesPara(n.unidad).includes(l.unidad) ? l.unidad : n.unidad,
                          });
                        }}
                      >
                        {activos(ctx.insumos)
                          .filter(
                            (x) =>
                              x.id === l.insumoId || !r.lineas.some((y) => y.insumoId === x.id),
                          )
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.nombre}
                            </option>
                          ))}
                      </select>
                      <CampoNumero
                        aria-label={`Cantidad de ${i.nombre}`}
                        valor={l.cantidad}
                        onCambio={(cantidad) => linea(k, { cantidad })}
                      />
                      <select
                        aria-label={`Unidad de ${i.nombre}`}
                        className={CAMPO}
                        value={l.unidad}
                        onChange={(e) => linea(k, { unidad: e.target.value as UnidadReceta })}
                      >
                        {unidadesPara(i.unidad).map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={r.lineas.length === 1}
                        className="min-h-11 px-2 text-sm text-vino underline underline-offset-4 disabled:opacity-40"
                        onClick={() =>
                          onCambio({ ...r, lineas: r.lineas.filter((_, j) => j !== k) })
                        }
                      >
                        Quitar<span className="sr-only"> {i.nombre}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {libre && (
                <Boton
                  tipo="suave"
                  className="justify-self-start"
                  onClick={() =>
                    onCambio({
                      ...r,
                      lineas: [
                        ...r.lineas,
                        { insumoId: libre.id, cantidad: 1, unidad: libre.unidad },
                      ],
                    })
                  }
                >
                  Agregar insumo a la receta
                </Boton>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function ValoresCosteo({ v, onCambio }: { v: Costeo; onCambio: (c: Costeo) => void }) {
  return (
    <Hoja className="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Hora de taller, en pesos">
        {(id) => (
          <CampoNumero
            id={id}
            valor={v.tarifaHora}
            onCambio={(tarifaHora) => onCambio({ ...v, tarifaHora })}
          />
        )}
      </Campo>
      <Campo etiqueta="Encargo mínimo, en pesos">
        {(id) => (
          <CampoNumero
            id={id}
            valor={v.minimoEncargo}
            onCambio={(minimoEncargo) => onCambio({ ...v, minimoEncargo })}
          />
        )}
      </Campo>
      <Campo etiqueta="Montaje y retiro: costo por evento">
        {(id) => (
          <CampoNumero
            id={id}
            valor={v.montajeCosto}
            onCambio={(montajeCosto) => onCambio({ ...v, montajeCosto })}
          />
        )}
      </Campo>
      <Campo etiqueta="Montaje y retiro: precio al cliente">
        {(id) => (
          <CampoNumero
            id={id}
            valor={v.montajePrecio}
            onCambio={(montajePrecio) => onCambio({ ...v, montajePrecio })}
          />
        )}
      </Campo>
      <Campo etiqueta="Días mínimos de anticipación">
        {(id) => (
          <CampoNumero
            id={id}
            inputMode="numeric"
            valor={v.diasMinimos}
            onCambio={(diasMinimos) => onCambio({ ...v, diasMinimos })}
          />
        )}
      </Campo>
      <Campo etiqueta="Anticipo %">
        {(id) => (
          <CampoNumero
            id={id}
            valor={v.anticipoPct}
            onCambio={(anticipoPct) => onCambio({ ...v, anticipoPct })}
          />
        )}
      </Campo>
      <p className="text-sm text-tenue sm:col-span-2">
        Costo de pieza = suma de cantidad × precio ÷ (1 − merma), más horas × tarifa. Precio
        sugerido = costo ÷ (1 − margen), redondeado a la decena.
      </p>
    </Hoja>
  );
}
