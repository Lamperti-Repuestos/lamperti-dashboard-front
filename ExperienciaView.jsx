import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from './api.js'

const fechaHora = (iso) => (iso ? new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')

// Colores que manda ML en reputation.color -> estilo de la grilla. Lo que no conocemos queda neutro (y se ve el texto de ML igual).
const CLASE_COLOR = { green: 'ok', yellow: 'nd', orange: 'nd', red: 'nc', gray: 'fuera', grey: 'fuera' }
const claseColor = (c) => CLASE_COLOR[String(c || '').toLowerCase()] || 'fuera'

const COLUMNAS = [
  { id: 'estado', label: 'Estado' },
  { id: 'titulo', label: 'Publicación' },
  { id: 'nivel', label: 'Experiencia' },
  { id: 'ventas_con_problema', label: 'Ventas c/ problema', num: true },
  { id: 'reclamos', label: 'Reclamos', num: true },
  { id: 'cancelaciones', label: 'Cancel.', num: true },
  { id: 'problema_desde', label: 'Desde' },
  { id: 'titulo_problema', label: 'Qué dice ML' },
]

const card = { background: 'var(--card-bg)', border: '1px solid var(--gray-line)', borderRadius: 'var(--radius)', padding: '12px 14px' }
const valorOrden = (d, col) => {
  if (col === 'estado') return d.pausada_por_reputacion ? 0 : d.estado_item === 'paused' ? 1 : 2
  if (col === 'nivel') return d.nivel_valor == null ? 99 : d.nivel_valor
  const v = d[col]
  if (col === 'problema_desde') return v || ''
  return typeof v === 'number' ? v : String(v || '').toLowerCase()
}

export default function ExperienciaView({ onUnauthorized }) {
  const [items, setItems] = useState([])
  const [totales, setTotales] = useState(null)
  const [semaforo, setSemaforo] = useState(null)
  const [actualizadoEn, setActualizadoEn] = useState(null)
  const [soloProblemas, setSoloProblemas] = useState(true)
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [progreso, setProgreso] = useState(null)
  const [abierta, setAbierta] = useState(null)
  const [crudo, setCrudo] = useState({}) // item_id -> texto JSON | 'cargando' | 'error: ...'
  const [orden, setOrden] = useState(null) // null = el orden del servidor (pausadas primero)
  const [desc, setDesc] = useState(true)
  const timer = useRef(null)

  const traer = (override = {}) => {
    const sp = override.soloProblemas ?? soloProblemas
    const q = override.texto ?? texto
    setCargando(true)
    const params = new URLSearchParams({ solo_problemas: String(sp) })
    if (q.trim()) params.set('q', q.trim())
    return apiFetch(`/ml/experiencia?${params}`, {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then((d) => { setItems(d.items); setTotales(d.totales); setSemaforo(d.semaforo || null); setActualizadoEn(d.actualizado_en); setError(null) })
      .catch((e) => setError(e.message))
      .finally(() => setCargando(false))
  }

  const mirarProgreso = () => {
    apiFetch('/ml/experiencia/progreso', {}, onUnauthorized)
      .then((res) => res.json())
      .then((p) => {
        setProgreso(p)
        if (p.corriendo) timer.current = setTimeout(mirarProgreso, 2500)
        else traer()
      })
      .catch(() => {})
  }

  useEffect(() => {
    traer()
    mirarProgreso() // si ya había un barrido corriendo, lo retoma
    return () => clearTimeout(timer.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const actualizar = () => {
    setError(null)
    apiFetch('/ml/experiencia/escanear', { method: 'POST' }, onUnauthorized)
      .then((res) => res.json())
      .then(() => { setProgreso({ corriendo: true, total: 0, revisadas: 0 }); clearTimeout(timer.current); timer.current = setTimeout(mirarProgreso, 1500) })
      .catch((e) => setError(e.message))
  }

  const verCrudo = (id) => {
    setCrudo((c) => ({ ...c, [id]: 'cargando' }))
    apiFetch(`/ml/experiencia/${encodeURIComponent(id)}/crudo`, {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then((d) => setCrudo((c) => ({ ...c, [id]: JSON.stringify(d.crudo, null, 2) })))
      .catch((e) => setCrudo((c) => ({ ...c, [id]: `error: ${e.message}` })))
  }

  const ordenar = (col) => {
    if (orden === col.id) setDesc(!desc)
    else { setOrden(col.id); setDesc(!!col.num) }
  }

  const filas = useMemo(() => {
    if (!orden) return items
    return [...items].sort((a, b) => {
      const va = valorOrden(a, orden)
      const vb = valorOrden(b, orden)
      return (va < vb ? -1 : va > vb ? 1 : 0) * (desc ? -1 : 1)
    })
  }, [items, orden, desc])

  const corriendo = progreso?.corriendo
  const pct = progreso?.total ? Math.round((progreso.revisadas / progreso.total) * 100) : 0

  return (
    <div style={{ padding: '0 12px 24px' }}>
      <h2 style={{ margin: '0 0 4px', color: 'var(--charcoal)' }}>⚠️ Problemas de experiencia</h2>
      <div style={{ fontSize: 13, color: 'var(--gray-muted)', marginBottom: 12 }}>
        Las publicaciones que Mercado Libre marca con problemas de experiencia de compra, en una grilla. ML solo informa una publicación por vez, así que Miguelito las recorre y guarda el resultado: tocá <strong>Actualizar desde ML</strong> para leerlas de nuevo.
      </div>

      {totales && (
        <div className="hist-kpis" role="status" aria-live="polite">
          <div className="hist-kpi naranja"><small>Con problemas</small><strong>{totales.con_problemas}</strong><span className="hist-kpi-sub">de {totales.revisadas} revisadas</span></div>
          <div className="hist-kpi"><small>Pausadas por ML</small><strong>{totales.pausadas_por_reputacion}</strong><span className="hist-kpi-sub">por reputación</span></div>
          <div className="hist-kpi amarillo"><small>Reclamos</small><strong>{totales.reclamos}</strong><span className="hist-kpi-sub">en las que tienen problemas</span></div>
          <div className="hist-kpi celeste"><small>Cancelaciones</small><strong>{totales.cancelaciones}</strong><span className="hist-kpi-sub">en las que tienen problemas</span></div>
        </div>
      )}

      {semaforo && (
        <div className="exp-semaforo" aria-label="Semáforo de experiencia de las publicaciones activas">
          <div className="exp-luz rojo"><strong>{semaforo.rojo}</strong><span>Mala</span></div>
          <div className="exp-luz naranja"><strong>{semaforo.naranja}</strong><span>Media</span></div>
          <div className="exp-luz verde"><strong>{semaforo.verde}</strong><span>Buena</span></div>
          <div className="exp-luz gris"><strong>{semaforo.gris + semaforo.otros}</strong><span>Sin ventas</span></div>
          <div className="exp-semaforo-nota">
            Publicaciones <strong>activas</strong>, igual que el filtro de ML. Con problemas = rojo + naranja.
            {semaforo.pausadas > 0 ? ` Hay ${semaforo.pausadas} pausadas que no cuentan.` : ''}
          </div>
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); traer() }} style={{ ...card, marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label style={{ flex: '2 1 240px', fontSize: 12, color: 'var(--gray-muted)', display: 'flex', flexDirection: 'column', gap: 3 }}>
          Buscar (título, SKU o MLA)
          <input className="corte-input" style={{ width: '100%', maxWidth: 'none', boxSizing: 'border-box' }} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej: pastillas Palio" />
        </label>
        <label style={{ fontSize: 13, color: 'var(--charcoal)', display: 'flex', gap: 6, alignItems: 'center', paddingBottom: 8 }}>
          <input type="checkbox" checked={soloProblemas} onChange={(e) => { setSoloProblemas(e.target.checked); traer({ soloProblemas: e.target.checked }) }} />
          Solo con problemas
        </label>
        <button type="submit" className="scan-btn" disabled={cargando}>Buscar</button>
        <button type="button" className="sort-btn" onClick={actualizar} disabled={corriendo}>{corriendo ? '⏳ Leyendo de ML…' : '🔄 Actualizar desde ML'}</button>
      </form>

      {corriendo && (
        <div style={{ marginTop: 8 }}>
          <div style={{ height: 8, borderRadius: 4, background: 'var(--gray-line)', overflow: 'hidden' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--yellow)', transition: 'width 0.4s' }} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--gray-muted)', marginTop: 3 }}>
            {progreso.total ? `${progreso.revisadas} de ${progreso.total} publicaciones (${progreso.con_problemas ?? 0} con problemas)` : 'Trayendo la lista de publicaciones…'}
          </div>
        </div>
      )}
      {!corriendo && progreso?.falla && <div className="error-state" role="alert" style={{ marginTop: 10 }}>El barrido se cortó: {progreso.falla}</div>}
      {!corriendo && progreso?.errores > 0 && (
        <div style={{ marginTop: 8, fontSize: 13, color: 'var(--atencion)' }}>⚠ ML no contestó para {progreso.errores} publicaciones (último error: {progreso.ultimo_error}). Se conserva lo que ya se sabía de ellas.</div>
      )}
      {error && <div className="error-state" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      <div style={{ fontSize: 12, color: 'var(--gray-muted)', marginTop: 6 }}>
        {progreso?.automatico_cada_min ? `Miguelito revisa solo cada ${progreso.automatico_cada_min} min y avisa por Telegram cuando una publicación empieza a tener problemas. ` : ''}
        {actualizadoEn ? `Última lectura de ML: ${fechaHora(actualizadoEn)}.` : 'Todavía no se leyó nada: tocá “Actualizar desde ML” (tarda unos minutos según cuántas publicaciones tengas).'}
      </div>

      <div className="hist-tabla-wrap">
        <table className="hist-tabla dev-tabla" style={{ minWidth: 900 }}>
          <thead>
            <tr>
              {COLUMNAS.map((c) => (
                <th key={c.id} className={`${c.num ? 'num' : ''} ${orden === c.id ? 'activa' : ''}`} aria-sort={orden === c.id ? (desc ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" onClick={() => ordenar(c)}>{c.label}{orden === c.id ? (desc ? ' ▼' : ' ▲') : ' ↕'}</button>
                </th>
              ))}
              <th>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={COLUMNAS.length + 1} style={{ color: 'var(--gray-muted)' }}>
                {totales?.revisadas ? 'No hay publicaciones con problemas de experiencia con estos filtros. 🎉' : 'Todavía no hay datos: actualizá desde ML.'}
              </td></tr>
            )}
            {filas.map((d) => (
              <Fragment key={d.item_id}>
                <tr className={d.pausada_por_reputacion ? 'nc' : ''}>
                  <td>
                    {d.pausada_por_reputacion ? <span className="hist-chip nc">⏸ Pausada por ML</span>
                      : d.estado_item === 'paused' ? <span className="hist-chip fuera">Pausada</span>
                      : <span className="hist-chip fc">Activa</span>}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      {d.foto_url && <img src={d.foto_url} alt="" width="40" height="40" style={{ borderRadius: 6, objectFit: 'cover', flex: 'none' }} />}
                      <div>
                        <a href={d.permalink || '#'} target="_blank" rel="noreferrer" style={{ color: 'inherit', fontWeight: 700 }}>{d.titulo || d.item_id}</a>
                        <div style={{ marginTop: 2 }}>
                          <span className="hist-chip sku">{d.item_id}</span>{' '}
                          {d.sku ? <span className="hist-chip sku">{d.sku}</span> : <span className="hist-chip nada">sin SKU</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`hist-chip ${claseColor(d.nivel_color)}`}>{d.nivel_texto || d.nivel_color || '—'}</span>
                    {d.nivel_valor != null && d.nivel_valor >= 0 && <div className="mono" style={{ fontSize: 12, color: 'var(--gray-muted)' }}>{d.nivel_valor}</div>}
                  </td>
                  <td className="num">{d.ventas_con_problema ? <span className="hist-chip cant">{d.ventas_con_problema}</span> : '—'}</td>
                  <td className="num">{d.reclamos || '—'}</td>
                  <td className="num">{d.cancelaciones || '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {d.problema_desde ? (
                      <>
                        {fechaHora(d.problema_desde)}
                        {Date.now() - new Date(d.problema_desde).getTime() < 86400000 && <div><span className="hist-chip nd">🆕 Nueva</span></div>}
                      </>
                    ) : <span style={{ color: 'var(--gray-muted)' }}>—</span>}
                  </td>
                  <td>
                    {d.titulo_problema || <span style={{ color: 'var(--gray-muted)' }}>—</span>}
                    {d.error && <div style={{ fontSize: 12, color: 'var(--atencion)' }}>⚠ {d.error}</div>}
                  </td>
                  <td>
                    <button className="sort-btn" onClick={() => setAbierta(abierta === d.item_id ? null : d.item_id)}>{abierta === d.item_id ? 'Cerrar' : 'Ver'}</button>
                  </td>
                </tr>
                {abierta === d.item_id && (
                  <tr>
                    <td colSpan={COLUMNAS.length + 1} style={{ background: 'var(--bg-aviso)' }}>
                      {d.congelada && <div style={{ marginBottom: 6 }}><strong>Sin acciones:</strong> {d.congelada}</div>}
                      {d.subtitulos.length > 0 && <ul style={{ margin: '0 0 8px 18px', padding: 0 }}>{d.subtitulos.map((s) => <li key={s}>{s}</li>)}</ul>}
                      {d.problemas.filter((p) => Array.isArray(p.level_three) ? p.level_three.length : false).map((p, i) => (
                        <div key={p.key || i} style={{ marginBottom: 6 }}>
                          <strong>{p.tag || p.key}</strong>{p.quantity != null ? ` · ${p.quantity} ventas` : ''}
                          <ul style={{ margin: '2px 0 0 18px', padding: 0 }}>
                            {p.level_three.map((l, j) => (
                              <li key={l.key || j}>{l.title}{l.remedy ? <span style={{ color: 'var(--gray-muted)' }}> — {l.remedy}</span> : null}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      {d.acciones.length > 0 && (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ fontSize: 13, color: 'var(--gray-muted)' }}>Lo que sugiere ML:</span>
                          {d.acciones.map((a) => <span key={a} className="hist-chip nd">{a}</span>)}
                        </div>
                      )}
                      <div style={{ marginTop: 8 }}>
                        {crudo[d.item_id] === undefined ? (
                          <button className="sort-btn" onClick={() => verCrudo(d.item_id)}>🔍 Ver la respuesta completa de ML</button>
                        ) : (
                          <pre style={{ margin: 0, maxHeight: 260, overflow: 'auto', fontSize: 11, background: 'var(--card-bg)', border: '1px solid var(--gray-line)', borderRadius: 6, padding: 8, whiteSpace: 'pre-wrap' }}>{crudo[d.item_id]}</pre>
                        )}
                      </div>
                      {!d.subtitulos.length && !d.acciones.length && !d.congelada && <span style={{ color: 'var(--gray-muted)' }}>ML no mandó más detalle para esta publicación.</span>}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gray-muted)', marginTop: 6 }}>{filas.length} {filas.length === 1 ? 'publicación' : 'publicaciones'} en pantalla</div>
    </div>
  )
}
