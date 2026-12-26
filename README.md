# Estudio floral

App web para un estudio floral de bodas en Querétaro: costea encargos por receta, consolida las compras de la semana, organiza la producción y cierra cada boda con sus costos reales.

> **Acceso local sin verificación de identidad.** El rol (Coordinación, Taller o Dirección) se elige en una lista, sin contraseña. Cualquiera con el dispositivo puede entrar con cualquier rol: los roles ordenan el trabajo, no protegen información. No cargues datos reales de clientes.

- Repositorio: https://github.com/Archu1707/estudio-floral-kodarvia
- Editor de Lovable: https://lovable.dev/projects/a677d96f-8356-4161-91f4-ba6d84ec5f70
- Vista previa: https://id-preview--a677d96f-8356-4161-91f4-ba6d84ec5f70.lovable.app

## Ejecución

Necesitás Node.js 22 o superior.

```sh
npm install
npm run dev      # desarrollo
npm test         # pruebas de reglas, almacenamiento y migración
npm run build    # compilación de producción
```

La rama `main` está sincronizada con Lovable: lo que se sube aquí aparece en el editor, y al revés. No reescribas su historia (sin `push --force`).

## Datos sintéticos

Todo vive en el `localStorage` de cada navegador; no hay servidor ni base de datos. La primera vez se siembran 22 encargos inventados, con correos `example.com` y salones genéricos. Las fechas se calculan desde el día en que se abre, así que siempre hay un sábado próximo con tres bodas y meses anteriores cerrados.

Cómo se preparan (`src/floreria/semilla.ts`):

1. Si la clave de la app no existe, se arma la semilla y se guarda una sola vez. Si ya existe, no se toca, aunque esté dañada.
2. Trae 8 encargos cerrados, 2 cancelados y un sábado con tres bodas.
3. Suma 6 comandos de antecedente (5 aplicados con revisiones consecutivas y 1 rechazado sin evento), 1 cierre, una propuesta de precio rechazada y una propuesta de ajuste pendiente. No se vuelven a ejecutar al abrir.

En **Datos y bitácora** (al pie de cada pantalla) podés descargar o restaurar una copia, volver a los datos de ejemplo o vaciar los encargos.

**Catálogo inicial.** Los insumos, recetas y valores de costeo son los del encargo y están en `src/floreria/catalogo.ts`. Donde el encargo dice solo «rosas» se usa la rosa blanca, que es lo que da el precio del escenario ($36,290). Dirección los edita desde la app; cambiar el archivo solo afecta a navegadores nuevos o después de «Volver a los datos de ejemplo».

## Cambiar la clave del panel

El panel **no tiene contraseña**: se entra eligiendo un rol. La única clave que existe es la de almacenamiento, el nombre con el que se guardan los datos en `localStorage`. Es `kodarvia.floreria.estudio` y se cambia en `src/floreria/config.ts` o al compilar:

```sh
VITE_CLAVE_DATOS=mi.clave npm run build
```

Con otra clave la app empieza con datos de ejemplo nuevos. Lo anterior no se borra: para llevarlo, descargá una copia antes y restaurala después. Una contraseña escrita en este código no protegería nada, porque cualquiera puede leerla; para un acceso real hace falta un servidor.

## Roles

- **Coordinación:** crea y edita encargos, cotiza y confirma.
- **Taller:** ve la lista de compras, marca lo comprado y mueve piezas en producción.
- **Dirección:** todo lo anterior, más insumos, recetas, valores de costeo, cierre de encargos y métricas.

## Reglas principales

| Regla             | Cómo se calcula                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------ |
| Costo de pieza    | Σ(cantidad × precio ÷ (1 − merma)) + horas × $180, con la cantidad ya convertida a la unidad de compra       |
| Precio sugerido   | costo ÷ (1 − margen), redondeado a la decena                                                                 |
| Total del encargo | suma de piezas más montaje y retiro ($4,000; cuesta $2,500). Si no llega a $15,000 sube al mínimo y se avisa |
| Alta              | solo con 10 días o más de anticipación                                                                       |
| Confirmar         | registra el 50 % y congela recetas, precios y valores de costeo                                              |
| Compras           | suma Confirmados y En producción de la semana (lunes a domingo) y redondea hacia arriba al paquete           |
| Producción        | Pendiente → En Lista (con sus insumos comprados) → En proceso → Montada (con el conteo completo)             |
| Métricas          | factura lo Cerrado, en el mes de la boda; sin cierres muestra «Sin datos»                                    |

Una compra o un cierre con un precio que se aleja 10 % o más del catálogo genera una **propuesta** que Dirección acepta o rechaza. Los ajustes a un cierre siguen el mismo camino: al aceptarse se suman aparte y el cierre original queda igual.

«Hoy» y los vencimientos usan el calendario de Ciudad de México (`ZONA_HORARIA` en `config.ts`). El modelo completo, con la tabla de transiciones, está en [docs/modelo.md](docs/modelo.md).

## Cómo se guarda

Un solo snapshot: `{ schemaVersion, revision, entidades, eventos, comandos }`. Cada cambio es un comando con id:

- El mismo id con los mismos datos tiene un solo efecto; con datos distintos se rechaza.
- Si otra pestaña guardó antes, el comando se detiene, no cambia nada y el borrador se conserva.
- Se escribe primero en `localStorage`; si falla, la pantalla y el formulario se quedan como estaban.
- Las copias se validan completas antes de tocar nada, piden confirmación y, si son de la versión 1, se migran conservando ids y cantidades.

## Código

- `src/floreria/`: reglas y datos, sin React (`calculo`, `comandos`, `conciliacion`, `metricas`, `snapshot`, `tienda`, `semilla`).
- `src/floreria/ui/`: pantallas.
- `src/floreria/floreria.test.ts`: criterios de aceptación.
