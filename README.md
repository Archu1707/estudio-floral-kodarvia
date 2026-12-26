# Estudio floral

App web para un estudio floral de bodas en Querétaro: costea encargos por receta, consolida las compras de la semana, organiza la producción y cierra cada boda con sus costos reales.

> **Acceso local sin verificación de identidad.** El rol (Coordinación, Taller o Dirección) se elige en una lista, sin contraseña. Cualquiera con el dispositivo puede entrar con cualquier rol: los roles ordenan el trabajo, no protegen información. No captures datos reales de clientes.

- Repositorio: https://github.com/Archu1707/estudio-floral-kodarvia
- Editor de Lovable: https://lovable.dev/projects/a677d96f-8356-4161-91f4-ba6d84ec5f70
- Vista previa: https://id-preview--a677d96f-8356-4161-91f4-ba6d84ec5f70.lovable.app

## Ejecución

Necesitas Node.js 22 o superior.

```sh
npm install
npm run dev      # desarrollo
npm test         # pruebas de reglas, almacenamiento y migración
npm run build    # compilación de producción
```

La rama `main` está sincronizada con Lovable: lo que se sube aquí aparece en el editor, y al revés. No reescribas su historia (sin `push --force`).

## Datos sintéticos

Todo vive en el `localStorage` de cada navegador; no hay servidor ni base de datos. La primera vez se siembran 22 encargos inventados, con correos `example.com` y salones genéricos. Las fechas se calculan desde el día en que se abre, así que siempre hay un sábado próximo con tres bodas y meses anteriores cerrados.

En **Datos y bitácora** (al pie de cada pantalla) puedes descargar o restaurar una copia, volver a los datos de ejemplo o vaciar los encargos.

**Catálogo inicial.** Los insumos, recetas y valores de costeo son los del briefing y están en `src/floreria/catalogo.ts`. Donde el briefing dice solo «rosas» se usa la rosa blanca. Dirección los edita desde la app; cambiar el archivo solo afecta a navegadores nuevos o tras pulsar «Volver a los datos de ejemplo».

## Cambiar la clave de almacenamiento

La clave es `kodarvia.floreria.v2`. Cámbiala en `src/floreria/config.ts` o al compilar:

```sh
VITE_CLAVE_DATOS=mi.clave npm run build
```

Con otra clave la app empieza con datos de ejemplo nuevos. Lo anterior no se borra: para llevarlo, descarga una copia antes y restáurala después.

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

Una compra o un cierre con un precio que se aleja 10 % o más del catálogo genera una **propuesta** que Dirección acepta o rechaza.

## Cómo se guarda

Un solo snapshot: `{ schemaVersion, revision, entidades, eventos, comandos }`. Cada cambio es un comando con id:

- El mismo id con los mismos datos tiene un solo efecto; con datos distintos se rechaza.
- Si otra pestaña guardó antes, el comando se detiene, no cambia nada y el borrador se conserva.
- Se escribe primero en `localStorage`; si falla, la pantalla y el formulario se quedan como estaban.
- Las copias se validan completas antes de tocar nada, y las de la versión 1 se migran conservando ids y cantidades.

## Código

- `src/floreria/`: reglas y datos, sin React (`calculo`, `comandos`, `metricas`, `snapshot`, `tienda`, `semilla`).
- `src/floreria/ui/`: pantallas.
- `src/floreria/floreria.test.ts`: criterios de aceptación.
