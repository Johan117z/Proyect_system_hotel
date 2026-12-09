package com.mateojohan.sistemahotel.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.mateojohan.sistemahotel.exceptions.BusinessRuleException;

/**
 * Dos check-out simultáneos de la misma reserva no pueden pasar ambos: el check-out debe esperar a que
 * termine la transacción que tiene la fila bloqueada y solo entonces leer su estado.
 * Usa una reserva temporal pendiente, sin factura ni pago (esos no se pueden borrar), y la elimina al final.
 */
@SpringBootTest
class CheckOutConcurrencyTests {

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

    @Test
    void checkOutWaitsForTheTransactionThatHoldsTheReservation() {
        CompletableFuture<?> checkOut = new TransactionTemplate(transactionManager).execute(status -> {
            jdbc.queryForList("SELECT id FROM reservations WHERE reservation_code = ? FOR UPDATE", CODE);
            CompletableFuture<?> other = CompletableFuture.supplyAsync(() -> reservationService.checkOut(CODE));
            assertThatThrownBy(() -> other.get(2, TimeUnit.SECONDS)).isInstanceOf(TimeoutException.class);
            return other;
        });

        // Liberada la fila, el check-out continúa y aplica su regla: la reserva sigue pendiente
        assertThatThrownBy(() -> checkOut.get(10, TimeUnit.SECONDS)).hasCauseInstanceOf(BusinessRuleException.class);
        assertThat(jdbc.queryForObject("SELECT status FROM reservations WHERE reservation_code = ?", String.class, CODE))
                .isEqualTo("PENDING");
    }
}
