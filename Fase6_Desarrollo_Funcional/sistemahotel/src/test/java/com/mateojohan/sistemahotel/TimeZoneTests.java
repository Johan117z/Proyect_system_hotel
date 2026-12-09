package com.mateojohan.sistemahotel;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.ZoneId;

import org.junit.jupiter.api.Test;

/** La fecha de "hoy" es la de Colombia, sin importar la zona del servidor. No necesita MySQL. */
class TimeZoneTests {

    @Test
    void theApplicationWorksInColombianTime() {
        new SistemahotelApplication();

        assertThat(ZoneId.systemDefault()).isEqualTo(ZoneId.of("America/Bogota"));
    }
}
