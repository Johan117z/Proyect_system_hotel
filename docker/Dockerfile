# Imagen del backend (API Spring Boot + frontends de la Fase 5 y la Fase 6).
# Se construye desde la raíz del repositorio, porque el pom.xml copia el prototipo de Fase5_Mockups.
# Uso normal, desde la raíz: docker compose --env-file .env -f docker/docker-compose.yml --profile app up -d --build

# ---------- 1. Compilación ----------
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /src/Fase6_Desarrollo_Funcional/sistemahotel

# Primero solo el pom: si no cambian las dependencias, Docker reutiliza esta capa
COPY Fase6_Desarrollo_Funcional/sistemahotel/pom.xml ./
RUN mvn -B -q dependency:go-offline

COPY Fase5_Mockups /src/Fase5_Mockups
COPY Fase6_Desarrollo_Funcional/sistemahotel/src ./src
# Las pruebas necesitan una base de datos: se ejecutan aparte (ver README), no al construir la imagen
RUN mvn -B -q -DskipTests package && cp target/sistemahotel-*.jar /app.jar

# ---------- 2. Ejecución: solo el JRE, sin Maven ni código fuente ----------
FROM eclipse-temurin:25-jre
RUN useradd --system --uid 10001 --no-create-home hotel
WORKDIR /app
COPY --from=build /app.jar app.jar
USER hotel

# Dentro del contenedor escucha en todas las interfaces; el compose solo publica el puerto en 127.0.0.1
ENV SERVER_ADDRESS=0.0.0.0 SERVER_PORT=8080
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
