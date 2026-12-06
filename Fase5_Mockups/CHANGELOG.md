# Cambios del prototipo (Fase 5)

## 3.1.2 — 2026-12-05

- Las sugerencias de nacionalidad pasan de 10 a 195; la colombiana aparece primero y se puede escribir cualquier otra.
- En móvil y tablet, al tocar el campo de nacionalidad el texto queda seleccionado para buscar escribiendo.

## 3.1.1 — 2026-12-05

### Corregido
- En un celular no se desplegaban las habitaciones disponibles. El selector «Habitación» usaba la lista nativa del navegador (`datalist`): con el campo ya precargado (Reservar desde Disponibilidad, calendario, mapa o Habitaciones) solo ofrecía esa misma habitación, incluía las ocupadas y su desplegable dependía de cada navegador. En móvil y tablet se reemplazó por una lista propia, también para el titular y la nacionalidad.
- El selector de habitación muestra solo las disponibles para las fechas y el número de huéspedes, se actualiza al cambiarlos, explica por qué faltan las demás y avisa si la elegida deja de estar libre.
- Disponibilidad: en móvil y tablet los resultados se actualizan al cambiar fechas o filtros, al pulsar «Consultar» la pantalla baja a ellos y en el teléfono las disponibles aparecen primero.
- La consulta nunca falla en silencio: cargando, sin resultados, fechas no válidas o error con «Reintentar».
- El escritorio conserva su aspecto; allí el selector sigue siendo la lista nativa.

### Pruebas
- Regresión de primer arranque en un origen nuevo (servidor local), fechas como las entrega el selector nativo, estados de la consulta, selector dentro de la hoja y reserva desde disponibilidad, calendario y mapa, con toques táctiles emulados.
- La corrección se confirmó después en el celular donde se reportó el fallo. No se probó en Safari de iOS ni con el motor WebKit.

## 3.1.0 — 2026-12-05

### Versión móvil
- Puntos de quiebre unificados: móvil (menos de 600 px), tablet (600 a 1023 px) y escritorio (1024 px o más, sin cambios).
- Barra inferior según el rol, barra superior compacta, botón flotante y hojas inferiores que se cierran con «atrás»; reemplazan al menú lateral desplegable.
- Pantallas propias para el teléfono en todos los módulos: tarjetas, filtros en hoja, cuenta y factura a pantalla completa, calendario por día y por semana.
- Motivos de bloqueo escritos, definiciones al tocar, medios de pago como botones con pago dividido y enlaces para llamar o escribir.
- Controles de 44 px, zonas seguras, orientación horizontal y texto ampliado al 200 %; tamaños de letra en `rem`.

### Reglas y datos
- Pago dividido atómico sobre una estadía abierta: si un valor no es válido, no se registra ninguno.

### Pruebas
- 45 pruebas de reglas y datos; nueva batería móvil (`tests/mobile.js`) y capturas en `capturas-movil/`.
- No se probó en dispositivos reales, Safari de iOS ni lectores de pantalla móviles.

## 3.0.0 — 2026-12-05

### Capacidad y modelo
- Sección «Capacidad del hotel» con límites editables.
- Piso de lista, número sugerido, herencia del tipo con sobrescritura visible e importes con separador de miles.
- Demo de 40 habitaciones en 4 pisos; filtros por piso y estado, mapa compacto, paginación y sin desplazamientos anidados.

### Dinero, roles y reglas
- Un solo cálculo de dinero para Panel, Facturación y Reportes; anticipos separados de lo recaudado en facturas.
- La recepción ya no ve totales del hotel: ve su turno y sus facturas.
- Las facturas incluyen solo lo consumido, salvo las rotuladas como anticipadas.
- «Consumido a hoy» cambia de definición (noches transcurridas, con mínimo una); estadías con saldo a hoy y saldo a la salida.
- Aviso de reservas solapadas del mismo titular; pago dividido en el check-out.
- Auditoría con anterior → nuevo, inicios fallidos, filtros y 2.000 registros.

### Experiencia
- «Pendiente de validación normativa» en pantallas; las marcas de cita quedan en la documentación.
- Validación al salir del campo o al enviar; alta de huésped desde la reserva.
- Menú lateral con secciones plegables y tooltips; filtros rápidos de reservas; acciones iguales en todas las filas.
- Eje del gráfico autoescalado, barra de recaudo por método y clave con el ícono dentro del campo.

### Tema oscuro
- Bombilla con cadena, animaciones, revelado circular, preferencia guardada y respeto de las preferencias del sistema.

### Datos y pruebas
- Nueva clave de almacenamiento (`gc_state_v5`); los datos anteriores no se migran.
- 43 pruebas de reglas y datos, 209 pares de contraste en dos temas y pruebas de interfaz sobre `file://` (`tests/browser.js`).

## 2.0.0 — 2026-12-05

### Arquitectura
- El archivo único `index.html` se separó en estilos, configuración, datos, reglas de negocio e interfaz.
- Repositorio único con transacciones: si una regla falla, no se guarda nada.
- Nueva clave de almacenamiento (`gc_state_v3`); los datos anteriores no se migran.

### Reglas de negocio
- Mantenimiento por rango de fechas, separado de Limpieza.
- Disponibilidad con intervalos semiabiertos, filtros y desglose de cotización.
- Integridad referencial con baja lógica.
- Reservas: No-show, Vencida, motivo de cancelación, acompañantes, observaciones y anticipo.
- Huéspedes: tipo de documento, nacionalidad, consentimiento y aviso para extranjeros.
- Cuenta noche por noche, servicios anulables, impuestos configurables, salida anticipada, anulación de facturas y facturas complementarias.

### Módulos nuevos
- Calendario de ocupación, Reportes con CSV, Usuarios, Tarifas y configuración, Auditoría y búsqueda global (`Ctrl+K`).
- Matriz de permisos en un solo archivo y cierre de sesión por inactividad.

### Diseño y accesibilidad
- Sistema de diseño con variables, componentes propios, gráfico SVG sin librerías y vista de impresión.
- Menú contraíble, panel lateral en móvil y tablas como tarjetas.
- Corregidos: textos cortados, desbordes, rejilla desbalanceada, botones partidos en varias líneas, alineación de cifras, plurales, terminología y contraste.

### Datos y pruebas
- Datos de demostración generados con las mismas reglas de la aplicación.
- 31 pruebas de reglas y datos, verificación de contraste y revisión de interfaz en consola.
