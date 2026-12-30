import { useState } from 'react'
import { apiFetch } from './api.js'

const ROJO = 'var(--red, #c0392b)'

export default function PasarPedido({ proveedor, onUnauthorized, onCargado }) {
  const [revision, setRevision] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [ocupado, setOcupado] = useState('')
  const [error, setError] = useState(null)
  const [excluidos, setExcluidos] = useState(new Set())

  async function pedir(ruta, cuerpo) {
    const res = await apiFetch(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    }, onUnauthorized)
    const d = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(typeof d.detail === 'string' ? d.detail : `Error ${res.status}`)
    return d
  }

  async function revisar() {
    setOcupado('Revisando contra el proveedor... puede tardar un par de minutos.')
    setError(null)
    setRevision(null)
    setResultado(null)
    setExcluidos(new Set())
    try {
      setRevision(await pedir('/pedidor/pasar/revisar', { proveedor }))
    } catch (e) {
      setError(e.message)
    }
    setOcupado('')
  }

  const listos = revision ? revision.items.filter((i) => i.estado === 'listo') : []
  const dudosos = revision ? revision.items.filter((i) => i.estado !== 'listo') : []
  const elegidos = listos.filter((_, n) => !excluidos.has(n))

  async function cargar() {
    setOcupado('Cargando el carrito... no cierres esta pantalla.')
    setError(null)
    try {
      const d = await pedir('/pedidor/pasar/cargar', { proveedor, filas: elegidos.flatMap((i) => i.origen) })
      setResultado(d)
      setRevision(null)
      onCargado()
    } catch (e) {
      // No se sabe cuánto llegó a cargarse: hay que volver a revisar antes de reintentar.
      setError(`${e.message}. Antes de reintentar, mirá el carrito y tocá Revisar de nuevo.`)
      setRevision(null)
    }
    setOcupado('')
  }

  function alternar(n) {
    setExcluidos((prev) => {
      const s = new Set(prev)
      if (s.has(n)) s.delete(n)
      else s.add(n)
      return s
    })
  }

  function detalle(i) {
    return (
      <div className="title-cell" style={{ flex: 1 }}>
        {i.descripcion_planilla || '(sin descripción)'}
        <span className="id-cell mono">
          Código: {i.codigo || '—'} · Planilla: {i.cantidad_planilla || '—'}
          {i.cantidad ? ` · Se cargan: ${i.cantidad}` : ''}
        </span>
        {i.descripcion_proveedor && <span className="id-cell">{proveedor}: {i.descripcion_proveedor}</span>}
        {i.motivo && <span className="id-cell" style={{ color: ROJO }}>⚠ {i.motivo}</span>}
      </div>
    )
  }

  const cargados = resultado ? resultado.items.filter((i) => i.estado === 'cargado') : []
  const noCargados = resultado ? resultado.items.filter((i) => i.estado !== 'cargado') : []

  return (
    <div className="paste-box">
      <button className="tab active" onClick={revisar} disabled={!!ocupado}>
        Revisar pedido de {proveedor}
      </button>
      <p style={{ fontSize: 13, color: 'var(--gray-muted)', margin: '8px 0 0' }}>
        Carga el carrito del proveedor. El pedido lo enviás vos desde su web.
      </p>
      {ocupado && <div className="loading-state">{ocupado}</div>}
      {error && <div className="error-state">Error: {error}</div>}

      {revision && (
        <>
          <p style={{ fontSize: 13 }}>
            {listos.length} para cargar · {dudosos.length} para resolver a mano · el carrito ya
            tiene {revision.lineas_en_carrito_antes} línea(s).
          </p>
          <div className="list">
            {listos.map((i, n) => (
              <label key={n} className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
                <input type="checkbox" checked={!excluidos.has(n)} onChange={() => alternar(n)} />
                {detalle(i)}
              </label>
            ))}
            {dudosos.map((i, n) => (
              <div key={`d${n}`} className="row">{detalle(i)}</div>
            ))}
          </div>
          <button className="tab active" onClick={cargar} disabled={!!ocupado || elegidos.length === 0}>
            Cargar {elegidos.length} al carrito
          </button>
        </>
      )}

      {resultado && (
        <>
          <p style={{ fontSize: 13 }}>
            Cargados: {cargados.length}. Sin cargar o con problema: {noCargados.length}. No se envió nada.
          </p>
          <div className="list">
            {[...noCargados, ...cargados.filter((i) => i.motivo)].map((i, n) => (
              <div key={n} className="row">{detalle(i)}</div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
