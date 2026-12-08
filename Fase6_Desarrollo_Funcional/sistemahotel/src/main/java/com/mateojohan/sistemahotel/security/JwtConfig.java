package com.mateojohan.sistemahotel.security;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

/**
 * Firma y validación de los JWT (HS256). JWT_SECRET y JWT_EXPIRATION_MINUTES no tienen valores por
 * defecto: si faltan o no sirven, la aplicación no arranca.
 */
@Configuration
public class JwtConfig {

    /** HS256 exige una clave de al menos 256 bits. */
    private static final int MIN_SECRET_BYTES = 32;

    /** Clave de firma y duración de la sesión. */
    public record JwtSettings(SecretKey key, Duration expiration) {
    }

    @Bean
    JwtSettings jwtSettings(Environment environment) {
        String secret = environment.getProperty("JWT_SECRET");
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES
                || secret.startsWith("CAMBIAR")) {
            throw new IllegalStateException("JWT_SECRET falta, tiene menos de " + MIN_SECRET_BYTES
                    + " caracteres o es el texto de ejemplo. Genere uno con: openssl rand -base64 48");
        }
        long minutes;
        try {
            minutes = Long.parseLong(environment.getProperty("JWT_EXPIRATION_MINUTES", "").trim());
        } catch (NumberFormatException e) {
            minutes = 0;
        }
        if (minutes <= 0) {
            throw new IllegalStateException("JWT_EXPIRATION_MINUTES falta o no es un número de minutos mayor que cero.");
        }
        return new JwtSettings(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"),
                Duration.ofMinutes(minutes));
    }

    @Bean
    JwtEncoder jwtEncoder(JwtSettings settings) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(settings.key()));
    }

    @Bean
    JwtDecoder jwtDecoder(JwtSettings settings) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(settings.key())
                .macAlgorithm(MacAlgorithm.HS256).build();
        // Sin margen: un token vencido deja de servir en el momento en que vence
        decoder.setJwtValidator(new JwtTimestampValidator(Duration.ZERO));
        return decoder;
    }
}
