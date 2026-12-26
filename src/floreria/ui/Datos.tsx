import { useState } from "react";
import { CLAVE_DATOS } from "../config";
import { hoy, momento } from "../fechas";
import type { Respuesta } from "../tienda";
import type { TipoComando } from "../tipos";
import { useFloreria } from "./contexto";
import { Aviso, Boton, BOTON, BotonConfirmar, cx, Hoja, Titulo } from "./piezas";

const NOMBRE: Record<TipoComando, string> = {
  CrearEncargo: "Crear encargo",
  EditarEncargo: "Editar encargo",
  GuardarPiezas: "Guardar cotización",
  ConfirmarEncargo: "Confirmar encargo",
  CancelarEncargo: "Cancelar encargo",
  RegistrarCompra: "Registrar compra",
  MoverPieza: "Mover pieza",
  ContarUnidades: "Contar unidades",
  CerrarEncargo: "Cerrar encargo",
  AjustarCierre: "Ajustar cierre",
  GuardarCatalogo: "Guardar catálogo",
  ResolverPropuesta: "Resolver propuesta",
};

function descargar(texto: string, nombre: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Datos() {
  const { tienda, snap } = useFloreria();
  const [aviso, setAviso] = useState<{ bien: boolean; texto: string } | null>(null);
  const [cuantos, setCuantos] = useState(20);
  const contar = (r: Respuesta, bien: string) =>
    setAviso(r.ok ? { bien: true, texto: bien } : { bien: false, texto: r.motivo });
  const comandos = [...snap.comandos].reverse();
  return (
    <>
      <Titulo bajada="Todo vive en este navegador. Si borras sus datos o cambias de dispositivo, solo queda lo que hayas descargado.">
        Datos y bitácora
      </Titulo>
      {aviso && <Aviso tono={aviso.bien ? "bien" : "alerta"}>{aviso.texto}</Aviso>}
      <Hoja className="grid gap-4">
        <h2 className="text-xl">Copias</h2>
        <div className="flex flex-wrap items-start gap-3">
          <Boton onClick={() => descargar(tienda.exportar(), `estudio-floral-${hoy()}.json`)}>
            Descargar copia
          </Boton>
          <label
            className={cx(
              BOTON.suave,
              "cursor-pointer focus-within:outline-3 focus-within:outline-ocre",
            )}
          >
            Restaurar copia
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (e) => {
                const campo = e.target;
                const archivo = campo.files?.[0];
                if (!archivo) return;
                const texto = await archivo.text().catch(() => "");
                campo.value = "";
                contar(tienda.restaurar(texto), "Copia restaurada completa.");
              }}
            />
          </label>
          <BotonConfirmar
            pregunta="Se reemplazan todos tus cambios por los datos de ejemplo."
            onConfirmar={() => contar(tienda.reiniciar(), "Volvieron los datos de ejemplo.")}
          >
            Volver a los datos de ejemplo
          </BotonConfirmar>
          <BotonConfirmar
            pregunta="Se borran todos los encargos, compras y la bitácora; el catálogo vuelve al de ejemplo."
            onConfirmar={() => contar(tienda.vaciar(), "Listo: sin encargos.")}
          >
            Vaciar encargos
          </BotonConfirmar>
        </div>
        <p className="text-sm text-tenue">
          Restaurar reemplaza todo lo actual. Una copia dañada o incompleta se rechaza entera y no
          cambia nada.
        </p>
        <p className="text-sm break-words text-tenue">
          Clave <code>{CLAVE_DATOS}</code>, esquema {snap.schemaVersion}, revisión {snap.revision}
        </p>
      </Hoja>
      <Hoja>
        <h2 className="mb-2 text-xl">Bitácora</h2>
        {!comandos.length && <p className="text-tenue">Aún no hay movimientos.</p>}
        <ul className="divide-y divide-linea">
          {comandos.slice(0, cuantos).map((c) => (
            <li key={c.id} className="grid gap-1 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{NOMBRE[c.tipo]}</span>
                <span
                  className={cx(
                    "rounded-full px-2 py-0.5 text-sm",
                    c.estado === "aplicado"
                      ? "bg-verde-claro text-verde-hondo"
                      : "bg-vino-claro text-vino",
                  )}
                >
                  {c.estado === "aplicado" ? "Aplicado" : "Rechazado"}
                </span>
                <span className="text-sm text-tenue">
                  {momento(c.fecha)}, {c.rol}
                </span>
              </div>
              {c.motivo && <p className="text-vino">{c.motivo}</p>}
              {snap.eventos
                .filter((e) => e.comandoId === c.id)
                .map((e) => (
                  <p key={e.id} className="text-tenue">
                    {e.resumen}
                  </p>
                ))}
            </li>
          ))}
        </ul>
        {comandos.length > cuantos && (
          <Boton tipo="suave" className="mt-3" onClick={() => setCuantos(cuantos + 40)}>
            Ver más
          </Boton>
        )}
      </Hoja>
    </>
  );
}

/** Lo guardado no se puede leer: no se toca nada hasta que la persona decida. */
export function DatosDañados({
  error,
  crudo,
  onReiniciado,
}: {
  error: string;
  crudo: string | null;
  onReiniciado: () => void;
}) {
  return (
    <main className="mx-auto grid max-w-2xl gap-4 px-4 py-12">
      <Titulo>No se pudieron abrir los datos</Titulo>
      <Aviso>{error}.</Aviso>
      {crudo !== null && (
        <>
          <p>
            No se ha borrado nada. Descarga primero lo que hay guardado y después, si quieres,
            empieza de nuevo con los datos de ejemplo.
          </p>
          <Boton
            className="justify-self-start"
            onClick={() => descargar(crudo, `estudio-floral-dañado-${hoy()}.json`)}
          >
            Descargar lo guardado
          </Boton>
          <div className="justify-self-start">
            <BotonConfirmar
              pregunta="Se reemplaza lo guardado por los datos de ejemplo."
              onConfirmar={() => {
                try {
                  localStorage.removeItem(CLAVE_DATOS);
                } finally {
                  onReiniciado();
                }
              }}
            >
              Empezar de nuevo
            </BotonConfirmar>
          </div>
        </>
      )}
    </main>
  );
}
