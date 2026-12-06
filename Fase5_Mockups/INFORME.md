# Informe de cierre

## Tercera ronda (versión móvil)

Verificado el 2026-12-05 en Chrome sin ventana: 46 de 46 pruebas de Node; 209 de 209 pares de contraste; `node tests/browser.js` y `node tests/mobile.js` sin problemas (ocho tamaños de pantalla, texto al 200 %, dos roles, dos temas y flujos con toques emulados).

| Hallazgo | Estado | Nota |
| :--- | :--- | :--- |
| A · Navegación y estructura móvil | Corregido | Barra inferior por rol, barra compacta, botón flotante, hojas inferiores y «atrás» |
| B · Patrones de contenido | Corregido | Tarjetas, filtros en hoja, motivos escritos, pago dividido y enlaces de contacto |
| C · Pantalla por pantalla | Parcial | En el calendario «Semana» los nombres largos se recortan dentro de las barras |
| D · Táctil, accesibilidad y rendimiento | Parcial | Los rótulos de la barra inferior no crecen más allá de 12 px; falta probar teclado externo |
| E · Verificación | Parcial | Todo es emulado; las capturas están en `capturas-movil/` |
| «No se despliegan las habitaciones disponibles» (reportado en un celular) | Por confirmar | Corregido en el código (3.1.1): la lista nativa se reemplazó en móvil y tablet. Falta confirmarlo en el teléfono donde se vio |
| Escritorio sin cambios de diseño | Corregido | Comparado por capturas contra la versión anterior a 1024, 1280 y 1440 px con la letra por defecto |
| Selector de habitación en escritorio | Sin cambio (decidido) | Sigue con la lista nativa; una habitación ocupada se rechaza al validar |
| Dispositivos reales, Safari de iOS, Firefox y lectores de pantalla móviles | Pendiente | No se probaron de forma sistemática |
| Instalación como aplicación y uso sin conexión | Pendiente | Mejora futura; requiere HTTPS y backend |

## Segunda ronda (bloques A, B y C)

Verificado el 2026-12-05: 43 de 43 pruebas de Node; 209 de 209 pares de contraste (temas claro y oscuro); `node tests/browser.js` sin problemas en Chrome sin ventana sobre `file://` (flujos de los tres bloques y 16 recorridos: dos roles, dos temas y cuatro anchos).

| Hallazgo | Estado | Nota |
| :--- | :--- | :--- |
| A1 · Capacidad del hotel editable | Corregido | Rangos documentados como supuestos de diseño; bloquea reducir bajo lo existente |
| A2 · Alta de habitación | Corregido | Piso de lista, número sugerido, herencia con sobrescritura, miles al escribir |
| A3 · Escala a 40 habitaciones | Corregido | Filtros, mapa compacto, paginación; el calendario muestra todas agrupadas por piso |
| B1 · Cálculo de dinero | Corregido | Una función; prueba de Facturado − Recaudado = Saldo |
| B2 · Recepción veía totales | Corregido | Regla, interfaz y prueba; conserva las cifras de cada cuenta para poder cobrar |
| B3 · Factura antes de consumir | Corregido | Solo lo consumido, o «Factura anticipada» con regla de anulación |
| B4 · Saldo a hoy y a la salida | Corregido | |
| B5 · Solape del mismo huésped | Corregido | Aviso y confirmación |
| B6 · Auditoría | Corregido | Anterior → nuevo, denegados, inicios fallidos y filtros |
| B7 · Marcas de cita en pantalla | Corregido | Texto neutro con ícono; la marca queda en README e informe y en comentarios del código |
| B8 · Validación al abrir | Corregido | Solo al salir del campo o al enviar |
| B9 · Cobro en check-out | Corregido | Botones de segmento y pago dividido; «Registrar pago» fuera del check-out sigue con lista |
| B10 · Alta de huésped en la reserva | Corregido | El botón va bajo el buscador, porque la lista nativa no admite botones |
| B11 · Menú cortado en pantallas bajas | Corregido | Probado a 800 y 600 px de alto; en pantallas aún más bajas el menú se desplaza |
| B12 · Gráficos | Corregido | En tema claro dos colores de la barra no llegan a 3:1; la leyenda con valores lo compensa |
| B13 · Check-in, acciones y filtros | Corregido | |
| B14 · Ícono de clave | Corregido | |
| C1 y C2 · Bombilla y animación | Corregido | La fluidez de la animación debe juzgarla una persona; las pruebas comprueban estados, no estética |
| C3 · Revelado circular y sin parpadeo | Parcial | Revelado visto en Chrome; el fundido alterno y la ausencia de parpadeo al cargar no se comprobaron visualmente |
| C4 y C5 · Preferencia y accesibilidad | Corregido | Falta prueba con lector de pantalla |
| C6 y C7 · Tokens y revisión en ambos temas | Parcial | Contraste y pantallas verificados en Chrome; los selectores de fecha y las barras de desplazamiento dependen de cada navegador |
| Impresión en tema claro | Parcial | Verificados los colores en modo de impresión emulado; falta una impresión real o a PDF |
| Firefox y Safari | Pendiente | No se probaron |
| Seguridad del inicio de sesión y concurrencia | Pendiente | Requieren backend |

### Supuestos de esta ronda (para confirmar)

1. Los rangos de capacidad (1–30 pisos, 1–99 habitaciones por piso, 1–12 personas) son de diseño.
2. «Consumido a hoy» no incluye la noche de hoy, salvo que sea la primera. Con los datos de la demo, la cuenta de Luis muestra $ 780.000 (antes $ 1.130.000).
3. La recepción puede ver las cifras de una cuenta concreta, pero no sumas del hotel.
4. «Hoy» en reservas reúne las llegadas pendientes de hoy y las salidas de hoy.

## Primera ronda

Estado al cierre de la primera ronda; donde la segunda difiere, vale la segunda. Verificado: 31 de 31 pruebas de Node; 50 de 50 pares de contraste; `tests/ui-check.js` sin hallazgos a 1280, 1024, 768 y 375 px (12 pantallas y 7 modales) en el navegador integrado (Chromium); la pantalla de inicio carga por `file://` en Chrome sin interfaz.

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

Desde la segunda ronda las pantallas muestran «Pendiente de validación normativa».

| Tema | Dónde |
| :--- | :--- |
| Impuestos: tarifas, base y exenciones | `js/config/config.js`; Tarifas y configuración; cuenta de la estadía; factura |
| Consentimiento de tratamiento de datos personales | `config.js` (texto y exigencia); formulario de huésped; políticas |
| Reporte de huéspedes extranjeros | `config.js` (aviso y activación); huéspedes; políticas |
| Leyenda de la factura y facturación electrónica DIAN | `config.js`; vista e impresión de la factura |
| Devolución de anticipos | Detalle de una reserva cancelada o No-show con anticipo |

Ningún texto de esos puntos debe leerse como norma vigente: falta validarlo con la fuente oficial.
