package com.mateojohan.sistemahotel;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SistemahotelApplication {

	// El hotel está en Colombia: "hoy" y las horas guardadas no deben depender del reloj del servidor.
	// En un bloque estático y no en main, para que también aplique en las pruebas.
	static {
		TimeZone.setDefault(TimeZone.getTimeZone("America/Bogota"));
	}

	public static void main(String[] args) {
		SpringApplication.run(SistemahotelApplication.class, args);
	}

}
