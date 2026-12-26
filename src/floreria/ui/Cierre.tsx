import { cotizarEncargo, contextoDe, buscar, resumenCierre, type FilaCierre } from "../calculo";
import { reconstruirCaso } from "../conciliacion";
import { diaYMes, lunesDe } from "../fechas";
import { diferencia, numero, pct, pesos } from "../formato";
import type { Encargo } from "../tipos";
import { useBorrador, useComando, useFloreria } from "./contexto";
import { FichaPropuesta } from "./FichaPropuesta";
import { TablaConciliacion } from "./Rastro";
import {
  Aviso,
  Boton,
  BOTON,
  Campo,
  CAMPO,
  CampoNumero,
  ChipEstado,
  Cifra,
  cx,
  Hoja,
  Par,
  Titulo,
} from "./piezas";

export function Cierre({ id }: { id: string | undefined }) {
  const { ent } = useFloreria();
  const e = ent.encargos.find((x) => x.id === id);
  if (e && (e.estado === "Montado" || e.estado === "Cerrado")) return <Ficha e={e} />;
  const orden = (a: Encargo, b: Encargo) => (a.fechaEvento > b.fechaEvento ? -1 : 1);
  const montados = ent.encargos.filter((x) => x.estado === "Montado").sort(orden);
  const cerrados = ent.encargos.filter((x) => x.estado === "Cerrado").sort(orden);
  return (
    <>
      <Titulo bajada="Anotá lo que de verdad costó cada boda y comparalo con lo previsto.">
        Cierre
      </Titulo>
      <section className="grid gap-2">
        <h2 className="text-xl">Por cerrar</h2>
        {montados.length ? (
          <Lista encargos={montados} />
        ) : (
          <Hoja>
            <p>
              No hay bodas montadas esperando cierre. Llegan acá cuando Producción monta todas sus
              piezas.
            </p>
          </Hoja>
        )}
      </section>
      <section className="grid gap-2">
        <h2 className="text-xl">Cerradas</h2>
        {cerrados.length ? (
          <Lista encargos={cerrados} />
        ) : (
          <p className="text-tenue">Todavía no se cierra ninguna boda.</p>
        )}
      </section>
    </>
  );
}

function Lista({ encargos }: { encargos: Encargo[] }) {
  const { ent } = useFloreria();
  return (
    <ul className="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
      {encargos.map((e) => {
        const r = e.cierre && resumenCierre(e, ent, e.cierre);
        return (
          <li key={e.id}>
            <a
              href={`#/cierre/${encodeURIComponent(e.id)}`}
              className="grid gap-x-4 gap-y-1 px-4 py-3 hover:bg-verde-claro/60 sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <span>
                <span className="block font-semibold">{e.pareja}</span>
                <span className="text-sm text-tenue">{diaYMes(e.fechaEvento)}</span>
              </span>
              {r ? (
                <span className="tabular-nums sm:text-right">
                  <span
                    className={cx(
                      "font-medium",
                      r.margenReal < r.margenPrevisto ? "text-vino" : "text-verde",
                    )}
                  >
                    Margen real {pesos(r.margenReal)} ({pct(r.margenRealPct)})
                  </span>
                  <span className="block text-sm text-tenue">
                    Previsto {pesos(r.margenPrevisto)} ({pct(r.margenPrevistoPct)})
                  </span>
                </span>
              ) : (
                <span className="font-medium text-verde underline underline-offset-4">
                  Registrar cierre
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function Ficha({ e }: { e: Encargo }) {
  const { ent } = useFloreria();
  const { enviar, error } = useComando();
  const abierta = !e.cierre;
  const q = cotizarEncargo(e, ent);
  const ctx = contextoDe(e, ent);
  const compras = ent.compras.filter((c) => c.semana === lunesDe(e.fechaEvento));
  // Se parte de lo que el Taller anotó al comprar; si no anotó, del precio congelado.
  const sugeridos = Object.fromEntries(
    q.insumos.map(({ insumoId }) => [
      insumoId,
      compras.find((c) => c.insumoId === insumoId)?.precioReal ??
        buscar(ctx.insumos, insumoId).precio,
    ]),
  );
  const [borrador, setBorrador] = useBorrador<{ precios: Record<string, number>; horas: number }>(
    `cierre.${e.id}`,
  );
  const v = e.cierre
    ? { precios: e.cierre.preciosReales, horas: e.cierre.horasReales }
    : (borrador ?? { precios: sugeridos, horas: q.horas });
  const r = resumenCierre(e, ent, {
    preciosReales: v.precios,
    horasReales: v.horas,
    ajustes: e.cierre?.ajustes ?? [],
  });

  const filas = [...r.filas, r.manoObra];
  return (
    <>
      <div className="grid gap-3">
        <a
          href="#/cierre"
          className="justify-self-start py-1 text-verde underline underline-offset-4"
        >
          Todos los cierres
        </a>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Titulo bajada={`${diaYMes(e.fechaEvento)}, ${e.salon}`}>Cierre de {e.pareja}</Titulo>
          <ChipEstado estado={e.estado} />
        </div>
        <p
          aria-live="polite"
          className={cx(
            "font-titulo text-2xl font-semibold",
            r.margenRealPct < r.margenPrevistoPct - 0.05 ? "text-vino" : "text-verde",
          )}
        >
          {fraseDeMargen(r.margenPrevistoPct, r.margenRealPct, abierta)}
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Hoja>
          <h2 className="mb-1 text-xl">Previsto y real por insumo</h2>
          {abierta && (
            <p className="mb-3 text-sm text-tenue">
              Los precios reales empiezan con lo que anotó el Taller al comprar o, si no anotó, con
              el previsto.
            </p>
          )}
          <div className="hidden grid-cols-[1.3fr_repeat(4,1fr)] gap-3 border-b border-linea pb-2 text-right text-sm text-tenue md:grid">
            <span className="text-left">Insumo</span>
            <span>{abierta ? "Precio real" : "Precio real por unidad"}</span>
            <span>Previsto</span>
            <span>Real</span>
            <span>Diferencia</span>
          </div>
          <ul className="divide-y divide-linea">
            {filas.map((f) => (
              <Fila
                key={f.id}
                f={f}
                abierta={abierta}
                valor={f.id === "mano-obra" ? v.horas : (v.precios[f.id] ?? NaN)}
                onCambio={(n) =>
                  setBorrador(
                    f.id === "mano-obra"
                      ? { ...v, horas: n }
                      : { ...v, precios: { ...v.precios, [f.id]: n } },
                  )
                }
                nota={
                  f.id === "mano-obra"
                    ? `Previstas ${numero(r.horasPrevistas)} h`
                    : `Previsto ${pesos(buscar(ctx.insumos, f.id).precio, true)} por ${f.detalle}`
                }
              />
            ))}
          </ul>
        </Hoja>
        <aside className="grid gap-4 lg:sticky lg:top-4">
          <div className="overflow-hidden rounded-lg border border-linea bg-papel">
            <div className="[&>div]:rounded-none">
              <Cifra
                etiqueta="Margen real"
                valor={pesos(r.margenReal)}
                nota={`${pct(r.margenRealPct)} del importe`}
              />
            </div>
            <dl className="px-4 py-2">
              <Par
                k="Margen previsto"
                v={`${pesos(r.margenPrevisto)} (${pct(r.margenPrevistoPct)})`}
              />
              <Par
                k="Diferencia"
                v={diferencia(r.margenReal - r.margenPrevisto, pesos)}
                alerta={r.margenReal < r.margenPrevisto}
              />
              <Par fuerte k="Importe" v={pesos(r.ingreso)} />
              <Par k="Costo previsto" v={pesos(r.costoPrevisto)} />
              {r.montaje > 0 && <Par k="Incluye montaje y retiro" v={pesos(r.montaje)} />}
              {r.ajustes !== 0 && <Par k="Ajustes" v={diferencia(r.ajustes, pesos)} />}
              <Par k="Costo real" v={pesos(r.costoReal)} alerta={r.costoReal > r.costoPrevisto} />
            </dl>
          </div>
          {abierta ? (
            <>
              {error && <Aviso>{error}</Aviso>}
              <Boton
                onClick={() => {
                  if (
                    enviar("CerrarEncargo", {
                      encargoId: e.id,
                      preciosReales: v.precios,
                      horasReales: v.horas,
                    })
                  )
                    setBorrador(null);
                }}
              >
                Cerrar encargo
              </Boton>
              {borrador && (
                <Boton tipo="suave" onClick={() => setBorrador(null)}>
                  Volver a los precios sugeridos
                </Boton>
              )}
              <p className="text-sm text-tenue">
                Al cerrar ya no se editan los precios; lo que aparezca después se registra como
                ajuste.
              </p>
            </>
          ) : (
            <Ajustes e={e} />
          )}
        </aside>
      </div>
      {!abierta && <Conciliacion e={e} />}
      <a href="#/cierre" className={cx(BOTON.suave, "justify-self-start")}>
        Volver a la lista
      </a>
    </>
  );
}

function Fila({
  f,
  abierta,
  valor,
  onCambio,
  nota,
}: {
  f: FilaCierre;
  abierta: boolean;
  valor: number;
  onCambio: (n: number) => void;
  nota: string;
}) {
  const horas = f.id === "mano-obra";
  const sube = f.diferencia > 0.005;
  const dato = (k: string, v: React.ReactNode) => (
    <div className="md:text-right">
      <span className="block text-sm text-tenue md:sr-only">{k}</span>
      <span className="text-ocre-tinta tabular-nums">{v}</span>
    </div>
  );
  return (
    <li className="grid grid-cols-3 items-center gap-x-3 gap-y-2 py-3 md:grid-cols-[1.3fr_repeat(4,1fr)]">
      <div className="col-span-3 md:col-span-1">
        <span className="font-medium">{f.nombre}</span>
        <span className="block text-sm text-tenue">{nota}</span>
      </div>
      <div className="col-span-3 md:col-span-1">
        {abierta ? (
          <label className="grid grid-cols-[1fr_7rem] items-center gap-2 md:block">
            <span className="text-sm md:sr-only">
              {horas ? "Horas reales" : `Precio real por ${f.detalle}`}
              <span className="sr-only"> de {f.nombre}</span>
            </span>
            <CampoNumero className="text-right" valor={valor} onCambio={onCambio} />
          </label>
        ) : (
          <p className="tabular-nums md:text-right">
            <span className="text-sm text-tenue md:hidden">
              {horas ? "Horas reales: " : "Precio real: "}
            </span>
            {horas ? `${numero(valor)} h` : pesos(valor, true)}
          </p>
        )}
      </div>
      {dato("Previsto", pesos(f.previsto))}
      {dato("Real", pesos(f.real))}
      {dato(
        "Diferencia",
        <span className={cx(sube && "text-vino", f.diferencia < -0.005 && "text-verde")}>
          {diferencia(f.diferencia, pesos)}
          <span className="block text-sm">
            {f.diferenciaPct === null ? "Sin datos" : diferencia(f.diferenciaPct, pct)}
          </span>
        </span>,
      )}
    </li>
  );
}

function Ajustes({ e }: { e: Encargo }) {
  const { ent } = useFloreria();
  const { enviar, error } = useComando();
  const [borrador, setBorrador] = useBorrador<{ monto: number | null; motivo: string }>(
    `ajuste.${e.id}`,
  );
  const v = borrador ?? { monto: null, motivo: "" };
  const propuestas = ent.propuestas.filter((p) => p.tipo === "ajuste" && p.registroId === e.id);
  const pendiente = propuestas.some((p) => p.estado === "Pendiente");
  return (
    <Hoja className="grid gap-3">
      <h2 className="text-xl">Ajustes al costo</h2>
      <p className="text-sm text-tenue">
        El cierre no se reescribe. Una corrección se propone, se revisa y, si se acepta, se suma
        aparte.
      </p>
      {propuestas.map((p) => (
        <FichaPropuesta key={p.id} p={p} />
      ))}
      {!pendiente && (
        <form
          className="grid gap-3 border-t border-linea pt-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            const datos = { encargoId: e.id, monto: v.monto ?? NaN, motivo: v.motivo };
            if (enviar("ProponerAjuste", datos)) setBorrador(null);
          }}
        >
          <Campo etiqueta="Monto en pesos" ayuda="Usá un número negativo si el costo bajó">
            {(id) => (
              <CampoNumero
                id={id}
                inputMode="text"
                valor={v.monto ?? NaN}
                onCambio={(n) => setBorrador({ ...v, monto: Number.isNaN(n) ? null : n })}
              />
            )}
          </Campo>
          <Campo etiqueta="Motivo">
            {(id) => (
              <input
                id={id}
                className={CAMPO}
                value={v.motivo}
                onChange={(ev) => setBorrador({ ...v, motivo: ev.target.value })}
              />
            )}
          </Campo>
          {error && <Aviso>{error}</Aviso>}
          <Boton tipo="suave" type="submit">
            Proponer ajuste
          </Boton>
        </form>
      )}
    </Hoja>
  );
}

/** El caso rehecho desde sus eventos, contra lo que muestra la ficha. */
function Conciliacion({ e }: { e: Encargo }) {
  const { snap } = useFloreria();
  const filas = reconstruirCaso(snap, e.id);
  return (
    <Hoja>
      <h2 className="text-xl">Conciliación con la bitácora</h2>
      {filas ? (
        <TablaConciliacion filas={filas} a="Eventos" b="Ficha" />
      ) : (
        <p className="text-tenue">
          Sin datos: este encargo es un antecedente y no tiene eventos registrados para rehacerlo.
        </p>
      )}
    </Hoja>
  );
}

/** «Esta boda salió 6 puntos por debajo del margen.» */
function fraseDeMargen(previsto: number, real: number, abierta: boolean) {
  const puntos = Math.round((real - previsto) * 10) / 10;
  const sale = abierta ? "Con estos precios, esta boda queda" : "Esta boda salió";
  if (!puntos) return `${sale} justo en el margen previsto.`;
  const n = Math.abs(puntos);
  return `${sale} ${numero(n)} ${n === 1 ? "punto" : "puntos"} por ${puntos < 0 ? "debajo" : "encima"} del margen.`;
}
