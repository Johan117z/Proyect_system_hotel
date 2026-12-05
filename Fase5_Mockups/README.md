# Gran Continental · Prototipo de gestión hotelera (Fase 5)

Aplicación web de demostración en HTML, CSS y JavaScript sin dependencias ni paso de compilación.
**Todos los datos son ficticios.**

## Cómo abrirla

Abra `index.html` con doble clic (`file://`). No requiere servidor ni instalación.

- Los datos se guardan en `localStorage` del navegador (clave `gc_state_v3`); la sesión, en `sessionStorage` (`gc_session_v2`). Los datos del prototipo anterior (`gc_state_v2`) no se migran.
- Las tipografías web (Fraunces e Inter) se cargan de Google Fonts si hay conexión; sin ella se usan Georgia y la fuente del sistema.
- `Restablecer demo` (solo administrador, con confirmación) reconstruye los datos de ejemplo con fechas relativas a hoy.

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
| Usuarios, Tarifas y configuración, Auditoría | Sí | No |
| Reporte de ocupación del día | Sí | Sí |
| Reportes completos y exportación CSV | Sí | No |
| Restablecer la demostración | Sí | No |

## Reglas de negocio

**Habitaciones.** Estados Disponible, Ocupada, Limpieza y Mantenimiento. El mantenimiento tiene desde, hasta (ambos inclusive) y motivo, y solo bloquea dentro de ese rango. El check-out deja la habitación en Limpieza; «Marcar lista» la devuelve a Disponible.

**Disponibilidad.** Los rangos son semiabiertos `[entrada, salida)`: el día de salida queda libre. La salida debe ser posterior a la entrada y la entrada no puede ser anterior a hoy. Solo bloquean las reservas Pendiente y En estadía. «Disponibilidad en las fechas» y «Estado hoy» se muestran por separado.

**Reservas.** Pendiente, En estadía, Finalizada, Cancelada (con motivo) y No-show. Una pendiente con entrada pasada se marca Vencida y genera alerta. Solo se editan las pendientes. El número de huéspedes no puede superar la capacidad.

**Integridad.** No se elimina un registro con dependencias: el botón queda deshabilitado con el motivo y se ofrece «Desactivar». Toda acción destructiva pide confirmación.

**Cuenta de la estadía.** Alojamiento noche por noche, cargo extra (una vez por estadía), servicios, impuestos y pagos. Se muestran siempre **Consumido a hoy** (noches iniciadas, cargo extra y servicios hasta hoy), **Proyectado a la salida** y **Saldo** (proyectado menos pagos). Tarifa e impuestos quedan congelados en el check-in.

**Check-out y facturación.** Se revisa la cuenta antes de confirmar. Por defecto exige todo facturado y saldo en cero. La salida anticipada recalcula las noches o cobra lo reservado, según la política. Las facturas no se modifican: solo se anulan con motivo y se conservan. Un consumo posterior genera una factura complementaria. Estados: Emitida, Pagada parcial, Pagada y Anulada. Los pagos pertenecen a la cuenta y se aplican a las facturas vigentes de la más antigua a la más reciente.

**Indicadores.** Ocupación = habitaciones ocupadas / operativas (sin mantenimiento). «Por cobrar» separa el saldo de facturas y las cuentas abiertas.

## Estructura

```
index.html
css/        tokens.css · app.css · print.css
js/config/  parámetros y matriz de permisos
js/data/    repositorio único (repository.js) y datos de demostración
js/domain/  reglas de negocio, sin acceso al DOM
js/ui/      componentes y pantallas
tests/
```

Para conectar un backend, se reemplaza `js/data/repository.js` y las validaciones de `js/domain/` se trasladan al servidor.

## Pruebas

Reglas de negocio y datos de demostración (requiere Node):

```powershell
node --test tests/rules.test.js tests/seed.test.js
```

Contraste de los colores:

```powershell
node tests/contrast.js
```

**Interfaz.** Playwright no está instalado en el equipo donde se desarrolló, así que la interfaz se revisa así:

1. Abra `index.html`, restablezca la demo, pegue `tests/ui-check.js` en la consola y ejecute `await uiCheck()` a 1280, 1024 y 768 px.
2. Ingrese como `recepcion`: no deben aparecer Usuarios, Tarifas ni Auditoría, y las acciones de administrador deben verse deshabilitadas.
3. En Disponibilidad consulte un rango que empiece el día en que sale una estadía: la habitación debe aparecer disponible.
4. En Calendario haga clic en un espacio libre y cree una reserva.
5. En Estadías haga un check-out anticipado: sin pago debe bloquearse; con pago debe finalizar y dejar la habitación en Limpieza.
6. Presione `Ctrl+K` y busque un huésped.
7. En Facturación imprima una factura y revise la vista previa y la leyenda.
8. Reduzca la ventana a menos de 768 px: el menú se abre como panel lateral y las tablas pasan a tarjetas.

## Relación con las demás fases

Este prototipo es una propuesta de evolución. El SRS v2.0 define una aplicación Java de consola, y los documentos de las fases 2, 4 y 6 **no se actualizaron**. Principales diferencias:

| SRS | En este prototipo |
| :--- | :--- |
| RN-09 | El check-out exige saldo en cero por defecto; la exigencia es configurable |
| RN-11 | La cuenta liquida noche por noche, admite salida anticipada, noches excedidas e impuestos configurables |
| RN-12 | Las facturas se anulan con motivo y puede haber varias por estadía (complementarias) |
| Estados | Limpieza y Mantenimiento van separados; se agrega No-show |

La visualización inicial en Figma está enlazada en [Mockup Hotel.md](Mockup%20Hotel.md).
