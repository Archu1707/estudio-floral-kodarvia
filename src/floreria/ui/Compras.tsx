import { useState } from "react";
import { encargosDeSemana, listaDeCompras, type LineaCompra } from "../calculo";
import { hoy, lunesDe, semanaTexto, sumarDias } from "../fechas";
import { conUnidad, numero, pesos } from "../formato";
import type { Entidades } from "../tipos";
import { useBorrador, useComando, useFloreria } from "./contexto";
import { fraseDeCompras, semanaProxima } from "./frases";
import {
  Aviso,
  Boton,
  Campo,
  CAMPO,
  CampoNumero,
  cx,
  Hoja,
  NombreEncargo,
  Par,
  Titulo,
} from "./piezas";

/** Semanas con bodas activas, más la actual y la que se esté viendo. */
export const semanasActivas = (ent: Entidades, vista: string) =>
  [
    ...new Set([
      lunesDe(hoy()),
      vista,
      ...ent.encargos
        .filter((e) => e.estado === "Confirmado" || e.estado === "En producción")
        .map((e) => lunesDe(e.fechaEvento)),
    ]),
  ].sort();

export function SelectorSemana({
  semana,
  onCambio,
}: {
  semana: string;
  onCambio: (s: string) => void;
}) {
  const { ent } = useFloreria();
  return (
    <div className="flex items-end gap-2">
      <Boton
        tipo="suave"
        className="w-11 shrink-0 px-0"
        aria-label="Semana anterior"
        onClick={() => onCambio(sumarDias(semana, -7))}
      >
        ‹
      </Boton>
      <div className="min-w-0 flex-1 sm:w-80 sm:flex-none">
        <Campo etiqueta="Semana">
          {(id) => (
            <select
              id={id}
              className={CAMPO}
              value={semana}
              onChange={(e) => onCambio(e.target.value)}
            >
              {semanasActivas(ent, semana).map((s) => {
                const n = encargosDeSemana(ent, s).length;
                return (
                  <option key={s} value={s}>
                    {semanaTexto(s)} ({n} {n === 1 ? "boda" : "bodas"})
                  </option>
                );
              })}
            </select>
          )}
        </Campo>
      </div>
      <Boton
        tipo="suave"
        className="w-11 shrink-0 px-0"
        aria-label="Semana siguiente"
        onClick={() => onCambio(sumarDias(semana, 7))}
      >
        ›
      </Boton>
    </div>
  );
}

export function Compras() {
  const { ent, rol } = useFloreria();
  const [semana, setSemana] = useState(() => semanaProxima(ent));
  const lista = listaDeCompras(ent, semana);
  const bodas = encargosDeSemana(ent, semana);
  const frase = fraseDeCompras(ent, semana);
  const comprados = lista.filter((l) => l.comprado).length;
  return (
    <>
      <Titulo>Lista de compras</Titulo>
      <SelectorSemana semana={semana} onCambio={setSemana} />
      {!frase ? (
        <Hoja>
          <p>Esta semana no tiene bodas confirmadas, así que no hay nada que comprar.</p>
        </Hoja>
      ) : (
        <>
          <p
            className={cx(
              "font-titulo text-2xl font-semibold",
              frase.listo ? "text-verde" : "text-vino",
            )}
          >
            La semana del {semanaTexto(semana)} trae {bodas.length}{" "}
            {bodas.length === 1 ? "boda" : "bodas"}. {frase.texto}
          </p>
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_18rem]">
            <ul className="divide-y divide-linea rounded-lg border border-linea bg-papel">
              {lista.map((l) => (
                <Renglon key={`${semana}.${l.insumo.id}`} l={l} semana={semana} />
              ))}
            </ul>
            <Hoja>
              <h2 className="text-xl">Esta semana</h2>
              <dl>
                <Par k="Comprados" v={`${comprados} de ${lista.length} insumos`} />
                <Par
                  fuerte
                  k="Gasto estimado"
                  v={pesos(lista.reduce((s, l) => s + l.estimado, 0))}
                />
              </dl>
              <h3 className="mt-3 mb-1">Bodas que suman</h3>
              <ul className="grid gap-1">
                {bodas.map((e) => (
                  <li key={e.id}>
                    <NombreEncargo id={e.id} pareja={e.pareja} enlace={rol !== "Taller"} />{" "}
                    <span className="text-sm text-tenue">{e.estado}</span>
                  </li>
                ))}
              </ul>
            </Hoja>
          </div>
        </>
      )}
    </>
  );
}

function Renglon({ l, semana }: { l: LineaCompra; semana: string }) {
  const { insumo: i } = l;
  const { enviar, error } = useComando();
  const [borrador, setBorrador] = useBorrador<{ precio: number | null }>(
    `compra.${semana}.${i.id}`,
  );
  const precio = borrador ? (borrador.precio ?? NaN) : (l.precioReal ?? NaN);
  const registrar = (comprado: boolean) => {
    if (
      enviar("RegistrarCompra", {
        semana,
        insumoId: i.id,
        comprado,
        precioReal: Number.isNaN(precio) ? null : precio,
      })
    )
      setBorrador(null);
  };
  const plural = (n: number) => `${n} ${n === 1 ? "paquete" : "paquetes"}`;
  const falta = !l.comprado && l.faltan < l.paquetes ? `, faltan ${l.faltan}` : "";
  return (
    <li className={cx("grid gap-3 px-4 py-4", l.comprado && "bg-verde-claro/50")}>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-[1fr_9.5rem_8.5rem] sm:items-end">
        <div className="min-w-0">
          <h3 className="text-lg">{i.nombre}</h3>
          <p className="font-medium text-ocre-tinta">
            {plural(l.paquetes)}
            {falta && <span className="text-vino">{falta}</span>}
          </p>
          <p className="text-sm text-tenue">
            {conUnidad(l.unidades, i.unidad)} con merma, paquete de {numero(i.paquete)}. Estimado{" "}
            {pesos(l.estimado)}
          </p>
          <p className="text-sm text-tenue">
            Comprado {conUnidad(l.compradas, i.unidad)}, apartado para armar{" "}
            {conUnidad(l.apartadas, i.unidad)}, ya usado {conUnidad(l.usadas, i.unidad)}
          </p>
        </div>
        <div className="grid grid-cols-2 items-end gap-3 sm:contents">
          <Campo etiqueta={`Precio real por ${i.unidad}`}>
            {(id) => (
              <CampoNumero
                id={id}
                placeholder={numero(i.precio)}
                valor={precio}
                onCambio={(n) => setBorrador({ precio: Number.isNaN(n) ? null : n })}
                onBlur={() => {
                  if (borrador && l.comprado) registrar(true);
                }}
              />
            )}
          </Campo>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
            <input
              type="checkbox"
              className="size-6 accent-verde"
              checked={l.comprado}
              onChange={(e) => registrar(e.target.checked)}
            />
            Comprado
          </label>
        </div>
      </div>
      {error && <Aviso>{error}</Aviso>}
    </li>
  );
}
