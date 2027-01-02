import { normal } from './marco.js'

// Buscar una versión por el código del medio del chasis ("171-16", "19647"), por el chasis entero o por el nombre ("palio 1.4").
// Fiat escribe el código como 196-475-0. En el chasis va después de las tres primeras letras: 8AP 196475 …
const limpio = (t) => String(t ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const PLANTA = /^(8AP|9BD|ZFA|988|3C3|93X|98[0-9]|8AS)(?=.)/
const comun = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i += 1; return i }

export const esPatente = (t) => /^([A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2})$/.test(limpio(t))

// { lista, aproximado }: aproximado = no hay ningún código igual y estos son los que más se parecen
export function buscarCodigos(versiones, texto) {
  const q = limpio(texto)
  if (q.length < 2 || esPatente(texto)) return { lista: [], aproximado: false }
  const con = versiones.map((v) => ({ v, c: limpio(v.codigo) })).filter((x) => x.c)
  const orden = (xs) => xs.sort((a, b) => a.c.localeCompare(b.c)).map((x) => x.v)
  if (/\d/.test(q)) {
    const sinPlanta = q.length > 3 ? q.replace(PLANTA, '') : q
    for (const s of new Set([q, sinPlanta])) {
      const exactos = con.filter(({ c }) => c.startsWith(s) || (s.length > 6 && s.startsWith(c.slice(0, 6))))
      if (exactos.length) return { lista: orden(exactos), aproximado: false }
    }
    // El chasis entero, aunque esté escrito con algo adelante
    if (q.length > 8) {
      const adentro = con.filter(({ c }) => q.includes(c.slice(0, 6)))
      if (adentro.length) return { lista: orden(adentro), aproximado: false }
    }
  }
  const palabras = normal(texto).split(/\s+/).filter(Boolean)
  const porNombre = con.filter(({ v }) => { const n = normal(`${v.auto_nombre} ${v.nombre}`); return palabras.every((p) => n.includes(p)) })
  if (porNombre.length) return { lista: orden(porNombre), aproximado: false }
  const s = q.length > 3 ? q.replace(PLANTA, '') : q
  const mejor = Math.max(0, ...con.map(({ c }) => comun(c, s)))
  return mejor >= 3 ? { lista: orden(con.filter(({ c }) => comun(c, s) === mejor)), aproximado: true } : { lista: [], aproximado: false }
}
