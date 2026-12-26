import { useState } from "react";
import {
  buscar,
  consumoDeReceta,
  contextoDe,
  cotizar,
  type Contexto,
  type Cotizacion,
} from "../calculo";
import { PERMISOS } from "../comandos";
import { diasEntre, fechaLarga, hoy, momento } from "../fechas";
import { conUnidad, numero, pesos, pct } from "../formato";
import type { Encargo } from "../tipos";
import { nuevoId, useBorrador, useComando, useFloreria } from "./contexto";
import { copiarTexto } from "./archivos";
import { Rastro } from "./Rastro";
import {
  Aviso,
  Boton,
  BOTON,
  Campo,
  CAMPO,
  CampoNumero,
  ChipEstado,
  Cifra,
  Hoja,
  Par,
  Titulo,
} from "./piezas";

type Renglon = { id: string; recetaId: string; cantidad: number };
const valida = (n: number) => Number.isInteger(n) && n >= 1;

export function Detalle({ id }: { id: string }) {
  const { ent, snap, rol } = useFloreria();
  const e = ent.encargos.find((x) => x.id === id);
  const [borrador, setBorrador] = useBorrador<Renglon[]>(`piezas.${id}`);
  const { enviar, error } = useComando();
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  if (!e)
    return (
      <div className="grid justify-items-start gap-4">
        <p>Ese encargo no está en este navegador.</p>
        <a href="#/encargos" className={BOTON.suave}>
          Ver encargos
        </a>
      </div>
    );

  const editable = e.estado === "Cotizado" && PERMISOS.GuardarPiezas.includes(rol!);
  const sinGuardar = editable && borrador !== null;
  const piezas: Renglon[] = sinGuardar ? borrador : e.piezas;
  const ctx = contextoDe(e, ent);
  const contables = piezas.filter(
    (p) => valida(p.cantidad) && ctx.recetas.some((r) => r.id === p.recetaId),
  );
  const q = cotizar(contables, ctx);
  const completas = contables.length === piezas.length;
  const dias = diasEntre(hoy(), e.fechaEvento);
  const historia = snap.eventos.filter((v) => v.entidadId === e.id).reverse();

  const guardar = () => {
    const ok = enviar("GuardarPiezas", {
      encargoId: e.id,
      piezas: piezas.map(({ id: pid, recetaId, cantidad }) => ({ id: pid, recetaId, cantidad })),
    });
    if (ok) setBorrador(null);
    return ok;
  };
  const cambiar = (pid: string, cantidad: number) =>
    setBorrador(piezas.map((p) => (p.id === pid ? { ...p, cantidad } : p)));
  const añadir = (recetaId: string) => {
    const ya = piezas.find((p) => p.recetaId === recetaId);
    if (ya) cambiar(ya.id, (valida(ya.cantidad) ? ya.cantidad : 0) + 1);
    else setBorrador([...piezas, { id: `p-${nuevoId()}`, recetaId, cantidad: 1 }]);
  };

  return (
    <>
      <div className="grid gap-3">
        <a
          href="#/encargos"
          className="justify-self-start py-1 text-verde underline underline-offset-4"
        >
          Todos los encargos
        </a>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Titulo
            bajada={
              <>
                {e.salon}, {fechaLarga(e.fechaEvento)}
                {dias > 0
                  ? ` (${dias === 1 ? "falta 1 día" : `faltan ${dias} días`})`
                  : dias === 0
                    ? " (es hoy)"
                    : ""}
                <br />
                {e.email}
              </>
            }
          >
            {e.pareja}
          </Titulo>
          <div className="flex flex-wrap items-center gap-3">
            <ChipEstado estado={e.estado} />
            {editable && (
              <a href={`#/encargos/${encodeURIComponent(e.id)}/editar`} className={BOTON.suave}>
                Editar datos
              </a>
            )}
          </div>
        </div>
        {e.congelado && (
          <Aviso tono="bien">
            Recetas y precios congelados el {momento(e.congelado.fecha)}. Los cambios del catálogo
            ya no mueven este encargo.
          </Aviso>
        )}
        {e.motivoCancelacion && <Aviso>Cancelado: {e.motivoCancelacion}</Aviso>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Hoja>
          <h2 className="mb-3 text-xl">Piezas</h2>
          {editable && (
            <div className="mb-5 grid gap-2">
              <p className="text-sm text-tenue">Tocá una pieza para agregarla:</p>
              <div className="flex flex-wrap gap-2">
                {ent.recetas.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => añadir(r.id)}
                    className="min-h-11 rounded-full border border-verde/40 bg-crema px-4 text-verde hover:bg-verde-claro"
                  >
                    + {r.nombre}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!piezas.length && <p className="text-tenue">Este encargo todavía no tiene piezas.</p>}
          <ul className="divide-y divide-linea">
            {piezas.map((p) => (
              <RenglonPieza
                key={p.id}
                p={p}
                ctx={ctx}
                linea={q.lineas.find((l) => l.piezaId === p.id)}
                editable={editable}
                onCantidad={(n) => cambiar(p.id, n)}
                onQuitar={() => setBorrador(piezas.filter((x) => x.id !== p.id))}
              />
            ))}
          </ul>
        </Hoja>

        <aside className="grid gap-4 lg:sticky lg:top-4">
          <Resumen q={q} vacio={!contables.length} e={e} ctx={ctx} />
          {error && <Aviso>{error}</Aviso>}
          {sinGuardar && (
            <div className="grid gap-2">
              <p className="text-sm text-vino">Hay cambios sin guardar.</p>
              <Boton onClick={guardar} disabled={!completas}>
                Guardar cotización
              </Boton>
              <Boton tipo="suave" onClick={() => setBorrador(null)}>
                Descartar cambios
              </Boton>
              {!completas && (
                <p className="text-sm text-vino">
                  Cada pieza necesita una cantidad entera de 1 o más.
                </p>
              )}
            </div>
          )}
          {contables.length > 0 && e.estado !== "Cancelado" && (
            <Compartir texto={mensaje(e, q, ctx)} />
          )}
          {editable && contables.length > 0 && (
            <Boton
              disabled={!completas}
              onClick={() => {
                if (!sinGuardar || guardar()) enviar("ConfirmarEncargo", { encargoId: e.id });
              }}
            >
              Confirmar (registrar anticipo {numero(ctx.costeo.anticipoPct)}%)
            </Boton>
          )}
          {PERMISOS.CancelarEncargo.includes(rol!) &&
            ["Cotizado", "Confirmado", "En producción"].includes(e.estado) &&
            (cancelando ? (
              <form
                className="grid gap-2 rounded-md bg-vino-claro p-3"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  if (enviar("CancelarEncargo", { encargoId: e.id, motivo })) {
                    setBorrador(null);
                    setCancelando(false);
                  }
                }}
              >
                <Campo etiqueta="Motivo de la cancelación">
                  {(cid) => (
                    <input
                      id={cid}
                      className={CAMPO}
                      value={motivo}
                      onChange={(ev) => setMotivo(ev.target.value)}
                    />
                  )}
                </Campo>
                <Boton tipo="alerta" type="submit">
                  Cancelar este encargo
                </Boton>
                <Boton tipo="suave" onClick={() => setCancelando(false)}>
                  No, dejarlo
                </Boton>
              </form>
            ) : (
              <Boton tipo="alerta" onClick={() => setCancelando(true)}>
                Cancelar encargo
              </Boton>
            ))}
        </aside>
      </div>

      <Hoja>
        <h2 className="mb-2 text-xl">Historia</h2>
        <ul className="grid gap-2">
          {historia.map((h) => (
            <li key={h.id}>
              <Rastro e={h} />
            </li>
          ))}
          <li>
            Encargo abierto
            <span className="block text-sm text-tenue">{momento(e.creado)}</span>
          </li>
        </ul>
      </Hoja>
    </>
  );
}

function RenglonPieza({
  p,
  ctx,
  linea,
  editable,
  onCantidad,
  onQuitar,
}: {
  p: Renglon;
  ctx: Contexto;
  linea: Cotizacion["lineas"][number] | undefined;
  editable: boolean;
  onCantidad: (n: number) => void;
  onQuitar: () => void;
}) {
  const receta = ctx.recetas.find((r) => r.id === p.recetaId);
  if (!receta) return null;
  const consumos = valida(p.cantidad) ? consumoDeReceta(receta, ctx.insumos, p.cantidad) : [];
  return (
    <li className="grid gap-2 py-4 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="text-lg">{receta.nombre}</h3>
        {editable ? (
          <div className="flex items-center gap-1">
            <Boton
              tipo="suave"
              className="w-11 px-0"
              aria-label={`Quitar una unidad de ${receta.nombre}`}
              disabled={!(p.cantidad > 1)}
              onClick={() => onCantidad(p.cantidad - 1)}
            >
              −
            </Boton>
            <CampoNumero
              aria-label={`Cantidad de ${receta.nombre}`}
              className="w-16! text-center"
              inputMode="numeric"
              valor={p.cantidad}
              onCambio={onCantidad}
            />
            <Boton
              tipo="suave"
              className="w-11 px-0"
              aria-label={`Agregar una unidad de ${receta.nombre}`}
              onClick={() => onCantidad((valida(p.cantidad) ? p.cantidad : 0) + 1)}
            >
              +
            </Boton>
          </div>
        ) : (
          <span className="tabular-nums">
            {p.cantidad} {p.cantidad === 1 ? "unidad" : "unidades"}
          </span>
        )}
      </div>
      {linea && (
        <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-4">
          {(
            [
              ["Costo por pieza", linea.costoUnitario],
              ["Precio por pieza", linea.precioUnitario],
              ["Costo", linea.costo],
              ["Importe", linea.importe],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-tenue">{k}</dt>
              <dd className="font-medium text-ocre-tinta tabular-nums">
                {pesos(v, k === "Costo por pieza")}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <details className="min-w-0 flex-1 text-sm">
          <summary className="py-2 text-verde underline underline-offset-4">
            De dónde sale el costo
          </summary>
          <ul className="grid gap-1 pb-2">
            {consumos.map((c) => {
              const i = buscar(ctx.insumos, c.insumoId);
              return (
                <li key={c.insumoId} className="flex justify-between gap-3">
                  <span>
                    {i.nombre}: {conUnidad(c.neta, i.unidad)} × {pesos(i.precio, true)}
                    {i.mermaPct > 0 && `, merma ${numero(i.mermaPct)} %`}
                  </span>
                  <span className="tabular-nums">{pesos(c.costo, true)}</span>
                </li>
              );
            })}
            {linea && (
              <li className="flex justify-between gap-3">
                <span>
                  Mano de obra: {numero(linea.horas)} h × {pesos(ctx.costeo.tarifaHora)}
                </span>
                <span className="tabular-nums">
                  {pesos(linea.horas * ctx.costeo.tarifaHora, true)}
                </span>
              </li>
            )}
            <li className="text-tenue">Margen de la receta: {numero(receta.margenPct)} %</li>
          </ul>
        </details>
        {editable && (
          <button
            type="button"
            onClick={onQuitar}
            className="min-h-11 px-2 text-sm text-vino underline underline-offset-4"
          >
            Quitar
          </button>
        )}
      </div>
    </li>
  );
}

function Resumen({
  q,
  vacio,
  e,
  ctx,
}: {
  q: Cotizacion;
  vacio: boolean;
  e: Encargo;
  ctx: Contexto;
}) {
  if (vacio)
    return (
      <Hoja>
        <p>
          Agregá piezas para ver el costo. El encargo mínimo es de {pesos(ctx.costeo.minimoEncargo)}
          .
        </p>
      </Hoja>
    );
  return (
    <div className="overflow-hidden rounded-lg border border-linea bg-papel">
      <div aria-live="polite" className="[&>div]:rounded-none">
        <Cifra etiqueta="Total del encargo" valor={pesos(q.total)} />
      </div>
      {q.ajusteMinimo > 0 && (
        <p role="status" className="bg-ocre-claro px-4 py-3 text-sm text-[#5f3b0a]">
          Piezas y montaje suman {pesos(q.subtotal + q.montajePrecio)}. Se llevó al encargo mínimo
          de {pesos(ctx.costeo.minimoEncargo)}.
        </p>
      )}
      <dl className="px-4 py-2">
        <Par k="Suma de piezas" v={pesos(q.subtotal)} />
        <Par k="Montaje y retiro" v={pesos(q.montajePrecio)} />
        {q.ajusteMinimo > 0 && <Par k="Complemento al encargo mínimo" v={pesos(q.ajusteMinimo)} />}
        <Par k="Costo de insumos" v={pesos(q.costoInsumos)} />
        <Par k={`Mano de obra, ${numero(q.horas)} h`} v={pesos(q.manoObra)} />
        <Par k="Costo de montaje y retiro" v={pesos(q.montajeCosto)} />
        <Par
          k="Margen previsto"
          v={`${pesos(q.margen)} (${pct(q.margenPct)})`}
          alerta={q.margen < 0}
        />
        <Par
          fuerte
          k={e.anticipo ? "Anticipo registrado" : `Anticipo ${numero(ctx.costeo.anticipoPct)} %`}
          v={pesos(e.anticipo?.monto ?? q.anticipo)}
        />
        <Par k="Saldo" v={pesos(q.total - (e.anticipo?.monto ?? q.anticipo))} />
      </dl>
    </div>
  );
}

/** Prepara el texto; enviarlo siempre lo hace la persona. */
function Compartir({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState<{ texto: string; bien: boolean } | null>(null);
  const visto = copiado?.texto === texto ? copiado : null;
  return (
    <div className="grid gap-2">
      <a
        className={BOTON.suave}
        target="_blank"
        rel="noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
      >
        Compartir por WhatsApp
      </a>
      <Boton
        tipo="suave"
        onClick={async () => setCopiado({ texto, bien: await copiarTexto(texto) })}
      >
        Copiar texto
      </Boton>
      {visto?.bien && <Aviso tono="bien">Texto copiado. Pegalo donde quieras enviarlo.</Aviso>}
      {visto && !visto.bien && (
        <Campo etiqueta="No se pudo copiar solo. Copialo desde acá:">
          {(id) => (
            <textarea
              id={id}
              readOnly
              rows={8}
              className={CAMPO}
              value={texto}
              onFocus={(ev) => ev.target.select()}
            />
          )}
        </Campo>
      )}
    </div>
  );
}

function mensaje(e: Encargo, q: Cotizacion, ctx: Contexto) {
  return [
    `Hola, ${e.pareja}. Esta es la propuesta floral para su boda:`,
    "",
    `Fecha: ${fechaLarga(e.fechaEvento)}`,
    `Lugar: ${e.salon}`,
    "",
    ...q.lineas.map((l) => `• ${l.cantidad} × ${l.nombre}: ${pesos(l.importe)}`),
    ...(q.montajePrecio > 0 ? [`• Montaje y retiro: ${pesos(q.montajePrecio)}`] : []),
    ...(q.ajusteMinimo > 0 ? [`• Complemento al encargo mínimo: ${pesos(q.ajusteMinimo)}`] : []),
    "",
    `Total: ${pesos(q.total)}`,
    `Anticipo para apartar la fecha (${numero(ctx.costeo.anticipoPct)} %): ${pesos(e.anticipo?.monto ?? q.anticipo)}`,
  ].join("\n");
}
