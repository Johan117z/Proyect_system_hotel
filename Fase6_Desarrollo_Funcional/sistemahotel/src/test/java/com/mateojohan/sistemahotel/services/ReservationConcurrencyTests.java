package com.mateojohan.sistemahotel.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.mateojohan.sistemahotel.dto.ReservationRequestDTO;
import com.mateojohan.sistemahotel.exceptions.BusinessRuleException;
import com.mateojohan.sistemahotel.exceptions.ResourceNotFoundException;

/**
 * Operaciones simultáneas sobre una reserva, su habitación o su huésped: cada una debe esperar a que
 * termine la transacción que tiene la fila bloqueada y validar el estado que esa dejó.
 * Usa una reserva temporal sin factura ni pago (esos no se pueden borrar) y la elimina al final.
 */
@SpringBootTest
class ReservationConcurrencyTests {

    private static final String CODE = "RES-0000-999999";
    private static final String DOCUMENT = "0000000999";
    private static final int ROOM = 65001;

    @Autowired
    private ReservationService reservationService;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @BeforeEach
    void createReservation() {
        deleteReservation();
        jdbc.update("INSERT INTO guests (document, full_name, email, phone) VALUES (?, 'Prueba', 'prueba@example.com', '3000000000')",
                DOCUMENT);
        jdbc.update("INSERT INTO rooms (room_number, type, capacity, price_per_night) VALUES (?, 'SINGLE', 1, 1000)", ROOM);
        jdbc.update("""
                INSERT INTO reservations (reservation_code, guest_id, room_id, check_in_date, check_out_date)
                SELECT ?, g.id, r.id, CURDATE(), CURDATE() + INTERVAL 1 DAY
                  FROM guests g, rooms r WHERE g.document = ? AND r.room_number = ?
                """, CODE, DOCUMENT, ROOM);
    }

    @AfterEach
    void deleteReservation() {
        jdbc.update("DELETE FROM reservations WHERE reservation_code = ?", CODE);
        jdbc.update("DELETE FROM rooms WHERE room_number = ?", ROOM);
        jdbc.update("DELETE FROM guests WHERE document = ?", DOCUMENT);
    }

    @ParameterizedTest
    @ValueSource(strings = { "cancel", "check-in", "check-out" })
    void stateChangesWaitForTheTransactionThatHoldsTheReservation(String operation) {
        CompletableFuture<?> waiting = new TransactionTemplate(transactionManager).execute(status -> {
            jdbc.queryForList("SELECT id FROM reservations WHERE reservation_code = ? FOR UPDATE", CODE);
            CompletableFuture<?> other = CompletableFuture.supplyAsync(() -> run(operation));
            assertThatThrownBy(() -> other.get(2, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
            // Quien tiene el bloqueo cancela la reserva antes de soltarla
            jdbc.update("UPDATE reservations SET status = 'CANCELLED' WHERE reservation_code = ?", CODE);
            return other;
        });

        // La operación que esperaba ve la reserva ya cancelada y la rechaza, sin sobrescribirla
        assertThatThrownBy(() -> waiting.get(10, TimeUnit.SECONDS)).hasCauseInstanceOf(BusinessRuleException.class);
        assertThat(jdbc.queryForObject("SELECT status FROM reservations WHERE reservation_code = ?", String.class, CODE))
                .isEqualTo("CANCELLED");
    }

    @ParameterizedTest
    @ValueSource(strings = { "rooms", "guests" })
    void creatingAReservationWaitsForARoomOrGuestBeingDeactivated(String table) {
        // La reserva temporal estorbaría con el cruce de fechas: aquí solo hacen falta la habitación y el huésped
        jdbc.update("DELETE FROM reservations WHERE reservation_code = ?", CODE);
        String where = table.equals("rooms") ? "room_number = " + ROOM : "document = '" + DOCUMENT + "'";
        ReservationRequestDTO request = new ReservationRequestDTO(DOCUMENT, ROOM, LocalDate.now(), LocalDate.now().plusDays(1));

        CompletableFuture<?> waiting = new TransactionTemplate(transactionManager).execute(status -> {
            jdbc.update("UPDATE " + table + " SET is_active = 0 WHERE " + where);
            CompletableFuture<?> other = CompletableFuture.supplyAsync(() -> reservationService.create(request));
            assertThatThrownBy(() -> other.get(2, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
            return other;
        });

        // Al soltarse la fila, la reserva ve la baja y no se crea
        assertThatThrownBy(() -> waiting.get(10, TimeUnit.SECONDS)).hasCauseInstanceOf(ResourceNotFoundException.class);
    }

    private Object run(String operation) {
        return switch (operation) {
            case "cancel" -> reservationService.cancel(CODE);
            case "check-in" -> reservationService.checkIn(CODE);
            default -> reservationService.checkOut(CODE);
        };
    }
}
