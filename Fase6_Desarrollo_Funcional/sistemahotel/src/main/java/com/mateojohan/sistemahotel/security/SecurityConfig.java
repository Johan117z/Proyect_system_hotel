package com.mateojohan.sistemahotel.security;

import java.util.List;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;

import jakarta.servlet.DispatcherType;

/**
 * API sin sesión: cada petición a /api/** (salvo el login) debe traer un JWT válido en
 * "Authorization: Bearer". CSRF no aplica porque no hay cookies. Las páginas (HTML, CSS y JS) son
 * públicas para poder mostrar la pantalla de ingreso; los datos solo salen por la API.
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    /**
     * Content-Security-Policy: segunda barrera contra XSS. Aunque se colara HTML en una página, el navegador
     * solo ejecuta scripts de este mismo servidor (ningún script en línea ni eval) y solo envía datos a /api
     * de este servidor. Los estilos en línea se permiten porque las vistas usan atributos style; no ejecutan
     * código. Las fuentes de Google son las únicas externas. Nadie puede mostrar la app dentro de un iframe.
     */
    static final String CONTENT_SECURITY_POLICY = String.join("; ",
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "font-src 'self' https://fonts.gstatic.com",
            "img-src 'self' data:",
            "connect-src 'self'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'");

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, UserAccounts accounts, JsonSecurityErrors errors)
            throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(headers -> headers.contentSecurityPolicy(csp -> csp.policyDirectives(CONTENT_SECURITY_POLICY)))
                .authorizeHttpRequests(requests -> requests
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        // Solo admin: usuarios, catálogo de habitaciones y bajas de huéspedes
                        .requestMatchers("/api/users/**").hasRole(UserAccounts.ADMIN)
                        .requestMatchers(HttpMethod.POST, "/api/rooms").hasRole(UserAccounts.ADMIN)
                        .requestMatchers(HttpMethod.PUT, "/api/rooms/**").hasRole(UserAccounts.ADMIN)
                        .requestMatchers(HttpMethod.PATCH, "/api/rooms/*/rate").hasRole(UserAccounts.ADMIN)
                        .requestMatchers(HttpMethod.DELETE, "/api/rooms/**", "/api/guests/**").hasRole(UserAccounts.ADMIN)
                        // El resto, ambos roles. El cambio de estado de habitación tiene además su regla en RoomController
                        .requestMatchers("/api/**").hasAnyRole(UserAccounts.ADMIN, UserAccounts.RECEPTION)
                        // Páginas y archivos estáticos públicos: el frontend de la Fase 6 (/index.html y sus CSS y JS en
                        // /assets) y el prototipo de la Fase 5 (/app). No traen datos: todo dato pasa por /api con token
                        .requestMatchers(HttpMethod.GET, "/", "/index.html", "/assets/**", "/app", "/app/**", "/favicon.ico").permitAll()
                        .requestMatchers(HttpMethod.HEAD, "/", "/index.html", "/assets/**", "/app", "/app/**", "/favicon.ico").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(server -> server
                        .authenticationEntryPoint(errors)
                        .accessDeniedHandler(errors)
                        // El rol y el estado se leen de la base: desactivar un usuario o cambiar su rol aplica ya
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(token -> {
                            var account = accounts.findByUsername(token.getSubject())
                                    .filter(UserAccounts.Account::active)
                                    .orElseThrow(() -> new InvalidBearerTokenException("Usuario inactivo"));
                            return new JwtAuthenticationToken(token,
                                    List.of(new SimpleGrantedAuthority("ROLE_" + account.role())), account.username());
                        })))
                .exceptionHandling(e -> e.authenticationEntryPoint(errors).accessDeniedHandler(errors));
        return http.build();
    }
}
