package com.mateojohan.sistemahotel.security;

/** Lo único que la API cuenta de un usuario: nunca la clave ni su hash. */
public record UserView(int id, String user, String nombre, String role, boolean activo) {

    static UserView of(UserAccounts.Account account) {
        return new UserView(account.id(), account.username(), account.fullName(), account.role(), account.active());
    }
}
