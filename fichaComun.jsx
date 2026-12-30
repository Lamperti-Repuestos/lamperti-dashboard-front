import { createContext, useEffect, useRef, useState } from 'react'
import { enviar, pedir } from './mostradorComun.jsx'

// Lo que comparten el buscador general y la ficha de producto (Miguelito 2.0)
export const plata = (n) => (n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n))
export const plataCorta = (n) => (Math.abs(n) >= 1e6 ? `$\u00a0${new Intl.NumberFormat('es-AR', { maximumFractionDigits: Math.abs(n) >= 1e8 ? 0 : 1 }).format(n / 1e6)}\u00a0M` : plata(n))
export const numero = (n) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(n)
export const fechaCorta = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '') : '')
export const mesCorto = (m) => new Date(`${m}-15T12:00`).toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')
export const mismoSku = (a, b) => String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase()

// Abre la ficha de un SKU desde cualquier pantalla. En el clásico no hay ficha: vale null y las pantallas no muestran el botón.
export const AbrirFicha = createContext(null)

// Pedidos que se reaprovechan un rato: lo mismo se muestra en la tarjeta, en la ficha y al volver a buscar
const guardados = new Map()
export function traer(ruta, segundos, onUnauthorized) {
  const g = guardados.get(ruta)
  if (g && Date.now() - g.cuando < segundos * 1000) return g.promesa
  const promesa = pedir(ruta, {}, onUnauthorized)
  guardados.set(ruta, { cuando: Date.now(), promesa })
  promesa.catch(() => guardados.delete(ruta))
  return promesa
}
export const olvidar = (inicio) => { for (const k of guardados.keys()) if (k.startsWith(inicio)) guardados.delete(k) }
const rutaFicha = (sku) => `/fichas/producto?sku=${encodeURIComponent(sku)}`

// { datos, error, cargando } de una ruta. `version` fuerza a leer de nuevo.
export function useDatos(ruta, segundos, onUnauthorized, version = 0) {
  const [estado, setEstado] = useState({ datos: null, error: null })
  useEffect(() => {
    setEstado({ datos: null, error: null })
    if (!ruta) return undefined
    let vigente = true
    traer(ruta, segundos, onUnauthorized).then((datos) => { if (vigente) setEstado({ datos, error: null }) }).catch((e) => { if (vigente) setEstado({ datos: null, error: e.message }) })
    return () => { vigente = false }
  }, [ruta, version])
  return { ...estado, cargando: !!ruta && !estado.datos && !estado.error }
}
export const useFicha = (sku, onUnauthorized, version) => useDatos(sku ? rutaFicha(sku) : null, 60, onUnauthorized, version)
export const olvidarFicha = () => { olvidar('/fichas/producto'); olvidar('/fichas/proveedor') }

// Un nombre puede venir de Contabilium con una letra rota (la Ñ): en ese caso se usa el título de la publicación
export function nombreDe(ficha, base) {
  const n = ficha?.concepto?.nombre || base?.nombre || ficha?.sku || base?.codigo || ''
  return /[\u007f-\u009f\ufffd]/.test(n) ? ficha?.publicaciones?.[0]?.titulo || n.replace(/[\u007f-\u009f\ufffd]/g, '·') : n
}

// Pausar (o activar) todas las publicaciones de un producto, siempre con confirmación
export function pedirPausa({ ficha, setConfirmacion, onListo, onUnauthorized }) {
  const activas = (ficha.publicaciones || []).filter((p) => p.estado === 'active')
  const pausadas = (ficha.publicaciones || []).filter((p) => p.estado === 'paused')
  const pausar = activas.length > 0
  const lista = pausar ? activas : pausadas
  if (!lista.length) return null
  const cuantas = lista.length === 1 ? 'la publicación' : `las ${lista.length} publicaciones`
  return { texto: pausar ? 'Pausar' : 'Activar', abrir: () => setConfirmacion({
    titulo: pausar ? 'Pausar en Mercado Libre' : 'Activar en Mercado Libre',
    mensaje: `Se va${lista.length === 1 ? '' : 'n'} a ${pausar ? 'pausar' : 'activar'} ${cuantas} de ${nombreDe(ficha)} (${ficha.sku}).`,
    boton: pausar ? 'Pausar' : 'Activar',
    hacer: async () => {
      const r = await pedir('/ml/items/bulk-status', { ...enviar({ item_ids: lista.map((p) => p.id), status: pausar ? 'paused' : 'active' }), method: 'PUT' }, onUnauthorized)
      olvidarFicha()
      onListo(r.fallidos.length ? `Mercado Libre no aceptó ${r.fallidos.length} de ${lista.length}. ${pausar ? '' : 'Sin stock no deja activar.'}` : `Listo: ${pausar ? 'pausada' : 'activada'}${lista.length === 1 ? '' : 's'}.`)
    },
  }) }
}

export function Foto({ src, grande }) {
  const [rota, setRota] = useState(false)
  return <div className={`fp-foto ${grande ? 'grande' : ''}`}>{src && !rota ? <img src={src} alt="" loading="lazy" onError={() => setRota(true)} /> : <span>Sin foto</span>}</div>
}

export function useEscape(alCerrar) {
  const f = useRef(alCerrar)
  f.current = alCerrar
  useEffect(() => {
    const t = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-overlay, .mp')) { e.stopPropagation(); f.current() } }
    document.addEventListener('keydown', t)
    return () => document.removeEventListener('keydown', t)
  }, [])
}

// El marco de todas las fichas: se abre encima de lo que se estaba haciendo (en el celular, desde abajo)
export function Hoja({ titulo, onCerrar, children }) {
  const cerrar = useRef(null)
  useEscape(onCerrar)
  useEffect(() => {
    const antes = document.activeElement
    cerrar.current?.focus()
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previo; antes?.focus?.() }
  }, [])
  return (
    <div className="fp-fondo" onClick={onCerrar}>
      <section className="fp" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <header className="fp-cabeza"><strong>{titulo}</strong><button ref={cerrar} type="button" className="fp-cerrar" aria-label="Cerrar la ficha" onClick={onCerrar}>✕</button></header>
        <div className="fp-cuerpo">{children}</div>
      </section>
    </div>
  )
}
