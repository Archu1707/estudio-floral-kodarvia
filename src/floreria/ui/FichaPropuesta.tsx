import { momento } from "../fechas";
import { pesos } from "../formato";
import type { Propuesta } from "../tipos";
import { useComando, useFloreria } from "./contexto";
import { Aviso, Boton } from "./piezas";

/** Qué se pide cambiar, quién lo pidió y sobre qué versión; si está pendiente, se decide acá. */
export function FichaPropuesta({ p }: { p: Propuesta }) {
  const { ent } = useFloreria();
  const { enviar, error } = useComando();
  const nombre =
    p.tipo === "precio"
      ? ent.insumos.find((i) => i.id === p.registroId)?.nombre
      : "Costo real del cierre";
  const resolver = (aceptar: boolean) =>
    enviar("ResolverPropuesta", { propuestaId: p.id, aceptar });
  return (
    <div className="grid gap-3 border-t border-linea pt-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          {p.cambios.map((c) => (
            <p key={c.campo} className="font-medium">
              {nombre}: de {pesos(c.antes, true)} a{" "}
              <span className="text-ocre-tinta">{pesos(c.despues, true)}</span>
            </p>
          ))}
          <p>{p.motivo}</p>
          <p className="text-sm text-tenue">
            Propuso {p.creador}, {momento(p.fecha)}, sobre la revisión {p.versionPartida}
          </p>
          {p.decision && (
            <p className="text-sm text-tenue">
              {p.estado} por {p.decision.decisor}, {momento(p.decision.fecha)}
            </p>
          )}
        </div>
        {p.estado === "Pendiente" && (
          <div className="flex gap-2">
            <Boton onClick={() => resolver(true)}>Aceptar</Boton>
            <Boton tipo="suave" onClick={() => resolver(false)}>
              Rechazar
            </Boton>
          </div>
        )}
      </div>
      {error && <Aviso>{error}</Aviso>}
    </div>
  );
}
