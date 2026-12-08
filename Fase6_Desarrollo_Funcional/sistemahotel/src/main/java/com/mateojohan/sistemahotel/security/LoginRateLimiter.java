package com.mateojohan.sistemahotel.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Freno a la adivinación de claves: como máximo 5 inicios de sesión fallidos por minuto, contados por
 * separado para cada dirección IP y para cada usuario (exista o no, para no revelar cuáles existen).
 * Es un freno temporal y no un bloqueo de la cuenta: pasado el minuto se puede volver a intentar.
 * Los contadores viven en memoria, así que se reinician con la aplicación.
 */
@Component
public class LoginRateLimiter {

    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(1);

    private final Map<String, Deque<Instant>> attempts = new ConcurrentHashMap<>();
    private final Clock clock;

    @Autowired
    public LoginRateLimiter() {
        this(Clock.systemUTC());
    }

    LoginRateLimiter(Clock clock) {
        this.clock = clock;
    }

    /**
     * Reserva un intento antes de comprobar la clave, para que las peticiones simultáneas no se salten el
     * límite. Devuelve 0 si se puede continuar, o los segundos que hay que esperar.
     */
    public synchronized long tryAcquire(String ip, String username) {
        Instant now = clock.instant();
        attempts.values().removeIf(times -> {
            times.removeIf(time -> !time.plus(WINDOW).isAfter(now));
            return times.isEmpty();
        });
        long wait = Math.max(waitFor("ip:" + ip, now), waitFor("user:" + username, now));
        if (wait == 0) {
            attempts.computeIfAbsent("ip:" + ip, key -> new ArrayDeque<>()).addLast(now);
            attempts.computeIfAbsent("user:" + username, key -> new ArrayDeque<>()).addLast(now);
        }
        return wait;
    }

    /** El intento fue correcto: no cuenta como fallo. */
    public synchronized void succeeded(String ip, String username) {
        forgetLast("ip:" + ip);
        forgetLast("user:" + username);
    }

    synchronized void clear() {
        attempts.clear();
    }

    private long waitFor(String key, Instant now) {
        Deque<Instant> times = attempts.get(key);
        if (times == null || times.size() < MAX_FAILURES) {
            return 0;
        }
        // Se redondea hacia arriba: quien espere lo indicado ya puede intentarlo
        return Duration.between(now, times.peekFirst().plus(WINDOW)).plusMillis(999).toSeconds();
    }

    private void forgetLast(String key) {
        Deque<Instant> times = attempts.get(key);
        if (times != null) {
            times.pollLast();
        }
    }
}
