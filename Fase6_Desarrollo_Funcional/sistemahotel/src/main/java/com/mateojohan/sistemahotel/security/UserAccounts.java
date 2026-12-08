package com.mateojohan.sistemahotel.security;

import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Repository;

/**
 * Usuarios del personal (tabla app_users). Las claves se guardan solo como hash BCrypt.
 * Si la tabla está vacía se crean "admin" y "recepcion" con las claves de ADMIN_PASSWORD y
 * RECEPCION_PASSWORD; después esas variables ya no se leen.
 */
@Repository
public class UserAccounts {

    public static final String ADMIN = "admin";
    public static final String RECEPTION = "recepcion";

    /** BCrypt solo usa los primeros 72 bytes de una clave. */
    private static final int MIN_PASSWORD = 8;
    private static final int MAX_PASSWORD_BYTES = 72;

    public record Account(int id, String username, String fullName, String role, String passwordHash,
                          boolean active) {

        @Override
        public String toString() {
            return "Account[" + username + ", " + role + "]";
        }
    }

    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    /** Se compara contra este hash cuando el usuario no existe, para que la respuesta tarde lo mismo. */
    private final String dummyHash;

    public UserAccounts(JdbcTemplate jdbc, PasswordEncoder encoder, Environment environment) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.dummyHash = encoder.encode("usuario-inexistente");
        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS app_users (
                    id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    username      VARCHAR(20) NOT NULL UNIQUE,
                    full_name     VARCHAR(60) NOT NULL,
                    role          ENUM('admin', 'recepcion') NOT NULL,
                    password_hash VARCHAR(100) NOT NULL,
                    active        BOOLEAN NOT NULL DEFAULT TRUE
                )""");
        Integer total = jdbc.queryForObject("SELECT COUNT(*) FROM app_users", Integer.class);
        if (total == null || total == 0) {
            String adminPassword = initialPassword(environment, "ADMIN_PASSWORD");
            String receptionPassword = initialPassword(environment, "RECEPCION_PASSWORD");
            insert(ADMIN, "Johan Gómez", ADMIN, adminPassword);
            insert(RECEPTION, "Mateo Pérez", RECEPTION, receptionPassword);
        }
    }

    private static String initialPassword(Environment environment, String name) {
        String value = environment.getProperty(name);
        if (value == null || value.startsWith("CAMBIAR") || !isValidPassword(value)) {
            throw new IllegalStateException(name + " falta, es el texto de ejemplo o no tiene entre " + MIN_PASSWORD
                    + " y " + MAX_PASSWORD_BYTES + " caracteres. Es obligatoria para crear los usuarios iniciales.");
        }
        return value;
    }

    public static boolean isValidPassword(String password) {
        return password != null && password.length() >= MIN_PASSWORD
                && password.getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES;
    }

    public static String normalize(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }

    /** La cuenta, solo si el usuario existe, está activo y la clave coincide. */
    public Optional<Account> authenticate(String username, String password) {
        Optional<Account> account = findByUsername(normalize(username));
        boolean tooLong = password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES;
        boolean matches = !tooLong && encoder.matches(password,
                account.map(Account::passwordHash).orElse(dummyHash));
        return account.filter(a -> matches && a.active());
    }

    public Optional<Account> findByUsername(String username) {
        return jdbc.query("SELECT * FROM app_users WHERE username = ?", UserAccounts::map, username)
                .stream().findFirst();
    }

    public Optional<Account> findById(int id) {
        return jdbc.query("SELECT * FROM app_users WHERE id = ?", UserAccounts::map, id).stream().findFirst();
    }

    public List<Account> findAll() {
        return jdbc.query("SELECT * FROM app_users ORDER BY id", UserAccounts::map);
    }

    public Account insert(String username, String fullName, String role, String password) {
        jdbc.update("INSERT INTO app_users (username, full_name, role, password_hash) VALUES (?, ?, ?, ?)",
                username, fullName, role, encoder.encode(password));
        return findByUsername(username).orElseThrow();
    }

    /** password en null deja la clave como estaba. */
    public void update(int id, String fullName, String role, String password) {
        jdbc.update("UPDATE app_users SET full_name = ?, role = ? WHERE id = ?", fullName, role, id);
        if (password != null) {
            jdbc.update("UPDATE app_users SET password_hash = ? WHERE id = ?", encoder.encode(password), id);
        }
    }

    public void setActive(int id, boolean active) {
        jdbc.update("UPDATE app_users SET active = ? WHERE id = ?", active, id);
    }

    public void delete(String username) {
        jdbc.update("DELETE FROM app_users WHERE username = ?", username);
    }

    private static Account map(ResultSet rs, int row) throws SQLException {
        return new Account(rs.getInt("id"), rs.getString("username"), rs.getString("full_name"),
                rs.getString("role"), rs.getString("password_hash"), rs.getBoolean("active"));
    }
}
