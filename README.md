# Proyect_system_hotel

Sistema de Gestión Hotelera — Análisis y Desarrollo de Software (ficha 3239188), SENA.

**Aprendices:** Mateo Esteban Ramírez Garzón · Johan Andrés Liñán Esquivel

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
