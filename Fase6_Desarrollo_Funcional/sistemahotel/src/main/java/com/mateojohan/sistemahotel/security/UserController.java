package com.mateojohan.sistemahotel.security;

import java.security.Principal;
import java.util.List;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.mateojohan.sistemahotel.dto.ApiResponse;
import com.mateojohan.sistemahotel.exceptions.BusinessRuleException;
import com.mateojohan.sistemahotel.exceptions.InvalidDataException;
import com.mateojohan.sistemahotel.exceptions.ResourceNotFoundException;

/** Administración de usuarios del personal. Solo para el rol admin (ver SecurityConfig). */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private static final Pattern USERNAME = Pattern.compile("[a-z0-9._-]{3,20}");
    private static final String RULE = "USUARIOS";

    public record UserRequest(String user, String nombre, String role, String password) {

        @Override
        public String toString() {
            return "UserRequest[" + user + ", " + role + "]";
        }
    }

    public record ActiveRequest(Boolean activo) {
    }

    private final UserAccounts accounts;

    public UserController(UserAccounts accounts) {
        this.accounts = accounts;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<UserView>>> findAll() {
        return ResponseEntity.ok(ApiResponse.ok(accounts.findAll().stream().map(UserView::of).toList()));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<UserView>> create(@RequestBody UserRequest request) {
        String username = UserAccounts.normalize(request.user());
        if (!USERNAME.matcher(username).matches()) {
            throw new InvalidDataException("user", "De 3 a 20 caracteres: letras, números, punto o guion");
        }
        String fullName = fullName(request);
        requireRole(request.role());
        requirePassword(request.password());
        if (accounts.findByUsername(username).isPresent()) {
            throw new BusinessRuleException(RULE, "Ese usuario ya existe");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                UserView.of(accounts.insert(username, fullName, request.role(), request.password()))));
    }

    /** Sin password (o vacía) se conserva la clave actual. */
    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<UserView>> update(@PathVariable int id, @RequestBody UserRequest request,
                                                        Principal me) {
        var account = find(id);
        String fullName = fullName(request);
        requireRole(request.role());
        if (account.username().equals(me.getName()) && !account.role().equals(request.role())) {
            throw new BusinessRuleException(RULE, "No puede cambiar su propio rol");
        }
        String password = request.password() == null || request.password().isEmpty() ? null : request.password();
        if (password != null) {
            requirePassword(password);
        }
        accounts.update(id, fullName, request.role(), password);
        return ResponseEntity.ok(ApiResponse.ok(UserView.of(find(id))));
    }

    /** Quien llama es un admin activo y no puede desactivarse: siempre queda al menos un administrador. */
    @PatchMapping("/{id}/active")
    public ResponseEntity<ApiResponse<UserView>> setActive(@PathVariable int id, @RequestBody ActiveRequest request,
                                                           Principal me) {
        var account = find(id);
        if (request.activo() == null) {
            throw new InvalidDataException("activo", "Indique si el usuario queda activo");
        }
        if (!request.activo() && account.username().equals(me.getName())) {
            throw new BusinessRuleException(RULE, "No puede desactivar su propio usuario");
        }
        accounts.setActive(id, request.activo());
        return ResponseEntity.ok(ApiResponse.ok(UserView.of(find(id))));
    }

    private UserAccounts.Account find(int id) {
        return accounts.findById(id).orElseThrow(() -> new ResourceNotFoundException("El usuario no existe."));
    }

    private static String fullName(UserRequest request) {
        String name = request.nombre() == null ? "" : request.nombre().trim();
        if (name.isEmpty() || name.length() > 60) {
            throw new InvalidDataException("nombre", "Entre 1 y 60 caracteres");
        }
        return name;
    }

    private static void requireRole(String role) {
        if (!UserAccounts.ADMIN.equals(role) && !UserAccounts.RECEPTION.equals(role)) {
            throw new InvalidDataException("role", "Elija un rol");
        }
    }

    private static void requirePassword(String password) {
        if (!UserAccounts.isValidPassword(password)) {
            throw new InvalidDataException("pass", "La clave debe tener entre 8 y 72 caracteres");
        }
    }
}
