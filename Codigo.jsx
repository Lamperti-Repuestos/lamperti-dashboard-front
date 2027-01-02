import { useEffect, useRef, useState } from 'react'

// Un código con su botón para copiarlo
export default function Codigo({ children }) {
  const codigo = String(children)
  const [estado, setEstado] = useState(null)
  const reloj = useRef(null)
  useEffect(() => () => clearTimeout(reloj.current), [])
  const copiar = async () => {
    try { await navigator.clipboard.writeText(codigo); setEstado('ok') } catch { setEstado('error') }
    clearTimeout(reloj.current)
    reloj.current = setTimeout(() => setEstado(null), 1500)
  }
  return (
    <span className="cod">
      <span className="mono">{codigo}</span>
      <button type="button" className={estado === 'ok' ? 'copiado' : ''} onClick={copiar} aria-label={`Copiar ${codigo}`} title="Copiar">
        {estado === 'ok' ? '✓ Copiado' : estado === 'error' ? 'No se pudo' : (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1" /></svg>
        )}
      </button>
    </span>
  )
}
