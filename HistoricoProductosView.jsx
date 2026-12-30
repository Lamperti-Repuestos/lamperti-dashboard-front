import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'
import PdfVisor from './PdfVisor.jsx'

const hoyISO = () => new Date().toLocaleDateString('en-CA')
const haceDiasISO = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA')
}
const pesos = (n) => (n == null ? '—' : `$${Math.round(n).toLocaleString('es-AR')}`)
const pesos2 = (n) => (n == null ? '—' : `$${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const fechaCorta = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')
const soloFecha = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })

const RANGOS_RAPIDOS = [
  { label: 'Últimos 30 días', desde: () => haceDiasISO(30) },
  { label: 'Últimos 90 días', desde: () => haceDiasISO(90) },
  { label: 'Este año', desde: () => `${new Date().getFullYear()}-01-01` },
  { label: 'Todos', desde: () => '2000-01-01' },
]

const COLUMNAS = [
  { id: 'fecha', label: 'Fecha' },
  { id: 'factura', label: 'N.º factura' },
  { id: 'sku', label: 'SKU' },
  { id: 'cantidad', label: 'Cant.', num: true },
  { id: 'descripcion', label: 'Producto' },
  { id: 'precio_sin', label: 'Precio s/IVA', num: true, sinOrden: true },
  { id: 'precio', label: 'Precio c/IVA', num: true },
]

const card = { background: 'var(--card-bg)', border: '1px solid var(--gray-line)', borderRadius: 'var(--radius)', padding: '12px 14px' }
const th = { textAlign: 'left', padding: '8px 10px', borderBottom: '2px solid var(--gray-line)', whiteSpace: 'nowrap', color: 'var(--charcoal)', fontSize: 13 }
const td = { padding: '6px 10px', borderBottom: '1px solid var(--gray-line)', fontSize: 14, color: 'var(--charcoal)', verticalAlign: 'top' }

function claseTipo(tipoFc) {
  const t = String(tipoFc || '').toUpperCase()
  return t.startsWith('NC') ? 'nc' : t.startsWith('ND') ? 'nd' : 'fc'
}

function letra(tipoFc) {
  const t = String(tipoFc || '').toUpperCase()
  return t.startsWith('NC') ? `NC ${t.slice(-1)}` : t.startsWith('ND') ? `ND ${t.slice(-1)}` : `FC ${t.slice(-1)}`
}

// Excel en español abre bien un CSV con ';' y BOM; los números van con coma decimal.
function descargarCsv(lineas, desde, hasta) {
  const num = (n) => (n == null ? '' : String(n).replace('.', ','))
  const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const filas = [['Fecha', 'Comprobante', 'N.º factura', 'Cliente', 'SKU', 'Cantidad', 'Producto', 'Precio sin IVA', 'Precio con IVA', 'IVA %']]
  lineas.forEach((l) => filas.push([
    fechaCorta(l.fecha), letra(l.tipo_fc), l.numero_factura || '', l.comprador || '', l.sku || '', num(l.cantidad), l.descripcion,
    num(l.precio_sin_iva), num(l.precio_con_iva), num(l.iva),
  ]))
  const texto = '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `historico_productos_${desde}_${hasta}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function HistoricoProductosView({ onUnauthorized, busquedaInicial = null }) {
  const [cliente, setCliente] = useState(busquedaInicial?.campo === 'cliente' ? busquedaInicial.texto : '')
  const [producto, setProducto] = useState(busquedaInicial?.campo === 'producto' ? busquedaInicial.texto : '')
  const [desde, setDesde] = useState(haceDiasISO(busquedaInicial ? 90 : 30))
  const [hasta, setHasta] = useState(hoyISO())
  const [orden, setOrden] = useState('fecha')
  const [desc, setDesc] = useState(true)
  const [resultado, setResultado] = useState(null)
  const [lineas, setLineas] = useState([])
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState(null)
  const [sugeridos, setSugeridos] = useState([])
  const [exportando, setExportando] = useState(false)
  const [pdf, setPdf] = useState(null) // { url, datos, titulo }
  const [errorPdf, setErrorPdf] = useState(null)
  const ultimoPedido = useRef(0)

  const armarQs = (p, extra = {}) => {
    const qs = new URLSearchParams({
      cliente: p.cliente.trim(), producto: p.producto.trim(), desde: p.desde, hasta: p.hasta,
      orden: p.orden, direccion: p.desc ? 'desc' : 'asc', ...extra,
    })
    return qs
  }

  // Sin `seguir` empieza de cero; con `seguir` agrega las 100 siguientes.
  const buscar = (override = {}, seguir = false) => {
    const p = { cliente, producto, desde, hasta, orden, desc, ...override }
    const mio = ++ultimoPedido.current
    setCargando(true)
    setError(null)
    const extra = seguir && resultado?.siguiente != null ? { desde_fila: String(resultado.siguiente) } : {}
    apiFetch(`/facturacion/historico-productos?${armarQs(p, extra)}`, {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then((d) => {
        if (mio !== ultimoPedido.current) return
        setResultado(d)
        setLineas((prev) => (seguir ? [...prev, ...d.lineas] : d.lineas))
      })
      .catch((e) => { if (mio === ultimoPedido.current) setError(e.message) })
      .finally(() => { if (mio === ultimoPedido.current) setCargando(false) })
  }

  useEffect(() => { buscar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Desplegable de clientes: se consulta mientras se escribe (con una pausa corta), salvo que sea un CUIT o DNI.
  useEffect(() => {
    const texto = cliente.trim()
    if (texto.length < 2 || /^[\d\s.-]+$/.test(texto)) { setSugeridos([]); return undefined }
    const t = setTimeout(() => {
      apiFetch(`/facturacion/historico/clientes?q=${encodeURIComponent(texto)}`, {}, onUnauthorized)
        .then((res) => (res.ok ? res.json() : { clientes: [] }))
        .then((d) => setSugeridos((d.clientes || []).filter((c) => c.toLowerCase() !== texto.toLowerCase())))
        .catch(() => setSugeridos([]))
    }, 250)
    return () => clearTimeout(t)
  }, [cliente]) // eslint-disable-line react-hooks/exhaustive-deps

  const ordenarPor = (col) => {
    if (col.sinOrden) return
    const nuevoDesc = orden === col.id ? !desc : col.id === 'fecha' || col.id === 'cantidad' || col.id === 'precio'
    setOrden(col.id)
    setDesc(nuevoDesc)
    buscar({ orden: col.id, desc: nuevoDesc })
  }

  const rangoRapido = (r) => {
    const d = r.desde()
    const h = hoyISO()
    setDesde(d)
    setHasta(h)
    buscar({ desde: d, hasta: h })
  }

  const limpiar = () => {
    setCliente('')
    setProducto('')
    setSugeridos([])
    buscar({ cliente: '', producto: '' })
  }

  const elegirCliente = (nombre) => {
    setCliente(nombre)
    setSugeridos([])
    buscar({ cliente: nombre })
  }

  const bajarExcel = async () => {
    setExportando(true)
    setError(null)
    try {
      const res = await apiFetch(`/facturacion/historico-productos?${armarQs({ cliente, producto, desde, hasta, orden, desc }, { limite: '5000' })}`, {}, onUnauthorized)
      const d = await res.json()
      if (!res.ok) throw new Error(d.detail || 'Error')
      descargarCsv(d.lineas, d.desde, d.hasta)
      if (d.hay_mas) setError(`Se bajaron las primeras 5.000 líneas de ${d.totales.lineas}. Acotá las fechas para bajar el resto.`)
    } catch (e) {
      setError(e.message)
    } finally {
      setExportando(false)
    }
  }

  const abrirPdf = async (l) => {
    setErrorPdf(null)
    try {
      const res = await apiFetch(l.pdf_ruta, {}, onUnauthorized)
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'No pude traer el PDF')
      const bytes = await res.arrayBuffer()
      setPdf({ datos: bytes, url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), titulo: `${letra(l.tipo_fc)} ${l.numero_factura || ''} · ${l.comprador || ''}`, nombre: `factura_${l.numero_factura || l.id}.pdf` })
    } catch (e) {
      setErrorPdf(e.message)
    }
  }

  const cerrarPdf = () => {
    if (pdf?.url) URL.revokeObjectURL(pdf.url)
    setPdf(null)
  }

  useEffect(() => {
    if (!pdf) return undefined
    const alTeclear = (e) => { if (e.key === 'Escape') cerrarPdf() }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [pdf]) // eslint-disable-line react-hooks/exhaustive-deps

  const t = resultado?.totales
  const cob = resultado?.cobertura
  const enter = (e) => { if (e.key === 'Enter') { setSugeridos([]); buscar() } }

  return (
    <div style={{ padding: '0 12px 24px' }}>
      <h2 style={{ margin: '0 0 4px', color: 'var(--charcoal)' }}>📦 Histórico de productos</h2>
      <div style={{ fontSize: 13, color: 'var(--gray-muted)', marginBottom: 12 }}>
        Cada producto que se vendió, una fila por producto: qué se le vendió a un cliente, a qué precio y en qué factura. Tocá el título de una columna para ordenar.
      </div>

      <form onSubmit={(e) => { e.preventDefault(); setSugeridos([]); buscar() }} style={{ ...card, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ flex: '1 1 240px', fontSize: 12, color: 'var(--gray-muted)', display: 'flex', flexDirection: 'column', gap: 3, position: 'relative' }}>
            Cliente (razón social, CUIT o DNI)
            <input className="corte-input" style={{ width: '100%', maxWidth: 'none', boxSizing: 'border-box' }} value={cliente} autoComplete="off"
              onChange={(e) => setCliente(e.target.value)} onKeyDown={enter} placeholder="Ej: Larraburu o 20-11111111-2" />
            {sugeridos.length > 0 && (
              <div role="listbox" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20, background: 'var(--card-bg)', border: '1px solid var(--gray-line)', borderRadius: 'var(--radius)', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', marginTop: 2, overflow: 'hidden' }}>
                {sugeridos.map((c) => (
                  <button key={c} type="button" role="option" aria-selected="false" onClick={() => elegirCliente(c)}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', background: 'transparent', border: 'none', borderBottom: '1px solid var(--gray-line)', color: 'var(--charcoal)', cursor: 'pointer', fontSize: 14 }}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </label>
          <label style={{ flex: '1 1 240px', fontSize: 12, color: 'var(--gray-muted)', display: 'flex', flexDirection: 'column', gap: 3 }}>
            Buscar un producto (SKU o descripción)
            <input className="corte-input" style={{ width: '100%', maxWidth: 'none', boxSizing: 'border-box' }} value={producto}
              onChange={(e) => setProducto(e.target.value)} onKeyDown={enter} placeholder="Ej: pastillas freno Palio" />
          </label>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={{ fontSize: 12, color: 'var(--gray-muted)', display: 'flex', flexDirection: 'column', gap: 3 }}>
            Desde
            <input type="date" className="corte-input" style={{ width: 150, maxWidth: 'none' }} value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label style={{ fontSize: 12, color: 'var(--gray-muted)', display: 'flex', flexDirection: 'column', gap: 3 }}>
            Hasta
            <input type="date" className="corte-input" style={{ width: 150, maxWidth: 'none' }} value={hasta} min={desde} max={hoyISO()} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <button type="submit" className="scan-btn" disabled={cargando}>{cargando && lineas.length === 0 ? 'Buscando…' : 'Buscar'}</button>
          <button type="button" className="sort-btn" onClick={limpiar}>Limpiar</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {RANGOS_RAPIDOS.map((r) => (
            <button key={r.label} type="button" className="sort-btn" onClick={() => rangoRapido(r)}>{r.label}</button>
          ))}
        </div>
      </form>

      {error && <div className="error-state" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      {errorPdf && <div className="error-state" role="alert" style={{ marginTop: 10 }}>No pude abrir la factura: {errorPdf}</div>}

      {resultado && (
        <div style={{ marginTop: 12 }}>
          <div className="hist-kpis" role="status" aria-live="polite">
            <div className="hist-kpi"><small>Líneas</small><strong>{t.lineas.toLocaleString('es-AR')}</strong></div>
            <div className="hist-kpi amarillo"><small>Unidades</small><strong>{t.unidades.toLocaleString('es-AR')}</strong></div>
            <div className="hist-kpi celeste"><small>Total s/IVA</small><strong>{pesos(t.total_sin_iva)}</strong></div>
            <div className="hist-kpi verde"><small>Total c/IVA</small><strong>{pesos(t.total_con_iva)}</strong></div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center', color: 'var(--gray-muted)', fontSize: 12 }}>
              <span>{resultado.desde < '2010' ? 'Desde el principio' : `Desde el ${soloFecha(resultado.desde)}`} hasta el {soloFecha(resultado.hasta)}</span>
              <button type="button" className="sort-btn" onClick={bajarExcel} disabled={exportando || t.lineas === 0}>
                {exportando ? 'Preparando…' : '⬇ Bajar a Excel'}
              </button>
            </div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--gray-muted)', marginTop: 4 }}>
            Las notas de crédito salen con cantidad negativa y restan del total.
            {t.iva_supuesto ? ' En las líneas marcadas con * el precio sin IVA se calculó con 21%, porque esa factura no guardó su alícuota.' : ''}
          </div>

          {resultado.aviso && <div style={{ marginTop: 8, fontSize: 13, color: 'var(--atencion)' }}>⚠ {resultado.aviso}</div>}
          {cob.rango_sin_cargar && (
            <div style={{ marginTop: 8, fontSize: 13, color: 'var(--atencion)' }}>
              ⚠ Las facturas de afuera de ML se están cargando desde Contabilium hacia atrás
              {cob.contabilium_cargado_desde ? ` (ya están desde el ${soloFecha(cob.contabilium_cargado_desde)})` : ' (todavía no empezó)'}.
              Antes de esa fecha solo ves las de ML.
            </div>
          )}
          {cob.facturas_sin_productos > 0 && (
            <div style={{ marginTop: 8, fontSize: 13, color: 'var(--atencion)' }}>
              ⚠ {cob.facturas_sin_productos} {cob.facturas_sin_productos === 1 ? 'factura' : 'facturas'} de este período todavía no tienen sus productos cargados (se completan solas, de a poco), así que no aparecen acá.
            </div>
          )}

          <div className="hist-tabla-wrap">
            <table className="hist-tabla">
              <thead>
                <tr>
                  {COLUMNAS.map((c) => (
                    <th key={c.id} className={`${c.num ? 'num' : ''} ${orden === c.id ? 'activa' : ''} ${c.sinOrden ? 'sinprecio' : ''}`} aria-sort={orden === c.id ? (desc ? 'descending' : 'ascending') : 'none'}>
                      {c.sinOrden ? c.label : (
                        <button type="button" onClick={() => ordenarPor(c)} title="Ordenar por esta columna">
                          {c.label}{orden === c.id ? (desc ? ' ▼' : ' ▲') : ' ↕'}
                        </button>
                      )}
                    </th>
                  ))}
                  <th>Factura</th>
                </tr>
              </thead>
              <tbody>
                {lineas.length === 0 && !cargando && (
                  <tr><td colSpan={COLUMNAS.length + 1} style={{ color: 'var(--gray-muted)' }}>No encontré productos con esos filtros en ese rango de fechas.</td></tr>
                )}
                {lineas.map((l) => (
                  <tr key={l.id} className={l.es_nota_credito ? 'nc' : ''}>
                    <td style={{ whiteSpace: 'nowrap' }}>{fechaCorta(l.fecha)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className={`hist-chip ${claseTipo(l.tipo_fc)}`}>{letra(l.tipo_fc)}</span> {l.numero_factura || ''}
                      {l.comprador ? <div style={{ fontSize: 11, color: 'var(--gray-muted)', maxWidth: 190, overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.comprador}</div> : null}
                    </td>
                    <td>{l.sku ? <span className="hist-chip sku">{l.sku}</span> : <span className="hist-chip nada">sin SKU</span>}</td>
                    <td className="num"><span className={`hist-chip cant ${l.cantidad < 0 ? 'neg' : ''}`}>{l.cantidad}</span></td>
                    <td>{l.descripcion || 'Sin descripción'}</td>
                    <td className="num sin-iva" title={l.iva != null ? `IVA ${l.iva}%${l.iva_supuesto ? ' (supuesto)' : ''}` : undefined}>
                      {pesos2(l.precio_sin_iva)}{l.iva_supuesto && l.precio_sin_iva != null ? '*' : ''}
                    </td>
                    <td className="num con-iva">{pesos2(l.precio_con_iva)}</td>
                    <td>
                      {l.pdf_ruta ? <button type="button" className="sort-btn" onClick={() => abrirPdf(l)}>Ver</button> : <span style={{ color: 'var(--gray-muted)' }}>—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {lineas.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13, color: 'var(--gray-muted)' }}>Mostrando {lineas.length} de {t.lineas}</span>
              {resultado.hay_mas && (
                <button type="button" className="scan-btn" onClick={() => buscar({}, true)} disabled={cargando}>
                  {cargando ? 'Cargando…' : `Mostrar ${Math.min(100, t.lineas - lineas.length)} más`}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {pdf && (
        <div className="modal-overlay" onClick={cerrarPdf}>
          <div className="modal" style={{ maxWidth: 900, height: '90vh', maxHeight: '90vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>{pdf.titulo}</strong>
              <button className="modal-close" onClick={cerrarPdf} aria-label="Cerrar">✕</button>
            </div>
            <PdfVisor datos={pdf.datos} />
            <div className="modal-footer">
              <a className="sort-btn" href={pdf.url} download={pdf.nombre}>Descargar PDF</a>
              <button className="sort-btn" onClick={cerrarPdf}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
