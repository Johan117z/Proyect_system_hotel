# Cambios del prototipo (Fase 5)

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
