# Matriz de trazabilidad — System_hotel v2.2

Relaciona cada historia de usuario (Fase 1) con su requisito del SRS (Fase 2), sus reglas de negocio, su caso de uso (Fase 3), su implementación Java (Fase 6), su estructura en la base de datos (Fase 4) y su pantalla en el prototipo (Fase 5). El objetivo es que los artefactos describan **el mismo sistema** y que las diferencias queden a la vista: las del prototipo están en la sección 5.

**Base oficial:** los documentos formales en PDF de las Fases 1 y 2 (14 historias, RF-01 a RF-14, RN-01 a RN-11). La v2.0 del SRS agrega RN-12 a RN-15.

## 1. Modelo canónico

| Concepto | Valor único en SRS, UML, BD y Java (el prototipo difiere en lo indicado en la sección 5) |
| :--- | :--- |
| Estados de habitación | `AVAILABLE` (Disponible) / `OCCUPIED` (Ocupada) / `MAINTENANCE` (Mantenimiento/Limpieza) |
| Estados de reserva | `PENDING` → `ACTIVE` (check-in) → `COMPLETED` (check-out); `PENDING` → `CANCELLED` |
| Tipos de habitación | `SINGLE` / `DOUBLE` / `SUITE` → subclases de `Room` |
| Habitación después del check-out | `MAINTENANCE` (RN-10); el recepcionista la habilita como `AVAILABLE` |
| Código de reserva | `RES-AAAA-NNN` (`reservations.reservation_code`) |
| Flujo de cobro | Servicios durante la estadía → factura (reserva `ACTIVE`) → pago total → check-out |
| Total de la factura | noches de la reserva × tarifa + cargo extra Suite (fijados en el check-in) + servicios adicionales (RN-11) |
| Factura | Inmutable, una por estadía; no se anula ni se elimina (RN-12) |
| Dinero | `BigDecimal` en Java, `DECIMAL` en BD; mostrado como `$ 1.830.000 COP` |
| Documento / teléfono | 6 a 10 dígitos / 10 dígitos |
| Eliminación de habitaciones y huéspedes | Lógica (`is_active`), conserva el historial |

## 2. Historias y requisitos funcionales

| HU | RF | Reglas | CU | Java | Base de datos | Prototipo |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| HU-01 Registrar habitación | RF-01 | RN-01 | CU-01 | `RoomService.register`, `RoomFactory.create`, validaciones de `Room` / `SuiteRoom` | `rooms`: `uq_rooms_number`, `ck_rooms_*` | Habitaciones → Nueva |
| HU-02 Modificar habitación | RF-02 | RN-14 | CU-01 | `RoomService.updateRate`, `RoomService.changeType` | `rooms.price_per_night`, `rooms.type`, `rooms.capacity` | Habitaciones → Editar |
| HU-03 Eliminar habitación | RF-03 | RN-02 | CU-01 | `RoomService.delete` (baja lógica) | `rooms.is_active`; FK `RESTRICT` | Habitaciones → menú ⋯ → Eliminar o Desactivar |
| HU-04 Listar habitaciones | RF-04 | — | CU-01 | `RoomService.getAll`, `RoomService.getByStatus` | `rooms.status` | Panel (mapa), Habitaciones |
| HU-05 Registrar huésped | RF-05 | RN-03 | — | `GuestService.register`, validaciones de `Person` | `guests`: `uq_guests_document`, `ck_guests_*` | Huéspedes → Registrar; Reservas → Registrar nuevo huésped |
| HU-06 Actualizar huésped | RF-06 | — | — | `GuestService.update`, `Guest.updatePersonalInfo` | `guests.full_name`, `email`, `phone` | Huéspedes → Editar |
| HU-07 Eliminar huésped | RF-07 | RN-04 | — | `GuestService.delete` (baja lógica) | `guests.is_active`; consulta de referencia RN-04 | Huéspedes → menú ⋯ → Eliminar o Desactivar |
| HU-08 Consultar huéspedes | RF-08 | — | — | `GuestService.search` (sin mayúsculas ni tildes) | — | Huéspedes (buscador); Ctrl+K |
| HU-09 Crear reserva | RF-09 | RN-05, RN-13 | CU-02 | `ReservationService.create`, `Reservation.overlaps` | `reservations`, `ck_reservations_dates`, `ix_reservations_overlap` | Reservas → Nueva |
| HU-10 Cancelar reserva | RF-10 | RN-06 | — | `ReservationService.cancel`, `Reservation.cancel` | `reservations.status = CANCELLED` | Reservas → menú ⋯ → Cancelar reserva |
| HU-11 Consultar disponibilidad | RF-11 | RN-07 | CU-02 | `ReservationService.getAvailableRooms` | Consulta de referencia RN-05/RN-07 | Disponibilidad; Calendario |
| HU-12 Check-in | RF-12 | RN-08, RN-15 | CU-03 | `ReservationService.checkIn`, `Reservation.checkIn(today)` | `reservations.status = ACTIVE`, `rooms.status = OCCUPIED` | Estadías, Reservas o Panel → Check-in |
| HU-13 Check-out | RF-13 | RN-09, RN-10, RN-15 | CU-03 | `ReservationService.checkOut`, `Reservation.checkOut` | `payments` (cuenta saldada), `rooms.status = MAINTENANCE` | Estadías → Check-out |
| HU-14 Generar factura | RF-14 | RN-11, RN-12 | CU-03 | `BillingService.addService`, `BillingService.generateInvoice`, `BillingService.registerPayment`, `Invoice`, `Payment` | `additional_services`, `invoices`, `payments`, `ck_invoices_total`, `trg_invoices_active_stay` y demás triggers | Estadías → Servicio, Emitir factura, Registrar pago; Facturación |

## 3. Reglas de negocio

| Regla | Descripción | Java | Base de datos |
| :--- | :--- | :--- | :--- |
| RN-01 | Número de habitación único | `RoomService.register` | `uq_rooms_number` |
| RN-02 | No eliminar habitación ocupada o con reservas futuras | `RoomService.delete` | FK `RESTRICT` |
| RN-03 | Documento de huésped único | `GuestService.register` | `uq_guests_document` |
| RN-04 | No eliminar huésped con hospedaje activo, reservas vigentes o facturas sin pagar | `GuestService.delete` | Consulta de referencia al final del script |
| RN-05 | Sin cruce de fechas; salida exclusiva | `Reservation.overlaps`, `ReservationService.create` | `ck_reservations_dates`, `ix_reservations_overlap`, `trg_reservations_no_overlap_*` |
| RN-06 | Cancelar libera las fechas | `Reservation.cancel` + `ReservationStatus.blocksRoom` | `status = CANCELLED` |
| RN-07 | Disponibilidad excluye cruces y mantenimiento | `ReservationService.getAvailableRooms` | Consulta de referencia |
| RN-08 | Check-in: reserva pendiente, dentro de su periodo, habitación disponible → Ocupada | `Reservation.checkIn` | — |
| RN-09 | Check-out exige la cuenta saldada | `ReservationService.checkOut` | `payments`, `trg_payments_full_amount`, `trg_payments_no_update/delete`, `trg_reservations_no_overlap_update` (exige pago al completar) |
| RN-10 | Después del check-out, habitación en Mantenimiento/Limpieza | `Reservation.checkOut` | `rooms.status` |
| RN-11 | Total = noches × tarifa + cargo extra Suite (fijados en el check-in) + servicios | `Reservation.checkIn`, `Invoice`, `Room.calculatePrice` | `reservations.night_rate` / `extra_service_fee` (API), `ck_reservations_price`, `ck_invoices_total`, `trg_invoices_active_stay` |
| RN-12 | Factura inmutable y única por estadía | `Invoice` (campos `final`), `BillingService.generateInvoice`, `BillingService.addService` | `uq_invoices_reservation`, `trg_invoices_no_update/delete`, `trg_services_not_invoiced`, `trg_services_no_update/delete` |
| RN-13 | No reservar en el pasado, a más de 2 años, por más de 365 noches ni en mantenimiento | `ReservationService.create`, `Room.isBookable` | — |
| RN-14 | Cambio de tipo solo sin reservas pendientes o activas | `RoomService.changeType` | — |
| RN-15 | `OCCUPIED` solo por check-in / check-out | `RoomService.changeStatus` | — |

## 4. Requisitos no funcionales

| RNF | Cómo se cumple |
| :--- | :--- |
| RNF01 Mantenibilidad (POO/SOLID) | `System_hotel` solo lee y muestra; las reglas viven en los servicios `RoomService`, `GuestService`, `ReservationService` y `BillingService` (uno por área, alta cohesión) y en las entidades; `HotelStore` solo guarda y busca datos y `Hotel` solo conecta las piezas. Interfaces `IRoom` / `IGuest` (inversión de dependencias), `RoomFactory` (abierto/cerrado), subclases de `Room` (sustitución de Liskov). |
| RNF02 Identificadores en inglés | Todas las clases, métodos y atributos (RS-03). |
| RNF03 Menús numerados con "Volver" y confirmación | `System_hotel` (submenús con `0. Volver`), `ConsoleUtils.confirm`. |
| RNF04 Validación sin cierres abruptos | Validación en constructores y setters; `IllegalArgumentException`, `BusinessRuleException` (con código de regla) y `EntityNotFoundException` capturadas por el menú. Restricciones `CHECK`/`UNIQUE`/FK en la BD. |
| RNF05 Rendimiento | Búsquedas O(n) sobre listas en memoria; índices únicos y compuesto en la BD. |
| RNF06 Java 17 | `pom.xml`: `maven.compiler.release = 17`; solo librerías del JDK. |
| RNF07 Formatos | `ConsoleUtils.readDate` / `formatDate` (dd/mm/aaaa), `readMoney` / `formatCop` (COP), `BigDecimal`. |

## 5. Prototipo (Fase 5): propuestas y diferencias

Detalle en el Anexo E del SRS. Las rutas son relativas a `Fase5_Mockups/`. Nada de esta tabla está en la consola, la API, el UML ni la base de datos.

| Propuesta | Afecta a | Implementación | Verificación |
| :--- | :--- | :--- | :--- |
| PP-01 Capacidad del hotel | RF-01 | `js/domain/admin.js`, `js/config/config.js` | `tests/rules.test.js`, `tests/browser-flows.js` |
| PP-02 Numeración y herencia del tipo | RF-01, RF-02, RN-01 | `js/domain/rooms.js` | `tests/rules.test.js`, `tests/browser-flows.js` |
| PP-03 Reservas | RF-09, RF-10 | `js/domain/reservations.js` | `tests/rules.test.js`, `tests/browser-flows.js` |
| PP-04 Cuenta de la estadía | RF-13, RN-09, RN-10, RN-11 | `js/domain/folio.js`, `js/domain/stays.js` | `tests/rules.test.js` |
| PP-05 Facturación y pagos | RF-14, RN-12 | `js/domain/billing.js`, `js/domain/stays.js` | `tests/rules.test.js`, `tests/browser-flows.js` |
| PP-06 Indicadores de dinero | — | `js/domain/billing.js`, `js/domain/reports.js` | `tests/rules.test.js`, `tests/browser-flows.js` |
| PP-07 Roles | Riesgo R-02 | `js/config/permissions.js`; en la API, `security/SecurityConfig` | `tests/rules.test.js`, `tests/browser-flows.js`, `tests/server.test.js`, `SecurityTests` |
| PP-08 Auditoría | Riesgo R-03 | `js/domain/core.js`, `js/domain/admin.js` | `tests/rules.test.js` |
| PP-09 Interfaz, temas y versión móvil | RNF03 | `css/`, `js/ui/` (móvil en `js/ui/mobile/`) | `tests/contrast.js`, `tests/browser.js`, `tests/mobile.js` |

## 6. Pendientes conocidos

1. Conectar la consola a la base de datos (riesgo R-01 del SRS; la API ya persiste en MySQL).
2. Completar el control de acceso (riesgo R-02): la API ya autentica y aplica roles; faltan las reglas del prototipo en el servidor y la consola.
3. Registro de auditoría en la API y la base de datos (riesgo R-03).
4. Decidir qué propuestas del Anexo E se aprueban; las aprobadas exigen actualizar RF, RN, CA, UML, base de datos y código.
