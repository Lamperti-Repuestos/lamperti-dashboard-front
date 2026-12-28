// Sistema de alertas del Resumen.
//
// Para AGREGAR una alerta nueva:
//   1. Si el dato ya viene de una fuente de FUENTES, sumá una entrada a ALERTAS y listo.
//   2. Si el dato sale de otro endpoint, sumá antes la fuente a FUENTES (url + cada cuánto se refresca).
//   3. Si hace falta una sección nueva, sumala a GRUPOS.
// No hay que tocar ningún componente.

// De dónde salen los datos. Cada fuente se pide sola y se refresca sola.
export const FUENTES = {
  dia: { url: '/resumen-dia', cadaMs: 300000 },
  experiencia: { url: '/ml/experiencia/resumen', cadaMs: 120000 },
  precios: { url: '/precios-proveedor/resumen', cadaMs: 600000 },
}

// Secciones, en el orden en que se muestran. Una sección sin alertas visibles no aparece.
export const GRUPOS = [
  { id: 'operacion', titulo: 'Operación del día' },
  { id: 'postventa', titulo: 'Postventa' },
  { id: 'publicaciones', titulo: 'Publicaciones' },
  { id: 'precios', titulo: 'Precios' },
]

// Gravedad: define color y orden dentro de la sección (la más grave primero).
export const GRAVEDAD = {
  critica: { orden: 0, etiqueta: 'Crítica' },
  atencion: { orden: 1, etiqueta: 'Atención' },
  neutra: { orden: 2, etiqueta: 'Sin novedades' },
}

const plural = (n, uno, varios) => (n === 1 ? uno : varios)

// Cada alerta:
//   id        único y estable
//   grupo     id de GRUPOS
//   fuente    clave de FUENTES de donde saca los datos
//   titulo    texto de la tarjeta (string o función de los datos de la fuente)
//   valor     función(datos) -> número a mostrar
//   gravedad  'critica' | 'atencion' cuando valor > 0 (si no, queda neutra). También puede ser función(valor, datos)
//   detalle   (opcional) función(valor, datos) -> línea chica debajo del título
//   visible   (opcional) función(datos) -> false para ocultarla
//   destino   (opcional) vista a la que lleva al tocarla
export const ALERTAS = [
  {
    id: 'pendientes-separar',
    grupo: 'operacion',
    fuente: 'dia',
    titulo: 'Unidades pendientes de separar',
    valor: (d) => d.total_pendiente_separar,
    gravedad: 'atencion',
    destino: 'picking',
  },
  {
    id: 'sobreventa-48h',
    grupo: 'operacion',
    fuente: 'dia',
    titulo: 'Productos en sobreventa (48 h)',
    valor: (d) => d.productos_sobreventa,
    gravedad: 'critica',
    destino: 'metricas',
  },
  {
    id: 'reclamos-vencen-hoy',
    grupo: 'postventa',
    fuente: 'dia',
    titulo: 'Reclamos que vencen hoy',
    valor: (d) => d.reclamos_con_deadline_hoy.length,
    gravedad: 'critica',
    destino: 'postventa',
  },
  {
    id: 'reclamos-abiertos',
    grupo: 'postventa',
    fuente: 'dia',
    titulo: 'Reclamos abiertos',
    valor: (d) => d.reclamos_abiertos_total,
    gravedad: null, // informativa: nunca se pinta de alerta
    destino: 'postventa',
  },
  {
    id: 'experiencia-con-problemas',
    grupo: 'publicaciones',
    fuente: 'experiencia',
    titulo: 'Publicaciones con problemas de experiencia',
    valor: (d) => d.con_problemas,
    gravedad: 'critica',
    detalle: (_v, d) => (d.pausadas_por_reputacion
      ? `${d.pausadas_por_reputacion} ${plural(d.pausadas_por_reputacion, 'pausada', 'pausadas')} por ML`
      : null),
    visible: (d) => d.revisadas > 0,
    destino: 'experiencia',
  },
  {
    id: 'experiencia-nuevas-24h',
    grupo: 'publicaciones',
    fuente: 'experiencia',
    titulo: 'Nuevas con problemas (últimas 24 h)',
    valor: (d) => d.nuevas_24h,
    gravedad: 'critica',
    visible: (d) => d.revisadas > 0,
    destino: 'experiencia',
  },
  {
    id: 'precios-viejos',
    grupo: 'precios',
    fuente: 'precios',
    titulo: 'Productos con precio viejo en Contabilium',
    valor: (d) => d.viejos,
    gravedad: 'critica',
    detalle: () => 'contra el precio de hoy en Expoyer',
    visible: (d) => !!d.revisado_en,
    destino: 'preciosproveedor',
  },
  {
    id: 'combos-pieza-aumento',
    grupo: 'precios',
    fuente: 'precios',
    titulo: 'Combos con una pieza que aumentó',
    valor: (d) => d.combos,
    gravedad: 'atencion',
    visible: (d) => !!d.revisado_en,
    destino: 'preciosproveedor',
  },
]

// Convierte las alertas + los datos de las fuentes en lo que se dibuja.
// Una alerta cuya fuente todavía no cargó (o falló) simplemente no aparece: no rompe a las demás.
export function evaluarAlertas(datos, alertas = ALERTAS) {
  const resultado = []
  for (const a of alertas) {
    const d = datos?.[a.fuente]
    if (!d) continue
    try {
      if (a.visible && a.visible(d) === false) continue
      const valor = Number(a.valor(d)) || 0
      const g = typeof a.gravedad === 'function' ? a.gravedad(valor, d) : a.gravedad
      const gravedad = valor > 0 && g && GRAVEDAD[g] ? g : 'neutra'
      const titulo = typeof a.titulo === 'function' ? a.titulo(d) : a.titulo
      resultado.push({
        id: a.id, grupo: a.grupo, titulo, valor, gravedad,
        detalle: a.detalle ? a.detalle(valor, d) : null,
        destino: a.destino || null,
      })
    } catch (e) {
      // un dato con forma inesperada no tira abajo el resto del Resumen
      console.warn(`[alertas] "${a.id}" no se pudo evaluar`, e)
    }
  }
  return resultado
}

// Agrupa y ordena: secciones en el orden de GRUPOS; adentro, lo más grave primero (y después el orden de ALERTAS).
export function agruparAlertas(evaluadas, grupos = GRUPOS) {
  return grupos
    .map((g) => ({
      ...g,
      alertas: evaluadas
        .map((a, i) => ({ a, i }))
        .filter(({ a }) => a.grupo === g.id)
        .sort((x, y) => GRAVEDAD[x.a.gravedad].orden - GRAVEDAD[y.a.gravedad].orden || x.i - y.i)
        .map(({ a }) => a),
    }))
    .filter((g) => g.alertas.length > 0)
}

export function contarActivas(evaluadas) {
  return evaluadas.filter((a) => a.gravedad !== 'neutra').length
}
