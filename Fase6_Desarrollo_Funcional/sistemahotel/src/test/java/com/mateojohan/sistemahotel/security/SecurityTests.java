package com.mateojohan.sistemahotel.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.MockMvc;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

import tools.jackson.databind.json.JsonMapper;

/**
 * Pruebas de seguridad contra la aplicación completa (necesitan MySQL, como el resto). Crean usuarios
 * temporales y los borran al final; no modifican datos del hotel.
 */
@SpringBootTest(properties = "app.cors.allowed-origins=http://permitido.example")
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SecurityTests {

    private static final String ADMIN = "prueba.admin";
    private static final String RECEPTION = "prueba.recep";

    @Autowired
    MockMvc mvc;
    @Autowired
    UserAccounts accounts;
    @Autowired
    JwtEncoder encoder;
    @Autowired
    JsonMapper mapper;
    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    LoginRateLimiter limiter;

    private final String password = UUID.randomUUID().toString();

    /** Los fallos de una prueba no deben frenar a la siguiente. */
    @BeforeEach
    void resetLimiter() {
        limiter.clear();
    }

    @BeforeAll
    void createUsers() {
        removeUsers();
        accounts.insert(ADMIN, "Prueba admin", UserAccounts.ADMIN, password);
        accounts.insert(RECEPTION, "Prueba recepción", UserAccounts.RECEPTION, password);
    }

    @AfterAll
    void removeUsers() {
        List.of(ADMIN, RECEPTION, "prueba.nuevo", "prueba.cambio").forEach(accounts::delete);
    }

    /* ---------- Login ---------- */

    @Test
    void loginReturnsATokenWithUserRoleAndExpiration() throws Exception {
        MockHttpServletResponse response = login(ADMIN, password);

        assertThat(response.getStatus()).isEqualTo(200);
        String token = mapper.readTree(response.getContentAsString()).path("data").path("token").asString();
        String[] parts = token.split("\\.");
        assertThat(decode(parts[0])).contains("\"alg\":\"HS256\"");
        assertThat(decode(parts[1])).contains("\"sub\":\"" + ADMIN + "\"", "\"role\":\"admin\"", "\"exp\":");
        assertThat(send(HttpMethod.GET, "/api/rooms", token, null).getStatus()).isEqualTo(200);
    }

    @Test
    void wrongPasswordAndUnknownUserGetTheSameAnswer() throws Exception {
        MockHttpServletResponse wrong = login(ADMIN, "clave-incorrecta");
        MockHttpServletResponse unknown = login("no.existe", "clave-incorrecta");

        assertThat(wrong.getStatus()).isEqualTo(401);
        assertThat(unknown.getStatus()).isEqualTo(401);
        assertThat(error(wrong)).isEqualTo(error(unknown)).contains("Usuario o clave incorrectos");
    }

    @Test
    void theSixthFailedAttemptInAMinuteGets429() throws Exception {
        for (int i = 0; i < 5; i++) {
            assertThat(login(ADMIN, "clave-incorrecta").getStatus()).isEqualTo(401);
        }
        MockHttpServletResponse blocked = login(ADMIN, "clave-incorrecta");

        assertThat(blocked.getStatus()).isEqualTo(429);
        assertThat(Integer.parseInt(blocked.getHeader("Retry-After"))).isBetween(1, 60);
        assertThat(blocked.getContentAsString()).contains("\"TOO_MANY_REQUESTS\"");
        // Ya frenado, ni la clave correcta pasa: probar claves deja de dar información
        assertThat(login(ADMIN, password).getStatus()).isEqualTo(429);
    }

    @Test
    void successfulLoginsDoNotCountTowardsTheLimit() throws Exception {
        for (int i = 0; i < 8; i++) {
            assertThat(login(ADMIN, password).getStatus()).isEqualTo(200);
        }
    }

    /* ---------- 401 ---------- */

    @Test
    void everyApiRouteRequiresAToken() throws Exception {
        for (String route : List.of("GET /api/rooms", "GET /api/rooms/available", "POST /api/rooms",
                "GET /api/guests", "DELETE /api/guests/1", "GET /api/reservations", "POST /api/reservations",
                "GET /api/invoices", "GET /api/invoices/payments", "GET /api/users", "GET /api/state",
                "PUT /api/state", "GET /api/auth/login", "GET /api/no-existe", "GET /otra-cosa")) {
            String[] parts = route.split(" ");
            MockHttpServletResponse response = send(HttpMethod.valueOf(parts[0]), parts[1], null, null);
            assertThat(response.getStatus()).as(route).isEqualTo(401);
            assertThat(response.getContentType()).as(route).startsWith("application/json");
            assertThat(response.getContentAsString()).as(route).contains("\"UNAUTHORIZED\"");
        }
    }

    @Test
    void expiredAlteredForeignAndUnsignedTokensAreRejected() throws Exception {
        String valid = token(ADMIN);
        String[] parts = valid.split("\\.");
        String altered = parts[0] + "."
                + encode(decode(parts[1]).replace(ADMIN, RECEPTION)) + "." + parts[2];
        String expired = sign(encoder, ADMIN, Instant.now().minusSeconds(7200), Instant.now().minusSeconds(5));
        String foreign = sign(new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(
                        "otro-secreto-distinto-de-32-bytes-o-mas".getBytes(StandardCharsets.UTF_8), "HmacSHA256"))),
                ADMIN, Instant.now(), Instant.now().plusSeconds(600));
        String unsigned = encode("{\"alg\":\"none\"}") + "." + parts[1] + ".";

        assertThat(send(HttpMethod.GET, "/api/rooms", valid, null).getStatus()).isEqualTo(200);
        for (String bad : List.of(altered, expired, foreign, unsigned, "basura")) {
            assertThat(send(HttpMethod.GET, "/api/rooms", bad, null).getStatus()).as(bad).isEqualTo(401);
        }
    }

    @Test
    void aDeactivatedUserLosesAccessAtOnce() throws Exception {
        String token = token(RECEPTION);
        int id = accounts.findByUsername(RECEPTION).orElseThrow().id();
        accounts.setActive(id, false);
        try {
            assertThat(send(HttpMethod.GET, "/api/rooms", token, null).getStatus()).isEqualTo(401);
            assertThat(login(RECEPTION, password).getStatus()).isEqualTo(401);
        } finally {
            accounts.setActive(id, true);
        }
    }

    /* ---------- Roles ---------- */

    @Test
    void receptionGets403OnAdministration() throws Exception {
        String token = token(RECEPTION);
        for (String[] route : List.of(
                new String[] { "POST", "/api/rooms", "{}" },
                new String[] { "PUT", "/api/rooms/101/type", "{}" },
                new String[] { "PATCH", "/api/rooms/101/rate", "{}" },
                new String[] { "PATCH", "/api/rooms/101/status", "{\"status\":\"MAINTENANCE\"}" },
                new String[] { "DELETE", "/api/rooms/101", null },
                new String[] { "DELETE", "/api/guests/123", null },
                new String[] { "GET", "/api/users", null },
                new String[] { "POST", "/api/users", "{}" },
                new String[] { "PUT", "/api/users/1", "{}" },
                new String[] { "PATCH", "/api/users/1/active", "{}" })) {
            MockHttpServletResponse response = send(HttpMethod.valueOf(route[0]), route[1], token, route[2]);
            assertThat(response.getStatus()).as(route[0] + " " + route[1]).isEqualTo(403);
            assertThat(response.getContentAsString()).contains("\"FORBIDDEN\"");
        }
        assertThat(send(HttpMethod.GET, "/api/guests", token, null).getStatus()).isEqualTo(200);
    }

    @Test
    void adminCannotLockItselfOut() throws Exception {
        String token = token(ADMIN);
        int id = accounts.findByUsername(ADMIN).orElseThrow().id();

        assertThat(send(HttpMethod.PATCH, "/api/users/" + id + "/active", token, "{\"activo\":false}").getStatus())
                .isEqualTo(409);
        assertThat(send(HttpMethod.PUT, "/api/users/" + id, token,
                "{\"nombre\":\"Prueba\",\"role\":\"recepcion\"}").getStatus()).isEqualTo(409);
    }

    @Test
    void adminChangesAPasswordAndDeactivatesAUser() throws Exception {
        String token = token(ADMIN);
        var user = accounts.insert("prueba.cambio", "Cambio", UserAccounts.RECEPTION, password);
        try {
            String newPassword = UUID.randomUUID().toString();
            assertThat(send(HttpMethod.PUT, "/api/users/" + user.id(), token,
                    "{\"nombre\":\"Cambio\",\"role\":\"recepcion\",\"password\":\"" + newPassword + "\"}")
                    .getStatus()).isEqualTo(200);
            assertThat(login("prueba.cambio", password).getStatus()).isEqualTo(401);
            assertThat(login("prueba.cambio", newPassword).getStatus()).isEqualTo(200);
            assertThat(send(HttpMethod.PATCH, "/api/users/" + user.id() + "/active", token, "{\"activo\":false}")
                    .getStatus()).isEqualTo(200);
            assertThat(login("prueba.cambio", newPassword).getStatus()).isEqualTo(401);
        } finally {
            accounts.delete("prueba.cambio");
        }
    }

    /* ---------- Claves y hashes ---------- */

    @Test
    void noResponseContainsPasswordsOrHashes() throws Exception {
        String token = token(ADMIN);
        String newPassword = UUID.randomUUID().toString();
        List<String> bodies = new ArrayList<>();
        bodies.add(login(ADMIN, password).getContentAsString());
        bodies.add(login(ADMIN, "clave-incorrecta").getContentAsString());
        MockHttpServletResponse created = send(HttpMethod.POST, "/api/users", token,
                "{\"user\":\"prueba.nuevo\",\"nombre\":\"Nuevo\",\"role\":\"recepcion\",\"password\":\""
                        + newPassword + "\"}");
        assertThat(created.getStatus()).isEqualTo(201);
        bodies.add(created.getContentAsString());
        bodies.add(send(HttpMethod.GET, "/api/users", token, null).getContentAsString());
        bodies.add(send(HttpMethod.GET, "/api/state", token, null).getContentAsString());

        for (String body : bodies) {
            assertThat(body).doesNotContain(password, newPassword, "$2a$", "password", "\"pass\"", "Hash");
        }
        assertThat(accounts.findByUsername("prueba.nuevo").orElseThrow().passwordHash())
                .startsWith("$2a$").doesNotContain(newPassword);
    }

    /* ---------- /api/state (solo en una base sin estado guardado, para no tocar datos reales) ---------- */

    @Test
    void stateDropsUsersAndKeepsAdministrationDataForAdmins() throws Exception {
        assumeTrue(jdbc.queryForObject("SELECT COUNT(*) FROM app_state", Integer.class) == 0);
        String admin = token(ADMIN);
        String reception = token(RECEPTION);
        String state = "{\"settings\":{\"pisos\":4},\"rooms\":[{\"id\":1,\"tarifa\":100,\"estado\":\"Disponible\"}],"
                + "\"guests\":[]}";
        String withUsers = state.replace("\"guests\":[]", "\"guests\":[],\"users\":[{\"user\":\"x\",\"pass\":\"secreta\"}]");
        try {
            assertThat(putState(reception, 0, state)).isEqualTo(403);
            assertThat(putState(admin, 0, withUsers)).isEqualTo(204);
            assertThat(send(HttpMethod.GET, "/api/state", admin, null).getContentAsString())
                    .doesNotContain("users", "secreta");

            assertThat(putState(reception, 1, state.replace("\"pisos\":4", "\"pisos\":9"))).isEqualTo(403);
            assertThat(putState(reception, 1, state.replace("\"tarifa\":100", "\"tarifa\":1"))).isEqualTo(403);
            assertThat(putState(reception, 1, state.replace("[{\"id\":1,\"tarifa\":100,\"estado\":\"Disponible\"}]", "[]")))
                    .isEqualTo(403);
            assertThat(putState(reception, 1, state.replace("Disponible", "Ocupada"))).isEqualTo(204);
        } finally {
            jdbc.update("DELETE FROM app_state");
        }
    }

    /* ---------- CORS y páginas ---------- */

    @Test
    void corsOnlyAllowsConfiguredOriginsAndTheAuthorizationHeader() throws Exception {
        MockHttpServletResponse allowed = preflight("http://permitido.example");
        assertThat(allowed.getStatus()).isEqualTo(200);
        assertThat(allowed.getHeader("Access-Control-Allow-Origin")).isEqualTo("http://permitido.example");
        assertThat(allowed.getHeader("Access-Control-Allow-Headers")).containsIgnoringCase("Authorization");

        MockHttpServletResponse denied = preflight("http://otro.example");
        assertThat(denied.getStatus()).isEqualTo(403);
        assertThat(denied.getHeader("Access-Control-Allow-Origin")).isNull();
    }

    @Test
    void thePagesAreReachableWithoutAToken() throws Exception {
        assertThat(mvc.perform(get("/index.html")).andReturn().getResponse().getStatus()).isEqualTo(200);
        assertThat(mvc.perform(get("/app/index.html")).andReturn().getResponse().getStatus()).isEqualTo(200);
        assertThat(mvc.perform(get("/")).andReturn().getResponse().getStatus()).isEqualTo(302);
    }

    @Test
    void everyResponseCarriesTheContentSecurityPolicy() throws Exception {
        for (String path : List.of("/index.html", "/app/index.html", "/assets/js/app.js", "/api/rooms")) {
            String csp = mvc.perform(get(path)).andReturn().getResponse().getHeader("Content-Security-Policy");
            assertThat(csp).as(path).isEqualTo(SecurityConfig.CONTENT_SECURITY_POLICY);
        }
        // Lo que de verdad frena un XSS: solo scripts propios, sin scripts en línea ni eval
        assertThat(SecurityConfig.CONTENT_SECURITY_POLICY)
                .contains("script-src 'self';", "object-src 'none'", "frame-ancestors 'none'")
                .doesNotContain("unsafe-eval")
                .doesNotContainPattern("script-src[^;]*unsafe-inline");
    }

    @Test
    void theFrontendModulesAreReachableWithoutAToken() throws Exception {
        for (String asset : List.of("/assets/js/app.js", "/assets/js/api.js", "/assets/css/base.css")) {
            assertThat(mvc.perform(get(asset)).andReturn().getResponse().getStatus()).as(asset).isEqualTo(200);
        }
        // Un archivo que no existe en /assets no expone nada: responde 404, no 401 ni datos
        assertThat(mvc.perform(get("/assets/js/no-existe.js")).andReturn().getResponse().getStatus()).isEqualTo(404);
    }

    /* ---------- Utilidades ---------- */

    private MockHttpServletResponse preflight(String origin) throws Exception {
        return mvc.perform(options("/api/rooms").header("Origin", origin)
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "Authorization")).andReturn().getResponse();
    }

    private int putState(String token, int version, String body) throws Exception {
        return mvc.perform(request(HttpMethod.PUT, "/api/state").header("Authorization", "Bearer " + token)
                .header("X-State-Version", version).contentType("application/json").content(body))
                .andReturn().getResponse().getStatus();
    }

    private MockHttpServletResponse send(HttpMethod method, String path, String token, String body) throws Exception {
        var builder = request(method, path);
        if (token != null) {
            builder.header("Authorization", "Bearer " + token);
        }
        if (body != null) {
            builder.contentType("application/json").content(body);
        }
        return mvc.perform(builder).andReturn().getResponse();
    }

    private MockHttpServletResponse login(String user, String secret) throws Exception {
        return send(HttpMethod.POST, "/api/auth/login", null,
                "{\"username\":\"" + user + "\",\"password\":\"" + secret + "\"}");
    }

    private String token(String user) throws Exception {
        return mapper.readTree(login(user, password).getContentAsString()).path("data").path("token").asString();
    }

    private String error(MockHttpServletResponse response) throws Exception {
        return mapper.readTree(response.getContentAsString(StandardCharsets.UTF_8)).path("error").toString();
    }

    private static String sign(JwtEncoder with, String user, Instant issued, Instant expires) {
        JwtClaimsSet claims = JwtClaimsSet.builder().subject(user).claim("role", "admin")
                .issuedAt(issued).expiresAt(expires).build();
        return with.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }

    private static String decode(String part) {
        return new String(Base64.getUrlDecoder().decode(part), StandardCharsets.UTF_8);
    }

    private static String encode(String json) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(json.getBytes(StandardCharsets.UTF_8));
    }
}
