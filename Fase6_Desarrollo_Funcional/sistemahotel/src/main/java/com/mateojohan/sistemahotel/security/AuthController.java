package com.mateojohan.sistemahotel.security;

import java.time.Instant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.mateojohan.sistemahotel.dto.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Inicio de sesión: único punto de la API que no exige token. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    /** Mismo mensaje para usuario inexistente, clave errada y usuario desactivado. */
    private static final String INVALID = "Usuario o clave incorrectos";

    public record LoginRequest(
            @NotBlank(message = "Escriba su usuario") @Size(max = 20) String username,
            @NotBlank(message = "Escriba su clave") @Size(max = 200) String password) {

        @Override
        public String toString() {
            return "LoginRequest[" + username + "]";
        }
    }

    public record LoginResponse(String token, String tokenType, long expiresInSeconds, UserView user) {
    }

    private final UserAccounts accounts;
    private final JwtEncoder encoder;
    private final JwtConfig.JwtSettings settings;
    private final LoginRateLimiter limiter;

    public AuthController(UserAccounts accounts, JwtEncoder encoder, JwtConfig.JwtSettings settings,
                          LoginRateLimiter limiter) {
        this.limiter = limiter;
        this.accounts = accounts;
        this.encoder = encoder;
        this.settings = settings;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(@Valid @RequestBody LoginRequest request,
                                                            HttpServletRequest http) {
        // La IP de la conexión: la cabecera X-Forwarded-For la puede inventar quien llama
        String ip = http.getRemoteAddr();
        String username = UserAccounts.normalize(request.username());
        long wait = limiter.tryAcquire(ip, username);
        if (wait > 0) {
            log.warn("Inicio de sesión frenado por demasiados intentos");
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .header(HttpHeaders.RETRY_AFTER, String.valueOf(wait))
                    .body(ApiResponse.error("TOO_MANY_REQUESTS",
                            "Demasiados intentos. Espere " + wait + " segundos y vuelva a intentarlo.", null));
        }
        var account = accounts.authenticate(request.username(), request.password());
        if (account.isEmpty()) {
            log.warn("Inicio de sesión fallido");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(ApiResponse.error("INVALID_CREDENTIALS", INVALID, null));
        }
        limiter.succeeded(ip, username);
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(account.get().username())
                .claim("role", account.get().role())
                .issuedAt(now)
                .expiresAt(now.plus(settings.expiration()))
                .build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(new LoginResponse(
                token, "Bearer", settings.expiration().toSeconds(), UserView.of(account.get()))));
    }
}
