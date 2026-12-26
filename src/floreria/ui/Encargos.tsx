import { useState } from "react";
import { cotizarEncargo } from "../calculo";
import { PERMISOS, SUFIJO_EMAIL } from "../comandos";
import { diaYMes, esFecha, fechaCorta, hoy, sumarDias } from "../fechas";
import { pesos } from "../formato";
import type { DatosEncargo, Encargo, Estado } from "../tipos";
import { ir, useBorrador, useComando, useFloreria } from "./contexto";
import { Aviso, Boton, BOTON, Campo, CAMPO, ChipEstado, Hoja, Titulo } from "./piezas";

const ESTADOS: Estado[] = [
  "Cotizado",
  "Confirmado",
  "En producción",
  "Montado",
  "Cerrado",
  "Cancelado",
];

export function Encargos() {
  const { ent, rol } = useFloreria();
  const [estado, setEstado] = useState<Estado | "">("");
  const [busca, setBusca] = useState("");
  const puede = PERMISOS.CrearEncargo.includes(rol!);
  const texto = busca.trim().toLowerCase();
  const vistos = ent.encargos.filter(
    (e) =>
      (!estado || e.estado === estado) &&
      (!texto || `${e.pareja} ${e.salon}`.toLowerCase().includes(texto)),
  );
  const ahora = hoy();
  const proximos = vistos
    .filter((e) => e.fechaEvento >= ahora)
    .sort((a, b) => (a.fechaEvento < b.fechaEvento ? -1 : 1));
  const pasados = vistos
    .filter((e) => e.fechaEvento < ahora)
    .sort((a, b) => (a.fechaEvento > b.fechaEvento ? -1 : 1));

  const nuevo = puede && (
    <a href="#/encargos/nuevo" className={BOTON.fuerte}>
      Nuevo encargo
    </a>
  );
  if (!ent.encargos.length)
    return (
      <>
        <Titulo>Encargos</Titulo>
        <Hoja className="grid justify-items-start gap-4 py-10 sm:px-10">
          <h2 className="text-2xl">La mesa está vacía</h2>
          <p className="max-w-prose">
            Aún no hay encargos.{" "}
            {puede
              ? "Abre el primero con la pareja, el salón y la fecha."
              : "Coordinación abre el primero."}
          </p>
          {nuevo}
        </Hoja>
      </>
    );
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Titulo>Encargos</Titulo>
        {nuevo}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <Campo etiqueta="Buscar por pareja o salón">
          {(id) => (
            <input
              id={id}
              type="search"
              className={CAMPO}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          )}
        </Campo>
        <Campo etiqueta="Estado">
          {(id) => (
            <select
              id={id}
              className={CAMPO}
              value={estado}
              onChange={(e) => setEstado(e.target.value as Estado | "")}
            >
              <option value="">Todos ({ent.encargos.length})</option>
              {ESTADOS.map((s) => (
                <option key={s} value={s}>
                  {s} ({ent.encargos.filter((e) => e.estado === s).length})
                </option>
              ))}
            </select>
          )}
        </Campo>
      </div>
      {!vistos.length && <p className="text-tenue">Ningún encargo coincide con esa búsqueda.</p>}
      <Grupo titulo="Próximas bodas" encargos={proximos} />
      <Grupo titulo="Bodas pasadas" encargos={pasados} />
    </>
  );
}

function Grupo({ titulo, encargos }: { titulo: string; encargos: Encargo[] }) {
  const { ent } = useFloreria();
  if (!encargos.length) return null;
  return (
    <section className="grid gap-2">
      <h2 className="text-xl">{titulo}</h2>
      <ul className="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
        {encargos.map((e) => (
          <li key={e.id}>
            <a
              href={`#/encargos/${encodeURIComponent(e.id)}`}
              className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-verde-claro/60 md:grid-cols-[11rem_1fr_7rem_9rem]"
            >
              <span className="text-sm text-tenue md:text-base">{diaYMes(e.fechaEvento)}</span>
              <span className="col-start-1 min-w-0 md:col-start-auto">
                <span className="block font-semibold">{e.pareja}</span>
                <span className="block text-sm text-tenue">{e.salon}</span>
              </span>
              <span className="col-start-2 row-start-2 self-start text-right font-medium text-ocre-tinta tabular-nums md:col-start-auto md:row-start-auto md:self-center">
                {e.piezas.length ? pesos(cotizarEncargo(e, ent).total) : "Sin piezas"}
              </span>
              <span className="col-start-2 row-start-1 justify-self-end md:col-start-auto md:row-start-auto">
                <ChipEstado estado={e.estado} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const VACIO: DatosEncargo = { pareja: "", email: "", salon: "", fechaEvento: "" };

export function NuevoEncargo() {
  const { ent, rol, tienda } = useFloreria();
  const [borrador, setBorrador] = useBorrador<DatosEncargo>("nuevo-encargo");
  const { enviar, error } = useComando();
  const v = borrador ?? VACIO;
  const minima = sumarDias(hoy(), ent.costeo.diasMinimos);
  if (!PERMISOS.CrearEncargo.includes(rol!)) return <p>Los encargos los abre Coordinación.</p>;
  return (
    <>
      <Titulo
        bajada={`El taller necesita al menos ${ent.costeo.diasMinimos} días: hoy la primera fecha posible es el ${diaYMes(minima)}.`}
      >
        Nuevo encargo
      </Titulo>
      <Formulario
        v={v}
        onCambio={setBorrador}
        error={error}
        boton="Crear encargo"
        volver="#/encargos"
        onEnviar={() => {
          const antes = new Set(tienda.leer().entidades.encargos.map((x) => x.id));
          if (!enviar("CrearEncargo", v)) return;
          setBorrador(null);
          const creado = tienda.leer().entidades.encargos.find((x) => !antes.has(x.id));
          ir(creado ? `encargos/${creado.id}` : "encargos");
        }}
      />
    </>
  );
}

export function EditarEncargo({ id }: { id: string }) {
  const { ent, rol } = useFloreria();
  const [borrador, setBorrador] = useBorrador<DatosEncargo>(`datos.${id}`);
  const { enviar, error } = useComando();
  const e = ent.encargos.find((x) => x.id === id);
  const volver = `#/encargos/${encodeURIComponent(id)}`;
  if (!e || e.estado !== "Cotizado" || !PERMISOS.EditarEncargo.includes(rol!))
    return (
      <div className="grid justify-items-start gap-4">
        <p>Solo se editan encargos cotizados.</p>
        <a href={volver} className={BOTON.suave}>
          Volver
        </a>
      </div>
    );
  const { pareja, email, salon, fechaEvento } = e;
  const v = borrador ?? { pareja, email, salon, fechaEvento };
  return (
    <>
      <Titulo bajada="Las piezas se cambian en la cotización.">Editar encargo de {pareja}</Titulo>
      <Formulario
        v={v}
        onCambio={setBorrador}
        error={error}
        boton="Guardar datos"
        volver={volver}
        fechaActual={fechaEvento}
        onEnviar={() => {
          if (!enviar("EditarEncargo", { encargoId: id, ...v })) return;
          setBorrador(null);
          ir(`encargos/${id}`);
        }}
      />
    </>
  );
}

function Formulario({
  v,
  onCambio,
  onEnviar,
  error,
  boton,
  volver,
  fechaActual,
}: {
  v: DatosEncargo;
  onCambio: (d: DatosEncargo) => void;
  onEnviar: () => void;
  error: string | null;
  boton: string;
  volver: string;
  fechaActual?: string;
}) {
  const { ent } = useFloreria();
  const minima = sumarDias(hoy(), ent.costeo.diasMinimos);
  const poner = (k: keyof DatosEncargo) => (e: React.ChangeEvent<HTMLInputElement>) =>
    onCambio({ ...v, [k]: e.target.value });
  return (
    <form
      noValidate
      className="grid max-w-2xl gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onEnviar();
      }}
    >
      <Campo etiqueta="Pareja">
        {(id) => (
          <input
            id={id}
            className={CAMPO}
            placeholder="Lucía y Martín"
            autoComplete="off"
            value={v.pareja}
            onChange={poner("pareja")}
          />
        )}
      </Campo>
      <Campo etiqueta="Correo ficticio" ayuda={`Debe terminar en ${SUFIJO_EMAIL}`}>
        {(id) => (
          <input
            id={id}
            type="email"
            className={CAMPO}
            placeholder={`lucia.martin${SUFIJO_EMAIL}`}
            autoComplete="off"
            value={v.email}
            onChange={poner("email")}
          />
        )}
      </Campo>
      <Campo etiqueta="Salón" ayuda="Un nombre genérico, como Jardín o Hacienda">
        {(id) => (
          <input
            id={id}
            className={CAMPO}
            autoComplete="off"
            value={v.salon}
            onChange={poner("salon")}
          />
        )}
      </Campo>
      <Campo
        etiqueta="Fecha del evento"
        {...(esFecha(v.fechaEvento) && v.fechaEvento < minima && v.fechaEvento !== fechaActual
          ? { ayuda: `Muy pronto: a partir del ${fechaCorta(minima)}` }
          : {})}
      >
        {(id) => (
          <input
            id={id}
            type="date"
            className={CAMPO}
            min={minima}
            value={v.fechaEvento}
            onChange={poner("fechaEvento")}
          />
        )}
      </Campo>
      {error && (
        <div className="sm:col-span-2">
          <Aviso>{error}</Aviso>
        </div>
      )}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Boton type="submit">{boton}</Boton>
        <a href={volver} className={BOTON.suave}>
          Volver
        </a>
      </div>
    </form>
  );
}
