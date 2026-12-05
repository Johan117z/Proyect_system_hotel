/* Configuración de la aplicación y valores iniciales de "Tarifas y configuración".
   Todo lo normativo (impuestos, facturación electrónica, reporte de extranjeros, protección de datos)
   es un PARÁMETRO EDITABLE marcado con [Citar fuente aquí]; nada de aquí debe leerse como norma vigente. */
(function (root) {
'use strict';
const GC = root.GC = root.GC || {};

GC.config = {
  // Muestra las credenciales de prueba y el botón "Restablecer demo". Póngalo en false fuera de una demostración.
  DEMO_MODE: true,
  STORAGE_KEY: 'gc_state_v4',
  SESSION_KEY: 'gc_session_v2',
  HOTEL: 'Gran Continental',
  MAX_AMOUNT: 99999999.99,          // límite de las columnas DECIMAL(10,2) del modelo
  MAX_YEARS_AHEAD: 2,
  MAX_STAY_NIGHTS: 365,
  METODOS_PAGO: ['Efectivo', 'Tarjeta', 'Transferencia'],
  // SUPUESTOS DE DISEÑO (no son norma): rangos que puede elegir el administrador en "Capacidad del hotel".
  // El número de habitación es piso × 100 + consecutivo, por eso un piso admite máximo 99.
  LIMITES: { pisos: [1, 30], habitacionesPorPiso: [1, 99], capacidadMaxima: [1, 12] }
};

GC.defaultSettings = () => ({
  capacidad: { pisos: 4, habitacionesPorPiso: 12, capacidadMaxima: 6 },
  tiposHabitacion: [
    { nombre: 'Sencilla', capacidad: 1, tarifa: 120000, permiteCargoExtra: false, cargoExtra: 0, cargoExtraConcepto: '' },
    { nombre: 'Doble', capacidad: 2, tarifa: 200000, permiteCargoExtra: false, cargoExtra: 0, cargoExtraConcepto: '' },
    { nombre: 'Suite', capacidad: 4, tarifa: 350000, permiteCargoExtra: true, cargoExtra: 50000, cargoExtraConcepto: 'Cargo extra de Suite' }
  ],
  // Desactivados y en 0 % a propósito: la tarifa, la base y las exenciones deben validarse. [Citar fuente aquí]
  impuestos: [
    { id: 1, nombre: 'Impuesto sobre alojamiento (validar)', tasa: 0, activo: false, aplica: ['alojamiento', 'cargo'] },
    { id: 2, nombre: 'Impuesto sobre servicios (validar)', tasa: 0, activo: false, aplica: ['servicio'] }
  ],
  servicios: [
    { id: 1, nombre: 'Lavandería', precio: 30000, activo: true },
    { id: 2, nombre: 'Desayuno', precio: 25000, activo: true },
    { id: 3, nombre: 'Minibar', precio: 18000, activo: true },
    { id: 4, nombre: 'Parqueadero (día)', precio: 15000, activo: true },
    { id: 5, nombre: 'Transporte al aeropuerto', precio: 60000, activo: true }
  ],
  politicas: {
    salidaAnticipada: 'recalcular',   // 'recalcular' noches | 'cobrar' lo reservado
    exigirSaldoCero: true,            // check-out solo con la cuenta facturada y en cero
    exigirConsentimiento: true,       // [Citar fuente aquí]
    avisoMigratorio: true,            // [Citar fuente aquí]
    minutosInactividad: 15
  },
  tiposDocumento: ['CC', 'CE', 'Pasaporte', 'Otro'],
  textos: {
    consentimiento: 'El huésped autoriza el tratamiento de sus datos personales. [Citar fuente aquí]',
    avisoExtranjero: 'Huésped extranjero: verifique si debe reportarse ante la autoridad migratoria y en qué plazo. [Citar fuente aquí]',
    leyendaFactura: 'Documento interno de demostración, no es factura electrónica. [Citar fuente aquí]'
  }
});
})(typeof window !== 'undefined' ? window : globalThis);
