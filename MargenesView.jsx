import { useEffect, useRef, useState } from 'react'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { apiFetch } from './api.js'

// Margen de cada venta de ML = Total que muestra ML (precio − cargo por vender − costo fijo − impuestos)
// − costo del producto en el proveedor con IVA. Por ahora solo Expoyer.

const pesos = (n) => (n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n))
const pesosExactos = (n) => (n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(n))
const hoy = () => new Date().toLocaleDateString('en-CA')

const ESTADOS = {
  ok: null,
  falta_codigo: { texto: 'Falta código de proveedor', clase: 'badge-sin-explicar' },
  proveedor_no_integrado: { texto: 'Proveedor sin integrar', clase: 'badge-acordar' },
  sin_producto: { texto: 'SKU no está en Contabilium', clase: 'badge-acordar' },
  error: { texto: 'Esperando datos', clase: 'badge-sin-explicar' },
}

function colorMargen(pct) {
  if (pct == null) return 'var(--gray-muted)'
  if (pct < 0) return 'var(--alerta)'
  if (pct < 10) return 'var(--atencion)'
  return 'var(--ok)'
}

function FilaFaltaCodigo({ fila, onGuardado, onUnauthorized }) {
  const [codigo, setCodigo] = useState(fila.codigo_proveedor || '')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)

  const guardar = () => {
    setGuardando(true)
    setMensaje(null)
    apiFetch('/margenes/codigo-proveedor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku: fila.sku, codigo }),
    }, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        return d
      })
      .then((d) => {
        setMensaje(d.simulado
          ? `Prueba: no se guardó. Expoyer: ${d.producto.codigo_comercial}, costo ${pesosExactos(d.producto.costo_sin_iva)} + IVA`
          : `Guardado: ${d.producto.codigo_comercial}, costo ${pesosExactos(d.producto.costo_sin_iva)} + IVA`)
        if (!d.simulado) onGuardado()
      })
      .catch((e) => setMensaje(`Error: ${e.message}`))
      .finally(() => setGuardando(false))
  }

  return (
    <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div className="title-cell">{fila.titulo}</div>
        <span className="id-cell mono">{fila.ventas} {fila.ventas === 1 ? 'venta' : 'ventas'}</span>
      </div>
      <div style={{ fontSize: 12, color: 'var(--gray-muted)' }}>
        SKU <span className="mono">{fila.sku || 'sin SKU'}</span>
        {' · '}{fila.proveedor ? `Proveedor: ${fila.proveedor}` : 'Sin proveedor en Contabilium'}
        {fila.codigo_proveedor && <> · el código cargado (<span className="mono">{fila.codigo_proveedor}</span>) no está en {fila.proveedor || 'Expoyer'}</>}
      </div>
      {fila.proveedor === 'Tecnorep' && <div className="mg-nota">Anotá el código de Tecnorep en Observaciones del producto, en Contabilium. Se vuelve a buscar solo una vez por día.</div>}
      {fila.sku && fila.proveedor !== 'Tecnorep' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="search-input"
            style={{ flex: '1 1 160px' }}
            placeholder="Código Expoyer (ej: 1192W00-I)"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && codigo.trim() && guardar()}
          />
          <button className="scan-btn" onClick={guardar} disabled={guardando || !codigo.trim()}>
            {guardando ? 'Guardando…' : 'Guardar en Contabilium'}
          </button>
        </div>
      )}
      {mensaje && <div style={{ fontSize: 12, color: mensaje.startsWith('Error') ? 'var(--alerta)' : 'var(--gray-muted)' }}>{mensaje}</div>}
    </div>
  )
}

const fechaCorta = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' })

// De dónde salió el costo: leído al vender, tomado del histórico a la fecha de la venta, o leído después (aproximado).
function FuenteCosto({ i }) {
  if (i.fuente_costo === 'historial') {
    return <div style={{ color: 'var(--gray-muted)', paddingLeft: 12 }}>costo que regía desde el {fechaCorta(i.historial_desde)} (hoy: {pesosExactos(i.costo_actual_sin_iva)} + IVA)</div>
  }
  if (i.fuente_costo === 'posterior') {
    return <div style={{ color: 'var(--atencion)', paddingLeft: 12 }}>⚠️ costo leído {i.dias_despues} días después de la venta (todavía no había histórico de esa fecha)</div>
  }
  if (i.costo_leido) {
    return <div style={{ color: 'var(--gray-muted)', paddingLeft: 12 }}>costo al momento de la venta (leído el {fechaCorta(i.costo_leido)})</div>
  }
  return null
}

function FilaVenta({ v }) {
  const [abierta, setAbierta] = useState(false)
  const estado = ESTADOS[v.estado]
  const errorOrden = v.items.find((i) => i.error_orden)?.error_orden
  const items = v.items.filter((i) => !i.error_orden)
  return (
    <div className="row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4, cursor: 'pointer' }} onClick={() => setAbierta(!abierta)}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div className="title-cell">{v.titulo}{v.provisoria && v.estado === 'ok' && <span className="mg-sku"> · provisoria</span>}</div>
        {v.margen != null && v.estado === 'ok'
          ? <span className="mono" style={{ fontWeight: 700, color: colorMargen(v.margen_pct), whiteSpace: 'nowrap' }}>{pesos(v.margen)} ({v.margen_pct}%)</span>
          : estado && <span className={`badge ${estado.clase}`} style={{ marginTop: 0 }}>{estado.texto}</span>}
      </div>
      <div style={{ fontSize: 12, color: 'var(--gray-muted)' }}>
        {new Date(v.fecha).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        {' · '}#{v.order_id} · Precio {pesos(v.precio)} · Total ML {pesos(v.total_ml)} · Costo {pesos(v.costo_con_iva)}
      </div>
      {abierta && (
        <div style={{ fontSize: 12, display: 'grid', gap: 2, marginTop: 4 }}>
          <div>Precio: <span className="mono">{pesosExactos(v.precio)}</span></div>
          <div>− Cargo por vender (con costo fijo): <span className="mono">{pesosExactos(v.cargo_por_vender)}</span></div>
          <div>− Impuestos: <span className="mono">{v.impuestos == null ? 'no se pudo leer' : pesosExactos(v.impuestos)}</span></div>
          <div>{v.envio < 0 ? '−' : '+'} {v.envio_concepto || 'Envío'}{v.envio_parte > 0 && v.envio_parte < 0.999 ? ' (su parte del carrito)' : ''}: <span className="mono">{v.envio == null ? 'todavía sin leer' : pesosExactos(Math.abs(v.envio))}</span></div>
          <div><strong>= Total ML: <span className="mono">{pesosExactos(v.total_ml)}</span></strong></div>
          {items.map((i, k) => (
            <div key={k}>
              − {i.cantidad} × <span className="mono">{i.codigo_comercial || i.sku || 'sin SKU'}</span>
              {i.costo_con_iva != null
                ? <> en {i.proveedor}: <span className="mono">{pesosExactos(i.costo_sin_iva)}</span> + IVA = <span className="mono">{pesosExactos(i.costo_con_iva)}</span></>
                : <> — {ESTADOS[i.estado]?.texto || i.estado}{i.error ? ` (${i.error})` : ''}</>}
              {i.costo_con_iva != null && <FuenteCosto i={i} />}
            </div>
          ))}
          {v.es_flex && <div>− Mensajería Flex: <span className="mono">{v.mensajeria ? pesosExactos(v.mensajeria) : 'falta cargar una planilla'}</span>{v.mensajeria_estimada && <span style={{ color: 'var(--atencion)' }}> estimado, falta la planilla de esa semana</span>}</div>}
          {v.margen != null && <div><strong>= Margen: <span className="mono">{pesosExactos(v.margen)}</span> ({v.margen_pct}% del precio)</strong></div>}
          {errorOrden && <div style={{ color: 'var(--alerta)' }}>{errorOrden}</div>}
        </div>
      )}
    </div>
  )
}

const enDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toLocaleDateString('en-CA')
}
const PERIODOS = [
  { id: 'hoy', texto: 'Hoy', rango: () => [hoy(), hoy()] },
  { id: 'ayer', texto: 'Ayer', rango: () => [enDias(1), enDias(1)] },
  { id: '7', texto: '7 días', rango: () => [enDias(6), hoy()] },
  { id: 'mes', texto: 'Este mes', rango: () => [`${hoy().slice(0, 8)}01`, hoy()] },
  { id: '30', texto: '30 días', rango: () => [enDias(29), hoy()] },
]
const COBERTURA = [
  { id: 'ok', texto: 'Con margen', color: 'var(--ok)' },
  { id: 'proveedor_no_integrado', texto: 'Otro proveedor', color: 'var(--gray-muted)' },
  { id: 'falta_codigo', texto: 'Falta código', color: 'var(--atencion)' },
  { id: 'sin_producto', texto: 'No está en Contabilium', color: 'var(--info)' },
  { id: 'error', texto: 'Esperando datos', color: 'var(--alerta)' },
]
const COLUMNAS_PRODUCTO = [
  { id: 'titulo', texto: 'Producto' },
  { id: 'unidades', texto: 'Unidades', num: true },
  { id: 'facturacion', texto: 'Vendido', num: true },
  { id: 'costo', texto: 'Costo con IVA', num: true },
  { id: 'margen_unidad', texto: 'Ganancia c/u', num: true },
  { id: 'margen', texto: 'Ganancia', num: true },
  { id: 'margen_pct', texto: 'Margen', num: true },
]

async function leerJson(ruta, onUnauthorized) {
  const res = await apiFetch(ruta, {}, onUnauthorized)
  const d = await res.json()
  if (!res.ok) throw new Error(d.detail || 'Error')
  return d
}

function Cobertura({ cobertura, total }) {
  if (!total) return null
  const conDatos = COBERTURA.filter((c) => cobertura[c.id] > 0)
  return (
    <div className="mg-cobertura">
      <div className="mg-barra" aria-hidden="true">
        {conDatos.map((c) => <span key={c.id} style={{ flexGrow: cobertura[c.id], background: c.color }} />)}
      </div>
      <div className="mg-leyenda">
        {conDatos.map((c) => (
          <span key={c.id}><i style={{ background: c.color }} />{c.texto}: <strong>{cobertura[c.id]}</strong> ({Math.round((cobertura[c.id] / total) * 100)}%)</span>
        ))}
      </div>
    </div>
  )
}

function GrillaProductos({ productos }) {
  const [orden, setOrden] = useState({ id: 'margen', desc: true })
  const [q, setQ] = useState('')
  const [todos, setTodos] = useState(false)
  const palabras = q.toLowerCase().split(/\s+/).filter(Boolean)
  const filas = productos
    .filter((p) => palabras.every((w) => `${p.titulo} ${p.sku} ${p.codigo}`.toLowerCase().includes(w)))
    .sort((x, y) => {
      const [i, j] = [x[orden.id], y[orden.id]]
      const r = typeof i === 'string' ? i.localeCompare(j || '') : (i ?? -Infinity) - (j ?? -Infinity)
      return orden.desc ? -r : r
    })
  const visibles = todos ? filas : filas.slice(0, 25)
  return (
    <>
      <input className="search-input mg-buscar" placeholder="Buscar producto o código…" aria-label="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="hist-tabla-wrap">
        <table className="hist-tabla mg-tabla">
          <thead>
            <tr>{COLUMNAS_PRODUCTO.map((c) => (
              <th key={c.id} className={c.num ? 'num' : ''} aria-sort={orden.id === c.id ? (orden.desc ? 'descending' : 'ascending') : 'none'}>
                <button type="button" onClick={() => setOrden({ id: c.id, desc: orden.id === c.id ? !orden.desc : !!c.num })}>
                  {c.texto}{orden.id === c.id && (orden.desc ? ' ▼' : ' ▲')}
                </button>
              </th>
            ))}</tr>
          </thead>
          <tbody>
            {visibles.map((p) => (
              <tr key={p.sku}>
                <td>{p.titulo}<div className="mg-sku mono">{p.codigo || p.sku}{p.aproximadas > 0 && <span title="Costo leído varios días después de la venta"> · costo aproximado</span>}</div></td>
                <td className="num">{p.unidades}</td>
                <td className="num">{pesos(p.facturacion)}</td>
                <td className="num">{pesos(p.costo)}</td>
                <td className="num">{pesos(p.margen_unidad)}</td>
                <td className="num" style={{ fontWeight: 700 }}>{pesos(p.margen)}</td>
                <td className="num" style={{ fontWeight: 700, color: colorMargen(p.margen_pct) }}>{p.margen_pct == null ? '—' : `${p.margen_pct}%`}</td>
              </tr>
            ))}
            {filas.length === 0 && <tr><td colSpan={COLUMNAS_PRODUCTO.length} style={{ color: 'var(--gray-muted)' }}>No hay productos para mostrar.</td></tr>}
          </tbody>
        </table>
      </div>
      {filas.length > 25 && <button className="sort-btn mg-mas" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${filas.length} productos`}</button>}
    </>
  )
}

function ListaVentas({ desde, hasta, filtro, setFiltro, version, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [buscado, setBuscado] = useState('')
  const [pagina, setPagina] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const pedido = useRef(0)

  useEffect(() => { const t = setTimeout(() => setBuscado(q), 300); return () => clearTimeout(t) }, [q])
  useEffect(() => setPagina(1), [desde, hasta, filtro, buscado])
  useEffect(() => {
    const id = ++pedido.current
    leerJson(`/margenes/lista?desde=${desde}&hasta=${hasta}&filtro=${filtro}&pagina=${pagina}&q=${encodeURIComponent(buscado)}`, onUnauthorized)
      .then((d) => { if (id === pedido.current) { setData(d); setError(null) } })
      .catch((e) => { if (id === pedido.current) setError(e.message) })
  }, [desde, hasta, filtro, buscado, pagina, version])

  return (
    <>
      <div className="controls" style={{ padding: '0 0 10px' }}>
        <input className="search-input" style={{ flex: '1 1 220px' }} placeholder="Buscar por producto, código o n.º de venta…" aria-label="Buscar venta" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="tabs">
          {[['todas', 'Todas'], ['perdida', 'A pérdida'], ['bajo', 'Margen bajo'], ['sin_margen', 'Sin margen']].map(([id, texto]) => (
            <button key={id} className={`tab ${filtro === id ? 'active' : ''}`} onClick={() => setFiltro(id)}>{texto}</button>
          ))}
        </div>
      </div>
      {error && <div className="error-state">Error: {error}</div>}
      {data?.ventas.map((v) => <FilaVenta key={v.order_id} v={v} />)}
      {data?.total === 0 && <div className="empty-state">No hay ventas con este filtro.</div>}
      {data?.paginas > 1 && (
        <div className="mg-paginas">
          <button className="sort-btn" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span>Página {data.pagina} de {data.paginas} · {data.total} ventas</span>
          <button className="sort-btn" disabled={pagina >= data.paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</button>
        </div>
      )}
    </>
  )
}

// Prueba Tecnorep, Cromosol y Clover. Solo lee.
function ProbarConexiones({ onUnauthorized }) {
  const [codigo, setCodigo] = useState('21153')
  const [resultado, setResultado] = useState(null)
  const [probando, setProbando] = useState(false)
  const [error, setError] = useState(null)
  const [copiado, setCopiado] = useState(false)

  const probar = () => {
    setProbando(true)
    setError(null)
    setCopiado(false)
    leerJson(`/conexiones/probar?codigo_tecnorep=${encodeURIComponent(codigo.trim())}`, onUnauthorized)
      .then(setResultado)
      .catch((e) => setError(e.message))
      .finally(() => setProbando(false))
  }
  const copiar = () => navigator.clipboard.writeText(JSON.stringify(resultado, null, 1)).then(() => setCopiado(true)).catch(() => setError('No se pudo copiar.'))

  return (
    <div className="mg">
      <p className="mg-nota">Prueba si Miguelito puede entrar a cada una. Solo mira: no compra, no cobra y no cambia nada.</p>
      <div className="controls" style={{ padding: 0 }}>
        <label className="mg-fecha">Código de Tecnorep
          <input className="search-input" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </label>
        <button className="scan-btn" onClick={probar} disabled={probando || !codigo.trim()}>{probando ? 'Probando…' : 'Probar conexiones'}</button>
        {resultado && <button className="sort-btn" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar datos'}</button>}
      </div>
      {error && <div className="error-state">Error: {error}</div>}
      {resultado && (
        <div className="hist-tabla-wrap">
          <table className="hist-tabla">
            <thead><tr><th>Conexión</th><th>Estado</th><th>Detalle</th></tr></thead>
            <tbody>
              {Object.entries(resultado).map(([nombre, r]) => (
                <tr key={nombre}><td>{nombre}</td><td><span className={`hist-chip ${r.ok ? 'fc' : 'nc'}`}>{r.ok ? 'Anda' : 'No anda'}</span></td><td style={{ whiteSpace: 'normal' }}>{r.detalle}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function VentasMargenes({ onUnauthorized }) {
  const [periodo, setPeriodo] = useState('7')
  const [[desde, hasta], setRango] = useState(() => PERIODOS.find((p) => p.id === '7').rango())
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [seccion, setSeccion] = useState('productos')
  const [filtro, setFiltro] = useState('todas')
  const [version, setVersion] = useState(0)
  const consulta = useRef(0)
  const timer = useRef(null)

  // El servidor responde al instante con lo guardado y completa el resto por su cuenta: mientras tanto se refresca solo.
  const cargar = (forzar = false) => {
    const id = ++consulta.current
    clearTimeout(timer.current)
    setError(null)
    const pedir = (f) => leerJson(`/margenes/tablero?desde=${desde}&hasta=${hasta}${f ? '&forzar=true' : ''}`, onUnauthorized)
      .then((d) => {
        if (id !== consulta.current) return
        setData(d)
        setVersion((n) => n + 1)
        if (d.completando) timer.current = setTimeout(() => pedir(false), 5000)
      })
      .catch((e) => { if (id === consulta.current) setError(e.message) })
    pedir(forzar)
  }

  useEffect(() => {
    if (!desde || !hasta) return undefined
    cargar()
    return () => { consulta.current++; clearTimeout(timer.current) }
  }, [desde, hasta])

  const elegirFecha = (d, h) => { setPeriodo(null); setRango([d, h]) }
  const irAVentas = (f) => { setFiltro(f); setSeccion('ventas') }

  const vigente = data && data.desde === desde && data.hasta === hasta
  const r = vigente ? data.resumen : null
  const b = data?.barrido
  const avance = b?.corriendo && b.desde === desde && b.hasta === hasta && b.dias_total > 0 ? b : null

  return (
    <div className="mg">
      <div className="controls" style={{ padding: 0 }}>
        <div className="tabs">
          {PERIODOS.map((p) => <button key={p.id} className={`tab ${periodo === p.id ? 'active' : ''}`} onClick={() => { setPeriodo(p.id); setRango(p.rango()) }}>{p.texto}</button>)}
        </div>
        <label className="mg-fecha">Desde
          <input type="date" className="search-input" value={desde} max={hoy()} onChange={(e) => e.target.value && elegirFecha(e.target.value, e.target.value > hasta ? e.target.value : hasta)} />
        </label>
        <label className="mg-fecha">Hasta
          <input type="date" className="search-input" value={hasta} min={desde} max={hoy()} onChange={(e) => e.target.value && elegirFecha(desde, e.target.value)} />
        </label>
        <button className="sort-btn" onClick={() => cargar(true)} disabled={!!data?.completando}>🔄 Actualizar</button>
      </div>

      {error && <div className="error-state">Error: {error}</div>}
      {!r && !error && <div className="loading-state">Cargando…</div>}

      {r && (
        <>
          {data.completando && (
            <div className="mg-aviso" role="status">
              Completando ventas en segundo plano{avance ? `: ${avance.dias_hechos} de ${avance.dias_total} días` : ''}. Los números se actualizan solos.
            </div>
          )}
          {b?.error && !data.completando && <div className="mg-aviso" role="status">{b.error} Tocá Actualizar para reintentar.</div>}

          <div className="hist-kpis">
            <div className="hist-kpi verde mg-principal">
              <small>Ganancia</small>
              <strong style={r.margen < 0 ? { color: "var(--alerta)" } : undefined}>{pesos(r.margen)}</strong>
              <span className="hist-kpi-sub">{r.margen_pct == null ? 'sin ventas con margen' : `${r.margen_pct}% de lo vendido`}</span>
            </div>
            <div className="hist-kpi"><small>Vendido</small><strong>{pesos(r.facturacion)}</strong><span className="hist-kpi-sub">{r.con_margen} ventas con margen</span></div>
            <div className="hist-kpi naranja"><small>Cargos de ML e impuestos</small><strong>{pesos(r.cargos)}</strong><span className="hist-kpi-sub">{r.facturacion ? `${Math.round((r.cargos / r.facturacion) * 100)}% de lo vendido` : ''}</span></div>
            <div className="hist-kpi amarillo"><small>Costo con IVA</small><strong>{pesos(r.costo)}</strong><span className="hist-kpi-sub">de los productos</span></div>
            <div className="hist-kpi naranja"><small>Envíos</small><strong>{pesos(r.envio_ml - r.mensajeria)}</strong><span className="hist-kpi-sub">ML {pesos(r.envio_ml)} · mensajería {pesos(-r.mensajeria)}</span></div>
            <button type="button" className={`hist-kpi mg-kpi-boton ${r.perdidas ? 'mg-rojo' : 'verde'}`} onClick={() => irAVentas('perdida')}>
              <small>Ventas a pérdida ›</small><strong>{r.perdidas}</strong><span className="hist-kpi-sub">{r.perdidas ? `${pesos(r.monto_perdido)} en total` : 'ninguna'}</span>
            </button>
            <button type="button" className="hist-kpi naranja mg-kpi-boton" onClick={() => irAVentas('bajo')}>
              <small>Margen bajo ›</small><strong>{r.bajas}</strong><span className="hist-kpi-sub">menos del 10%</span>
            </button>
          </div>

          <p className="mg-nota">
            Los números de arriba son de <strong>{r.con_margen} de {r.ventas}</strong> ventas: por ahora solo se conoce el costo de los productos de Expoyer y Tecnorep.
            {r.provisorias > 0 && ` Las ${r.provisorias} de los últimos 3 días son provisorias: se vuelven a leer solas y pueden cambiar.`}
            {r.mensajeria_estimada > 0 && ` En ${r.mensajeria_estimada} ventas Flex la mensajería es estimada, hasta que cargues la planilla de esa semana.`}
            {r.envio_pendiente > 0 && ` A ${r.envio_pendiente} todavía les falta el costo de envío.`}
            {r.aproximadas > 0 && ` En ${r.aproximadas} el costo es aproximado, porque se leyó días después de la venta.`}
          </p>
          <Cobertura cobertura={data.cobertura} total={r.ventas} />

          {data.dias.length > 1 && (
            <div className="mg-grafico">
              <h2 className="section-title">Ganancia por día</h2>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={data.dias} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--gray-line)" vertical={false} />
                  <XAxis dataKey="dia" tickFormatter={(d) => `${d.slice(8)}/${d.slice(5, 7)}`} tick={{ fontSize: 12, fill: 'var(--gray-muted)' }} />
                  <YAxis tickFormatter={(n) => (Math.abs(n) >= 1000 ? `${Math.round(n / 1000)} mil` : n)} tick={{ fontSize: 12, fill: 'var(--gray-muted)' }} width={60} />
                  <Tooltip cursor={{ fill: 'var(--gray-line)', opacity: 0.4 }} contentStyle={{ background: 'var(--card-bg)', border: '1px solid var(--gray-line)', color: 'var(--charcoal)' }}
                    itemStyle={{ color: 'var(--charcoal)' }} labelFormatter={(d) => `${d.slice(8)}/${d.slice(5, 7)}`}
                    formatter={(n, _k, p) => [`${pesos(n)} (${p.payload.margen_pct}%) en ${p.payload.ventas} ventas`, 'Ganancia']} />
                  <Bar dataKey="margen" fill="var(--info)" radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="tabs mg-secciones">
            <button className={`tab ${seccion === 'productos' ? 'active' : ''}`} onClick={() => setSeccion('productos')}>Por producto ({data.productos.length})</button>
            <button className={`tab ${seccion === 'ventas' ? 'active' : ''}`} onClick={() => irAVentas('todas')}>Venta por venta ({r.ventas})</button>
            <button className={`tab ${seccion === 'codigos' ? 'active' : ''}`} onClick={() => setSeccion('codigos')}>Falta código ({data.falta_codigo.length})</button>
          </div>

          {seccion === 'productos' && <GrillaProductos productos={data.productos} />}
          {seccion === 'ventas' && <ListaVentas desde={desde} hasta={hasta} filtro={filtro} setFiltro={setFiltro} version={version} onUnauthorized={onUnauthorized} />}
          {seccion === 'codigos' && (
            <>
              <p className="mg-nota">
                Productos sin código de Expoyer: al cargarlo, sus ventas pasan a tener margen.
                {data.contabilium_simulado && ' Modo de prueba: no se va a guardar nada.'}
              </p>
              <div className="mg-aviso">⚠ Antes de cargar varios, probá con uno y revisá en Contabilium que no se le haya borrado el proveedor: la documentación avisa que puede pasar.</div>
              {data.falta_codigo.map((f) => <FilaFaltaCodigo key={f.sku || f.titulo} fila={f} onGuardado={() => cargar()} onUnauthorized={onUnauthorized} />)}
              {data.falta_codigo.length === 0 && <div className="empty-state">No falta ningún código en estas fechas.</div>}
            </>
          )}
        </>
      )}
    </div>
  )
}

// Histórico de costos: un renglón por cada precio distinto que tuvo el producto en el proveedor. Se arma solo: cada
// venta lee el costo y una vez por día se vuelven a consultar todos los productos seguidos.
function HistoricoProducto({ sku, onUnauthorized }) {
  const [historial, setHistorial] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    apiFetch(`/margenes/costos/${encodeURIComponent(sku)}`, {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        setHistorial(d.historial)
      })
      .catch((e) => setError(e.message))
  }, [sku])

  if (error) return <div className="error-state">Error: {error}</div>
  if (!historial) return <div className="loading-state">Cargando…</div>

  // Escalones: cada costo rige desde su fecha hasta el siguiente; el último, hasta la última vez que se confirmó.
  const puntos = historial.map((h) => ({ t: new Date(h.desde).getTime(), costo: h.costo_sin_iva }))
  const ultimo = historial[historial.length - 1]
  if (ultimo) puntos.push({ t: new Date(ultimo.visto_hasta).getTime(), costo: ultimo.costo_sin_iva })

  return (
    <div onClick={(e) => e.stopPropagation()} style={{ marginTop: 6 }}>
      {historial.length > 1 && (
        <ResponsiveContainer width="100%" height={160}>
          <LineChart data={puntos} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--gray-line)" />
            <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={fechaCorta} tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={(n) => pesos(n)} tick={{ fontSize: 11 }} width={72} domain={['auto', 'auto']} />
            <Tooltip labelFormatter={fechaCorta} formatter={(n) => [pesosExactos(n), 'Costo sin IVA']} />
            <Line type="stepAfter" dataKey="costo" stroke="var(--navy)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
      <div style={{ fontSize: 12, display: 'grid', gap: 2 }}>
        {[...historial].reverse().map((h, k, arr) => {
          const anterior = arr[k + 1]
          const cambio = anterior ? ((h.costo_sin_iva / anterior.costo_sin_iva - 1) * 100).toFixed(1) : null
          return (
            <div key={h.desde}>
              Desde el {fechaCorta(h.desde)}: <span className="mono">{pesosExactos(h.costo_sin_iva)}</span> + IVA = <span className="mono">{pesosExactos(h.costo_con_iva)}</span>
              {cambio != null && <span style={{ color: cambio > 0 ? 'var(--alerta)' : 'var(--ok)' }}> ({cambio > 0 ? '+' : ''}{cambio}%)</span>}
              <span style={{ color: 'var(--gray-muted)' }}> · confirmado hasta el {fechaCorta(h.visto_hasta)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function HistoricoCostos({ onUnauthorized }) {
  const [productos, setProductos] = useState(null)
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    apiFetch('/margenes/costos', {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        setProductos(d.productos)
      })
      .catch((e) => setError(e.message))
  }, [])

  const filtro = busqueda.trim().toLowerCase()
  const visibles = (productos || []).filter((p) => !filtro || [p.sku, p.codigo, p.descripcion].some((x) => (x || '').toLowerCase().includes(filtro)))
  const conCambios = visibles.filter((p) => p.cambios > 0).length

  return (
    <>
      <div className="controls" style={{ marginBottom: 12 }}>
        <input className="search-input" placeholder="Buscar por SKU, código o descripción…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </div>
      {error && <div className="error-state">Error: {error}</div>}
      {!productos && !error && <div className="loading-state">Cargando…</div>}
      {productos && (
        <div className="list">
          <p style={{ fontSize: 12, color: 'var(--gray-muted)', margin: '0 0 8px 12px' }}>
            {visibles.length} productos seguidos · {conCambios} cambiaron de costo. Se suman solos cuando se venden.
          </p>
          {visibles.map((p) => (
            <div key={`${p.proveedor}-${p.sku}`} className="row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4, cursor: 'pointer' }}
              onClick={() => setAbierto(abierto === p.sku ? null : p.sku)}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div className="title-cell">{p.descripcion || p.sku}</div>
                <span className="mono" style={{ whiteSpace: 'nowrap' }}>{pesosExactos(p.costo_sin_iva)}</span>
                {p.cambio_pct != null && (
                  <span className="mono" style={{ whiteSpace: 'nowrap', fontWeight: 700, color: p.cambio_pct > 0 ? 'var(--alerta)' : 'var(--ok)' }}>
                    {p.cambio_pct > 0 ? '▲ +' : '▼ '}{p.cambio_pct}%
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--gray-muted)' }}>
                {p.proveedor} · <span className="mono">{p.codigo || p.sku}</span> · sin IVA, rige desde el {fechaCorta(p.desde)}
                {p.costo_anterior_sin_iva != null && <> · antes {pesosExactos(p.costo_anterior_sin_iva)}</>}
                {p.cambios > 1 && <> · {p.cambios} cambios</>}
              </div>
              {abierto === p.sku && <HistoricoProducto sku={p.sku} onUnauthorized={onUnauthorized} />}
            </div>
          ))}
          {visibles.length === 0 && <div className="empty-state">Todavía no hay costos guardados{filtro ? ' con esa búsqueda' : ''}.</div>}
        </div>
      )}
    </>
  )
}

// Planilla semanal de la mensajería: se controla la factura y queda el costo de cada envío Flex.
function EnviosFlex({ onUnauthorized }) {
  const [semanas, setSemanas] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState(null)
  const input = useRef(null)

  const cargar = () => leerJson('/flex/semanas', onUnauthorized).then((d) => setSemanas(d.semanas)).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [])

  const subir = async (e) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    setSubiendo(true)
    setError(null)
    setResultado(null)
    try {
      const fd = new FormData()
      fd.append('archivo', archivo)
      const res = await apiFetch('/flex/planilla', { method: 'POST', body: fd }, onUnauthorized)
      const d = await res.json()
      if (!res.ok) throw new Error(d.detail || 'Error')
      setResultado(d)
      await cargar()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubiendo(false)
    }
  }

  const periodo = (p) => p.split(' a ').map((d) => `${d.slice(8)}/${d.slice(5, 7)}`).join(' al ')

  return (
    <div className="mg">
      <p className="mg-nota">Subí la planilla que manda la mensajería cada semana. Miguelito controla la factura y descuenta el costo de cada envío del margen de su venta.</p>
      <div>
        <button className="scan-btn" onClick={() => input.current?.click()} disabled={subiendo}>{subiendo ? 'Leyendo…' : 'Subir planilla (.xlsx)'}</button>
        <input ref={input} type="file" accept=".xlsx" onChange={subir} hidden aria-label="Planilla de la mensajería" />
      </div>
      {error && <div className="error-state">Error: {error}</div>}
      {resultado && (
        <div className="mg-aviso" role="status">
          <strong>Semana del {periodo(resultado.periodo)}: {resultado.envios} envíos, {pesosExactos(resultado.total)}.</strong>
          {resultado.avisos.length === 0 ? ' La factura coincide con la lista.' : (
            <>
              <div style={{ marginTop: 6 }}>Para revisar ({resultado.avisos.length}):</div>
              <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{resultado.avisos.map((a) => <li key={a}>{a}</li>)}</ul>
            </>
          )}
        </div>
      )}
      {semanas?.length > 0 && (
        <div className="hist-tabla-wrap">
          <table className="hist-tabla">
            <thead><tr><th>Semana</th><th className="num">Envíos</th><th className="num">Total</th><th className="num">Promedio</th><th className="num">Sin entregar</th><th>Zonas</th></tr></thead>
            <tbody>
              {semanas.map((x) => (
                <tr key={x.periodo}>
                  <td>{periodo(x.periodo)}</td>
                  <td className="num">{x.envios}</td>
                  <td className="num">{pesosExactos(x.total)}</td>
                  <td className="num">{pesos(x.total / x.envios)}</td>
                  <td className="num">{x.no_entregados}</td>
                  <td>{Object.entries(x.zonas).sort().map(([z, n]) => `${z}: ${n}`).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {semanas?.length === 0 && <div className="empty-state">Todavía no hay planillas cargadas.</div>}
    </div>
  )
}

export default function MargenesView({ onUnauthorized }) {
  const [pestania, setPestania] = useState('ventas')
  return (
    <>
      <div className="tabs" style={{ padding: '16px var(--pad) 0' }}>
        <button className={`tab ${pestania === 'ventas' ? 'active' : ''}`} onClick={() => setPestania('ventas')}>Margen por venta</button>
        <button className={`tab ${pestania === 'costos' ? 'active' : ''}`} onClick={() => setPestania('costos')}>Histórico de costos</button>
        <button className={`tab ${pestania === 'flex' ? 'active' : ''}`} onClick={() => setPestania('flex')}>Envíos Flex</button>
        <button className={`tab ${pestania === 'conexiones' ? 'active' : ''}`} onClick={() => setPestania('conexiones')}>Conexiones</button>
      </div>
      {pestania === 'ventas' && <VentasMargenes onUnauthorized={onUnauthorized} />}
      {pestania === 'costos' && <HistoricoCostos onUnauthorized={onUnauthorized} />}
      {pestania === 'conexiones' && <ProbarConexiones onUnauthorized={onUnauthorized} />}
      {pestania === 'flex' && <EnviosFlex onUnauthorized={onUnauthorized} />}
    </>
  )
}
