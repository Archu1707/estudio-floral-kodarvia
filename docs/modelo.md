# Modelo

## Entidades y relaciones

| Entidad   | Id                 | Se relaciona con                                                        |
| --------- | ------------------ | ----------------------------------------------------------------------- |
| Insumo    | `id`               | lo usan las líneas de receta, las compras y las propuestas de precio    |
| Receta    | `id`               | sus líneas apuntan a insumos, con cantidad y unidad                     |
| Encargo   | `id`               | contiene piezas; cada pieza apunta a una receta                         |
| Cierre    | dentro del encargo | precios reales por insumo, horas reales y ajustes                       |
| Ajuste    | `id`               | `propuestaId`: la propuesta aceptada de la que salió                    |
| Compra    | semana + insumo    | paquetes comprados y precio real                                        |
| Propuesta | `id`               | `registroId` (insumo o encargo), `versionPartida` y comando que la creó |
| Comando   | `id`               | entidad, actor, instante, revisión esperada, datos y resultado          |
| Evento    | `id`               | comando de origen, entidad, valores antes y después, efecto y motivo    |

## Tres clases de dato

- **Editable:** catálogo vigente, valores de costeo, encargos cotizados.
- **Derivado, nunca guardado:** costos, importes, lista de compras, cantidades apartadas y usadas, métricas y conciliación.
- **Instantánea histórica:** recetas, precios y costeo que cada encargo congela al confirmarse, y su cierre.

## Transiciones

| Desde                     | Hacia         | Qué la dispara             | Condición                                                    |
| ------------------------- | ------------- | -------------------------- | ------------------------------------------------------------ |
| (nuevo)                   | Cotizado      | Crear encargo              | faltan 10 días o más                                         |
| Cotizado                  | Confirmado    | Confirmar                  | tiene piezas y la fecha no pasó; congela y registra anticipo |
| Confirmado                | En producción | mover una pieza a En Lista | sus insumos están comprados                                  |
| En producción             | Confirmado    | volver todas a Pendiente   |                                                              |
| Confirmado, En producción | Montado       | montar la última pieza     | conteo completo en todas                                     |
| Montado                   | En producción | bajar una pieza de Montada |                                                              |
| Montado                   | Cerrado       | Cerrar encargo             | precios y horas reales cargados                              |
| Cotizado a En producción  | Cancelado     | Cancelar encargo           | motivo escrito                                               |

Una pieza avanza o retrocede de a un paso: Pendiente, En Lista, En proceso, Montada. «Pendiente» se agregó para las piezas que todavía esperan insumos.

Una propuesta nace Pendiente y termina Aceptada, Rechazada o Reemplazada (cuando aparece un precio más nuevo para el mismo insumo).

## Reglas que no se rompen

1. Todo cambio pasa por un comando. Un id con los mismos datos tiene un solo efecto; con otros datos se rechaza.
2. Un comando con revisión vieja no escribe nada. Uno rechazado queda en la bitácora, sin evento y sin mover la revisión.
3. Primero se guarda en `localStorage` y después se muestra el éxito.
4. Un encargo confirmado conserva sus recetas y precios aunque cambie el catálogo.
5. Un cierre no se reescribe. Las correcciones son ajustes vinculados a una propuesta aceptada.
6. Una propuesta no se acepta si el registro cambió después de pedirla.
7. Un insumo guardado se archiva, no se borra, y no se puede archivar mientras una receta lo use.
8. Sin datos aplicables se escribe «Sin datos», nunca 0 %.

«Vaciar encargos» y «Volver a los datos de ejemplo» son herramientas de la demo: reemplazan todo el contenido de esta clave, con confirmación previa.

## Conciliación

- **Por caso:** Cierre rehace estado, importe, anticipo y costo real sumando los eventos del encargo y los compara con la ficha. Los encargos de ejemplo sin eventos muestran «Sin datos».
- **Por periodo:** Métricas compara el panel con la suma de las filas del CSV que se descarga con el mismo filtro. Si algo no coincide, muestra la diferencia.

## Versión 1

`{ schemaVersion: 1, entidades }`, con las mismas entidades que la semilla. Migrar agrega `revision: 1`, eventos vacíos y comandos vacíos. Las propuestas pierden la referencia a su comando, que v1 no guardaba.
