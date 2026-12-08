-- =====================================================================
-- system_hotel_db  v2.1  (MySQL 8.0.16+ por las restricciones CHECK)
-- Alineado con: HU-01..HU-14 (Fase 1), SRS v2.0 (RF-01..RF-14, RN-01..RN-15),
-- diagrama de clases y código Java (Fase 6).
-- =====================================================================
-- El archivo es UTF-8: sin esto, al cargarlo desde Docker las tildes quedan mal guardadas
SET NAMES utf8mb4;

DROP DATABASE IF EXISTS system_hotel_db;
CREATE DATABASE system_hotel_db CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE system_hotel_db;

-- 1. Huéspedes (HU-05..HU-08) -> clase Guest / Person
CREATE TABLE guests (
    id         SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    document   VARCHAR(10) NOT NULL,                       -- cédula colombiana: 6 a 10 dígitos
    full_name  VARCHAR(60) NOT NULL,
    email      VARCHAR(80) NOT NULL,
    phone      CHAR(10)    NOT NULL,                       -- celular colombiano: 10 dígitos
    is_active  BOOLEAN     NOT NULL DEFAULT TRUE,          -- HU-07: baja lógica, conserva el historial
    created_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_guests_document UNIQUE (document),
    CONSTRAINT ck_guests_document CHECK (document REGEXP '^[0-9]{6,10}$'),
    CONSTRAINT ck_guests_phone    CHECK (phone REGEXP '^[0-9]{10}$'),
    CONSTRAINT ck_guests_email    CHECK (email LIKE '%_@_%._%')
);

-- 2. Habitaciones (HU-01..HU-04) -> IRoom / Room / SingleRoom / DoubleRoom / SuiteRoom
--    Herencia mapeada como tabla única (single table): `type` es el discriminador.
CREATE TABLE rooms (
    id                SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    room_number       SMALLINT UNSIGNED NOT NULL,
    type              ENUM('SINGLE', 'DOUBLE', 'SUITE') NOT NULL,
    capacity          TINYINT UNSIGNED NOT NULL,
    price_per_night   DECIMAL(10, 2) NOT NULL,
    extra_service_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00, -- solo SUITE (SuiteRoom.extraServiceFee)
    -- MAINTENANCE = "Mantenimiento/Limpieza": estado de la habitación después del check-out (RN-10)
    status            ENUM('AVAILABLE', 'OCCUPIED', 'MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE',
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,        -- HU-03: baja lógica, conserva el historial
    CONSTRAINT uq_rooms_number      UNIQUE (room_number),
    CONSTRAINT ck_rooms_number      CHECK (room_number > 0),
    CONSTRAINT ck_rooms_capacity    CHECK (capacity > 0),
    CONSTRAINT ck_rooms_price       CHECK (price_per_night > 0),
    CONSTRAINT ck_rooms_extra_fee   CHECK (extra_service_fee >= 0),
    CONSTRAINT ck_rooms_fee_suite   CHECK (type = 'SUITE' OR extra_service_fee = 0)
);

-- 3. Reservas (HU-09..HU-13) -> clase Reservation, enum ReservationStatus
CREATE TABLE reservations (
    id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reservation_code VARCHAR(15) NOT NULL,                  -- RES-AAAA-NNN
    guest_id         SMALLINT UNSIGNED NOT NULL,
    room_id          SMALLINT UNSIGNED NOT NULL,
    check_in_date    DATE NOT NULL,
    check_out_date   DATE NOT NULL,
    status           ENUM('PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    night_rate        DECIMAL(10, 2) NULL,                  -- RN-11: tarifa fijada en el check-in
    extra_service_fee DECIMAL(10, 2) NULL,                  -- RN-11: cargo de la suite fijado en el check-in
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_reservations_code UNIQUE (reservation_code),
    CONSTRAINT ck_reservations_code CHECK (reservation_code REGEXP '^RES-[0-9]{4}-[0-9]{3,}$'),
    CONSTRAINT ck_reservations_dates CHECK (check_out_date > check_in_date),
    -- RN-11: toda estadía iniciada (ACTIVE o COMPLETED) tiene su precio fijado
    CONSTRAINT ck_reservations_price CHECK ((night_rate IS NULL) = (extra_service_fee IS NULL)
                                            AND (status IN ('PENDING', 'CANCELLED') OR night_rate IS NOT NULL)),
    CONSTRAINT fk_reservations_guest FOREIGN KEY (guest_id) REFERENCES guests (id) ON DELETE RESTRICT,
    CONSTRAINT fk_reservations_room  FOREIGN KEY (room_id)  REFERENCES rooms (id)  ON DELETE RESTRICT,
    -- Acelera la consulta de cruce de fechas de RN-05 / RN-07
    INDEX ix_reservations_overlap (room_id, status, check_in_date, check_out_date)
);

-- 3b. Consecutivo del código RES-AAAA-NNN.
--     La API lo lee con SELECT ... FOR UPDATE al crear una reserva: el bloqueo de esta fila hace que
--     dos reservas simultáneas no reciban el mismo código y que el control de cruce (RN-05) no se salte.
CREATE TABLE code_sequences (
    name       VARCHAR(30) PRIMARY KEY,
    next_value INT UNSIGNED NOT NULL,
    CONSTRAINT ck_code_sequences_value CHECK (next_value > 0)
);

-- 4. Servicios adicionales consumidos durante la estadía (HU-14) -> clase AdditionalService
CREATE TABLE additional_services (
    id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reservation_id INT UNSIGNED NOT NULL,
    description    VARCHAR(80) NOT NULL,
    amount         DECIMAL(10, 2) NOT NULL,
    registered_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_services_amount CHECK (amount > 0),
    CONSTRAINT fk_services_reservation FOREIGN KEY (reservation_id) REFERENCES reservations (id) ON DELETE RESTRICT
);

-- 5. Facturas (HU-14, RN-11, RN-12) -> clase Invoice
--    Se emite durante la estadía (reserva ACTIVE), antes del check-out.
--    Copia tarifa y cargos al emitirse: un cambio posterior de precio no altera la factura.
CREATE TABLE invoices (
    id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reservation_id      INT UNSIGNED NOT NULL,
    stay_days           SMALLINT UNSIGNED NOT NULL,
    night_rate          DECIMAL(10, 2) NOT NULL,
    extra_service_fee   DECIMAL(10, 2) NOT NULL DEFAULT 0.00,  -- cargo de la suite
    additional_services DECIMAL(10, 2) NOT NULL DEFAULT 0.00,  -- suma de additional_services de la reserva
    total_amount        DECIMAL(12, 2) NOT NULL,
    issue_date          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_invoices_reservation UNIQUE (reservation_id),   -- 1 reserva : 1 factura
    CONSTRAINT ck_invoices_values CHECK (stay_days > 0 AND night_rate > 0
                                         AND extra_service_fee >= 0 AND additional_services >= 0),
    CONSTRAINT ck_invoices_total  CHECK (total_amount =
                                         stay_days * night_rate + extra_service_fee + additional_services),
    -- RN-12: RESTRICT. Borrar una reserva no puede borrar su factura.
    CONSTRAINT fk_invoices_reservation FOREIGN KEY (reservation_id) REFERENCES reservations (id) ON DELETE RESTRICT
);

-- 6. Pagos (RN-09: el check-out exige la cuenta saldada) -> clase Payment, enum PaymentMethod
--    Tabla aparte para que la factura siga siendo inmutable (RN-12). Un pago total por factura.
CREATE TABLE payments (
    id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT UNSIGNED NOT NULL,
    amount     DECIMAL(12, 2) NOT NULL,
    method     ENUM('CASH', 'CARD', 'TRANSFER') NOT NULL,
    paid_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payments_invoice UNIQUE (invoice_id),
    CONSTRAINT ck_payments_amount  CHECK (amount > 0),
    CONSTRAINT fk_payments_invoice FOREIGN KEY (invoice_id) REFERENCES invoices (id) ON DELETE RESTRICT
);

DELIMITER $$
-- RN-12: las facturas son inmutables también a nivel de base de datos.
CREATE TRIGGER trg_invoices_no_update BEFORE UPDATE ON invoices
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-12: una factura emitida no se puede modificar.';
END$$

CREATE TRIGGER trg_invoices_no_delete BEFORE DELETE ON invoices
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-12: una factura emitida no se puede eliminar.';
END$$

-- RN-09: el pago debe saldar exactamente el total de la factura.
CREATE TRIGGER trg_payments_full_amount BEFORE INSERT ON payments
FOR EACH ROW
BEGIN
    IF NEW.amount <> (SELECT total_amount FROM invoices WHERE id = NEW.invoice_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-09: el pago debe ser igual al total de la factura.';
    END IF;
END$$

-- No se agregan servicios a una estadía que ya fue facturada (Hotel.addService).
CREATE TRIGGER trg_services_not_invoiced BEFORE INSERT ON additional_services
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM invoices WHERE reservation_id = NEW.reservation_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-12: la estadía ya fue facturada; no se agregan servicios.';
    END IF;
END$$

-- RN-05: sin cruce de fechas entre reservas pendientes o activas de una habitación (salida exclusiva).
CREATE TRIGGER trg_reservations_no_overlap_insert BEFORE INSERT ON reservations
FOR EACH ROW
BEGIN
    IF NEW.status IN ('PENDING', 'ACTIVE') AND EXISTS (
        SELECT 1 FROM reservations x
         WHERE x.room_id = NEW.room_id AND x.status IN ('PENDING', 'ACTIVE')
           AND x.check_in_date < NEW.check_out_date AND x.check_out_date > NEW.check_in_date) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-05: la habitación ya está reservada en esas fechas.';
    END IF;
END$$

CREATE TRIGGER trg_reservations_no_overlap_update BEFORE UPDATE ON reservations
FOR EACH ROW
BEGIN
    -- RN-11: el precio fijado en el check-in no cambia.
    IF OLD.night_rate IS NOT NULL
       AND NOT (NEW.night_rate <=> OLD.night_rate AND NEW.extra_service_fee <=> OLD.extra_service_fee) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-11: la tarifa fijada en el check-in no se puede cambiar.';
    END IF;
    -- RN-09: el check-out (COMPLETED) exige la factura pagada.
    IF NEW.status = 'COMPLETED' AND OLD.status <> 'COMPLETED' AND NOT EXISTS (
        SELECT 1 FROM invoices i JOIN payments p ON p.invoice_id = i.id
         WHERE i.reservation_id = OLD.id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-09: el check-out exige la factura pagada.';
    END IF;
    IF NEW.status IN ('PENDING', 'ACTIVE') AND EXISTS (
        SELECT 1 FROM reservations x
         WHERE x.room_id = NEW.room_id AND x.status IN ('PENDING', 'ACTIVE') AND x.id <> OLD.id
           AND x.check_in_date < NEW.check_out_date AND x.check_out_date > NEW.check_in_date) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-05: la habitación ya está reservada en esas fechas.';
    END IF;
END$$

-- RF-14: solo se factura una estadía en curso.
CREATE TRIGGER trg_invoices_active_stay BEFORE INSERT ON invoices
FOR EACH ROW
BEGIN
    IF NOT EXISTS (SELECT 1 FROM reservations WHERE id = NEW.reservation_id AND status = 'ACTIVE') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RF-14: solo se factura una reserva activa.';
    END IF;
    -- RN-11: las noches son las de la reserva y los servicios, la suma de los registrados.
    IF NEW.stay_days <> (SELECT DATEDIFF(check_out_date, check_in_date) FROM reservations WHERE id = NEW.reservation_id)
       OR NEW.additional_services <> (SELECT COALESCE(SUM(amount), 0) FROM additional_services
                                       WHERE reservation_id = NEW.reservation_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-11: las noches o los servicios no coinciden con la estadía.';
    END IF;
    -- RN-11: la tarifa y el cargo extra son los fijados en el check-in.
    IF NOT EXISTS (SELECT 1 FROM reservations WHERE id = NEW.reservation_id
                    AND night_rate = NEW.night_rate AND extra_service_fee = NEW.extra_service_fee) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-11: la tarifa no coincide con la fijada en el check-in.';
    END IF;
END$$

-- RN-12: los servicios de una estadía facturada tampoco se modifican ni se eliminan.
CREATE TRIGGER trg_services_no_update BEFORE UPDATE ON additional_services
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM invoices WHERE reservation_id IN (OLD.reservation_id, NEW.reservation_id)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-12: la estadía ya fue facturada; sus servicios no se pueden cambiar.';
    END IF;
END$$

CREATE TRIGGER trg_services_no_delete BEFORE DELETE ON additional_services
FOR EACH ROW
BEGIN
    IF EXISTS (SELECT 1 FROM invoices WHERE reservation_id = OLD.reservation_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-12: la estadía ya fue facturada; sus servicios no se pueden cambiar.';
    END IF;
END$$

-- RN-09: un pago registrado no se modifica ni se elimina.
CREATE TRIGGER trg_payments_no_update BEFORE UPDATE ON payments
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-09: un pago registrado no se puede modificar.';
END$$

CREATE TRIGGER trg_payments_no_delete BEFORE DELETE ON payments
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'RN-09: un pago registrado no se puede eliminar.';
END$$
DELIMITER ;

-- =====================================================================
-- Datos de prueba (mismas habitaciones y huéspedes que System_hotel.loadSeedData)
-- =====================================================================
INSERT INTO guests (document, full_name, email, phone) VALUES
('1075234567', 'Carlos Pérez',         'carlos.perez@example.com', '3101234567'),
('1075987654', 'Ana María Gómez',      'ana.gomez@example.com',    '3209876543'),
('1076543210', 'Luis Fernando Torres', 'luis.torres@example.com',  '3154567890');

INSERT INTO rooms (room_number, type, capacity, price_per_night, extra_service_fee, status) VALUES
(101, 'SINGLE', 1, 120000.00,     0.00, 'AVAILABLE'),
(102, 'DOUBLE', 2, 200000.00,     0.00, 'AVAILABLE'),
(201, 'SUITE',  4, 350000.00, 50000.00, 'AVAILABLE'),   -- ya limpiada después del check-out de RES-2026-001
(202, 'SINGLE', 1, 120000.00,     0.00, 'MAINTENANCE');

-- Historial: una estadía completa (servicio, factura, pago y check-out) y una reserva pendiente.
-- Se insertan en el orden del flujo real para que los triggers lo permitan.
-- Las fechas son relativas al día de ejecución para que los datos no venzan: la estadía terminó
-- hace 5 días y la reserva pendiente ya admite check-in hoy (igual que el prototipo).
SET @stay_in    = CURDATE() - INTERVAL 10 DAY;
SET @stay_out   = CURDATE() - INTERVAL 5 DAY;
SET @booked_in  = CURDATE();
SET @booked_out = CURDATE() + INTERVAL 3 DAY;

INSERT INTO reservations (reservation_code, guest_id, room_id, check_in_date, check_out_date, status,
                          night_rate, extra_service_fee) VALUES
(CONCAT('RES-', YEAR(@stay_in),   '-001'), 1, 3, @stay_in,   @stay_out,   'ACTIVE',  350000.00, 50000.00),
(CONCAT('RES-', YEAR(@booked_in), '-002'), 2, 1, @booked_in, @booked_out, 'PENDING', NULL,      NULL);

-- La próxima reserva creada por la API recibe el número 003
INSERT INTO code_sequences (name, next_value) VALUES ('reservation', 3);

INSERT INTO additional_services (reservation_id, description, amount) VALUES
(1, 'Lavandería', 30000.00);

-- 5 × 350.000 + 50.000 (suite) + 30.000 (servicios) = 1.830.000 COP
INSERT INTO invoices (reservation_id, stay_days, night_rate, extra_service_fee, additional_services, total_amount) VALUES
(1, 5, 350000.00, 50000.00, 30000.00, 1830000.00);

INSERT INTO payments (invoice_id, amount, method) VALUES
(1, 1830000.00, 'CARD');

UPDATE reservations SET status = 'COMPLETED' WHERE id = 1;

-- =====================================================================
-- Consultas de referencia (las usará la capa de persistencia en una fase futura)
-- =====================================================================
-- RN-05 / RN-07: hay cruce si existe una reserva PENDING/ACTIVE de la habitación con
-- check_in_date < :nueva_salida AND check_out_date > :nueva_entrada.
-- SELECT r.* FROM rooms r
--  WHERE r.is_active AND r.status <> 'MAINTENANCE'
--    AND NOT EXISTS (SELECT 1 FROM reservations x
--                     WHERE x.room_id = r.id AND x.status IN ('PENDING', 'ACTIVE')
--                       AND x.check_in_date < :checkOut AND x.check_out_date > :checkIn);
--
-- RN-04: un huésped se puede eliminar (is_active = FALSE) si esta consulta devuelve 0.
-- SELECT COUNT(*) FROM reservations x
--   LEFT JOIN invoices i ON i.reservation_id = x.id
--   LEFT JOIN payments p ON p.invoice_id = i.id
--  WHERE x.guest_id = :guestId
--    AND (x.status IN ('PENDING', 'ACTIVE') OR (i.id IS NOT NULL AND p.id IS NULL));
