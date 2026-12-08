package com.mateojohan.sistemahotel.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Abre el prototipo de la Fase 5 en /app, y también en la dirección principal. Sus archivos se copian a
 * static/app al compilar (ver pom.xml). El frontend de la Fase 6 queda en /index.html.
 */
@Configuration
public class PrototypeConfig implements WebMvcConfigurer {

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addRedirectViewController("/", "/app/index.html");
        registry.addRedirectViewController("/app", "/app/index.html");
        registry.addRedirectViewController("/app/", "/app/index.html");
    }
}
