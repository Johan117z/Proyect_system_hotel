package com.mateojohan.sistemahotel.models;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.hibernate.proxy.HibernateProxy;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hibernate debe poder crear el proxy de Guest; si no, ignora FetchType.LAZY en Reservation.guest
 * y carga el huésped en cada consulta (aviso HHH000305 por setters final en Person).
 */
@SpringBootTest
@Transactional
class GuestLazyLoadingTests {

    @PersistenceContext
    private EntityManager entityManager;

    @Test
    void aGuestCanBeLoadedLazily() {
        // getReference no consulta la base: devuelve el proxy que Hibernate usa para la carga diferida
        Guest reference = entityManager.getReference(Guest.class, Integer.MAX_VALUE);

        assertThat(reference).isInstanceOf(HibernateProxy.class);
    }
}
