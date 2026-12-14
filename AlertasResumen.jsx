import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from './api.js'
import { FUENTES, ALERTAS, evaluarAlertas, agruparAlertas, contarActivas } from './alertasResumen.js'

// Pide cada fuente por separado y la refresca sola. Si una falla, las demás siguen andando.
function useFuentes(onUnauthorized) {
  const [datos, setDatos] = useState({})
  const [errores, setErrores] = useState({})

  useEffect(() => {
    let vivo = true
    const timers = Object.entries(FUENTES).map(([clave, f]) => {
      const traer = () => {
        apiFetch(f.url, {}, onUnauthorized)
          .then(async (res) => {
            const d = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(d.detail || `Error ${res.status}`)
            return d
          })
          .then((d) => {
            if (!vivo) return
            setDatos((prev) => ({ ...prev, [clave]: d }))
            setErrores((prev) => (prev[clave] ? { ...prev, [clave]: null } : prev))
          })
          .catch((e) => { if (vivo) setErrores((prev) => ({ ...prev, [clave]: e.message })) })
      }
      traer()
      return setInterval(traer, f.cadaMs)
    })
    return () => { vivo = false; timers.forEach(clearInterval) }
  }, [])

  return { datos, errores }
}

function Tarjeta({ alerta, onIrA }) {
  const { gravedad, valor, titulo, detalle, destino } = alerta
  const Tag = destino && onIrA ? 'button' : 'div'
  return (
    <Tag
      type={Tag === 'button' ? 'button' : undefined}
      className={`alerta-tarjeta alerta-${gravedad}`}
      onClick={Tag === 'button' ? () => onIrA(destino) : undefined}
      data-alerta={alerta.id}
    >
      <span className="alerta-valor">{valor}</span>
      <span className="alerta-texto">
        <span className="alerta-titulo">{titulo}</span>
        {detalle && <span className="alerta-detalle">{detalle}</span>}
      </span>
      {gravedad === 'critica' && <span className="alerta-icono" aria-label="Crítica">⚠</span>}
      {Tag === 'button' && <span className="alerta-flecha" aria-hidden="true">›</span>}
    </Tag>
  )
}

export default function AlertasResumen({ onUnauthorized, onIrA }) {
  const { datos, errores } = useFuentes(onUnauthorized)
  const evaluadas = useMemo(() => evaluarAlertas(datos, ALERTAS), [datos])
  const grupos = useMemo(() => agruparAlertas(evaluadas), [evaluadas])
  const activas = contarActivas(evaluadas)
  const fallidas = Object.entries(errores).filter(([, e]) => e)
  const cargando = evaluadas.length === 0 && fallidas.length === 0

  if (cargando) return <div className="alertas-estado">Cargando alertas…</div>

  return (
    <section className="alertas" aria-label="Alertas">
      <div className={`alertas-resumen ${activas ? 'alertas-resumen-hay' : 'alertas-resumen-ok'}`} role="status">
        {activas
          ? `🔔 ${activas} ${activas === 1 ? 'alerta activa' : 'alertas activas'}`
          : '✅ Todo en orden'}
      </div>

      <div className="alertas-grupos">
      {grupos.map((g) => (
        <div key={g.id} className="alertas-grupo">
          <h3 className="alertas-grupo-titulo">{g.titulo}</h3>
          <div className="alertas-grilla">
            {g.alertas.map((a) => <Tarjeta key={a.id} alerta={a} onIrA={onIrA} />)}
          </div>
        </div>
      ))}
      </div>

      {fallidas.length > 0 && (
        <div className="alertas-estado" role="alert">
          No se pudo actualizar: {fallidas.map(([k]) => k).join(', ')}. Se muestra lo último que se pudo traer.
        </div>
      )}
    </section>
  )
}
