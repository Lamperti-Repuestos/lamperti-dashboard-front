// Menú de Miguelito 2.0. Cada entrada junta una o más pantallas (si son varias, se ven como pestañas).
// Para agregar una pantalla: sumarla acá, en el grupo del trabajo al que pertenece.
export const MENU = [
  { id: 'hoy', nombre: 'Hoy', icono: '🏠', entradas: [{ nombre: 'Hoy', vistas: [['resumen', 'Resumen']] }] },
  { id: 'vender', nombre: 'Vender', icono: '🛒', entradas: [
    { nombre: 'Mostrador', vistas: [['mostrador', 'Ventas de mostrador']] },
    { nombre: 'Presupuestos Fiat', vistas: [['presupuestofiat', 'Presupuestos Fiat']] },
    { nombre: 'Publicaciones', vistas: [['publications', 'Todas'], ['experiencia', 'Problemas de experiencia']] },
    { nombre: 'Publicar', vistas: [['altarapida', 'Alta rápida (celular)'], ['publicador', 'Publicador masivo']] },
  ] },
  { id: 'despachar', nombre: 'Despachar', icono: '📦', entradas: [
    { nombre: 'Para separar', vistas: [['picking', 'Para separar']] },
    { nombre: 'Embalaje', vistas: [['control', 'Embalaje']] },
    { nombre: 'Full', vistas: [['full', 'Gestión'], ['pedidos', 'Envío'], ['ventasfull', 'Ventas']] },
    { nombre: 'Insumos', vistas: [['logistica', 'Logística']] },
  ] },
  { id: 'facturar', nombre: 'Facturar', icono: '🧾', entradas: [
    { nombre: 'Ventas de ML', vistas: [['facturacionventas', 'Facturar ventas']] },
    { nombre: 'Facturas emitidas', vistas: [['historicofacturas', 'Por factura'], ['historicoproductos', 'Por producto']] },
  ] },
  { id: 'comprar', nombre: 'Comprar', icono: '🚚', entradas: [
    { nombre: 'Pedidos', vistas: [['pedidor', 'Pedidor']] },
    { nombre: 'Recepción', vistas: [['cotejo', 'Cotejo Packing List'], ['controlremitos', 'Control de remitos'], ['facturasestado', 'Estado de facturas']] },
    { nombre: 'Devoluciones a proveedores', vistas: [['devoluciones', 'Devoluciones a proveedores']] },
  ] },
  { id: 'stockprecios', nombre: 'Stock y precios', icono: '🏷️', entradas: [
    { nombre: 'Stock', vistas: [['stock', 'Stock']] },
    { nombre: 'Precios', vistas: [['preciosproveedor', 'Desactualizados'], ['precioadicional', 'Adicional']] },
  ] },
  { id: 'postventa', nombre: 'Postventa', icono: '💬', entradas: [{ nombre: 'Reclamos', vistas: [['postventa', 'Postventa']] }] },
  { id: 'numeros', nombre: 'Números', icono: '📊', entradas: [
    { nombre: 'Resultados', vistas: [['metricas', 'Métricas'], ['margenes', 'Márgenes'], ['costos', 'Costos'], ['publicidad', 'Publicidad']] },
  ] },
]

// Siempre a mano, en la barra de arriba
export const ARRIBA = [['notas', 'Notas', '📌'], ['subagente', 'Asistente', '🤖']]

// Otras palabras con las que alguien puede buscar una pantalla
const SINONIMOS = {
  resumen: 'hoy inicio objetivo ticket alertas', mostrador: 'posnet clover tarjeta cobro facturar notita nueva venta',
  presupuestofiat: 'catalogo fiat tren delantero patente chasis cotizar numero original',
  publications: 'publicacion pausar activar mercado libre', experiencia: 'reputacion problemas', altarapida: 'publicar foto celular',
  publicador: 'publicar masivo expoyer', picking: 'separar picking faltante preparar', control: 'embalar etiquetas imprimir',
  full: 'full deposito', pedidos: 'envio full', ventasfull: 'ventas full', logistica: 'cajas bolsas cinta insumos',
  facturacionventas: 'facturar mercado libre pendientes', historicofacturas: 'buscar factura cliente historial', historicoproductos: 'buscar producto vendido historial',
  pedidor: 'pedir proveedor planilla comprar', cotejo: 'packing list recepcion', controlremitos: 'remito', facturasestado: 'facturas de proveedores compras',
  devoluciones: 'devolver fallado garantia estante', stock: 'discrepancias quiebre', preciosproveedor: 'aumento lista precio viejo', precioadicional: 'recargo integracion precio',
  postventa: 'reclamo devolucion comprador mensaje', metricas: 'mas vendidos ranking', margenes: 'ganancia perdida flex mensajeria', costos: 'comisiones cargos',
  publicidad: 'ads campañas', notas: 'anotar archivos', subagente: 'asistente robot preguntar',
}

export const ENTRADA_DE = {}
export const PANTALLAS = []
for (const grupo of MENU) {
  for (const entrada of grupo.entradas) {
    for (const [id, nombre] of entrada.vistas) {
      ENTRADA_DE[id] = { grupo, entrada }
      PANTALLAS.push({ id, nombre: entrada.vistas.length > 1 ? `${entrada.nombre}: ${nombre}` : entrada.nombre, grupo: grupo.nombre, claves: `${nombre} ${SINONIMOS[id] || ''}` })
    }
  }
}
for (const [id, nombre] of ARRIBA) PANTALLAS.push({ id, nombre, grupo: '', claves: SINONIMOS[id] || '' })

export const normal = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// Cada palabra tiene que ser el comienzo de alguna palabra de la pantalla. Primero las que coinciden por el nombre.
export function buscarPantallas(texto) {
  const palabras = normal(texto).split(/\s+/).filter(Boolean)
  if (!palabras.length) return []
  const en = (donde) => { const t = normal(donde).split(/[^a-z0-9]+/); return palabras.every((p) => t.some((x) => x.startsWith(p))) }
  return PANTALLAS.map((p) => ({ p, puntos: en(p.nombre) ? 2 : en(`${p.nombre} ${p.grupo} ${p.claves}`) ? 1 : 0 }))
    .filter((x) => x.puntos).sort((a, b) => b.puntos - a.puntos).slice(0, 5).map((x) => x.p)
}
