package com.mateojohan.sistemahotel.config;

import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

/**
 * Detiene el arranque si falta una variable de la base de datos. Sin esta comprobación, Spring dejaría
 * el texto "${DB_PASSWORD}" como valor. DB_PASSWORD puede estar vacía, pero debe estar definida.
 */
@Configuration
public class DatabaseSettingsCheck {

    @Bean
    static BeanFactoryPostProcessor requiredDatabaseSettings(Environment environment) {
        require(environment, "DB_URL", false);
        require(environment, "DB_USER", false);
        require(environment, "DB_PASSWORD", true);
        return beanFactory -> {
        };
    }

    private static void require(Environment environment, String name, boolean emptyAllowed) {
        String value = environment.getProperty(name);
        if (value == null || (!emptyAllowed && value.isBlank())) {
            throw new IllegalStateException("Falta la variable " + name
                    + ". Copie .env.example como .env en la raíz del proyecto y complete sus valores.");
        }
    }
}
