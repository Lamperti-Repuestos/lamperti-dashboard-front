import { useEffect, useRef, useState } from 'react'
import { API_URL, getAuthHeader } from './api.js'
import { enviar, pedir } from './mostradorComun.jsx'

// Juegos escondidos (2.0). Viven en public/ y se bajan recién cuando se abren. Los fuentes de Lamper Street Fighter (se abre con «hecatombe») están en juegos/hecatombe.
const JUEGOS = { zarigueya: { archivo: '/zarigueya.html', nombre: 'Operación Garrafa' }, hecatombe: { archivo: '/hecatombe.html', nombre: 'Lamper Street Fighter' } }
const normalizar = (s) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function JuegosEscondidos({ onUnauthorized }) {
  const [abierto, setAbierto] = useState(null)
  const marco = useRef(null)
  useEffect(() => {
    // Se abre al escribir la palabra de un juego, sola, en cualquier campo
    const alEscribir = (e) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement) || el.type === 'password' || !Object.hasOwn(JUEGOS, normalizar(el.value))) return
      el.blur()
      setAbierto(JUEGOS[normalizar(el.value)])
    }
    const alMensaje = (e) => {
      const juego = marco.current?.contentWindow
      if (!juego || e.source !== juego || e.origin !== window.location.origin) return
      if (e.data === 'zarigueya:cerrar' || e.data === 'juego:cerrar') { setAbierto(null); return }
      // Pelea entre dos máquinas: el juego abre su propia conexión con la sesión de acá
      if (e.data?.tipo === 'juego:pedir-conexion') { juego.postMessage({ tipo: 'juego:conexion', url: API_URL, auth: getAuthHeader() }, window.location.origin); return }
      // La tabla de tiempos: el juego pide y acá se consulta, que es donde está la sesión
      if (e.data?.tipo !== 'zarigueya:pedir') return
      const { id, accion, datos } = e.data
      const responder = (r) => juego.postMessage({ tipo: 'zarigueya:respuesta', id, ...r }, window.location.origin)
      pedir('/zarigueya/tiempos', accion === 'guardar' ? { method: 'POST', ...enviar(datos) } : {}, onUnauthorized).then((d) => responder({ ok: true, datos: d })).catch((x) => responder({ ok: false, error: x.message }))
    }
    document.addEventListener('input', alEscribir)
    window.addEventListener('message', alMensaje)
    return () => { document.removeEventListener('input', alEscribir); window.removeEventListener('message', alMensaje) }
  }, [])
  if (!abierto) return null
  return <iframe ref={marco} src={abierto.archivo} title={abierto.nombre} onLoad={(e) => e.currentTarget.contentWindow?.focus()} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, zIndex: 9999 }} />
}
