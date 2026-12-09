package com.mateojohan.sistemahotel.models;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;

/**
 * Datos personales comunes (clase Person del diagrama UML). No es tabla propia:
 * sus columnas se heredan en guests. El formato se valida en los DTO de entrada.
 */
@MappedSuperclass
public abstract class Person {

    @Column(name = "document", nullable = false, unique = true, length = 10, updatable = false)
    private String document;

    @Column(name = "full_name", nullable = false, length = 60)
    private String fullName;

    @Column(name = "email", nullable = false, length = 80)
    private String email;

    @Column(name = "phone", nullable = false, length = 10)
    private String phone;

    protected Person() {
    }

    // El constructor normaliza con los métodos privados y no con los setters: así no llama métodos que una
    // subclase podría sobrescribir, y los setters pueden dejar de ser final. Hibernate necesita que no lo sean
    // para crear el proxy de la carga diferida (FetchType.LAZY) de Guest (aviso HHH000305).
    protected Person(String document, String fullName, String email, String phone) {
        this.document = document.trim();
        this.fullName = normalizeName(fullName);
        this.email = normalizeEmail(email);
        this.phone = normalizePhone(phone);
    }

    public String getDocument() {
        return document;
    }

    public String getFullName() {
        return fullName;
    }

    public String getEmail() {
        return email;
    }

    public String getPhone() {
        return phone;
    }

    protected void setFullName(String fullName) {
        this.fullName = normalizeName(fullName);
    }

    protected void setEmail(String email) {
        this.email = normalizeEmail(email);
    }

    protected void setPhone(String phone) {
        this.phone = normalizePhone(phone);
    }

    private static String normalizeName(String fullName) {
        return fullName.trim();
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase();
    }

    private static String normalizePhone(String phone) {
        return phone.trim();
    }
}
