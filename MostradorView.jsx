import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'
import Modal from './Modal.jsx'
import ProbarConexiones from './ProbarConexiones.jsx'

// Cobros del posnet (Clover) para facturar con un toque en Contabilium.
const pesos = (n) => (n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(n))
const hoy = () => new Date().toLocaleDateString('en-CA')
const ESTADOS = {
  pendiente: ['Pendiente', 'nd'], emitiendo: ['Emitiendo…', 'nd'], facturada: ['Facturada', 'ok'], a_mano: ['Hecha en Contabilium', 'ok'],
  descartada: ['No se factura', 'nada'], anulado: ['Anulado en el posnet', 'nada'], revisar: ['Verificar', 'nc'],
}
const centavos = (texto) => Math.round((Number(String(texto).replace(',', '.')) || 0) * 100)

async function pedir(ruta, opciones, onUnauthorized) {
  const res = await apiFetch(ruta, opciones, onUnauthorized)
  const d = await res.json()
  if (!res.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Revisá los datos: hay un campo vacío o mal escrito.')
  return d
}
const enviar = (cuerpo) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}) })

function Buscador({ onElegir, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [lista, setLista] = useState([])
  const [error, setError] = useState(null)
  useEffect(() => {
    setLista([])
    if (q.trim().length < 3) return undefined
    let vigente = true
    const t = setTimeout(() => pedir(`/mostrador/productos?q=${encodeURIComponent(q.trim())}`, {}, onUnauthorized)
      .then((d) => { if (vigente) { setLista(d.productos); setError(null) } }).catch((e) => vigente && setError(e.message)), 400)
    return () => { vigente = false; clearTimeout(t) }
  }, [q])
  return (
    <div>
      <input className="search-input" style={{ width: '100%' }} placeholder="Agregar producto: código o nombre…" aria-label="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} />
      {error && <div className="error-state">Error: {error}</div>}
      {lista.map((p) => (
        <button key={p.id} type="button" className="sort-btn mo-opcion" onClick={() => { onElegir(p); setQ('') }}>
          <span>{p.nombre} <span className="mg-sku mono">{p.codigo}</span></span><span className="mono">{pesos(p.precio)}</span>
        </button>
      ))}
    </div>
  )
}

function EditorFactura({ cobro, config, emite, onCerrar, onFacturar, onUnauthorized }) {
  const [tipo, setTipo] = useState('B')
  const [cuit, setCuit] = useState('')
  const [cliente, setCliente] = useState(null)
  const [condicion, setCondicion] = useState((cobro.es_debito ? config.debito : config.credito) || '')
  const [items, setItems] = useState([{ concepto: 'Service', cantidad: '1', precio: String(cobro.monto), iva: '21' }])
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)

  const cambiar = (i, campo, valor) => setItems(items.map((x, k) => (k === i ? { ...x, [campo]: valor } : x)))
  const elegir = (p) => {
    const nuevo = { concepto: p.nombre || p.codigo, cantidad: '1', precio: String(p.precio || ''), iva: p.iva, id_concepto: p.id }
    // El primer producto reemplaza al "Service" que viene por defecto
    setItems(items.length === 1 && items[0].concepto === 'Service' && !items[0].id_concepto ? [nuevo] : [...items, nuevo])
  }
  const falta = Math.round(cobro.monto * 100) - items.reduce((s, x) => s + centavos(x.precio) * (parseInt(x.cantidad, 10) || 0), 0)
  const buscarCliente = () => {
    setError(null)
    setCliente(null)
    pedir(`/mostrador/cliente?cuit=${encodeURIComponent(cuit)}`, {}, onUnauthorized)
      .then((c) => { setCliente(c); if (c.tipo) setTipo(c.tipo) }).catch((e) => setError(e.message))
  }
  const listo = falta === 0 && condicion && (tipo === 'B' || cliente) && items.every((x) => x.concepto.trim() && centavos(x.precio) > 0)
  const facturar = async () => {
    setOcupado(true)
    setError(null)
    try {
      await onFacturar({ tipo, cuit: cliente ? cuit : null, condicion, items: items.map((x) => ({ ...x, cantidad: parseInt(x.cantidad, 10), precio: (centavos(x.precio) / 100).toFixed(2) })) })
    } catch (e) {
      setError(e.message)
      setOcupado(false)
    }
  }

  return (
    <Modal titulo={`${pesos(cobro.monto)} · ${cobro.tarjeta} ${cobro.numero}`} onCerrar={ocupado ? () => {} : onCerrar} footer={
      <>
        <button className="sort-btn" onClick={onCerrar} disabled={ocupado}>Cancelar</button>
        <button className="scan-btn" onClick={facturar} disabled={!listo || ocupado}>{ocupado ? 'Enviando…' : `${emite ? 'Emitir' : 'Probar'} Factura ${tipo}`}</button>
      </>
    }>
      <div className="mo-editor">
        <div className="tabs">
          <button className={`tab ${tipo === 'B' ? 'active' : ''}`} onClick={() => { setTipo('B'); setCliente(null) }}>Factura B</button>
          <button className={`tab ${tipo === 'A' ? 'active' : ''}`} onClick={() => setTipo('A')}>Factura A</button>
        </div>
        {tipo === 'A' || cliente ? (
          <div>
            <div className="mo-fila">
              <input className="search-input" placeholder="CUIT del cliente" aria-label="CUIT" inputMode="numeric" value={cuit} onChange={(e) => { setCuit(e.target.value); setCliente(null) }} onKeyDown={(e) => e.key === 'Enter' && buscarCliente()} />
              <button className="sort-btn" onClick={buscarCliente} disabled={cuit.replace(/\D/g, '').length !== 11}>Buscar</button>
            </div>
            {cliente && <p className="mg-nota">Cliente: <strong>{cliente.nombre}</strong> ({cliente.condicion_iva || 'sin condición de IVA cargada'})</p>}
          </div>
        ) : <p className="mg-nota">A consumidor final.</p>}
        <label className="mg-fecha">Condición de venta
          <select className="search-input" value={condicion} onChange={(e) => setCondicion(e.target.value)}>
            <option value="">Elegir…</option>
            {config.condiciones.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {items.map((x, i) => (
          <div key={i} className="mo-item">
            <input className="search-input" aria-label="Producto" value={x.concepto} onChange={(e) => cambiar(i, 'concepto', e.target.value)} />
            <input className="search-input" aria-label="Cantidad" inputMode="numeric" value={x.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value.replace(/\D/g, ''))} />
            <input className="search-input" aria-label="Precio con IVA" inputMode="decimal" value={x.precio} onChange={(e) => cambiar(i, 'precio', e.target.value.replace(/[^\d.,]/g, ''))} />
            <button className="sort-btn" aria-label="Quitar" onClick={() => setItems(items.filter((_, k) => k !== i))} disabled={items.length === 1}>✕</button>
          </div>
        ))}
        <Buscador onElegir={elegir} onUnauthorized={onUnauthorized} />
        <button className="sort-btn" onClick={() => setItems([...items, { concepto: '', cantidad: '1', precio: falta > 0 ? String(falta / 100) : '', iva: '21' }])}>+ Renglón a mano</button>
        <div className={`mo-falta ${falta === 0 ? 'ok' : ''}`} role="status">
          {falta === 0 ? `Suma justo ${pesos(cobro.monto)}` : falta > 0 ? `Faltan ${pesos(falta / 100)}` : `Te pasaste por ${pesos(-falta / 100)}`}
        </div>
        {error && <div className="error-state">{error}</div>}
      </div>
    </Modal>
  )
}

export default function MostradorView({ onUnauthorized }) {
  const [dia, setDia] = useState(hoy)
  const [data, setData] = useState(null)
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)
  const [mensaje, setMensaje] = useState(null)
  const [editando, setEditando] = useState(null)
  const [confirmando, setConfirmando] = useState(null)
  const [ocupado, setOcupado] = useState(null)
  const pedido = useRef(0)

  const cargar = () => {
    const id = ++pedido.current
    return pedir(`/mostrador/cobros?dia=${dia}`, {}, onUnauthorized)
      .then((d) => { if (id === pedido.current) { setData(d); setError(null) } })
      .catch((e) => { if (id === pedido.current) setError(e.message) })
  }
  useEffect(() => {
    setData(null)
    cargar()
    // Se refresca solo mientras la pantalla está a la vista: el cobro aparece a los pocos segundos de pasar la tarjeta
    const t = setInterval(() => { if (!document.hidden) cargar() }, 8000)
    return () => { clearInterval(t); pedido.current++ }
  }, [dia])
  useEffect(() => { pedir('/mostrador/config', {}, onUnauthorized).then(setConfig).catch((e) => setError(e.message)) }, [])

  const facturar = async (cobro, factura) => {
    setMensaje(null)
    try {
      const r = await pedir(`/mostrador/cobros/${cobro.id}/facturar`, enviar(factura), onUnauthorized)
      setMensaje(r.simulado
        ? `Prueba, no se emitió nada. Saldría: Factura ${r.factura.TipoFc.slice(-1)} a ${r.cliente} por ${pesos(cobro.monto)}, condición "${r.factura.CondicionVenta}", observaciones "${r.factura.Observaciones}".`
        : `Factura ${r.cobro.numero_factura} emitida.`)
      setEditando(null)
    } finally {
      cargar()
    }
  }
  const accion = (cobro, ruta, cuerpo) => {
    setOcupado(cobro.id)
    setMensaje(null)
    const tarea = ruta === 'facturar' ? facturar(cobro, cuerpo) : pedir(`/mostrador/cobros/${cobro.id}/${ruta}`, enviar(), onUnauthorized).then(cargar)
    tarea.catch((e) => setMensaje(`Error: ${e.message}`)).finally(() => setOcupado(null))
  }

  const r = data?.resumen
  const condicion = (c) => config && (c.es_debito ? config.debito : config.credito)
  return (
    <div className="mg" style={{ padding: '16px 24px' }}>
      <div className="controls" style={{ padding: 0 }}>
        <label className="mg-fecha">Día
          <input type="date" className="search-input" value={dia} max={hoy()} onChange={(e) => e.target.value && setDia(e.target.value)} />
        </label>
        {dia !== hoy() && <button className="sort-btn" onClick={() => setDia(hoy())}>Hoy</button>}
      </div>
      {data && !data.emite && <div className="mg-aviso"><strong>Modo de prueba:</strong> los cobros son reales, pero no se emite ninguna factura. Seguí haciéndolas en Contabilium.</div>}
      {data?.aviso && <div className="mg-aviso">{data.aviso}</div>}
      {error && <div className="error-state">Error: {error}</div>}
      {mensaje && <div className={mensaje.startsWith('Error') ? 'error-state' : 'mg-aviso'} role="status">{mensaje}</div>}
      {!data && !error && <div className="loading-state">Cargando…</div>}
      {r && (
        <div className="hist-kpis">
          <div className="hist-kpi"><small>Cobrado con tarjeta</small><strong>{pesos(r.total)}</strong><span className="hist-kpi-sub">{r.cobros} cobros</span></div>
          <div className={`hist-kpi ${r.pendientes ? 'naranja' : 'verde'}`}><small>Sin facturar</small><strong>{r.pendientes}</strong><span className="hist-kpi-sub">{pesos(r.monto_pendiente)}</span></div>
        </div>
      )}
      {data?.cobros.length === 0 && <div className="empty-state">No hay cobros con tarjeta este día.</div>}
      {data?.cobros.length > 0 && (
        <div className="hist-tabla-wrap">
          <table className="hist-tabla dev-tabla mo-tabla">
            <thead><tr><th>Hora</th><th className="num">Monto</th><th>Tarjeta</th><th>N.º</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {data.cobros.map((c) => (
                <tr key={c.id}>
                  <td>{new Date(c.fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}</td>
                  <td className="num"><strong>{pesos(c.monto)}</strong></td>
                  <td>{c.tarjeta}{c.cuotas > 1 && <span className="mg-sku"> · {c.cuotas} cuotas</span>}</td>
                  <td className="mono">{c.numero}</td>
                  <td style={{ whiteSpace: 'normal' }}>
                    <span className={`hist-chip ${ESTADOS[c.estado]?.[1] || 'nd'}`}>{ESTADOS[c.estado]?.[0] || c.estado}</span>
                    {c.numero_factura && <span className="mg-sku mono"> {c.tipo_fc?.slice(-1)} {c.numero_factura}</span>}
                    {c.nota && <div className="mg-sku">{c.nota}</div>}
                  </td>
                  <td>
                    <div className="mo-acciones">
                      {c.estado === 'pendiente' && (
                        <>
                          <button className="scan-btn" disabled={!config || ocupado === c.id} onClick={() => (condicion(c) ? setConfirmando(c) : setEditando(c))}>{ocupado === c.id ? 'Enviando…' : 'Facturar'}</button>
                          <button className="sort-btn" disabled={!config || ocupado === c.id} onClick={() => setEditando(c)}>Detallar / Factura A</button>
                          <button className="sort-btn" disabled={ocupado === c.id} onClick={() => accion(c, 'descartar')}>No facturar</button>
                        </>
                      )}
                      {(c.estado === 'revisar' || c.estado === 'emitiendo') && <button className="scan-btn" disabled={ocupado === c.id} onClick={() => accion(c, 'verificar')}>Verificar</button>}
                      {c.estado === 'descartada' && <button className="sort-btn" onClick={() => accion(c, 'reabrir')}>Deshacer</button>}
                      {c.url && <a className="sort-btn" href={c.url} target="_blank" rel="noreferrer">Ver / imprimir</a>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {confirmando && (
        <Modal titulo={data?.emite ? 'Emitir factura' : 'Probar factura'} onCerrar={() => setConfirmando(null)} footer={
          <>
            <button className="sort-btn" onClick={() => setConfirmando(null)}>Cancelar</button>
            <button className="scan-btn" onClick={() => { accion(confirmando, 'facturar', { tipo: 'B' }); setConfirmando(null) }}>{data?.emite ? 'Emitir' : 'Probar'}</button>
          </>
        }>
          <p style={{ margin: 0, lineHeight: 1.6 }}>
            <strong>Factura B por {pesos(confirmando.monto)}</strong> a consumidor final.<br />
            Service × 1 · {condicion(confirmando)}<br />
            Observaciones: {confirmando.tarjeta} {confirmando.numero}
          </p>
        </Modal>
      )}
      {editando && config && <EditorFactura cobro={editando} config={config} emite={data?.emite} onCerrar={() => setEditando(null)} onFacturar={(f) => facturar(editando, f)} onUnauthorized={onUnauthorized} />}
      <details>
        <summary style={{ cursor: 'pointer', color: 'var(--gray-muted)' }}>Conexión con Clover</summary>
        <ProbarConexiones que="clover" onUnauthorized={onUnauthorized} />
        {config && <p className="mg-nota">Según las últimas {config.facturas_miradas} facturas con tarjeta: débito → «{config.debito || 'sin definir'}», crédito → «{config.credito || 'sin definir'}», punto de venta {config.punto_venta_numero ?? 'por defecto'}. Así las anotaban: {config.ejemplos.join(' · ') || 'no encontré ninguna'}.</p>}
      </details>
    </div>
  )
}
