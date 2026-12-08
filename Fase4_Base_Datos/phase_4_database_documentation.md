# Phase 4: Relational Database Module (`system_hotel_db`) — v2.1

## 📌 Overview

This module contains the schema creation script and seed data for the **System Hotel** relational database. The structure follows Third Normal Form (3NF) and enforces referential integrity with primary keys, foreign keys, `CHECK` constraints and triggers.

Version 2.1 covers the 14 user stories of Phase 1 and the SRS v2.0 (RF-01 to RF-14, RN-01 to RN-15). It adds additional services consumed during the stay, payments (so check-out can require a settled account) and logical deletion of guests. See `docs/MATRIZ_TRAZABILIDAD.md` for the full requirement → class → table mapping.

## 🛠️ Execution Environment

- **Database Engine:** MySQL 8.0.16+ (required for `CHECK` constraints)
- **Container Environment:** Docker Desktop, `docker/docker-compose.yml` (container `hotel-mysql`)
- **Port Mapping:** `3309:3306`, bound to `127.0.0.1` (name and host port come from `MYSQL_CONTAINER_NAME` and `MYSQL_HOST_PORT` in the root `.env`)
- **Database Client Tool:** MySQL Workbench

## 📐 Relational Schema & Data Dictionary

```mermaid
erDiagram
    guests ||--o{ reservations : "makes"
    rooms ||--o{ reservations : "is booked in"
    reservations ||--o{ additional_services : "consumes"
    reservations ||--o| invoices : "is billed by"
    invoices ||--o| payments : "is settled by"
```

### 1. `guests` — class `Guest` (extends `Person`)

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | SMALLINT UNSIGNED | PK, AUTO_INCREMENT | Internal identifier |
| `document` | VARCHAR(10) | UNIQUE, NOT NULL, CHECK 6–10 digits | Colombian ID number (RN-03) |
| `full_name` | VARCHAR(60) | NOT NULL | Guest full name |
| `email` | VARCHAR(80) | NOT NULL, CHECK format | Contact email |
| `phone` | CHAR(10) | NOT NULL, CHECK 10 digits | Mobile phone, without `+57` |
| `is_active` | BOOLEAN | DEFAULT TRUE | HU-07 logical delete (RN-04) |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Registration date |

### 2. `rooms` — interface `IRoom`, classes `SingleRoom` / `DoubleRoom` / `SuiteRoom`

Inheritance is mapped as a **single table**: `type` acts as the discriminator column.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | SMALLINT UNSIGNED | PK, AUTO_INCREMENT | Internal identifier |
| `room_number` | SMALLINT UNSIGNED | UNIQUE, NOT NULL, > 0 | Room number (RN-01) |
| `type` | ENUM('SINGLE','DOUBLE','SUITE') | NOT NULL | Enum `RoomType` |
| `capacity` | TINYINT UNSIGNED | NOT NULL, > 0 | Maximum occupancy |
| `price_per_night` | DECIMAL(10,2) | NOT NULL, > 0 | Nightly rate (COP) |
| `extra_service_fee` | DECIMAL(10,2) | DEFAULT 0, ≥ 0, only SUITE | Fixed fee per stay |
| `status` | ENUM('AVAILABLE','OCCUPIED','MAINTENANCE') | DEFAULT 'AVAILABLE' | Enum `RoomStatus`. `MAINTENANCE` = "Mantenimiento/Limpieza", set after check-out (RN-10) |
| `is_active` | BOOLEAN | DEFAULT TRUE | HU-03 logical delete (RN-02) |

### 3. `reservations` — class `Reservation`, enum `ReservationStatus`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | INT UNSIGNED | PK, AUTO_INCREMENT | Internal identifier |
| `reservation_code` | VARCHAR(15) | UNIQUE, NOT NULL, CHECK `RES-YYYY-NNN` | Public code |
| `guest_id` | SMALLINT UNSIGNED | FK → `guests.id`, RESTRICT | Guest |
| `room_id` | SMALLINT UNSIGNED | FK → `rooms.id`, RESTRICT | Room |
| `check_in_date` | DATE | NOT NULL | Arrival date |
| `check_out_date` | DATE | NOT NULL, > `check_in_date` | Departure date (exclusive) |
| `status` | ENUM('PENDING','ACTIVE','COMPLETED','CANCELLED') | DEFAULT 'PENDING' | Lifecycle state |
| `night_rate` | DECIMAL(10,2) | NULL until check-in; required for `ACTIVE` / `COMPLETED` | Nightly rate fixed at check-in (RN-11) |
| `extra_service_fee` | DECIMAL(10,2) | NULL together with `night_rate` | Suite fee fixed at check-in (RN-11) |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Creation date |

Index `ix_reservations_overlap (room_id, status, check_in_date, check_out_date)` supports the RN-05 / RN-07 overlap query.

Triggers `trg_reservations_no_overlap_insert` and `trg_reservations_no_overlap_update` reject overlapping `PENDING` / `ACTIVE` reservations of the same room (RN-05); the update trigger also rejects `COMPLETED` without a paid invoice (RN-09) and any change to the price fixed at check-in (RN-11). The triggers do not lock rows; the REST API covers concurrent reservations with the `code_sequences` lock (below).

#### `code_sequences` — counter for the reservation code

| Column | Type | Constraints | Description |
|---|---|---|---|
| `name` | VARCHAR(30) | PK | Counter name (`reservation`) |
| `next_value` | INT UNSIGNED | NOT NULL, > 0 | Next `NNN` for `RES-YYYY-NNN` |

The REST API reads this row with `SELECT ... FOR UPDATE` as the first statement when it creates a reservation. The row lock makes concurrent reservations wait for each other, so two requests never get the same code and cannot both pass the RN-05 overlap check. If the reservation is rejected, the transaction rolls back and the number is not lost.

### 4. `additional_services` — class `AdditionalService`

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | INT UNSIGNED | PK, AUTO_INCREMENT | Internal identifier |
| `reservation_id` | INT UNSIGNED | FK → `reservations.id`, RESTRICT | Stay that consumed the service |
| `description` | VARCHAR(80) | NOT NULL | e.g. Minibar, Lavandería |
| `amount` | DECIMAL(10,2) | NOT NULL, > 0 | Value (COP) |
| `registered_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Registration date |

Triggers `trg_services_not_invoiced`, `trg_services_no_update` and `trg_services_no_delete` reject adding, changing or removing services of a stay that already has an invoice (RN-12).

### 5. `invoices` — class `Invoice`

Issued while the reservation is `ACTIVE`, before check-out.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | INT UNSIGNED | PK, AUTO_INCREMENT | Invoice number |
| `reservation_id` | INT UNSIGNED | UNIQUE, FK → `reservations.id`, RESTRICT | 1 stay : 1 invoice |
| `stay_days` | SMALLINT UNSIGNED | NOT NULL, > 0 | Nights billed (reservation nights) |
| `night_rate` | DECIMAL(10,2) | NOT NULL, > 0 | Rate copied at issue time |
| `extra_service_fee` | DECIMAL(10,2) | DEFAULT 0 | Suite fee copied at issue time |
| `additional_services` | DECIMAL(10,2) | DEFAULT 0 | Sum of the stay's `additional_services` |
| `total_amount` | DECIMAL(12,2) | CHECK = days × rate + fee + services | Total (COP), RN-11 |
| `issue_date` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Issue timestamp |

Triggers `trg_invoices_no_update` and `trg_invoices_no_delete` enforce **RN-12 (invoice immutability)**. `trg_invoices_active_stay` only allows invoicing an `ACTIVE` reservation (RF-14), with the nights and the price fixed at check-in of the reservation and the sum of its registered services (RN-11).

### 6. `payments` — class `Payment`, enum `PaymentMethod`

Kept apart from `invoices` so invoices stay immutable. A paid invoice means the account is settled and check-out is allowed (RN-09).

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | INT UNSIGNED | PK, AUTO_INCREMENT | Internal identifier |
| `invoice_id` | INT UNSIGNED | UNIQUE, FK → `invoices.id`, RESTRICT | 1 invoice : 1 full payment |
| `amount` | DECIMAL(12,2) | NOT NULL, > 0 | Must equal the invoice total |
| `method` | ENUM('CASH','CARD','TRANSFER') | NOT NULL | Payment method |
| `paid_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Payment date |

Trigger `trg_payments_full_amount` rejects a payment that does not match the invoice total; `trg_payments_no_update` and `trg_payments_no_delete` keep registered payments unchanged (RN-09).

## 🧪 Seed Data

Same rooms and guests as `System_hotel.loadSeedData` (Java) and the Phase 5 prototype:

- **Rooms:** 101 SINGLE $120.000 · 102 DOUBLE $200.000 · 201 SUITE $350.000 + $50.000 fee · 202 SINGLE $120.000 in `MAINTENANCE`.
- **Guests:** Carlos Pérez, Ana María Gómez, Luis Fernando Torres.
- **History:** reservation `001` (Suite 201, 5 nights, ended 5 days before the script is run) with a Lavandería service of $30.000, invoice of **$1.830.000** (5 × 350.000 + 50.000 + 30.000) paid by card, and `COMPLETED`. Reservation `002` (room 101, 3 nights from the day the script is run) is `PENDING`. Dates are relative to `CURDATE()` and the year in each `RES-YYYY-NNN` code follows its check-in date.

The history rows are inserted in the real order of the flow (stay `ACTIVE` → service → invoice → payment → `COMPLETED`) so the triggers accept them.

## 🔄 Changes

| Version | Change | Reason |
|---|---|---|
| 2.0 | `reservations.reservation_id` → `reservation_code` | Avoid confusion with FK `invoices.reservation_id` |
| 2.0 | `invoices` FK `ON DELETE CASCADE` → `RESTRICT` + triggers | Invoices are immutable (RN-12) |
| 2.0 | Added `invoices.extra_service_fee` and `rooms.is_active` | Separate suite fee; HU-03 delete without losing history |
| 2.0 | `CHECK` constraints for dates and formats | Data integrity (RNF04) |
| 2.1 | Added `additional_services` | HU-14: services registered during the stay |
| 2.1 | Added `payments` + `trg_payments_full_amount` | HU-13 / RN-09: check-out requires a settled account |
| 2.1 | Added `guests.is_active` | HU-07 logical delete (RN-04) |
| 2.1 | `trg_services_not_invoiced` | No services after the invoice is issued (RN-12) |
| 2.1 | Triggers for date overlap, invoicing only active stays, and unchangeable services and payments | RN-05, RF-14, RN-12 and RN-09 enforced in the database |
| 2.1 | Seed dates relative to `CURDATE()` | The pending reservation no longer expires |
| 2.1 | Rule codes renamed (`BR-xx` → `RN-xx`) | One rule list, as in the SRS v2.0 |
| 2.2 | Added `code_sequences` | Concurrent reservations got duplicate codes (`count() + 1`) and could skip the overlap check |
| 2.3 | Added `reservations.night_rate` and `reservations.extra_service_fee` with their CHECK and trigger rules | RN-11: the invoice charges the price agreed at check-in |

## 🚀 Deployment & Execution Instructions

### 1. Launch Container

From the project root, after copying `.env.example` to `.env` and setting its values:

```bash
docker compose --env-file .env -f docker/docker-compose.yml up -d
```

### 2. Run the script

The script runs on its own the first time the container is created. To load it again (**this drops `system_hotel_db` and all its data**), then restart the backend:

```bash
docker exec hotel-mysql sh -c 'MYSQL_PWD=$MYSQL_ROOT_PASSWORD mysql -uroot < /docker-entrypoint-initdb.d/01_script_hotel_db.sql'
```
