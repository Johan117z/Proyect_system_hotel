# Proyect_system_hotel

Sistema de Gestión Hotelera — Análisis y Desarrollo de Software (ficha 3239188), SENA.

**Aprendices:** Mateo Esteban Ramírez Garzón · Johan Andrés Liñán Esquivel

## Versión actual

**La entrega vigente es la aplicación web de la [Fase 5](Fase5_Mockups/), conectada a MySQL** a través de Spring Boot ([cómo ejecutarla](#ejecutar-con-base-de-datos)): se abre en http://localhost:8080/ y tiene interfaz de escritorio, tablet y celular.

También se puede ver sin instalar nada en https://gran-continental-hotel.netlify.app; allí los datos se guardan en el navegador, no en MySQL.

| Documento o componente | Versión vigente | Versiones anteriores (se conservan como historial) |
| :--- | :--- | :--- |
| Interfaz web | Fase 5, en `/` y `/app` | Frontend de la Fase 6, en `/index.html` |
| Requisitos | [`SRS.md`](Fase2_Requerimientos/SRS.md) 2.3 | Los PDF 1.0 y 2.0 de la Fase 2 |
| Aplicación Java | API REST (`sistemahotel/`) | Aplicación de consola (`Sistema_hotel/`) |

## Fases del proyecto

| Fase | Carpeta | Contenido |
| :--- | :--- | :--- |
| 1. Épicas e historias | [`Fase1_Epicas_Historias/`](Fase1_Epicas_Historias/) | 14 historias de usuario con criterios de aceptación (PDF formal y Markdown) |
| 2. Requerimientos | [`Fase2_Requerimientos/`](Fase2_Requerimientos/) | SRS IEEE 830: v1.0 (PDF original), v2.0 (PDF) y v2.3 (Markdown vigente) |
| 3. Diagramas UML | [`Fase3_Diagramas_UML/`](Fase3_Diagramas_UML/) | Casos de uso, clases, secuencia y actividades (Mermaid + PNG) |
| 4. Base de datos | [`Fase4_Base_Datos/`](Fase4_Base_Datos/) | Script MySQL `system_hotel_db` y diccionario de datos |
| 5. Mockups | [`Fase5_Mockups/`](Fase5_Mockups/) | Prototipo web interactivo, con interfaz propia para móvil y tablet: [guía](Fase5_Mockups/README.md), [cambios](Fase5_Mockups/CHANGELOG.md) e [informe de hallazgos](Fase5_Mockups/INFORME.md) |
| 6. Desarrollo funcional | [`Fase6_Desarrollo_Funcional/`](Fase6_Desarrollo_Funcional/) | Aplicación Java de consola (`Sistema_hotel/`, JDK 17) y [API REST](Fase6_Desarrollo_Funcional/sistemahotel/README.md) (`sistemahotel/`, Spring Boot + MySQL) |
| Trazabilidad | [`docs/MATRIZ_TRAZABILIDAD.md`](docs/MATRIZ_TRAZABILIDAD.md) | Historia → requisito → regla → clase → tabla → pantalla |

La base común son las 14 historias de la Fase 1 y los requisitos RF-01 a RF-14 y reglas RN-01 a RN-15 del SRS.

El prototipo de la Fase 5 va más allá de esa base: propone cambios que **todavía no son requisitos** ni están en las versiones Java, los diagramas UML o la base de datos. Están descritos en el [Anexo E del SRS](Fase2_Requerimientos/SRS.md#anexo-e-propuestas-del-prototipo-de-la-fase-5) y en la [matriz de trazabilidad](docs/MATRIZ_TRAZABILIDAD.md).

## Abrir el prototipo

Haga doble clic en `Fase5_Mockups/index.html`. No requiere instalación. Abierto así es una demostración con datos ficticios: se elige con qué usuario entrar, sin clave. El inicio de sesión real está en la versión con backend ([Seguridad](#seguridad)).

Para abrirlo desde un teléfono en la misma red, vea [Probar en un celular](Fase5_Mockups/README.md#probar-en-un-celular).

Abierto así, los datos se guardan en el navegador. Para guardarlos en MySQL siga las tres secciones siguientes.

## Variables de entorno

Requisitos: Docker Desktop; el JDK 25 solo si ejecuta el backend con Maven (opción B de abajo). Todos los comandos parten de la raíz del proyecto.

Copie la plantilla y edite el archivo nuevo (cambie todos los textos que empiezan por `CAMBIAR`):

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
| `CORS_ORIGINS` | Backend | Otros orígenes autorizados a llamar a la API, sin `*` | Ninguno |
| `JWT_SECRET` | Backend | Secreto que firma los tokens (32 caracteres como mínimo) | El backend no arranca |
| `JWT_EXPIRATION_MINUTES` | Backend | Minutos que dura una sesión | El backend no arranca |
| `ADMIN_PASSWORD` | Backend | Clave inicial de `admin` (8 a 72 caracteres) | No arranca si aún no hay usuarios |
| `RECEPCION_PASSWORD` | Backend | Clave inicial de `recepcion` (8 a 72 caracteres) | No arranca si aún no hay usuarios |

En la plantilla, `DB_URL` y `DB_PASSWORD` apuntan al contenedor del Compose. Para usar otra base, cambie su puerto, usuario y clave en esas dos líneas y en `DB_USER`. Escriba los valores sin comillas y evite `$`, `\` y `#` en las claves.

## Ejecutar con base de datos

Hay dos formas. Las dos leen el mismo `.env` y publican la aplicación en `http://localhost:8080` (el `SERVER_PORT` del `.env`).

### Opción A: todo en Docker

Solo requiere Docker Desktop: la imagen compila el backend con su propio JDK 25. Desde la raíz:

```powershell
docker compose --env-file .env -f docker/docker-compose.yml --profile app up -d --build
```

Levanta la base de datos y, cuando está lista, el backend con los dos frontends ([`docker/Dockerfile`](docker/Dockerfile)). El backend corre sin privilegios de administrador y su puerto solo es accesible desde este equipo. Para apagar todo sin perder datos, use el mismo comando con `stop` en lugar de `up -d --build`.

### Opción B: base en Docker y backend con Maven

Útil para programar, porque el backend se reinicia solo con cada cambio. Requiere además el JDK 25.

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

## Seguridad

La API exige iniciar sesión. Con el backend encendido, ambas interfaces piden usuario y clave.

**Cómo funciona**

1. `POST /api/auth/login` con `{"username": "...", "password": "..."}` devuelve un JWT firmado con HS256 que lleva el usuario, el rol y el vencimiento. Un usuario inexistente, una clave errada o un usuario desactivado reciben el mismo mensaje.
2. El navegador guarda el token en `sessionStorage` (se borra al cerrar la pestaña) y lo envía en `Authorization: Bearer` en cada petición.
3. El servidor valida la firma y el vencimiento, y lee el rol y el estado del usuario en la base: desactivar un usuario o cambiar su rol aplica de inmediato.
4. Sin token válido la respuesta es `401`; sin permiso, `403`. Ante un `401` la interfaz vuelve al inicio de sesión.

Las claves se guardan solo como hash BCrypt en la tabla `app_users`, y ninguna respuesta las incluye. La sesión no usa cookies, por eso CSRF está desactivado. Son públicos únicamente el login y los archivos de las páginas (HTML, CSS y JavaScript).

| Operación | Administrador | Recepcionista |
| :--- | :---: | :---: |
| Consultar habitaciones, huéspedes, reservas, facturas y pagos | Sí | Sí |
| Registrar y editar huéspedes; reservas, estadías, facturas y pagos | Sí | Sí |
| Dejar disponible una habitación después de la limpieza | Sí | Sí |
| Crear, editar, cambiar tarifa o dar de baja habitaciones, y ponerlas en mantenimiento | Sí | No |
| Dar de baja huéspedes | Sí | No |
| Administrar usuarios (`/api/users`) | Sí | No |
| Cambiar configuración y catálogo de habitaciones del prototipo (`/api/state`) | Sí | No |

**Límite de intentos**

Después de 5 inicios de sesión fallidos en un minuto, desde la misma dirección IP o con el mismo usuario, el login responde `429 Too Many Requests` con la cabecera `Retry-After` (segundos que hay que esperar), incluso si la clave es correcta. Los ingresos correctos no cuentan. Es un freno temporal, no un bloqueo permanente: así nadie puede dejar una cuenta inservible. Está dentro de lo que pide [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b/authenticators) (limitar los intentos fallidos por cuenta).

**Content-Security-Policy**

Todas las respuestas llevan la cabecera `Content-Security-Policy` (definida en `SecurityConfig`). Es una segunda barrera contra la inyección de código (XSS): aunque se colara HTML en una página, el navegador solo ejecuta scripts servidos por el propio backend (ningún script en línea ni `eval`) y solo envía datos a la API del mismo servidor. Además, nadie puede mostrar la aplicación dentro de un `iframe`. Por eso las páginas no tienen `<script>` en línea: el arranque del prototipo está en `js/ui/theme-init.js` y `js/ui/start.js`. Los estilos en línea sí se permiten, porque no ejecutan código. Los únicos orígenes externos son las fuentes de Google.

**Usuarios iniciales y cómo cambiarlos**

La primera vez que arranca, si `app_users` está vacía, el backend crea `admin` (Administrador) y `recepcion` (Recepcionista) con las claves de `ADMIN_PASSWORD` y `RECEPCION_PASSWORD` del `.env`. Después esas variables ya no se leen: cambiarlas no cambia las claves.

Para cambiar una clave, crear usuarios o desactivarlos, entre como administrador en http://localhost:8080/ y use **Usuarios**. Si perdió la clave del administrador, borre las filas de `app_users` y reinicie el backend: se vuelven a crear las dos cuentas iniciales y se pierden las demás.

**Rotar `JWT_SECRET`**

Genere un secreto nuevo, reemplácelo en el `.env` y reinicie el backend. Todos los tokens emitidos dejan de servir y cada persona debe ingresar de nuevo. Hágalo si el `.env` pudo quedar expuesto.

```powershell
openssl rand -base64 48
```

Si PowerShell no encuentra `openssl`, ejecútelo en Git Bash.

## Limitaciones conocidas

- **Las reglas de negocio del prototipo (Fase 5) siguen en el navegador.** `/api/state` exige sesión y a recepción le impide cambiar la configuración y el catálogo de habitaciones, pero con su token podría alterar llamando a la API el resto del documento, incluidas facturas y auditoría.
- **La API no usa HTTPS.** Por eso escucha por defecto en `127.0.0.1`; para abrirla a la red, póngala detrás de un túnel o proxy con HTTPS.
- **El límite de intentos vive en la memoria del backend:** se reinicia al reiniciarlo. Detrás de un túnel o proxy todos los visitantes comparten IP, y por tanto el mismo cupo.
- Cerrar sesión borra el token del navegador, pero el servidor no lo revoca: sigue valiendo hasta que vence.
- Las claves de demostración de versiones anteriores siguen visibles en el historial de Git. No las reutilice.
- Volver a cargar el script SQL borra la base, incluidas `app_state` y `app_users`. Reinicie el backend después.
