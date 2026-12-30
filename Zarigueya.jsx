import { useEffect, useRef, useState } from 'react'
import { enviar, pedir } from './mostradorComun.jsx'

// Easter egg (2.0): «Operación Garrafa», el juego de Tom. Vive en public/zarigueya.html y se baja recién cuando se abre.
const CLAVE = 'zarigueya'
const normalizar = (s) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function Zarigueya({ onUnauthorized }) {
  const [abierto, setAbierto] = useState(false)
  const marco = useRef(null)
  useEffect(() => {
    // Se abre al escribir la palabra, sola, en cualquier campo
    const alEscribir = (e) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement) || el.type === 'password' || normalizar(el.value) !== CLAVE) return
      el.blur()
      setAbierto(true)
    }
    const alMensaje = (e) => {
      const juego = marco.current?.contentWindow
      if (!juego || e.source !== juego || e.origin !== window.location.origin) return
      if (e.data === 'zarigueya:cerrar') { setAbierto(false); return }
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
  return <iframe ref={marco} src="/zarigueya.html" title="Operación Garrafa" onLoad={(e) => e.currentTarget.contentWindow?.focus()} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, zIndex: 9999 }} />
}
