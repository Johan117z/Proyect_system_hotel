package com.mateojohan.sistemahotel.controllers;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Persistencia del prototipo de la Fase 5 (servido en /app): guarda todo su estado como un único
 * documento JSON en la tabla app_state. No usa las tablas relacionales ni valida las reglas de negocio,
 * que siguen en el navegador. Igual que el resto de la API, no exige autenticación (riesgo R-02).
 *
 * La versión evita que una ventana con datos viejos sobrescriba lo que guardó otra.
 */
@RestController
@RequestMapping("/api/state")
public class StateController {

    private static final String VERSION = "X-State-Version";

    private final JdbcTemplate jdbc;

    public StateController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
        // LONGTEXT y no JSON: MySQL reordena las claves de las columnas JSON
        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS app_state (
                    id         TINYINT UNSIGNED PRIMARY KEY,
                    version    INT UNSIGNED NOT NULL,
                    data       LONGTEXT NOT NULL,
                    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    CONSTRAINT ck_app_state_json CHECK (JSON_VALID(data))
                )""");
    }

    private record State(long version, String data) {
    }

    @GetMapping
    public ResponseEntity<String> read() {
        List<State> rows = jdbc.query("SELECT version, data FROM app_state WHERE id = 1",
                (rs, i) -> new State(rs.getLong("version"), rs.getString("data")));
        if (rows.isEmpty()) {
            return ResponseEntity.noContent().header(VERSION, "0").build();
        }
        return ResponseEntity.ok()
                .header(VERSION, String.valueOf(rows.getFirst().version()))
                .header("Cache-Control", "no-store")
                .contentType(MediaType.APPLICATION_JSON)
                .body(rows.getFirst().data());
    }

    @PutMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> save(@RequestHeader(VERSION) long expected, @RequestBody String data) {
        int changed = expected == 0
                ? jdbc.update("INSERT IGNORE INTO app_state (id, version, data) VALUES (1, 1, ?)", data)
                : jdbc.update("UPDATE app_state SET version = version + 1, data = ? WHERE id = 1 AND version = ?",
                        data, expected);
        if (changed == 0) {
            return ResponseEntity.status(HttpStatus.PRECONDITION_FAILED).build();
        }
        return ResponseEntity.noContent().header(VERSION, String.valueOf(expected + 1)).build();
    }
}
