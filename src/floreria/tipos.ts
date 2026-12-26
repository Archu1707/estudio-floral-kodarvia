export type Rol = "Coordinación" | "Taller" | "Dirección";

export type UnidadInventario = "tallo" | "pieza" | "m" | "kg";
export type UnidadReceta = UnidadInventario | "cm" | "g" | "docena" | "paquete";

export interface Insumo {
  id: string;
  nombre: string;
  /** Plural para las frases del taller: «faltan 3 paquetes de rosas». */
  plural: string;
  unidad: UnidadInventario;
  /** Pesos por unidad de inventario. */
  precio: number;
  /** Porcentaje entero o decimal, de 0 a menos de 100. */
  mermaPct: number;
  /** Unidades de inventario que trae un paquete. */
  paquete: number;
}

export interface LineaReceta {
  insumoId: string;
  cantidad: number;
  unidad: UnidadReceta;
}

export interface Receta {
  id: string;
  nombre: string;
  lineas: LineaReceta[];
  horas: number;
  margenPct: number;
}

export interface Costeo {
  tarifaHora: number;
  minimoEncargo: number;
  /** Montaje y retiro, una vez por evento: lo que cuesta y lo que se cobra. */
  montajeCosto: number;
  montajePrecio: number;
  diasMinimos: number;
  anticipoPct: number;
}

export type Etapa = "Pendiente" | "En Lista" | "En proceso" | "Montada";
export interface Pieza {
  id: string;
  recetaId: string;
  cantidad: number;
  etapa: Etapa;
  hechas: number;
}

export type Estado =
  "Cotizado" | "Confirmado" | "En producción" | "Montado" | "Cerrado" | "Cancelado";

/** Todo lo que hace falta para recalcular un encargo igual que el día en que se confirmó. */
export interface Congelado {
  fecha: string;
  insumos: Insumo[];
  recetas: Receta[];
  costeo: Costeo;
}

export interface Ajuste {
  id: string;
  fecha: string;
  monto: number;
  motivo: string;
}
export interface Cierre {
  fecha: string;
  preciosReales: Record<string, number>;
  horasReales: number;
  ajustes: Ajuste[];
}

export interface Encargo {
  id: string;
  pareja: string;
  email: string;
  salon: string;
  fechaEvento: string;
  creado: string;
  estado: Estado;
  piezas: Pieza[];
  congelado: Congelado | null;
  anticipo: { monto: number; fecha: string } | null;
  cierre: Cierre | null;
  motivoCancelacion: string | null;
}

/** Compra de un insumo para una semana (identificada por su lunes). */
export interface Compra {
  semana: string;
  insumoId: string;
  paquetes: number;
  precioReal: number | null;
}

export interface Propuesta {
  id: string;
  comandoId: string;
  fecha: string;
  insumoId: string;
  precioActual: number;
  precioPropuesto: number;
  motivo: string;
  estado: "Pendiente" | "Aceptada" | "Rechazada";
  resueltaPor: string | null;
}

export interface Evento {
  id: string;
  comandoId: string;
  tipo: string;
  fecha: string;
  rol: Rol;
  entidadId: string;
  resumen: string;
}

export interface CambiosCatalogo {
  insumos: Insumo[];
  insumosEliminados: string[];
  recetas: Receta[];
  costeo: Costeo | null;
}

export type DatosEncargo = Pick<Encargo, "pareja" | "email" | "salon" | "fechaEvento">;

export interface Cargas {
  CrearEncargo: DatosEncargo;
  EditarEncargo: DatosEncargo & { encargoId: string };
  GuardarPiezas: {
    encargoId: string;
    piezas: { id: string; recetaId: string; cantidad: number }[];
  };
  ConfirmarEncargo: { encargoId: string };
  CancelarEncargo: { encargoId: string; motivo: string };
  RegistrarCompra: {
    semana: string;
    insumoId: string;
    comprado: boolean;
    precioReal: number | null;
  };
  MoverPieza: { encargoId: string; piezaId: string; etapa: Etapa };
  ContarUnidades: { encargoId: string; piezaId: string; hechas: number };
  CerrarEncargo: { encargoId: string; preciosReales: Record<string, number>; horasReales: number };
  AjustarCierre: { encargoId: string; monto: number; motivo: string };
  GuardarCatalogo: CambiosCatalogo;
  ResolverPropuesta: { propuestaId: string; aceptar: boolean };
}
export type TipoComando = keyof Cargas;

export type Comando = {
  [T in TipoComando]: {
    id: string;
    tipo: T;
    rol: Rol;
    fecha: string;
    revisionBase: number;
    datos: Cargas[T];
  };
}[TipoComando];

export interface ComandoRegistrado {
  id: string;
  tipo: TipoComando;
  rol: Rol;
  fecha: string;
  /** Contenido canónico del comando; sirve para distinguir un reintento de un id reutilizado. */
  huella: string;
  estado: "aplicado" | "rechazado";
  motivo: string | null;
}

export interface Entidades {
  insumos: Insumo[];
  recetas: Receta[];
  costeo: Costeo;
  encargos: Encargo[];
  compras: Compra[];
  propuestas: Propuesta[];
}

export interface Snapshot {
  schemaVersion: number;
  revision: number;
  entidades: Entidades;
  eventos: Evento[];
  comandos: ComandoRegistrado[];
}
