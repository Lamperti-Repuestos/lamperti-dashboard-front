import { useEffect, useState } from 'react'

// Easter egg (2.0): «Operación Garrafa», el juego de Tom. Vive en public/zarigueya.html y se baja recién cuando se abre.
const CLAVE = 'zarigueya'
const normalizar = (s) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function Zarigueya() {
  const [abierto, setAbierto] = useState(false)
  useEffect(() => {
    // Se abre al escribir la palabra, sola, en cualquier campo
    const alEscribir = (e) => {
      const el = e.target
      if (!(el instanceof HTMLInputElement) || el.type === 'password' || normalizar(el.value) !== CLAVE) return
      el.blur()
      setAbierto(true)
    }
    const alMensaje = (e) => { if (e.origin === window.location.origin && e.data === 'zarigueya:cerrar') setAbierto(false) }
    document.addEventListener('input', alEscribir)
    window.addEventListener('message', alMensaje)
    return () => { document.removeEventListener('input', alEscribir); window.removeEventListener('message', alMensaje) }
  }, [])
  if (!abierto) return null
  return <iframe src="/zarigueya.html" title="Operación Garrafa" onLoad={(e) => e.currentTarget.contentWindow?.focus()} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, zIndex: 9999 }} />
}
