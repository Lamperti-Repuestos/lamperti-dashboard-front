import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'
import Modal from './Modal.jsx'
import PdfVisor from './PdfVisor.jsx'
import ProbarConexiones from './ProbarConexiones.jsx'
import { escucharUnaVez } from './voz.js'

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

function Buscador({ onElegir, onManual, falta, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [lista, setLista] = useState(null)
  const [error, setError] = useState(null)
  const [escuchando, setEscuchando] = useState(false)
  useEffect(() => {
    setLista(null)
    if (q.trim().length < 3) return undefined
    let vigente = true
    const t = setTimeout(() => pedir(`/mostrador/productos?q=${encodeURIComponent(q.trim())}`, {}, onUnauthorized)
      .then((d) => { if (vigente) { setLista(d.productos); setError(null) } }).catch((e) => vigente && setError(e.message)), 400)
    return () => { vigente = false; clearTimeout(t) }
  }, [q])
  const hablar = () => {
    if (!escucharUnaVez({ onTexto: (t) => setQ(t.replace(/[.,]+$/, '')), onEscuchando: setEscuchando })) setError('Este navegador no tiene reconocimiento de voz (probá con Chrome).')
  }
  return (
    <div>
      <div className="mo-fila">
        <input className="search-input" placeholder="¿Qué vendiste? Código o nombre" aria-label="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !lista) return
            if (lista.length > 0) onElegir(lista[0])
            else onManual(q.trim())
            setQ('')
          }} />
        <button type="button" className="sort-btn" onClick={hablar} aria-label="Buscar por voz">{escuchando ? '🔴' : '🎤'}</button>
      </div>
      {error && <div className="error-state">Error: {error}</div>}
      {lista?.length === 0 && <p className="mg-nota">«{q.trim()}» no está en Contabilium. Podés agregarlo igual:</p>}
      {lista?.map((p) => (
        <button key={p.id} type="button" className="sort-btn mo-opcion" onClick={() => { onElegir(p); setQ('') }}>
          <span>{p.nombre} <span className="mg-sku mono">{p.codigo}</span></span><span className="mono">{pesos(p.precio)}</span>
        </button>
      ))}
      {q.trim() && (
        <button type="button" className="sort-btn mo-opcion" onClick={() => { onManual(q.trim()); setQ('') }}>
          <span>+ Agregar «{q.trim()}» y poner el precio a mano</span>{falta > 0 && <span className="mono">{pesos(falta / 100)}</span>}
        </button>
      )}
    </div>
  )
}

const GENERICO = 'Repuestos'
const CONDICIONES_IVA = [['CF', 'Consumidor final'], ['RI', 'Responsable inscripto'], ['MO', 'Monotributo'], ['EX', 'Exento']]
const LETRA = { CF: 'B', EX: 'B', RI: 'A', MO: 'A' }

// A quién va la factura. valor: null | { final: true } | { id, nombre, tipo, ... } | { nuevo: {...} }
function SelectorCliente({ valor, onCambiar, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)
  const [buscando, setBuscando] = useState(false)
  useEffect(() => {
    setRes(null)
    setError(null)
    const digitos = q.replace(/[\s.-]/g, '')
    // Un documento se busca cuando está completo; un nombre, desde 3 letras
    if (/^\d+$/.test(digitos) ? ![7, 8, 11].includes(digitos.length) : q.trim().length < 3) return undefined
    let vigente = true
    const t = setTimeout(() => {
      setBuscando(true)
      pedir(`/mostrador/clientes?q=${encodeURIComponent(q.trim())}`, {}, onUnauthorized)
        .then((d) => { if (vigente) setRes(d) }).catch((e) => { if (vigente) setError(e.message) }).finally(() => { if (vigente) setBuscando(false) })
    }, /^\d{7,8}$/.test(digitos) ? 900 : 450)
    return () => { vigente = false; clearTimeout(t); setBuscando(false) }
  }, [q])

  if (valor?.nuevo) {
    const n = valor.nuevo
    const cambiar = (campo) => (e) => onCambiar({ nuevo: { ...n, [campo]: e.target.value } })
    return (
      <div className="mo-cliente">
        <div className="mo-fila mo-entre"><strong>Cliente nuevo · {n.tipo_doc} {n.nro_doc}</strong><button className="sort-btn" onClick={() => onCambiar(null)}>Cambiar</button></div>
        <input className="search-input" placeholder="Nombre o razón social" aria-label="Nombre del cliente" value={n.nombre} onChange={cambiar('nombre')} />
        <input className="search-input" placeholder="Domicilio (opcional)" aria-label="Domicilio" value={n.domicilio} onChange={cambiar('domicilio')} />
        {n.tipo_doc === 'CUIT' && (
          <select className="search-input" aria-label="Condición de IVA" value={n.condicion_iva} onChange={cambiar('condicion_iva')}>
            <option value="">Condición de IVA…</option>
            {CONDICIONES_IVA.map(([id, texto]) => <option key={id} value={id}>{texto}</option>)}
          </select>
        )}
        <p className="mg-nota">Se guarda como cliente en Contabilium cuando emitas.</p>
      </div>
    )
  }
  if (valor) {
    return (
      <div className="mo-cliente">
        <div className="mo-fila mo-entre">
          <span><strong>{valor.final ? 'Consumidor final' : valor.nombre}</strong>{!valor.final && <span className="mg-sku"> {valor.tipo_doc} {valor.nro_doc}</span>}</span>
          <button className="sort-btn" onClick={() => onCambiar(null)}>Cambiar</button>
        </div>
      </div>
    )
  }
  return (
    <div className="mo-cliente">
      <strong>¿A quién va la factura?</strong>
      <button type="button" className="sort-btn mo-opcion" onClick={() => onCambiar({ final: true })}><span>Consumidor final, sin datos</span><span>B</span></button>
      <input className="search-input" placeholder="O buscá: nombre, DNI o CUIT" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} />
      {buscando && <p className="mg-nota">Buscando…</p>}
      {error && <div className="error-state">{error}</div>}
      {res?.clientes.map((c) => (
        <button key={c.id} type="button" className="sort-btn mo-opcion" disabled={!c.tipo} onClick={() => onCambiar(c)}>
          <span>{c.nombre} <span className="mg-sku">{c.tipo_doc} {c.nro_doc}</span></span><span>{c.tipo || 'sin condición de IVA'}</span>
        </button>
      ))}
      {res && !res.nuevo && res.clientes.length === 0 && <p className="mg-nota">No hay ningún cliente con ese nombre. Para cargar uno nuevo, escribí su DNI o CUIT.</p>}
      {res?.nuevo && (
        <button type="button" className="sort-btn mo-opcion" onClick={() => onCambiar({ nuevo: res.nuevo })}>
          <span>+ Cliente nuevo: {res.nuevo.nombre || `${res.nuevo.tipo_doc} ${res.nuevo.nro_doc}`}</span>
        </button>
      )}
    </div>
  )
}

function EditorFactura({ cobro, config, emite, onCerrar, onFacturar, onUnauthorized }) {
  const [cliente, setCliente] = useState(null)
  const [observaciones, setObservaciones] = useState('')
  const tipo = !cliente ? null : cliente.final ? 'B' : cliente.nuevo ? LETRA[cliente.nuevo.condicion_iva] : cliente.tipo // la letra la define el cliente
  const [condicion, setCondicion] = useState((cobro.es_debito ? config.debito : config.credito) || '')
  const [items, setItems] = useState([])
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)

  const cambiar = (i, campo, valor) => setItems(items.map((x, k) => (k === i ? { ...x, [campo]: valor } : x)))
  const [sugeridos, setSugeridos] = useState(null)
  const [cargando, setCargando] = useState(null)
  useEffect(() => { pedir(`/mostrador/cobros/${cobro.id}/sugerencias`, {}, onUnauthorized).then(setSugeridos).catch(() => setSugeridos({ justos: [], frecuentes: [] })) }, [])

  // El producto va antes que el genérico, y el genérico se saca: se vuelve a completar con lo que falte
  const elegir = (p, cantidad = 1) => setItems((previos) => {
    const productos = previos.filter((x) => x.concepto !== GENERICO || x.id_concepto)
    const repetido = productos.findIndex((x) => x.id_concepto === p.id)
    if (repetido >= 0) return productos.map((x, k) => (k === repetido ? { ...x, cantidad: String((parseInt(x.cantidad, 10) || 0) + cantidad) } : x))
    return [...productos, { concepto: p.nombre || p.codigo, cantidad: String(cantidad), precio: String(p.precio || ''), iva: p.iva, id_concepto: p.id }]
  })
  // Algo que no está en Contabilium: arranca con lo que falta cobrar y el precio se corrige en el renglón
  const agregarAMano = (texto) => {
    const productos = items.filter((x) => x.concepto !== GENERICO || x.id_concepto)
    const resto = Math.round(cobro.monto * 100) - productos.reduce((t, x) => t + centavos(x.precio) * (parseInt(x.cantidad, 10) || 0), 0)
    setItems([...productos, { concepto: texto, cantidad: '1', precio: resto > 0 ? String(resto / 100) : '', iva: '21' }])
  }
  // Las sugerencias traen el código: se busca en Contabilium para vincular el producto (stock) y usar el precio de hoy
  const elegirSugerido = async (x) => {
    setCargando(x.codigo)
    setError(null)
    try {
      const { productos } = await pedir(`/mostrador/productos?q=${encodeURIComponent(x.codigo)}`, {}, onUnauthorized)
      const p = productos.find((y) => String(y.codigo).toUpperCase() === x.codigo.toUpperCase())
      if (!p) throw new Error(`No encontré ${x.codigo} en Contabilium.`)
      elegir(p, x.cantidad)
    } catch (e) {
      setError(e.message)
    } finally {
      setCargando(null)
    }
  }
  const falta = Math.round(cobro.monto * 100) - items.reduce((s, x) => s + centavos(x.precio) * (parseInt(x.cantidad, 10) || 0), 0)
  const generica = items.length > 0 && items.every((x) => x.concepto === GENERICO && !x.id_concepto)
  const listo = falta === 0 && items.length > 0 && condicion && tipo && (!cliente.nuevo || cliente.nuevo.nombre.trim().length > 1) && items.every((x) => x.concepto.trim() && centavos(x.precio) > 0)
  const facturar = async () => {
    setOcupado(true)
    setError(null)
    try {
      await onFacturar({ tipo, condicion, observaciones,
        ...(cliente.final ? { consumidor_final: true } : cliente.nuevo ? { cliente_nuevo: cliente.nuevo } : { id_cliente: cliente.id }),
        items: items.map((x) => ({ ...x, cantidad: parseInt(x.cantidad, 10), precio: (centavos(x.precio) / 100).toFixed(2) })) })
    } catch (e) {
      setError(e.message)
      setOcupado(false)
    }
  }

  return (
    <Modal titulo={`${pesos(cobro.monto)} · ${cobro.tarjeta} ${cobro.numero}`} onCerrar={ocupado ? () => {} : onCerrar} footer={
      <>
        <button className="sort-btn" onClick={onCerrar} disabled={ocupado}>Cancelar</button>
        <button className="scan-btn" onClick={facturar} disabled={!listo || ocupado}>{ocupado ? 'Enviando…' : `${emite ? 'Emitir' : 'Probar'} Factura${tipo ? ` ${tipo}` : ''}`}</button>
      </>
    }>
      <div className="mo-editor">
        <SelectorCliente valor={cliente} onCambiar={setCliente} onUnauthorized={onUnauthorized} />
        <label className="mg-fecha">Condición de venta
          <select className="search-input" value={condicion} onChange={(e) => setCondicion(e.target.value)}>
            <option value="">Elegir…</option>
            {config.condiciones.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {config.condiciones.length === 0 && <div className="error-state">Contabilium no devolvió las condiciones de venta. Cerrá esta ventana y recargá la página en un minuto.</div>}
        <Buscador onElegir={(p) => elegir(p)} onManual={agregarAMano} falta={falta} onUnauthorized={onUnauthorized} />
        {items.length === 0 && sugeridos?.justos.length > 0 && (
          <div>
            <p className="mg-nota">¿Fue esto? Da justo {pesos(cobro.monto)}:</p>
            {sugeridos.justos.map((x) => (
              <button key={`${x.codigo}-${x.cantidad}`} type="button" className="sort-btn mo-opcion mo-justo" disabled={!!cargando} onClick={() => elegirSugerido(x)}>
                <span>{x.cantidad > 1 && `${x.cantidad} × `}{x.nombre} <span className="mg-sku mono">{x.codigo}</span></span><span>{cargando === x.codigo ? '…' : '✓'}</span>
              </button>
            ))}
          </div>
        )}
        {falta > 0 && sugeridos?.frecuentes.some((x) => Math.round(x.precio * 100) <= falta) && (
          <div>
            <p className="mg-nota">Lo que más sale en el mostrador:</p>
            <div className="mo-chips">
              {sugeridos.frecuentes.filter((x) => Math.round(x.precio * 100) <= falta).map((x) => (
                <button key={x.codigo} type="button" className="sort-btn" disabled={!!cargando} onClick={() => elegirSugerido(x)}>{x.nombre.length > 28 ? `${x.nombre.slice(0, 27)}…` : x.nombre} <span className="mono">{pesos(x.precio)}</span></button>
              ))}
            </div>
          </div>
        )}
        {items.length > 0 && <div className="mo-item mo-titulos"><span>Producto</span><span>Cant.</span><span>Precio c/IVA</span><span /></div>}
        {items.map((x, i) => (
          <div key={i} className="mo-item">
            <input className="search-input" aria-label="Producto" value={x.concepto} onChange={(e) => cambiar(i, 'concepto', e.target.value)} />
            <input className="search-input" aria-label="Cantidad" inputMode="numeric" value={x.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value.replace(/\D/g, ''))} />
            <input className="search-input" aria-label="Precio con IVA" inputMode="decimal" value={x.precio} onChange={(e) => cambiar(i, 'precio', e.target.value.replace(/[^\d.,]/g, ''))} />
            <button className="sort-btn mo-quitar" aria-label="Quitar" onClick={() => setItems(items.filter((_, k) => k !== i))}>✕</button>
          </div>
        ))}
        <div className={`mo-falta ${falta === 0 ? 'ok' : ''}`} role="status">
          {falta === 0 ? `Suma justo ${pesos(cobro.monto)}` : falta > 0 ? `Faltan ${pesos(falta / 100)}` : `Te pasaste por ${pesos(-falta / 100)}`}
        </div>
        {falta > 0 && (
          <button className="mo-generico" onClick={() => setItems([...items.filter((x) => x.concepto !== GENERICO || x.id_concepto), { concepto: GENERICO, cantidad: '1', iva: '21',
            precio: String((falta + items.filter((x) => x.concepto === GENERICO && !x.id_concepto).reduce((t, x) => t + centavos(x.precio) * (parseInt(x.cantidad, 10) || 0), 0)) / 100) }])}>
            {items.length ? `Completar los ${pesos(falta / 100)} que faltan con «${GENERICO}»` : `Seguir sin detallar («${GENERICO}» × 1)`}
          </button>
        )}
        <label className="mo-obs">Observaciones: <span className="mono">{cobro.tarjeta} {cobro.numero}</span>
          <input className="search-input" placeholder="Agregar algo más (patente, referencia…)" aria-label="Observaciones" maxLength={200} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
        </label>
        {generica && <p className="mg-nota">Sin detalle: no descuenta stock ni queda registrado qué se vendió.</p>}
        {error && <div className="error-state">{error}</div>}
      </div>
    </Modal>
  )
}

// Vista previa de la factura (el PDF de Contabilium), para imprimirla o descargarla
function VerFactura({ cobro, onCerrar, onUnauthorized }) {
  const [pdf, setPdf] = useState(null) // { bytes, url }
  const [error, setError] = useState(null)
  const [intento, setIntento] = useState(0)
  const marco = useRef(null)
  useEffect(() => {
    let vigente = true
    let url = null
    setError(null)
    ;(async () => {
      try {
        const res = await apiFetch(`/facturacion/comprobantes/${cobro.id_comprobante}/pdf`, {}, onUnauthorized)
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'No se pudo traer la factura.')
        const bytes = await res.arrayBuffer()
        if (!vigente) return
        url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
        setPdf({ bytes, url })
      } catch (e) {
        if (vigente) setError(e.message)
      }
    })()
    return () => { vigente = false; if (url) URL.revokeObjectURL(url) }
  }, [intento])
  // En el celular no se puede imprimir desde un marco oculto: se abre el PDF y se imprime desde ahí
  const imprimir = () => {
    if (window.matchMedia('(pointer: coarse)').matches) { window.open(pdf.url, '_blank'); return }
    try {
      marco.current.contentWindow.focus()
      marco.current.contentWindow.print()
    } catch {
      window.open(pdf.url, '_blank')
    }
  }
  return (
    <Modal titulo={`Factura ${cobro.tipo_fc?.slice(-1) || ''} ${cobro.numero_factura || ''}`} onCerrar={onCerrar} footer={
      <>
        {pdf && <a className="sort-btn" style={{ textDecoration: 'none' }} href={pdf.url} download={`factura_${cobro.numero_factura}.pdf`}>Descargar</a>}
        <button className="scan-btn" onClick={imprimir} disabled={!pdf}>🖨 Imprimir</button>
      </>
    }>
      {!pdf && !error && <div className="loading-state">Trayendo la factura de Contabilium…</div>}
      {error && <div className="error-state">{error} <button className="sort-btn" onClick={() => setIntento(intento + 1)}>Reintentar</button></div>}
      {pdf && <div className="mo-pdf"><PdfVisor datos={pdf.bytes} /></div>}
      {pdf && <iframe ref={marco} src={pdf.url} title="Factura para imprimir" className="mo-marco" />}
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
  const [viendo, setViendo] = useState(null)
  const [emitida, setEmitida] = useState(null)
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
    setEmitida(null)
    try {
      const r = await pedir(`/mostrador/cobros/${cobro.id}/facturar`, enviar(factura), onUnauthorized)
      setMensaje(r.simulado
        ? `Prueba, no se emitió nada. Saldría: Factura ${r.factura.TipoFc.slice(-1)} a ${r.cliente} por ${pesos(cobro.monto)}, condición "${r.factura.CondicionVenta}", observaciones "${r.factura.Observaciones}", productos: ${r.factura.Items.map((x) => `${x.Cantidad} × ${x.Concepto}`).join(", ")}.`
        : `Factura ${r.cobro.numero_factura} emitida.`)
      if (!r.simulado) setEmitida(r.cobro)
      setEditando(null)
    } finally {
      cargar()
    }
  }
  const accion = (cobro, ruta) => {
    setOcupado(cobro.id)
    setMensaje(null)
    pedir(`/mostrador/cobros/${cobro.id}/${ruta}`, enviar(), onUnauthorized).then(cargar).catch((e) => setMensaje(`Error: ${e.message}`)).finally(() => setOcupado(null))
  }

  const r = data?.resumen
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
      {mensaje && <div className={mensaje.startsWith('Error') ? 'error-state' : 'mg-aviso'} role="status">{mensaje}{emitida?.id_comprobante && !mensaje.startsWith('Error') && <> <button className="scan-btn" onClick={() => setViendo(emitida)}>🖨 Imprimir</button></>}</div>}
      {!data && !error && <div className="loading-state">Cargando…</div>}
      {r && (
        <div className="hist-kpis">
          <div className="hist-kpi"><small>Cobrado con tarjeta</small><strong>{pesos(r.total)}</strong><span className="hist-kpi-sub">{r.cobros} cobros</span></div>
          <div className={`hist-kpi ${r.pendientes ? 'naranja' : 'verde'}`}><small>Sin facturar</small><strong>{r.pendientes}</strong><span className="hist-kpi-sub">{pesos(r.monto_pendiente)}</span></div>
          {r.facturadas > 0 && (
            <div className={`hist-kpi ${r.detalladas === r.facturadas ? 'verde' : 'amarillo'}`}><small>Con detalle</small><strong>{r.detalladas} de {r.facturadas}</strong>
              <span className="hist-kpi-sub">{r.detalladas === r.facturadas ? '¡Todas! 👏' : 'facturas que dicen qué se vendió'}</span></div>
          )}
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
                    {c.estado === 'facturada' && c.detallada === false && <span className="mg-sku"> · sin detalle</span>}
                    {c.nota && <div className="mg-sku">{c.nota}</div>}
                  </td>
                  <td>
                    <div className="mo-acciones">
                      {c.estado === 'pendiente' && (
                        <>
                          <button className="scan-btn" disabled={!config || ocupado === c.id} onClick={() => setEditando(c)}>Facturar</button>
                          <button className="sort-btn" disabled={ocupado === c.id} onClick={() => accion(c, 'descartar')}>No facturar</button>
                        </>
                      )}
                      {(c.estado === 'revisar' || c.estado === 'emitiendo') && <button className="scan-btn" disabled={ocupado === c.id} onClick={() => accion(c, 'verificar')}>Verificar</button>}
                      {c.estado === 'descartada' && <button className="sort-btn" onClick={() => accion(c, 'reabrir')}>Deshacer</button>}
                      {c.id_comprobante && ['facturada', 'a_mano'].includes(c.estado) && <button className="sort-btn" onClick={() => setViendo(c)}>🖨 Imprimir</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editando && config && <EditorFactura cobro={editando} config={config} emite={data?.emite} onCerrar={() => setEditando(null)} onFacturar={(f) => facturar(editando, f)} onUnauthorized={onUnauthorized} />}
      {viendo && <VerFactura cobro={viendo} onCerrar={() => setViendo(null)} onUnauthorized={onUnauthorized} />}
      <details>
        <summary style={{ cursor: 'pointer', color: 'var(--gray-muted)' }}>Conexión con Clover</summary>
        <ProbarConexiones que="clover" onUnauthorized={onUnauthorized} />
        {config && <p className="mg-nota">Según las últimas {config.facturas_miradas} facturas con tarjeta: débito → «{config.debito || 'sin definir'}», crédito → «{config.credito || 'sin definir'}», punto de venta {config.punto_venta_numero ?? 'por defecto'}. Así las anotaban: {config.ejemplos.join(' · ') || 'no encontré ninguna'}.</p>}
      </details>
    </div>
  )
}
