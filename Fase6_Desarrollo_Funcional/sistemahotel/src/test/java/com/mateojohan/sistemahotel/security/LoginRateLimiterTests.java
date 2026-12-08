package com.mateojohan.sistemahotel.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

/** El límite de intentos con un reloj controlado (no necesita base de datos). */
class LoginRateLimiterTests {

    private Instant now = Instant.parse("2026-01-01T00:00:00Z");
    private final LoginRateLimiter limiter = new LoginRateLimiter(new Clock() {
        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    });

    @Test
    void allowsFiveFailuresPerMinuteAndThenAsksToWait() {
        fail5("1.1.1.1", "admin");
        assertThat(limiter.tryAcquire("1.1.1.1", "admin")).isEqualTo(60);

        now = now.plusSeconds(45);
        assertThat(limiter.tryAcquire("1.1.1.1", "admin")).isEqualTo(15);

        now = now.plusSeconds(15);
        assertThat(limiter.tryAcquire("1.1.1.1", "admin")).isZero();
    }

    @Test
    void countsByAddressAndByUserSeparately() {
        fail5("1.1.1.1", "admin");

        assertThat(limiter.tryAcquire("1.1.1.1", "otro")).as("misma IP, otro usuario").isPositive();
        assertThat(limiter.tryAcquire("2.2.2.2", "admin")).as("otra IP, mismo usuario").isPositive();
        assertThat(limiter.tryAcquire("2.2.2.2", "otro")).as("otra IP y otro usuario").isZero();
    }

    private void fail5(String ip, String user) {
        for (int i = 0; i < LoginRateLimiter.MAX_FAILURES; i++) {
            assertThat(limiter.tryAcquire(ip, user)).isZero();
        }
    }
}
