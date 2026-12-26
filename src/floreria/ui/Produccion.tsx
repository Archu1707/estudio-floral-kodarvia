import { useState } from "react";
import { contextoDe, buscar, faltantesDePieza, hojaDeCubeta } from "../calculo";
import { ETAPAS } from "../comandos";
import { diaYMes, lunesDe, semanaTexto } from "../fechas";
import { conUnidad, numero } from "../formato";
import type { Encargo, Pieza } from "../tipos";
import { useComando, useFloreria } from "./contexto";
import { semanaProxima } from "./frases";
import { SelectorSemana } from "./Compras";
import { Aviso, Boton, ChipEstado, COLOR_ETAPA, cx, Hoja, NombreEncargo, Titulo } from "./piezas";

export function Produccion() {
  const { ent } = useFloreria();
  const [semana, setSemana] = useState(() => semanaProxima(ent));
  const encargos = ent.encargos
    .filter(
      (e) =>
        ["Confirmado", "En producción", "Montado"].includes(e.estado) &&
        lunesDe(e.fechaEvento) === semana,
    )
    .sort((a, b) => (a.fechaEvento < b.fechaEvento ? -1 : 1));
  return (
    <>
      <Titulo bajada="Una pieza pasa a Lista cuando sus insumos están comprados, y a Montada cuando el conteo está completo.">
        Producción
      </Titulo>
      <SelectorSemana semana={semana} onCambio={setSemana} />
      {!encargos.length && (
        <Hoja>
          <p>
            Nada que armar en la semana del {semanaTexto(semana)}. Las bodas aparecen acá al
            confirmarse.
          </p>
        </Hoja>
      )}
      {encargos.map((e) => (
        <Mesa key={e.id} e={e} />
      ))}
    </>
  );
}

function Mesa({ e }: { e: Encargo }) {
  const { rol } = useFloreria();
  const total = e.piezas.reduce((s, p) => s + p.cantidad, 0);
  const hechas = e.piezas.reduce((s, p) => s + p.hechas, 0);
  return (
    <Hoja>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl">
            <NombreEncargo id={e.id} pareja={e.pareja} enlace={rol !== "Taller"} />
          </h2>
          <p className="text-tenue">
            {diaYMes(e.fechaEvento)}, {e.salon}
          </p>
        </div>
        <div className="grid justify-items-end gap-1">
          <ChipEstado estado={e.estado} />
          <span className="text-sm text-ocre-tinta tabular-nums">
            {hechas} de {total} unidades
          </span>
        </div>
      </div>
      <ul className="mt-3 divide-y divide-linea border-t border-linea">
        {e.piezas.map((p) => (
          <Tarjeta key={p.id} e={e} p={p} />
        ))}
      </ul>
      <Cubeta e={e} />
    </Hoja>
  );
}

/** La hoja que se pega en la cubeta: cantidades anotadas y tachadas a medida que se arma. */
function Cubeta({ e }: { e: Encargo }) {
  const { ent } = useFloreria();
  return (
    <details className="border-t border-linea pt-2">
      <summary className="py-2 text-verde underline underline-offset-4">Hoja de la cubeta</summary>
      <p className="text-sm text-tenue">Lo que falta poner en las piezas, sin contar la merma.</p>
      <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
        {hojaDeCubeta(e, ent).map(({ insumo: i, total, restan }) => (
          <li
            key={i.id}
            className="flex items-baseline justify-between gap-3 border-b border-dashed border-linea py-2"
          >
            <span className={cx(restan === 0 && "text-tenue line-through")}>{i.nombre}</span>
            <span className="text-right tabular-nums">
              {restan < total && (
                <s className="mr-2 text-tenue">
                  <span className="sr-only">Eran </span>
                  {numero(total)}
                </s>
              )}
              <span className={cx("font-medium", restan ? "text-ocre-tinta" : "text-verde")}>
                {restan ? conUnidad(restan, i.unidad) : "Listo"}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Tarjeta({ e, p }: { e: Encargo; p: Pieza }) {
  const { ent } = useFloreria();
  const { enviar, error } = useComando();
  const nombre = buscar(contextoDe(e, ent).recetas, p.recetaId).nombre;
  const faltan = p.etapa === "Pendiente" ? faltantesDePieza(ent, e, p) : [];
  const k = ETAPAS.indexOf(p.etapa);
  const anterior = ETAPAS[k - 1];
  const siguiente = ETAPAS[k + 1];
  const mover = (etapa: Pieza["etapa"]) =>
    enviar("MoverPieza", { encargoId: e.id, piezaId: p.id, etapa });
  const contar = (hechas: number) =>
    enviar("ContarUnidades", { encargoId: e.id, piezaId: p.id, hechas });
  const cuenta = p.etapa === "En proceso";
  return (
    <li className="grid gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-lg">{nombre}</h3>
          <span
            className={cx("rounded-full px-2.5 py-1 text-sm font-medium", COLOR_ETAPA[p.etapa])}
          >
            {p.etapa}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {cuenta && (
            <Boton
              tipo="suave"
              className="w-11 px-0"
              aria-label={`Descontar una unidad de ${nombre}`}
              disabled={p.hechas === 0}
              onClick={() => contar(p.hechas - 1)}
            >
              −
            </Boton>
          )}
          <span
            className="min-w-20 text-center font-medium text-ocre-tinta tabular-nums"
            aria-live="polite"
          >
            {p.hechas} de {p.cantidad}
          </span>
          {cuenta && (
            <Boton
              tipo="suave"
              className="w-11 px-0"
              aria-label={`Contar una unidad de ${nombre}`}
              disabled={p.hechas === p.cantidad}
              onClick={() => contar(p.hechas + 1)}
            >
              +
            </Boton>
          )}
        </div>
      </div>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-linea">
        <div
          className="h-full bg-verde transition-[width]"
          style={{ width: `${(p.hechas / p.cantidad) * 100}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {siguiente && (
          <Boton
            disabled={siguiente === "Montada" && p.hechas < p.cantidad}
            onClick={() => mover(siguiente)}
          >
            Mover a {siguiente}
          </Boton>
        )}
        {anterior && (
          <Boton tipo="suave" onClick={() => mover(anterior)}>
            Volver a {anterior}
          </Boton>
        )}
        {cuenta && p.hechas < p.cantidad && (
          <button
            type="button"
            className="min-h-11 px-2 text-verde underline underline-offset-4"
            onClick={() => contar(p.cantidad)}
          >
            Todas hechas
          </button>
        )}
      </div>
      {faltan.length > 0 && (
        <p className="text-sm text-vino">
          Falta comprar: {faltan.map((f) => f.insumo.nombre.toLowerCase()).join(", ")}.{" "}
          <a href="#/compras" className="underline underline-offset-4">
            Ir a Compras
          </a>
        </p>
      )}
      {error && <Aviso>{error}</Aviso>}
    </li>
  );
}
