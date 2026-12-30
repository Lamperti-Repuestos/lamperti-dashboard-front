import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch } from './api.js'
import ImageLightbox from './ImageLightbox.jsx'

/**
 * Reduce la foto a un tamaño manejable ANTES de subirla - una foto de
 * cámara moderna puede pesar varios MB / tener resolución enorme, y
 * armar el FormData con eso tal cual puede quedarse sin memoria en el
 * navegador del celular y refrescar la página sola. Si algo falla acá
 * (navegador viejo sin createImageBitmap, etc.), seguimos con el
 * archivo original en vez de trabar la carga.
 */
async function comprimirFoto(archivo, maxDim = 1600, calidad = 0.8) {
  try {
    const bitmap = await createImageBitmap(archivo)
    let { width, height } = bitmap
    if (width > maxDim || height > maxDim) {
      const escala = maxDim / Math.max(width, height)
      width = Math.round(width * escala)
      height = Math.round(height * escala)
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', calidad))
    if (!blob) return archivo
    return new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return archivo
  }
}

const hoyISO = () => new Date().toLocaleDateString('en-CA')
const haceDiasISO = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA')
}
const pesos = (n) => (n == null ? '—' : `$${Math.round(n).toLocaleString('es-AR')}`)
const pesos2 = (n) => (n == null ? '—' : `$${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
const fechaCorta = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

const ETIQUETAS_RESOLUCION = {
  nota_credito: '🧾 Nota de crédito',
  reemplazo: '🔁 Reemplazo',
  reembolso: '💵 Reembolso',
  rechazado: '❌ Rechazado',
  otro: 'Otro',
}
const CLASE_RESOLUCION = { nota_credito: 'ok', reembolso: 'ok', reemplazo: 'sku', rechazado: 'nc', otro: 'fuera' }
const CON_MONTO = ['nota_credito', 'reembolso']

const COLUMNAS = [
  { id: 'creado_en', label: 'Cargada', desde: 'desc' },
  { id: 'devuelto_en', label: 'Retiro', desde: 'desc' },
  { id: 'proveedor', label: 'Proveedor' },
  { id: 'sku', label: 'SKU' },
  { id: 'producto', label: 'Producto' },
  { id: 'cantidad', label: 'Cant.', num: true, desde: 'desc' },
  { id: 'precio_compra_sin_iva', label: 'Compra s/IVA', num: true, desde: 'desc' },
  { id: 'total_sin_iva', label: 'Total s/IVA', num: true, desde: 'desc' },
  { id: 'motivo', label: 'Motivo' },
  { id: 'comprobante_compra', label: 'Factura compra' },
  { id: 'estado', label: 'Estado' },
  { id: 'resolucion_tipo', label: 'Resolución' },
]

const card = { background: 'var(--card-bg)', border: '1px solid var(--gray-line)', borderRadius: 'var(--radius)', padding: '12px 14px' }
const etiqueta = { fontSize: 12, color: 'var(--gray-muted)', display: 'flex', flexDirection: 'column', gap: 3 }
const campo = { width: '100%', maxWidth: 'none', boxSizing: 'border-box' }

const FORM_VACIO = { proveedor: '', producto: '', sku: null, cantidad: '1', precio: '', comprobante: '', motivo: '', nota: '' }

// Excel en español abre bien un CSV con ';' y BOM; los números van con coma decimal.
function descargarCsv(filas) {
  const num = (n) => (n == null ? '' : String(n).replace('.', ','))
  const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = ['Cargada el', 'Proveedor', 'SKU', 'Producto', 'Cantidad', 'Compra sin IVA', 'Total sin IVA', 'Motivo', 'Factura de compra', 'Estado', 'Retirada el', 'Resolución', 'Monto acreditado', 'Detalle', 'Nota']
  const datos = filas.map((d) => [
    fechaCorta(d.creado_en), d.proveedor, d.sku || '', d.producto, d.cantidad, num(d.precio_compra_sin_iva), num(d.total_sin_iva),
    d.motivo || '', d.comprobante_compra || '', d.estado === 'pendiente' ? 'Sin retirar' : 'Retirada', d.devuelto_en ? fechaCorta(d.devuelto_en) : '',
    ETIQUETAS_RESOLUCION[d.resolucion_tipo] || '', num(d.resolucion_monto), d.resolucion_detalle || '', d.nota || '',
  ])
  const texto = '﻿' + [cab, ...datos].map((f) => f.map(celda).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `devoluciones_proveedores_${hoyISO()}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function DevolucionesProveedoresView({ onUnauthorized, busquedaInicial = null }) {
  const [devoluciones, setDevoluciones] = useState([])
  const [totales, setTotales] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)
  const [proveedores, setProveedores] = useState([])

  const [filtroProveedor, setFiltroProveedor] = useState(busquedaInicial?.texto || '')
  const [filtroEstado, setFiltroEstado] = useState(busquedaInicial ? '' : 'pendiente')
  const [texto, setTexto] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [orden, setOrden] = useState('creado_en')
  const [desc, setDesc] = useState(true)

  const [formAbierto, setFormAbierto] = useState(false)
  const [editandoId, setEditandoId] = useState(null)
  const [form, setForm] = useState(FORM_VACIO)
  const [sugerenciasProveedor, setSugerenciasProveedor] = useState([])
  const [sugerencias, setSugerencias] = useState([])
  const debounceRef = useRef(null)
  const [fotoElegida, setFotoElegida] = useState(null)
  const [comprimiendoFoto, setComprimiendoFoto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState(null)
  const inputFotoRef = useRef(null)

  const [mostrarStats, setMostrarStats] = useState(false)
  const [stats, setStats] = useState(null)
  const [zoomUrl, setZoomUrl] = useState(null)

  const [resolucionAbiertaId, setResolucionAbiertaId] = useState(null)
  const [resolucionTipo, setResolucionTipo] = useState('nota_credito')
  const [resolucionDetalle, setResolucionDetalle] = useState('')
  const [resolucionMonto, setResolucionMonto] = useState('')
  const [guardandoResolucion, setGuardandoResolucion] = useState(false)
  const ultimoPedido = useRef(0)

  // retiro del proveedor: filas tildadas + fecha en que se las llevó
  const [seleccion, setSeleccion] = useState(() => new Set())
  const [fechaRetiro, setFechaRetiro] = useState(hoyISO())
  const [retirando, setRetirando] = useState(false)
  const [avisoRetiro, setAvisoRetiro] = useState(null)
  const [modalRetiro, setModalRetiro] = useState(false)

  const fetchDevoluciones = (override = {}) => {
    const p = { proveedor: filtroProveedor, estado: filtroEstado, texto, desde, hasta, ...override }
    const mio = ++ultimoPedido.current
    setCargando(true)
    setError(null)
    const params = new URLSearchParams()
    if (p.proveedor) params.set('proveedor', p.proveedor)
    if (p.estado) params.set('estado', p.estado)
    if (p.texto.trim()) params.set('q', p.texto.trim())
    if (p.desde) params.set('desde', p.desde)
    if (p.hasta) params.set('hasta', p.hasta)
    apiFetch(`/devoluciones-proveedores?${params}`, {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then((d) => {
        if (mio !== ultimoPedido.current) return
        setDevoluciones(d.devoluciones)
        setTotales(d.totales)
      })
      .catch((e) => { if (mio === ultimoPedido.current) setError(e.message) })
      .finally(() => { if (mio === ultimoPedido.current) setCargando(false) })
  }

  useEffect(() => { fetchDevoluciones() }, [filtroProveedor, filtroEstado]) // eslint-disable-line react-hooks/exhaustive-deps

  const traerProveedores = () => {
    apiFetch('/devoluciones-proveedores/proveedores', {}, onUnauthorized)
      .then((res) => res.json())
      .then((d) => setProveedores(d.proveedores))
  }
  useEffect(traerProveedores, []) // eslint-disable-line react-hooks/exhaustive-deps

  const traerStats = () => {
    apiFetch('/devoluciones-proveedores/estadisticas', {}, onUnauthorized)
      .then((res) => res.json())
      .then(setStats)
  }

  // Después de cualquier cambio: recarga la grilla y, si está abierto, el resumen.
  const refrescar = () => {
    fetchDevoluciones()
    if (mostrarStats) traerStats()
  }

  const ordenadas = useMemo(() => {
    const col = COLUMNAS.find((c) => c.id === orden)
    const valor = (d) => {
      const v = d[orden]
      if (v == null) return null
      return col?.num ? Number(v) : String(v).toLowerCase()
    }
    return [...devoluciones].sort((a, b) => {
      const va = valor(a)
      const vb = valor(b)
      if (va == null && vb == null) return 0
      if (va == null) return 1 // los vacíos siempre al final
      if (vb == null) return -1
      return (va < vb ? -1 : va > vb ? 1 : 0) * (desc ? -1 : 1)
    })
  }, [devoluciones, orden, desc])

  const ordenarPor = (col) => {
    if (orden === col.id) setDesc(!desc)
    else { setOrden(col.id); setDesc(col.desde === 'desc') }
  }

  const pendientesVisibles = ordenadas.filter((d) => d.estado === 'pendiente')

  const rangoRapido = (dias) => {
    const d = dias ? haceDiasISO(dias) : ''
    const h = dias ? hoyISO() : ''
    setDesde(d)
    setHasta(h)
    fetchDevoluciones({ desde: d, hasta: h })
  }

  const limpiarFiltros = () => {
    setTexto('')
    setDesde('')
    setHasta('')
    setFiltroProveedor('')
    setFiltroEstado('')
    fetchDevoluciones({ texto: '', desde: '', hasta: '', proveedor: '', estado: '' })
  }

  // ---- formulario (alta y edición comparten los campos) ----
  const poner = (campoNombre, valor) => setForm((f) => ({ ...f, [campoNombre]: valor }))

  const abrirNueva = () => {
    setEditandoId(null)
    setForm(FORM_VACIO)
    setFotoElegida(null)
    setSugerencias([])
    setSugerenciasProveedor([])
    setErrorForm(null)
    setFormAbierto(true)
  }

  const abrirEdicion = (d) => {
    setEditandoId(d.id)
    setForm({
      proveedor: d.proveedor, producto: d.producto, sku: d.sku, cantidad: String(d.cantidad),
      precio: d.precio_compra_sin_iva == null ? '' : String(d.precio_compra_sin_iva).replace('.', ','),
      comprobante: d.comprobante_compra || '', motivo: d.motivo || '', nota: d.nota || '',
    })
    setFotoElegida(null)
    setSugerencias([])
    setErrorForm(null)
    setFormAbierto(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cerrarForm = () => { setFormAbierto(false); setEditandoId(null) }

  const cambiarProveedor = (valor) => {
    poner('proveedor', valor)
    const q = valor.trim().toLowerCase()
    setSugerenciasProveedor(q ? proveedores.filter((p) => p.toLowerCase().includes(q) && p.toLowerCase() !== q) : [])
  }

  const cambiarProducto = (valor) => {
    setForm((f) => ({ ...f, producto: valor, sku: null })) // si edita el texto a mano, ya no vale el SKU asociado
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (valor.trim().length < 2) { setSugerencias([]); return }
    debounceRef.current = setTimeout(() => {
      apiFetch(`/contabilium/buscar-producto?q=${encodeURIComponent(valor.trim())}`, {}, onUnauthorized)
        .then((res) => (res.ok ? res.json() : { resultados: [] }))
        .then((d) => setSugerencias(d.resultados || []))
        .catch(() => setSugerencias([])) // si Contabilium falla, seguimos con carga a mano
    }, 400)
  }

  const elegirSugerencia = (s) => {
    setForm((f) => ({ ...f, producto: s.nombre ? `${s.codigo} - ${s.nombre}` : s.codigo, sku: s.codigo }))
    setSugerencias([])
  }

  const guardar = () => {
    if (!form.proveedor.trim() || !form.producto.trim()) {
      setErrorForm('Proveedor y producto son obligatorios.')
      return
    }
    setGuardando(true)
    setErrorForm(null)
    const fd = new FormData()
    fd.append('proveedor', form.proveedor.trim())
    fd.append('producto', form.producto.trim())
    fd.append('cantidad', form.cantidad || '1')
    fd.append('sku', form.sku || '')
    fd.append('precio_compra_sin_iva', form.precio.trim())
    fd.append('comprobante_compra', form.comprobante.trim())
    fd.append('motivo', form.motivo.trim())
    fd.append('nota', form.nota.trim())
    if (!editandoId && fotoElegida) fd.append('foto', fotoElegida)

    const url = editandoId ? `/devoluciones-proveedores/${editandoId}/editar` : '/devoluciones-proveedores'
    apiFetch(url, { method: 'POST', body: fd }, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then(() => {
        setGuardando(false)
        cerrarForm()
        traerProveedores() // el proveedor puede ser nuevo
        refrescar()
      })
      .catch((err) => {
        setErrorForm(err.message)
        setGuardando(false)
      })
  }

  // ---- acciones por fila ----
  const alternarFila = (id) => {
    setSeleccion((prev) => {
      const nueva = new Set(prev)
      if (nueva.has(id)) nueva.delete(id)
      else nueva.add(id)
      return nueva
    })
  }

  // "Registrar retiro" en una fila: la deja sola tildada y baja a la barra para poner la fecha
  const elegirParaRetiro = (d) => {
    setSeleccion(new Set([d.id]))
    setFechaRetiro(d.devuelto_en ? d.devuelto_en.slice(0, 10) : hoyISO())
    setAvisoRetiro(null)
    setModalRetiro(true)
  }

  const confirmarRetiro = () => {
    if (seleccion.size === 0) return
    setRetirando(true)
    setError(null)
    apiFetch('/devoluciones-proveedores/retirar', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [...seleccion], fecha: fechaRetiro }),
    }, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then((d) => {
        setAvisoRetiro(`✅ ${d.retiradas} ${d.retiradas === 1 ? 'devolución marcada' : 'devoluciones marcadas'} como retiradas el ${fechaCorta(`${d.fecha}T12:00:00`)}.`)
        setSeleccion(new Set())
        setModalRetiro(false)
        // con el filtro en "Sin retirar" desaparecerían de la grilla antes de poder cargarles la resolución: pasamos a "Todas"
        if (filtroEstado === 'pendiente') setFiltroEstado('')
        else refrescar()
      })
      .catch((e) => setError(e.message))
      .finally(() => setRetirando(false))
  }

  const borrar = (d) => {
    if (!window.confirm(`¿Borrar "${d.producto}" (${d.proveedor})? No se puede deshacer.`)) return
    apiFetch(`/devoluciones-proveedores/${d.id}`, { method: 'DELETE' }, onUnauthorized).then(refrescar)
  }

  const verFoto = (id) => {
    apiFetch(`/devoluciones-proveedores/${id}/foto`, {}, onUnauthorized)
      .then((res) => res.blob())
      .then((blob) => setZoomUrl(URL.createObjectURL(blob)))
  }

  const abrirResolucion = (d) => {
    setResolucionAbiertaId(d.id)
    setResolucionTipo(d.resolucion_tipo || 'nota_credito')
    setResolucionDetalle(d.resolucion_detalle || '')
    setResolucionMonto(d.resolucion_monto == null ? '' : String(d.resolucion_monto).replace('.', ','))
  }

  const guardarResolucion = (id) => {
    setGuardandoResolucion(true)
    const fd = new FormData()
    fd.append('tipo', resolucionTipo)
    if (resolucionDetalle.trim()) fd.append('detalle', resolucionDetalle.trim())
    if (CON_MONTO.includes(resolucionTipo) && resolucionMonto.trim()) fd.append('monto', resolucionMonto.trim())
    apiFetch(`/devoluciones-proveedores/${id}/resolucion`, { method: 'POST', body: fd }, onUnauthorized)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Error')
      })
      .then(() => {
        setGuardandoResolucion(false)
        setResolucionAbiertaId(null)
        refrescar()
      })
      .catch((e) => { setError(e.message); setGuardandoResolucion(false) })
  }

  const toggleStats = () => {
    const abrir = !mostrarStats
    setMostrarStats(abrir)
    if (abrir) traerStats()
  }

  const t = totales
  const enter = (e) => { if (e.key === 'Enter') { e.preventDefault(); fetchDevoluciones() } }
  const totalForm = (() => {
    const p = parseFloat(form.precio.replace(/\./g, '').replace(',', '.'))
    const c = parseInt(form.cantidad, 10)
    return Number.isFinite(p) && Number.isFinite(c) ? p * c : null
  })()

  return (
    <div style={{ padding: '0 12px 24px' }}>
      <h2 style={{ margin: '0 0 4px', color: 'var(--charcoal)' }}>↩️ Devoluciones a proveedores</h2>
      <div style={{ fontSize: 13, color: 'var(--gray-muted)', marginBottom: 12 }}>
        Todo lo que hay que devolver, en una sola grilla: qué, cuánto, a qué costo y cómo se resolvió. Cargalo apenas lo separás (queda guardada la fecha de carga) y cuando el proveedor se lo lleva, tildá lo retirado y registrá la fecha de retiro. Tocá el título de una columna para ordenar.
      </div>

      {t && (
        <>
          <div className="hist-kpis" role="status" aria-live="polite">
            <div className="hist-kpi amarillo"><small>Sin retirar</small><strong>{pesos(t.pendientes_total)}</strong><span className="hist-kpi-sub">{t.pendientes} {t.pendientes === 1 ? 'ítem' : 'ítems'}</span></div>
            <div className="hist-kpi celeste"><small>Ya retirado</small><strong>{pesos(t.devueltas_total)}</strong><span className="hist-kpi-sub">{t.devueltas} {t.devueltas === 1 ? 'ítem' : 'ítems'}</span></div>
            <div className="hist-kpi verde"><small>Acreditado</small><strong>{pesos(t.acreditado)}</strong><span className="hist-kpi-sub">NC y reembolsos</span></div>
            <div className="hist-kpi naranja"><small>Devuelto sin resolver</small><strong>{pesos(t.sin_resolver_total)}</strong><span className="hist-kpi-sub">{t.sin_resolver} esperando respuesta</span></div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--gray-muted)', marginTop: 4 }}>
            Los importes son sin IVA y salen de cantidad × precio de compra, de lo que se ve con los filtros de abajo.
            {t.sin_precio > 0 ? ` ${t.sin_precio} ${t.sin_precio === 1 ? 'devolución no tiene' : 'devoluciones no tienen'} precio cargado y no suman en $ (tocá ✏️ para completarlo).` : ''}
          </div>
        </>
      )}

      <form onSubmit={(e) => { e.preventDefault(); fetchDevoluciones() }} style={{ ...card, marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ ...etiqueta, flex: '1 1 200px' }}>
            Proveedor
            <select className="corte-input" style={campo} value={filtroProveedor} onChange={(e) => setFiltroProveedor(e.target.value)}>
              <option value="">Todos</option>
              {proveedores.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label style={{ ...etiqueta, flex: '1 1 160px' }}>
            Estado
            <select className="corte-input" style={campo} value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="pendiente">Sin retirar</option>
              <option value="devuelto">Ya retiradas</option>
              <option value="">Todas</option>
            </select>
          </label>
          <label style={{ ...etiqueta, flex: '2 1 240px' }}>
            Buscar (producto, SKU, motivo, factura)
            <input className="corte-input" style={campo} value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={enter} placeholder="Ej: depósito, PF-123, pico roto" />
          </label>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={etiqueta}>
            Cargadas desde
            <input type="date" className="corte-input" style={{ width: 150, maxWidth: 'none' }} value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label style={etiqueta}>
            Hasta
            <input type="date" className="corte-input" style={{ width: 150, maxWidth: 'none' }} value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <button type="submit" className="scan-btn" disabled={cargando}>Buscar</button>
          <button type="button" className="sort-btn" onClick={limpiarFiltros}>Limpiar</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="sort-btn" onClick={() => rangoRapido(30)}>Últimos 30 días</button>
          <button type="button" className="sort-btn" onClick={() => rangoRapido(90)}>Últimos 90 días</button>
          <button type="button" className="sort-btn" onClick={() => rangoRapido(0)}>Todas las fechas</button>
        </div>
      </form>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <button className="scan-btn" onClick={abrirNueva}>+ Nueva devolución</button>
        <button className="sort-btn" onClick={toggleStats}>📊 {mostrarStats ? 'Ocultar' : 'Ver'} resumen por proveedor</button>
        <button className="sort-btn" onClick={() => descargarCsv(ordenadas)} disabled={ordenadas.length === 0}>⬇ Bajar a Excel</button>
      </div>

      {error && <div className="error-state" role="alert" style={{ marginTop: 10 }}>{error}</div>}

      {mostrarStats && (
        <div style={{ marginTop: 12 }}>
          {!stats && <div className="loading-state">Cargando resumen...</div>}
          {stats && (
            <>
              <h3 className="hist-subtitulo">Por proveedor</h3>
              <div className="hist-tabla-wrap" style={{ marginTop: 4 }}>
                <table className="hist-tabla" style={{ minWidth: 560 }}>
                  <thead>
                    <tr><th>Proveedor</th><th className="num">Devoluciones</th><th className="num">Unidades</th><th className="num">Total s/IVA</th><th className="num">Acreditado</th><th className="num">Sin retirar</th></tr>
                  </thead>
                  <tbody>
                    {stats.top_proveedores.length === 0 && <tr><td colSpan={6} style={{ color: 'var(--gray-muted)' }}>Todavía no hay devoluciones cargadas.</td></tr>}
                    {stats.top_proveedores.map((p) => (
                      <tr key={p.proveedor}>
                        <td><strong>{p.proveedor}</strong></td>
                        <td className="num">{p.cantidad}</td>
                        <td className="num"><span className="hist-chip cant">{p.unidades}</span></td>
                        <td className="num sin-iva">{pesos2(p.total_sin_iva)}</td>
                        <td className="num con-iva">{pesos2(p.acreditado)}</td>
                        <td className="num">{p.pendientes > 0 ? <span className="hist-chip nd">{p.pendientes}</span> : <span className="hist-chip nada">0</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <h3 className="hist-subtitulo">Lo que más se devolvió</h3>
              <div className="hist-tabla-wrap" style={{ marginTop: 4 }}>
                <table className="hist-tabla" style={{ minWidth: 480 }}>
                  <thead>
                    <tr><th>Producto</th><th className="num">Veces</th><th className="num">Unidades</th><th className="num">Total s/IVA</th></tr>
                  </thead>
                  <tbody>
                    {stats.top_productos.map((p) => (
                      <tr key={p.producto}>
                        <td>{p.producto}</td>
                        <td className="num">{p.cantidad}</td>
                        <td className="num"><span className="hist-chip cant">{p.unidades}</span></td>
                        <td className="num sin-iva">{pesos2(p.total_sin_iva)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {stats.por_resolucion?.length > 0 && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: 'var(--gray-muted)' }}>Cómo se resolvieron:</span>
                  {stats.por_resolucion.map((r) => (
                    <span key={r.tipo} className={`hist-chip ${CLASE_RESOLUCION[r.tipo] || 'fuera'}`}>{ETIQUETAS_RESOLUCION[r.tipo] || r.tipo} · {r.cantidad}</span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {formAbierto && (
        <div style={{ ...card, marginTop: 12, borderLeft: '6px solid var(--yellow)' }}>
          <h3 style={{ margin: '0 0 10px', color: 'var(--charcoal)' }}>{editandoId ? '✏️ Editar devolución' : '➕ Nueva devolución'}</h3>
          <div className="dev-form-grid">
            <label style={{ ...etiqueta, position: 'relative' }}>
              Proveedor *
              <input className="corte-input" style={campo} value={form.proveedor} autoComplete="off" onChange={(e) => cambiarProveedor(e.target.value)} placeholder="Ej: Rodamientos SA" />
              {sugerenciasProveedor.length > 0 && (
                <div role="listbox" className="dev-sugerencias">
                  {sugerenciasProveedor.map((p) => (
                    <button key={p} type="button" onClick={() => { poner('proveedor', p); setSugerenciasProveedor([]) }}>{p}</button>
                  ))}
                </div>
              )}
            </label>
            <label style={{ ...etiqueta, position: 'relative', gridColumn: 'span 2' }}>
              Producto * {form.sku && <span className="hist-chip sku" style={{ alignSelf: 'flex-start' }}>SKU {form.sku} de Contabilium</span>}
              <input className="corte-input" style={campo} value={form.producto} autoComplete="off" onChange={(e) => cambiarProducto(e.target.value)} placeholder="Escribí para buscar en Contabilium (ej: Depósito 20L)" />
              {sugerencias.length > 0 && (
                <div role="listbox" className="dev-sugerencias">
                  {sugerencias.map((s) => (
                    <button key={s.codigo} type="button" onClick={() => elegirSugerencia(s)}>
                      {s.nombre || '(sin nombre)'} <span className="hist-chip sku">{s.codigo}</span>
                    </button>
                  ))}
                </div>
              )}
            </label>
            <label style={etiqueta}>
              Cantidad *
              <input className="corte-input" style={campo} type="number" min="1" step="1" value={form.cantidad} onChange={(e) => poner('cantidad', e.target.value)} />
            </label>
            <label style={etiqueta}>
              Precio de compra s/IVA (c/u)
              <input className="corte-input" style={campo} inputMode="decimal" value={form.precio} onChange={(e) => poner('precio', e.target.value)} placeholder="Ej: 12.500,50" />
            </label>
            <label style={etiqueta}>
              Total s/IVA
              <input className="corte-input" style={{ ...campo, opacity: 0.8 }} value={totalForm == null ? '—' : pesos2(totalForm)} readOnly tabIndex={-1} />
            </label>
            <label style={etiqueta}>
              Factura de compra
              <input className="corte-input" style={campo} value={form.comprobante} onChange={(e) => poner('comprobante', e.target.value)} placeholder="Ej: 0001-00004321" />
            </label>
            <label style={etiqueta}>
              Motivo
              <input className="corte-input" style={campo} value={form.motivo} onChange={(e) => poner('motivo', e.target.value)} placeholder="Ej: Pico roto" />
            </label>
            <label style={etiqueta}>
              Nota
              <input className="corte-input" style={campo} value={form.nota} onChange={(e) => poner('nota', e.target.value)} placeholder="Opcional" />
            </label>
          </div>

          {!editandoId && (
            <div style={{ marginTop: 10 }}>
              <button type="button" className="sort-btn" onClick={() => inputFotoRef.current?.click()} disabled={comprimiendoFoto}>
                📷 {comprimiendoFoto ? 'Procesando foto...' : fotoElegida ? fotoElegida.name : 'Agregar foto (opcional)'}
              </button>
              <input
                ref={inputFotoRef}
                type="file"
                accept="image/*"
                capture="environment"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const archivo = e.target.files?.[0]
                  e.target.value = ''
                  if (!archivo) return
                  setComprimiendoFoto(true)
                  setFotoElegida(await comprimirFoto(archivo))
                  setComprimiendoFoto(false)
                }}
              />
            </div>
          )}

          {errorForm && <div className="error-state" role="alert" style={{ marginTop: 10 }}>{errorForm}</div>}

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className="scan-btn" onClick={guardar} disabled={guardando}>{guardando ? '⏳ Guardando...' : '💾 Guardar'}</button>
            <button className="revert-btn" onClick={cerrarForm} disabled={guardando}>Cancelar</button>
          </div>
        </div>
      )}

      {avisoRetiro && <div role="status" style={{ marginTop: 10, color: 'var(--ok)', fontWeight: 700 }}>{avisoRetiro}</div>}

      {seleccion.size > 0 && !modalRetiro && (
        <div className="dev-barra-retiro" role="region" aria-label="Devoluciones elegidas">
          <strong>{seleccion.size} {seleccion.size === 1 ? 'devolución elegida' : 'devoluciones elegidas'}</strong>
          <button className="scan-btn" onClick={() => { setFechaRetiro(hoyISO()); setAvisoRetiro(null); setModalRetiro(true) }}>📅 Registrar retiro</button>
          <button className="revert-btn" onClick={() => setSeleccion(new Set())}>Cancelar</button>
        </div>
      )}

      {modalRetiro && seleccion.size > 0 && (
        <div className="modal-overlay" onClick={() => !retirando && setModalRetiro(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Registrar retiro" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h3>Registrar retiro del proveedor</h3>
              <button className="modal-close" onClick={() => setModalRetiro(false)} disabled={retirando} aria-label="Cerrar">✕</button>
            </div>
            <div className="modal-body">
              <p style={{ margin: '0 0 12px' }}><strong>{seleccion.size} {seleccion.size === 1 ? 'devolución' : 'devoluciones'}</strong> {seleccion.size === 1 ? 'pasa' : 'pasan'} a retirada{seleccion.size === 1 ? '' : 's'}.</p>
              <label style={{ ...etiqueta, fontSize: 13 }}>
                Fecha de retiro
                <input type="date" className="corte-input" style={{ width: 170, maxWidth: 'none' }} value={fechaRetiro} max={hoyISO()} onChange={(e) => setFechaRetiro(e.target.value)} autoFocus />
              </label>
            </div>
            <div className="modal-footer">
              <button className="revert-btn" onClick={() => setModalRetiro(false)} disabled={retirando}>Cancelar</button>
              <button className="scan-btn" onClick={confirmarRetiro} disabled={retirando || !fechaRetiro}>{retirando ? '⏳ Guardando…' : '✅ Confirmar retiro'}</button>
            </div>
          </div>
        </div>
      )}

      <div className="hist-tabla-wrap">
        <table className="hist-tabla dev-tabla" style={{ minWidth: 1000 }}>
          <thead>
            <tr>
              <th style={{ width: 28 }}>
                <input type="checkbox" aria-label="Elegir todas las sin retirar" checked={pendientesVisibles.length > 0 && pendientesVisibles.every((d) => seleccion.has(d.id))}
                  onChange={(e) => setSeleccion(e.target.checked ? new Set(pendientesVisibles.map((d) => d.id)) : new Set())} />
              </th>
              {COLUMNAS.map((c) => (
                <th key={c.id} className={`${c.num ? 'num' : ''} ${orden === c.id ? 'activa' : ''}`} aria-sort={orden === c.id ? (desc ? 'descending' : 'ascending') : 'none'}>
                  <button type="button" onClick={() => ordenarPor(c)} title="Ordenar por esta columna">
                    {c.label}{orden === c.id ? (desc ? ' ▼' : ' ▲') : ' ↕'}
                  </button>
                </th>
              ))}
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {cargando && ordenadas.length === 0 && <tr><td colSpan={COLUMNAS.length + 2} style={{ color: 'var(--gray-muted)' }}>Cargando...</td></tr>}
            {!cargando && ordenadas.length === 0 && (
              <tr><td colSpan={COLUMNAS.length + 2} style={{ color: 'var(--gray-muted)' }}>No hay devoluciones con estos filtros.</td></tr>
            )}
            {ordenadas.map((d) => (
              <Fragment key={d.id}>
                <tr className={d.resolucion_tipo === 'rechazado' ? 'nc' : ''}>
                  <td><input type="checkbox" aria-label={`Elegir ${d.producto}`} checked={seleccion.has(d.id)} onChange={() => alternarFila(d.id)} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fechaCorta(d.creado_en)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {d.devuelto_en ? fechaCorta(d.devuelto_en) : <span className="hist-chip nd">⏳ Sin retirar</span>}
                  </td>
                  <td><strong>{d.proveedor}</strong></td>
                  <td>{d.sku ? <span className="hist-chip sku">{d.sku}</span> : <span className="hist-chip nada">sin SKU</span>}</td>
                  <td>
                    {d.producto}
                    {d.nota && <div style={{ fontSize: 12, color: 'var(--gray-muted)' }}>{d.nota}</div>}
                  </td>
                  <td className="num"><span className="hist-chip cant">{d.cantidad}</span></td>
                  <td className="num sin-iva">{pesos2(d.precio_compra_sin_iva)}</td>
                  <td className="num con-iva">{pesos2(d.total_sin_iva)}</td>
                  <td>{d.motivo || <span style={{ color: 'var(--gray-muted)' }}>—</span>}</td>
                  <td>{d.comprobante_compra || <span style={{ color: 'var(--gray-muted)' }}>—</span>}</td>
                  <td>
                    {d.estado === 'pendiente'
                      ? <span className="hist-chip nd">⏳ Sin retirar</span>
                      : <span className="hist-chip fc">✅ Retirada</span>}
                  </td>
                  <td>
                    {d.resolucion_tipo ? (
                      <>
                        <span className={`hist-chip ${CLASE_RESOLUCION[d.resolucion_tipo] || 'fuera'}`}>{ETIQUETAS_RESOLUCION[d.resolucion_tipo] || d.resolucion_tipo}</span>
                        {d.resolucion_monto != null && <div className="mono" style={{ fontSize: 12 }}>{pesos2(d.resolucion_monto)}</div>}
                        {d.resolucion_detalle && <div style={{ fontSize: 12, color: 'var(--gray-muted)' }}>{d.resolucion_detalle}</div>}
                      </>
                    ) : d.estado === 'devuelto' ? (
                      <span className="hist-chip nada">sin resolver</span>
                    ) : <span style={{ color: 'var(--gray-muted)' }}>—</span>}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 150 }}>
                      {d.estado === 'pendiente' && <button className="scan-btn" onClick={() => elegirParaRetiro(d)}>✅ Registrar retiro</button>}
                      {d.estado === 'devuelto' && resolucionAbiertaId !== d.id && (
                        <button className="sort-btn" onClick={() => abrirResolucion(d)}>📝 {d.resolucion_tipo ? 'Resolución' : 'Resolver'}</button>
                      )}
                      {d.estado === 'devuelto' && <button className="sort-btn" onClick={() => elegirParaRetiro(d)} title="Cambiar la fecha de retiro">📅</button>}
                      {d.tiene_foto && <button className="sort-btn" onClick={() => verFoto(d.id)} title="Ver foto">📷</button>}
                      <button className="sort-btn" onClick={() => abrirEdicion(d)} title="Editar">✏️</button>
                      <button className="revert-btn" onClick={() => borrar(d)} title="Borrar">✕</button>
                    </div>
                  </td>
                </tr>
                {resolucionAbiertaId === d.id && (
                  <tr>
                    <td colSpan={COLUMNAS.length + 2} style={{ background: 'var(--bg-aviso)' }}>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                        <label style={{ ...etiqueta, flex: '1 1 190px' }}>
                          ¿Cómo se resolvió?
                          <select className="corte-input" style={campo} value={resolucionTipo} onChange={(e) => setResolucionTipo(e.target.value)}>
                            {Object.entries(ETIQUETAS_RESOLUCION).map(([valor, et]) => <option key={valor} value={valor}>{et}</option>)}
                          </select>
                        </label>
                        {CON_MONTO.includes(resolucionTipo) && (
                          <label style={{ ...etiqueta, flex: '1 1 150px' }}>
                            Monto s/IVA acreditado
                            <input className="corte-input" style={campo} inputMode="decimal" value={resolucionMonto} onChange={(e) => setResolucionMonto(e.target.value)} placeholder={d.total_sin_iva != null ? `Ej: ${String(d.total_sin_iva).replace('.', ',')}` : 'Ej: 15.000'} />
                          </label>
                        )}
                        <label style={{ ...etiqueta, flex: '2 1 240px' }}>
                          Detalle
                          <input className="corte-input" style={campo} value={resolucionDetalle} onChange={(e) => setResolucionDetalle(e.target.value)} placeholder="Ej: NC 0001-00000077, o qué producto te mandaron" />
                        </label>
                        <button className="scan-btn" onClick={() => guardarResolucion(d.id)} disabled={guardandoResolucion}>{guardandoResolucion ? '⏳ Guardando...' : '💾 Guardar'}</button>
                        <button className="revert-btn" onClick={() => setResolucionAbiertaId(null)} disabled={guardandoResolucion}>Cancelar</button>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gray-muted)', marginTop: 6 }}>{ordenadas.length} {ordenadas.length === 1 ? 'devolución' : 'devoluciones'} en pantalla</div>

      <ImageLightbox url={zoomUrl} onClose={() => setZoomUrl(null)} />
    </div>
  )
}
