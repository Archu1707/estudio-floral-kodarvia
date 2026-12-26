import { useEffect, useId, useState, type ReactNode } from "react";
import type { Estado, Etapa } from "../tipos";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-center font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
export const BOTON = {
  fuerte: `${BASE} bg-verde text-white hover:bg-verde-hondo`,
  suave: `${BASE} border border-verde/40 bg-papel text-verde hover:bg-verde-claro`,
  alerta: `${BASE} border border-vino/50 bg-papel text-vino hover:bg-vino-claro`,
};
export const CAMPO =
  "min-h-11 w-full min-w-0 rounded-md border border-[#9a9184] bg-papel px-3 py-2 text-base text-tinta";

export function Boton({
  tipo = "fuerte",
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tipo?: keyof typeof BOTON }) {
  return <button type="button" className={cx(BOTON[tipo], className)} {...p} />;
}

/** Pide un segundo toque en el mismo lugar, sin ventanas emergentes. */
export function BotonConfirmar({
  children,
  pregunta,
  onConfirmar,
}: {
  children: ReactNode;
  pregunta: string;
  onConfirmar: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto)
    return (
      <Boton tipo="alerta" onClick={() => setAbierto(true)}>
        {children}
      </Boton>
    );
  return (
    <div
      role="group"
      aria-label={pregunta}
      className="flex flex-wrap items-center gap-2 rounded-md bg-vino-claro p-3"
    >
      <p className="w-full text-vino">{pregunta}</p>
      <Boton
        tipo="alerta"
        onClick={() => {
          setAbierto(false);
          onConfirmar();
        }}
      >
        Sí, continuar
      </Boton>
      <Boton tipo="suave" onClick={() => setAbierto(false)}>
        No
      </Boton>
    </div>
  );
}

export function Campo({
  etiqueta,
  ayuda,
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {etiqueta}
      </label>
      {children(id)}
      {ayuda && <p className="text-sm text-tenue">{ayuda}</p>}
    </div>
  );
}

/** Mientras se escribe guarda el texto tal cual; hacia afuera entrega el número, o NaN si está vacío. */
export function CampoNumero({
  valor,
  onCambio,
  ...p
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  valor: number;
  onCambio: (n: number) => void;
}) {
  const aTexto = (n: number | null) => (n === null || Number.isNaN(n) ? "" : String(n));
  const [texto, setTexto] = useState(aTexto(valor));
  useEffect(() => {
    setTexto((t) =>
      aNumero(t) === valor || (Number.isNaN(aNumero(t)) && !(valor >= 0)) ? t : aTexto(valor),
    );
  }, [valor]);
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      {...p}
      className={cx(CAMPO, "tabular-nums", p.className)}
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        onCambio(aNumero(e.target.value));
      }}
    />
  );
}
const aNumero = (t: string) => {
  const limpio = t
    .trim()
    .replace(/[$\s]/g, "")
    .replace(/,(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
  return limpio === "" ? NaN : Number(limpio);
};

const ESTADO: Record<Estado, [chip: string, punto: string]> = {
  Cotizado: ["bg-ocre-claro text-[#5f3b0a]", "bg-ocre"],
  Confirmado: ["bg-verde-claro text-verde-hondo", "bg-verde"],
  "En producción": ["bg-rosa text-[#5a2029]", "bg-vino"],
  Montado: ["bg-verde text-white", "bg-white"],
  Cerrado: ["bg-[#e5dfd5] text-tinta", "bg-tinta"],
  Cancelado: ["border border-vino bg-papel text-vino", "bg-vino"],
};
export function ChipEstado({ estado }: { estado: Estado }) {
  const [chip, punto] = ESTADO[estado];
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium whitespace-nowrap",
        chip,
      )}
    >
      <span aria-hidden className={cx("size-2 rounded-full", punto)} />
      {estado}
    </span>
  );
}
export const COLOR_ETAPA: Record<Etapa, string> = {
  Pendiente: "bg-[#e5dfd5] text-tinta",
  "En Lista": "bg-ocre-claro text-[#5f3b0a]",
  "En proceso": "bg-rosa text-[#5a2029]",
  Montada: "bg-verde text-white",
};

export function Aviso({
  tono = "alerta",
  children,
}: {
  tono?: "alerta" | "bien" | "nota";
  children: ReactNode;
}) {
  const c = {
    alerta: "bg-vino-claro text-vino",
    bien: "bg-verde-claro text-verde-hondo",
    nota: "bg-ocre-claro text-[#5f3b0a]",
  }[tono];
  return (
    <div role={tono === "alerta" ? "alert" : "status"} className={cx("rounded-md px-4 py-3", c)}>
      {children}
    </div>
  );
}

export function Titulo({ children, bajada }: { children: ReactNode; bajada?: ReactNode }) {
  return (
    <header className="grid gap-1">
      <h1 className="text-3xl text-verde sm:text-4xl">{children}</h1>
      {bajada && <p className="max-w-prose text-tenue">{bajada}</p>}
    </header>
  );
}

export function Hoja({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cx("min-w-0 rounded-lg border border-linea bg-papel p-4 sm:p-5", className)}
    >
      {children}
    </section>
  );
}

/** Cifra protagonista: ocre como etiqueta de cartón, con tinta oscura para que se lea. */
export function Cifra({
  etiqueta,
  valor,
  nota,
}: {
  etiqueta: string;
  valor: string;
  nota?: ReactNode;
}) {
  return (
    <div className="grid content-start gap-1 rounded-md bg-ocre px-4 py-3 text-tinta">
      <span className="text-sm font-medium">{etiqueta}</span>
      <span className="font-titulo text-3xl leading-none font-semibold lining-nums">{valor}</span>
      {nota && <span className="text-sm">{nota}</span>}
    </div>
  );
}

export function Par({
  k,
  v,
  fuerte,
  alerta,
}: {
  k: ReactNode;
  v: ReactNode;
  fuerte?: boolean | undefined;
  alerta?: boolean | undefined;
}) {
  return (
    <div
      className={cx("flex items-baseline justify-between gap-4 py-1.5", fuerte && "font-semibold")}
    >
      <dt className={cx(!fuerte && "text-tenue")}>{k}</dt>
      <dd className={cx("text-right tabular-nums", alerta ? "text-vino" : "text-ocre-tinta")}>
        {v}
      </dd>
    </div>
  );
}

/** El Taller no entra a los encargos: para ese rol el nombre va sin enlace. */
export function NombreEncargo({
  id,
  pareja,
  enlace,
}: {
  id: string;
  pareja: string;
  enlace: boolean;
}) {
  return enlace ? (
    <a
      className="text-verde underline underline-offset-4"
      href={`#/encargos/${encodeURIComponent(id)}`}
    >
      {pareja}
    </a>
  ) : (
    <>{pareja}</>
  );
}
