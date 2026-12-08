package com.mateojohan.sistemahotel.security;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

/** El arranque falla con un secreto o una duración inservibles (no necesita base de datos). */
class SecuritySettingsTests {

    private static final String SECRET = "un-secreto-de-prueba-de-32-bytes-o-mas";

    @Test
    void refusesAMissingShortOrExampleSecret() {
        for (String secret : new String[] { null, "", "corto", "CAMBIAR_POR_SECRETO_DE_32_CARACTERES_MIN" }) {
            assertThatThrownBy(() -> settings(secret, "60")).hasMessageContaining("JWT_SECRET");
        }
    }

    @Test
    void refusesAMissingOrInvalidExpiration() {
        for (String minutes : new String[] { null, "", "0", "-5", "una hora" }) {
            assertThatThrownBy(() -> settings(SECRET, minutes)).hasMessageContaining("JWT_EXPIRATION_MINUTES");
        }
        assertThatCode(() -> settings(SECRET, "60")).doesNotThrowAnyException();
    }

    private static void settings(String secret, String minutes) {
        MockEnvironment environment = new MockEnvironment();
        if (secret != null) {
            environment.setProperty("JWT_SECRET", secret);
        }
        if (minutes != null) {
            environment.setProperty("JWT_EXPIRATION_MINUTES", minutes);
        }
        new JwtConfig().jwtSettings(environment);
    }
}
