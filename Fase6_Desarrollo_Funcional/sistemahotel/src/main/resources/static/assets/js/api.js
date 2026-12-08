/* Conexión con la API REST. La sirve el mismo Spring Boot, así que usa rutas relativas.
   Toda respuesta llega en el wrapper { success, data, error, meta } */
import { session } from './session.js';

// La app decide qué hacer si el token vence (volver al inicio de sesión); así este módulo no depende de ella
let onUnauthorized = () => {};
export function setUnauthorizedHandler(handler) { onUnauthorized = handler; }

export class ApiError extends Error {
  constructor(message, status, code, details) { super(message); this.status = status; this.code = code; this.details = details || null; }
}
export async function api(method, path, body) {
  let resp;
  try {
    resp = await fetch(`/api${path}`, {
      method,
      headers: Object.assign(body ? { 'Content-Type': 'application/json' } : {},
        session ? { Authorization: `Bearer ${session.token}` } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new ApiError(`No hay conexión con la API (${location.origin}). Verifique que el backend esté encendido.`, 0, 'NETWORK');
  }
  let json = null;
  try { json = await resp.json(); } catch (e) { /* respuesta sin cuerpo JSON */ }
  // Token vencido, alterado o de un usuario desactivado: se vuelve al inicio de sesión
  if (resp.status === 401 && path !== '/auth/login') onUnauthorized('Su sesión terminó. Ingrese de nuevo.');
  if (!resp.ok || !json || !json.success) {
    const er = json && json.error;
    throw new ApiError(er ? er.message : `Error HTTP ${resp.status}`, resp.status, er && er.code, er && er.details);
  }
  return json.data;
}
