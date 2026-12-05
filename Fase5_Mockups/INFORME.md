# Informe de cierre

Verificado el 2026-12-05: 31 de 31 pruebas de Node; 50 de 50 pares de contraste; `tests/ui-check.js` sin hallazgos a 1280, 1024, 768 y 375 px (12 pantallas y 7 modales) en el navegador integrado (Chromium); la pantalla de inicio carga por `file://` en Chrome sin interfaz.

## Hallazgos y estado

| Hallazgo | Estado | Nota |
| :--- | :--- | :--- |
| Mantenimiento y limpieza mezclados | Corregido | Estados separados; mantenimiento por rango |
| Disponibilidad y estado de hoy confundidos | Corregido | Columnas separadas, intervalos semiabiertos |
| Eliminación de registros con dependencias | Corregido | Botón deshabilitado con motivo; baja lógica |
| Reservas sin No-show, vencidas ni motivo | Corregido | |
| Huéspedes sin tipo de documento ni consentimiento | Corregido | Textos normativos pendientes de fuente |
| Cuenta sin desglose ni cuadre | Corregido | Datos de ejemplo cuadran al peso |
| Check-out sin resumen ni salida anticipada | Corregido | |
| Facturas sin anulación, estados ni pagos parciales | Corregido | |
| Anticipo de reservas canceladas o No-show | Parcial | Se muestra un aviso; no hay flujo de devolución porque la política no está definida |
| Indicadores sin definición | Corregido | Definición en cada tarjeta |
| Permisos solo visuales | Corregido | Se validan en las reglas y en la interfaz |
| Seguridad del inicio de sesión | Pendiente | Requiere backend: hoy las claves están en texto plano en el navegador |
| Concurrencia entre usuarios | Parcial | Cada operación relee el estado guardado; la garantía real requiere backend |
| Módulos de Usuarios, Tarifas, Reportes y Auditoría | Corregido | La auditoría conserva los últimos 500 registros |
| Texto cortado en la búsqueda de huéspedes | Corregido | |
| «Mantenimiento/Limpieza» desbordado | Corregido | |
| Rejilla desbalanceada y tarjeta 202 más alta | Corregido | |
| Plurales, «Noches», «usted», «En estadía» | Corregido | |
| Botones de Estadías partidos en varias líneas | Corregido | |
| Cifras desalineadas y «Eliminar» igual a «Editar» | Corregido | Acciones secundarias en el menú «⋯» |
| Contraste de grises | Corregido | `text-3` pasó de #6A7184 (4,43:1) a #626A7D; se agregó un borde de campos con 3:1 |
| Rediseño visual | Corregido | |
| WCAG 2.2 AA | Parcial | Contraste, foco, teclado, etiquetas y tamaño de controles revisados; falta prueba con lector de pantalla y auditoría formal |
| Impresión de facturas | Parcial | Contenido y leyenda verificados; falta revisar la vista previa en impresora o PDF |
| Pruebas automatizadas de interfaz | Parcial | Playwright no está instalado; hay script de consola y guion manual en el README |
| Otros navegadores | Pendiente | No se probó en Firefox ni Safari |
| Documentos de otras fases (SRS, base de datos, Java) | Pendiente | Fuera del alcance; diferencias listadas en el README |

## Supuestos (para confirmar)

1. El mantenimiento incluye las fechas desde y hasta; hay un bloqueo por habitación. Si se termina uno ya iniciado, la habitación pasa a Limpieza.
2. «Consumido a hoy» cuenta las noches iniciadas; «Saldo» es lo proyectado menos lo pagado.
3. Una llegada tardía se cobra desde la entrada reservada; una estadía excedida suma las noches adicionales.
4. «Recalcular» en salida anticipada cobra las noches hasta hoy (mínimo una) y se bloquea si las noches no usadas ya están facturadas.
5. El check-out exige saldo en cero; un pago en exceso requiere registrar la devolución.
6. Los pagos se aplican a las facturas vigentes por antigüedad.
7. Tarifa e impuestos se congelan en el check-in. Los impuestos vienen inactivos y en 0 %; se redondean al peso.
8. Solo se editan las reservas pendientes.
9. No se desactiva un huésped con saldo pendiente.
10. CC: 6 a 10 dígitos; otros documentos: 5 a 20 caracteres alfanuméricos. El documento no cambia después del registro.
11. Los reportes cubren fechas hasta hoy y máximo 366 días.
12. La sesión expira a los 15 minutos de inactividad (configurable).
13. La matriz de permisos es una propuesta.
14. Los datos de ejemplo tienen **4 facturas** (2 pagadas, 1 parcial, 1 anulada) en lugar de 3: la estadía con factura anulada necesitó una nueva para cerrar con saldo cero.

## Puntos marcados [Citar fuente aquí]

| Tema | Dónde |
| :--- | :--- |
| Impuestos: tarifas, base y exenciones | `js/config/config.js`; Tarifas y configuración; cuenta de la estadía; factura |
| Consentimiento de tratamiento de datos personales | `config.js` (texto y exigencia); formulario de huésped; políticas |
| Reporte de huéspedes extranjeros | `config.js` (aviso y activación); huéspedes; políticas |
| Leyenda de la factura y facturación electrónica DIAN | `config.js`; vista e impresión de la factura |
| Devolución de anticipos | Detalle de una reserva cancelada o No-show con anticipo |

Ningún texto de esos puntos debe leerse como norma vigente: falta validarlo con la fuente oficial.
