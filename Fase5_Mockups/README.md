# Gran Continental · Prototipo de gestión hotelera (Fase 5)

Aplicación web de demostración en HTML, CSS y JavaScript sin dependencias ni paso de compilación.
**Todos los datos son ficticios.**

## Cómo abrirla

Abra `index.html` con doble clic (`file://`). No requiere servidor ni instalación.

- Los datos se guardan en `localStorage` del navegador (clave `gc_state_v5`); la sesión, en `sessionStorage` (`gc_session_v2`); la preferencia de tema, en `gc_theme`. Los datos guardados por versiones anteriores del prototipo no se migran.
- Si la página la sirve la API de la Fase 6 en `http://localhost:8080/app`, los datos se guardan en MySQL, como un solo documento JSON en la tabla `app_state`, y no en `localStorage`. Las tablas relacionales no se usan y las reglas se siguen validando en el navegador.
- Las tipografías web (Fraunces e Inter) se cargan de Google Fonts si hay conexión; sin ella se usan Georgia y la fuente del sistema.
- `Restablecer demo` (solo administrador, con confirmación) reconstruye los datos de ejemplo (40 habitaciones en 4 pisos, todo ficticio) con fechas relativas a hoy.

## Credenciales de demostración

| Usuario | Clave | Rol |
| :--- | :--- | :--- |
| `admin` | `admin123` | Administrador |
| `recepcion` | `recep123` | Recepcionista |

Aparecen en el bloque «Modo demostración» del inicio de sesión. Se ocultan con `DEMO_MODE: false` en `js/config/config.js`.
La autenticación es de demostración: ocurre en el navegador y las claves quedan en texto plano. **No la use con datos reales.**

## Matriz de roles

Se edita en un solo archivo, `js/config/permissions.js`, y la aplican las reglas y la interfaz.

| Acción | Administrador | Recepcionista |
| :--- | :---: | :---: |
| Crear, editar, desactivar y eliminar habitaciones | Sí | No |
| Pasar una habitación de Limpieza a Disponible | Sí | Sí |
| Registrar y editar huéspedes | Sí | Sí |
| Desactivar y eliminar huéspedes | Sí | No |
| Crear, editar y cancelar reservas | Sí | Sí |
| Check-in, check-out y servicios | Sí | Sí |
| Emitir facturas y registrar pagos | Sí | Sí |
| Anular servicios y facturas | Sí | No |
| Ver totales de ingresos y saldos de todo el hotel | Sí | No |
| Usuarios, Tarifas y configuración, Auditoría | Sí | No |
| Reporte de ocupación del día | Sí | Sí |
| Reportes completos y exportación CSV | Sí | No |
| Restablecer la demostración | Sí | No |

La recepción no ve Facturado, Recaudado, Anulado ni saldos globales, ni en el Panel ni en Facturación. En su lugar ve **su turno** (lo que ella misma recibió hoy, por método) y **las facturas que emitió**. Dentro de la cuenta de una estadía sí ve las cifras y facturas de esa cuenta, porque las necesita para cobrar.

## Reglas de negocio

**Habitaciones.** Estados Disponible, Ocupada, Limpieza y Mantenimiento. El mantenimiento tiene desde, hasta (ambos inclusive) y motivo, y solo bloquea dentro de ese rango. El check-out deja la habitación en Limpieza; «Marcar lista» la devuelve a Disponible. El número es `piso × 100 + consecutivo`: el piso se elige de una lista y se sugiere el primer número libre. Capacidad, tarifa y cargo extra se heredan del tipo; cada uno puede sobrescribirse de forma explícita y la pantalla señala los valores propios.

**Capacidad del hotel (supuestos de diseño, no son norma ni dato del hotel).** El administrador define tres límites dentro de estos rangos (`LIMITES` en `js/config/config.js`):

| Parámetro | Rango permitido | Valor de la demo |
| :--- | :---: | :---: |
| Número de pisos | 1 a 30 | 4 |
| Habitaciones máximas por piso | 1 a 99 | 12 |
| Capacidad máxima por habitación | 1 a 12 | 6 |

El tope de 99 habitaciones por piso viene del esquema de numeración. No se puede bajar un límite por debajo de lo que ya existe.

**Disponibilidad.** Los rangos son semiabiertos `[entrada, salida)`: el día de salida queda libre. La salida debe ser posterior a la entrada y la entrada no puede ser anterior a hoy. Solo bloquean las reservas Pendiente y En estadía. «Disponibilidad en las fechas» y «Estado hoy» se muestran por separado.

**Reservas.** Pendiente, En estadía, Finalizada, Cancelada (con motivo) y No-show. Una pendiente con entrada pasada se marca Vencida y genera alerta. Solo se editan las pendientes. El número de huéspedes no puede superar la capacidad. Si el titular ya tiene otra reserva en fechas que se cruzan, se avisa y solo se guarda tras confirmar. Filtros rápidos: Hoy (llegadas y salidas del día), Próximas y Vencidas.

**Integridad.** No se elimina un registro con dependencias: el botón queda deshabilitado con el motivo y se ofrece «Desactivar». Toda acción destructiva pide confirmación.

**Cuenta de la estadía.** Alojamiento noche por noche, cargo extra (una vez por estadía), servicios, impuestos y pagos. Se muestran **Consumido a hoy**, **Proyectado a la salida**, **Saldo a hoy** y **Saldo a la salida**. «Consumido a hoy» son las noches ya transcurridas (la primera cuenta desde el check-in), el cargo extra y los servicios registrados hasta hoy. Tarifa e impuestos quedan congelados en el check-in.

**Facturación (decisión documentada).**
- Por defecto una factura incluye **solo lo consumido a la fecha**.
- Se permite emitir antes, pero queda rotulada **«Factura anticipada»**.
- Regla de ajuste: ninguna factura se modifica. Si la estadía cambia, un administrador la anula con motivo y se emite una nueva. Mientras una factura anticipada vigente incluya noches no usadas, la salida anticipada no puede recalcularlas.
- Un consumo posterior genera una factura complementaria. Estados: Emitida, Pagada parcial, Pagada y Anulada. Los pagos pertenecen a la cuenta y se aplican a las facturas vigentes de la más antigua a la más reciente.

**Cifras de dinero.** Panel, Facturación y Reportes usan el mismo cálculo (`js/domain/billing.js`):

| Cifra | Definición |
| :--- | :--- |
| Facturado | Suma de las facturas vigentes |
| Recaudado en facturas | Pagos aplicados a esas facturas |
| Saldo de facturas | Facturado − Recaudado en facturas |
| Anticipos sin facturar | Dinero recibido que aún no está aplicado a una factura vigente |
| Cuentas abiertas | Cargos proyectados sin facturar, menos lo recibido sin aplicar |
| Pagos recibidos (Reportes) | Dinero que entró en el rango, por fecha de pago |

**Check-out.** Se revisa la cuenta antes de confirmar. Por defecto exige todo facturado y saldo en cero. El cobro (o la devolución) puede dividirse en varios métodos; una devolución debe sumar exactamente el saldo a favor. La salida anticipada recalcula las noches o cobra lo reservado, según la política.

**Auditoría.** Registra las ediciones con valor anterior → nuevo, los intentos denegados y los inicios de sesión fallidos (nunca la clave). Se filtra por texto, usuario, acción y rango de fechas, y conserva los 2.000 registros más recientes.

**Indicadores.** Ocupación = habitaciones ocupadas / operativas (sin mantenimiento).

## Tema claro y oscuro

La bombilla de la barra superior y del inicio de sesión cambia el tema: encendida es claro, apagada es oscuro. La elección se guarda; si nunca se eligió, se sigue `prefers-color-scheme`. Con `prefers-reduced-motion` el cambio es instantáneo. El revelado circular usa View Transitions; en navegadores sin esa función hay un fundido. Lo impreso sale siempre en tema claro.

## Versión móvil

La misma base de código y las mismas reglas de negocio; en pantallas pequeñas cambian la navegación y la forma de presentar cada módulo.

### Puntos de quiebre

| Ancho | Interfaz |
| :--- | :--- |
| Menos de 600 px (móvil) | Barra inferior, barra superior compacta, tarjetas, hojas inferiores y botón flotante |
| 600 a 1023 px (tablet) | Barra lateral como riel de iconos, tablas con menos columnas y controles táctiles |
| 1024 px o más (escritorio) | Sin cambios respecto de la versión anterior |

### Patrones

- **Navegación:** Panel, Reservas, Estadías, Habitaciones y «Más» (el resto, según el rol). La búsqueda se abre a pantalla completa; el menú de usuario muestra el rol, cierra la sesión y, solo al administrador, restablece la demo con confirmación.
- **Hojas inferiores:** los diálogos y los menús «⋯» se abren desde abajo; los folios, la factura y la búsqueda ocupan toda la pantalla. El botón «atrás» del teléfono cierra la hoja (historial del navegador, compatible con `file://`).
- **Listas:** las tablas pasan a tarjetas con los datos principales, un estado con ícono y texto, una acción principal y el resto en «⋯». Los filtros son una búsqueda, chips rápidos y una hoja «Filtros».
- **Listas desplegables:** en móvil y tablet una lista propia reemplaza a `datalist`: tiene búsqueda y desplazamiento propios y se cierra al tocar fuera. La de habitaciones ofrece solo las disponibles y explica las demás.
- **Sin hover:** los botones bloqueados muestran el motivo escrito y las «i» abren la definición al tocar.
- **Entradas:** letra de 16 px, teclados de teléfono e importes, selector de fecha nativo, medios de pago como botones y pago dividido. Teléfonos y correos son enlaces `tel:` y `mailto:`.
- **Calendario:** vista «Día» por defecto (cambia con botones o deslizando) y vista «Semana» con la columna de habitación fija y desplazamiento dentro de su caja.
- **Administración:** Usuarios, Tarifas y configuración, Auditoría y Reportes funcionan en el teléfono, simplificados y orientados a la lectura.
- **Táctil y accesibilidad:** controles de 44 × 44 px como mínimo (recomendación de diseño táctil; WCAG 2.2 AA pide 24 px), zonas seguras, alturas en `dvh` y tamaños de letra en `rem`.

Los estilos móviles están en `css/mobile.css`, dentro de media queries; las pantallas de teléfono, en `js/ui/mobile/`.

### Probar en un celular

Con `file://` no es práctico en un teléfono: sirva la carpeta desde el computador (requiere Python) con ambos equipos en la misma red Wi-Fi. Reemplace `DIRECCION_IP` por la dirección IPv4 del adaptador Wi-Fi (`ipconfig`) y ejecute desde la raíz del repositorio:

```powershell
python -m http.server 8000 --bind DIRECCION_IP --directory Fase5_Mockups
```

En el celular abra `http://DIRECCION_IP:8000`. Si no carga, permita Python en el firewall de Windows para ese tipo de red. Mientras el servidor esté encendido, cualquier equipo de la red puede ver la carpeta: úselo solo en redes de confianza y apáguelo con `Ctrl+C`. Si después de un cambio el celular muestra la versión anterior, ábrala en una pestaña privada. Los datos que se cambien allí quedan solo en el celular.

### Límites conocidos

- La verificación automática es una emulación en Chrome sin ventana. En un teléfono real solo se hizo una prueba informal, de la que salió la corrección 3.1.1, confirmada después en ese equipo. **No se probó** en Safari de iOS, en Firefox, con el motor WebKit, con lectores de pantalla móviles (TalkBack, VoiceOver), ni de forma sistemática el teclado virtual, la muesca o la barra de gestos.
- En la vista «Semana» del calendario los nombres largos se recortan dentro de las barras; el nombre completo está en la vista «Día» y al tocar la barra.
- Las filas de chips se desplazan en horizontal dentro de su caja: la última opción puede quedar parcialmente a la vista.
- Los rótulos de la barra inferior no crecen más allá de 12 px al ampliar el texto.
- El botón flotante puede cubrir parte de la lista mientras se desplaza; al final hay espacio reservado para que nada quede debajo.
- Con el texto al 200 %, en tablet y escritorio las tablas anchas se desplazan dentro de su caja.
- El escritorio se ve igual con el tamaño de letra por defecto (16 px). Como las letras pasaron a `rem`, ahora también responde si la persona elige otro tamaño en el navegador.

### Mejora futura

La instalación como aplicación (manifiesto, service worker y uso sin conexión) requiere servir la aplicación por HTTPS junto con un backend; con `file://` no funciona y no se incluyó.

## Estructura

```
index.html
css/        tokens.css · app.css · mobile.css · print.css
js/config/  parámetros y matriz de permisos
js/data/    repositorio único (repository.js) y datos de demostración
js/domain/  reglas de negocio, sin acceso al DOM
js/ui/      componentes y pantallas (mobile/: navegación y pantallas del teléfono)
capturas-movil/  capturas a 390 × 844 para revisión
tests/
```

Para conectar un backend, se reemplaza `js/data/repository.js` y las validaciones de `js/domain/` se trasladan al servidor.

## Pruebas

Reglas de negocio, datos de demostración y contraste (requiere Node):

```powershell
node --test tests/rules.test.js tests/seed.test.js
```

Contraste de los colores en ambos temas:

```powershell
node tests/contrast.js
```

Interfaz sobre `file://` con Chrome o Edge sin ventana (requiere Node 22 o posterior; si el navegador está en otra ruta, defina `CHROME_PATH`):

```powershell
node tests/browser.js
```

Recorre los flujos y revisa desbordes, texto cortado y tamaño de controles con ambos roles y temas a 1280, 1024, 768 y 375 px. Con `--capturas CARPETA` guarda imágenes. La misma revisión puede hacerse a mano pegando `tests/ui-check.js` en la consola y ejecutando `await uiCheck()`.

Versión móvil sobre `file://`: ocho tamaños de pantalla (de 360 × 640 a 1024 × 768), texto al 200 %, ambos roles y temas, y flujos completos con toques simulados:

```powershell
node tests/mobile.js
```

Revisa desplazamiento horizontal, texto cortado, controles menores de 44 px, campos sin etiqueta, importes abreviados y errores de consola. Con `--capturas capturas-movil` regenera las imágenes.

## Pendiente de validación normativa [Citar fuente aquí]

En las pantallas operativas estos puntos se muestran como «Pendiente de validación normativa». Todos son parámetros editables; ninguno debe leerse como norma vigente.

| Tema | Dónde | Fuente |
| :--- | :--- | :--- |
| Impuestos: tarifas, base y exenciones | Tarifas y configuración; cuenta de la estadía; factura | [Citar fuente aquí] |
| Consentimiento de tratamiento de datos personales | Texto y exigencia; formulario de huésped | [Citar fuente aquí] |
| Reporte de huéspedes extranjeros | Aviso y activación; huéspedes | [Citar fuente aquí] |
| Facturación electrónica (DIAN) y leyenda de la factura | Vista e impresión de la factura | [Citar fuente aquí] |
| Devolución de anticipos | Reserva cancelada o No-show con anticipo | [Citar fuente aquí] |

## Relación con las demás fases

Este prototipo es una propuesta de evolución. El SRS (v2.2) recoge sus diferencias como propuestas en el [Anexo E](../Fase2_Requerimientos/SRS.md#anexo-e-propuestas-del-prototipo-de-la-fase-5), sin cambiar los requisitos, y los diagramas UML (fase 3), la base de datos (fase 4) y las aplicaciones Java (fase 6) **no las incorporan**. Principales diferencias:

| SRS | En este prototipo |
| :--- | :--- |
| RN-09 | El check-out exige saldo en cero por defecto; la exigencia es configurable |
| RN-11 | La cuenta liquida noche por noche, admite salida anticipada, noches excedidas e impuestos configurables |
| RN-12 | Las facturas se anulan con motivo y puede haber varias por estadía (complementarias y anticipadas) |
| Estados | Limpieza y Mantenimiento van separados; se agrega No-show |

Cambios conceptuales que el SRS tendría que recoger:

| Tema | Cambio |
| :--- | :--- |
| Configuración del hotel | Nuevos parámetros: pisos, habitaciones por piso y capacidad máxima, con la regla de no reducir por debajo de lo existente |
| Habitación | El número se deriva del piso; capacidad, tarifa y cargo extra se heredan del tipo con sobrescritura marcada |
| Pago | Registra qué usuario lo recibió; un check-out puede generar varios pagos o devoluciones |
| Factura | Registra quién la emitió; se agrega el tipo Anticipada con su regla de ajuste |
| Indicadores de dinero | Se separan Facturado, Recaudado en facturas, Saldo, Anticipos sin facturar y Cuentas abiertas |
| Roles | Nuevo permiso para ver totales del hotel; la recepción se limita a su turno y sus facturas |
| Reserva | Aviso y confirmación ante solape del mismo titular |
| Auditoría | Valor anterior → nuevo, intentos denegados, inicios fallidos y filtros |
| Interfaz (requisito no funcional) | Tema claro y oscuro con preferencia persistente, contraste AA en ambos e impresión en claro |

La visualización inicial en Figma está enlazada en [Mockup Hotel.md](Mockup%20Hotel.md).
