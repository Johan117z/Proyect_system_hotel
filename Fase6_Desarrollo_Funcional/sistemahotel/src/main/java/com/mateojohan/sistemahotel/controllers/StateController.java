package com.mateojohan.sistemahotel.controllers;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.mateojohan.sistemahotel.exceptions.InvalidDataException;

import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * Persistencia del prototipo de la Fase 5 (servido en /app): guarda su estado como un único documento
 * JSON en la tabla app_state. Exige token. Los usuarios no hacen parte del documento (viven en
 * app_users): se descartan al guardar. Recepción no puede cambiar la configuración ni el catálogo de
 * habitaciones; las demás reglas de negocio de este documento siguen en el navegador (riesgo R-02).
 *
 * La versión evita que una ventana con datos viejos sobrescriba lo que guardó otra.
 */
@RestController
@RequestMapping("/api/state")
public class StateController {

    private static final String VERSION = "X-State-Version";

    private final JdbcTemplate jdbc;
    private final JsonMapper mapper;

    public StateController(JdbcTemplate jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        // LONGTEXT y no JSON: MySQL reordena las claves de las columnas JSON
        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS app_state (
                    id         TINYINT UNSIGNED PRIMARY KEY,
                    version    INT UNSIGNED NOT NULL,
                    data       LONGTEXT NOT NULL,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT ck_app_state_json CHECK (JSON_VALID(data))
                )""");
        removeStoredUsers();
    }

    /** Borra las claves en texto plano que guardaron las versiones anteriores. */
    private void removeStoredUsers() {
        find().ifPresent(state -> {
            if (parse(state.data()) instanceof ObjectNode document && document.has("users")) {
                document.remove("users");
                jdbc.update("UPDATE app_state SET data = ? WHERE id = 1", mapper.writeValueAsString(document));
            }
        });
    }

    private record State(long version, String data) {
    }

    private java.util.Optional<State> find() {
        List<State> rows = jdbc.query("SELECT version, data FROM app_state WHERE id = 1",
                (rs, i) -> new State(rs.getLong("version"), rs.getString("data")));
        return rows.stream().findFirst();
    }

    @GetMapping
    public ResponseEntity<String> read() {
        var state = find();
        if (state.isEmpty()) {
            return ResponseEntity.noContent().header(VERSION, "0").build();
        }
        return ResponseEntity.ok()
                .header(VERSION, String.valueOf(state.get().version()))
                .header("Cache-Control", "no-store")
                .contentType(MediaType.APPLICATION_JSON)
                .body(state.get().data());
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> save(@RequestHeader(VERSION) long expected, @RequestBody String data,
                                     HttpServletRequest http) {
        if (!(parse(data) instanceof ObjectNode document)) {
            throw new InvalidDataException("data", "El estado debe ser un objeto JSON.");
        }
        document.remove("users");
        if (!http.isUserInRole("admin")) {
            var stored = find().orElseThrow(() -> new AccessDeniedException(
                    "El administrador debe ingresar primero para crear los datos."));
            if (stored.version() != expected) {
                return ResponseEntity.status(HttpStatus.PRECONDITION_FAILED).build();
            }
            requireSameAdministration(parse(stored.data()), document);
        }
        String clean = mapper.writeValueAsString(document);
        int changed = expected == 0
                ? jdbc.update("INSERT IGNORE INTO app_state (id, version, data) VALUES (1, 1, ?)", clean)
                : jdbc.update("UPDATE app_state SET version = version + 1, data = ? WHERE id = 1 AND version = ?",
                        clean, expected);
        if (changed == 0) {
            return ResponseEntity.status(HttpStatus.PRECONDITION_FAILED).build();
        }
        return ResponseEntity.noContent().header(VERSION, String.valueOf(expected + 1)).build();
    }

    private JsonNode parse(String json) {
        try {
            return mapper.readTree(json);
        } catch (JacksonException e) {
            throw new InvalidDataException("data", "El estado debe ser un objeto JSON.");
        }
    }

    /** Lo que solo cambia un administrador: la configuración y las habitaciones (salvo su estado). */
    private static void requireSameAdministration(JsonNode before, JsonNode after) {
        if (!before.path("settings").equals(after.path("settings"))
                || before.path("rooms").size() != after.path("rooms").size()
                || !rooms(before).equals(rooms(after))) {
            throw new AccessDeniedException(
                    "Su rol no puede cambiar la configuración ni el catálogo de habitaciones.");
        }
    }

    private static Map<String, JsonNode> rooms(JsonNode document) {
        Map<String, JsonNode> rooms = new HashMap<>();
        for (JsonNode room : document.path("rooms")) {
            if (room instanceof ObjectNode object) {
                ObjectNode copy = object.deepCopy();
                copy.remove("estado");
                rooms.put(copy.path("id").asString(), copy);
            }
        }
        return rooms;
    }
}
