# Proyect_system_hotel

Sistema de Gestión Hotelera — Análisis y Desarrollo de Software (ficha 3239188), SENA.

**Aprendices:** Mateo Esteban Ramírez Garzón · Johan Andrés Liñán Esquivel

## Versión actual

**La entrega vigente es la aplicación web de la [Fase 5](Fase5_Mockups/), conectada a MySQL** a través de Spring Boot ([cómo ejecutarla](#ejecutar-con-base-de-datos)): se abre en http://localhost:8080/ y tiene interfaz de escritorio, tablet y celular.

También se puede ver sin instalar nada en https://gran-continental-hotel.netlify.app; allí los datos se guardan en el navegador, no en MySQL.

| Documento o componente | Versión vigente | Versiones anteriores (se conservan como historial) |
| :--- | :--- | :--- |
| Interfaz web | Fase 5, en `/` y `/app` | Frontend de la Fase 6, en `/index.html` |
| Requisitos | [`SRS.md`](Fase2_Requerimientos/SRS.md) 2.2 | Los PDF 1.0 y 2.0 de la Fase 2 |
| Aplicación Java | API REST (`sistemahotel/`) | Aplicación de consola (`Sistema_hotel/`) |

## Fases del proyecto

| Fase | Carpeta | Contenido |
| :--- | :--- | :--- |
| 1. Épicas e historias | [`Fase1_Epicas_Historias/`](Fase1_Epicas_Historias/) | 14 historias de usuario con criterios de aceptación (PDF formal y Markdown) |
| 2. Requerimientos | [`Fase2_Requerimientos/`](Fase2_Requerimientos/) | SRS IEEE 830: v1.0 (PDF original), v2.0 (PDF) y v2.2 (Markdown vigente) |
| 3. Diagramas UML | [`Fase3_Diagramas_UML/`](Fase3_Diagramas_UML/) | Casos de uso, clases, secuencia y actividades (Mermaid + PNG) |
| 4. Base de datos | [`Fase4_Base_Datos/`](Fase4_Base_Datos/) | Script MySQL `system_hotel_db` y diccionario de datos |
| 5. Mockups | [`Fase5_Mockups/`](Fase5_Mockups/) | Prototipo web interactivo, con interfaz propia para móvil y tablet: [guía](Fase5_Mockups/README.md), [cambios](Fase5_Mockups/CHANGELOG.md) e [informe de hallazgos](Fase5_Mockups/INFORME.md) |
| 6. Desarrollo funcional | [`Fase6_Desarrollo_Funcional/`](Fase6_Desarrollo_Funcional/) | Aplicación Java de consola (`Sistema_hotel/`, JDK 17) y [API REST](Fase6_Desarrollo_Funcional/sistemahotel/README.md) (`sistemahotel/`, Spring Boot + MySQL) |
| Trazabilidad | [`docs/MATRIZ_TRAZABILIDAD.md`](docs/MATRIZ_TRAZABILIDAD.md) | Historia → requisito → regla → clase → tabla → pantalla |

La base común son las 14 historias de la Fase 1 y los requisitos RF-01 a RF-14 y reglas RN-01 a RN-15 del SRS.

El prototipo de la Fase 5 va más allá de esa base: propone cambios que **todavía no son requisitos** ni están en las versiones Java, los diagramas UML o la base de datos. Están descritos en el [Anexo E del SRS](Fase2_Requerimientos/SRS.md#anexo-e-propuestas-del-prototipo-de-la-fase-5) y en la [matriz de trazabilidad](docs/MATRIZ_TRAZABILIDAD.md).

## Abrir el prototipo

Haga doble clic en `Fase5_Mockups/index.html`. No requiere instalación. Usuarios de demostración (datos ficticios): `admin` / `admin123` y `recepcion` / `recep123`.

Para abrirlo desde un teléfono en la misma red, vea [Probar en un celular](Fase5_Mockups/README.md#probar-en-un-celular).

Abierto así, los datos se guardan en el navegador. Para guardarlos en MySQL siga las tres secciones siguientes.

## Variables de entorno

Requisitos: Docker Desktop y JDK 25. Todos los comandos parten de la raíz del proyecto.

Copie la plantilla y edite el archivo nuevo:

```powershell
Copy-Item .env.example .env
```

El `.env` de la raíz es el único archivo de configuración: lo leen el backend y Docker Compose. Está en `.gitignore`; **no lo suba a Git** ni publique la carpeta del proyecto en un hosting, porque lo incluye.

| Variable | La usa | Para qué | Si falta |
| :--- | :--- | :--- | :--- |
| `MYSQL_CONTAINER_NAME` | Compose | Nombre del contenedor (`hotel-mysql`) | Compose no arranca |
| `MYSQL_HOST_PORT` | Compose | Puerto de MySQL en este equipo (`3309`) | Compose no arranca |
| `MYSQL_ROOT_PASSWORD` | Compose | Clave de `root` del contenedor nuevo | Compose no arranca |
| `DB_URL` | Backend | Dirección JDBC de la base de datos | El backend no arranca |
| `DB_USER` | Backend | Usuario de la base de datos | El backend no arranca |
| `DB_PASSWORD` | Backend | Clave de ese usuario (puede ir vacía si la base no tiene) | El backend no arranca |
| `SERVER_ADDRESS` | Backend | Interfaz donde escucha | `127.0.0.1` |
| `SERVER_PORT` | Backend | Puerto de la aplicación | `8080` |
| `CORS_ORIGINS` | Backend | Otros orígenes autorizados a llamar a la API | `http://localhost:8080` |

En la plantilla, `DB_URL` y `DB_PASSWORD` apuntan al contenedor del Compose. Para usar otra base, cambie su puerto, usuario y clave en esas dos líneas y en `DB_USER`. Escriba los valores sin comillas y evite `$`, `\` y `#` en las claves.

## Ejecutar con base de datos

**1. Base de datos** (desde la raíz):

```powershell
docker compose --env-file .env -f docker/docker-compose.yml up -d
```

La primera vez carga [`script_hotel_db.sql`](Fase4_Base_Datos/script_hotel_db.sql). Para apagarla sin perder datos, use el mismo comando con `stop` en lugar de `up -d`.

**2. Backend:**

```powershell
cd Fase6_Desarrollo_Funcional/sistemahotel
```

```powershell
.\mvnw.cmd spring-boot:run
```

En Linux o macOS el segundo comando es `./mvnw spring-boot:run`. Lee `../../.env`, por eso debe ejecutarse desde esa carpeta.

**3. Frontend:** lo sirve el mismo backend; no se instala ni se ejecuta aparte.

| Dirección | Interfaz | Dónde guarda |
| :--- | :--- | :--- |
| http://localhost:8080/ | Prototipo final (Fase 5), también en `/app` | Un documento JSON en la tabla `app_state` |
| http://localhost:8080/index.html | Frontend de la API (Fase 6) | Las tablas relacionales |

Los datos de ambas son independientes.

**Por qué el frontend no necesita variables:** son páginas HTML y JavaScript sin paso de compilación y las sirve el mismo servidor que la API, así que usan rutas relativas (`/api/...`). Nada del `.env` llega al navegador.

## Limitaciones conocidas

- **La API no exige autenticación** (riesgo R-02 del SRS). El inicio de sesión y los roles se aplican solo en la interfaz. Por eso escucha por defecto en `127.0.0.1`; no la abra a la red ni a internet.
- **`/api/state` entrega y permite reemplazar todo el estado del prototipo**, incluidos sus usuarios y claves, a quien pueda llamar a la API. No valida las reglas de negocio, que siguen en el navegador.
- **Las claves de inicio de sesión están escritas en el código** (`Fase5_Mockups/js/data/seed.js` y `Fase6_Desarrollo_Funcional/sistemahotel/src/main/resources/static/index.html`) y son visibles para cualquiera. Son datos de demostración: no las reutilice.
- Volver a cargar el script SQL borra la base, incluida `app_state`. Reinicie el backend después.
