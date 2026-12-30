import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'
import Modal from './Modal.jsx'
import PdfVisor from './PdfVisor.jsx'
import ProbarConexiones from './ProbarConexiones.jsx'
import { GENERICO, Buscador, Pantalla, Paso, Renglones, enviar, pedir, pesos, sumarProducto } from './mostradorComun.jsx'
import { NotasVenta, PreguntaPedidos } from './NotasVenta.jsx'
import { centavos, repartir } from './repartir.js'

// Cobros del posnet (Clover) para facturar con un toque en Contabilium.
const hoy = () => new Date().toLocaleDateString('en-CA')
const ESTADOS = {
  pendiente: ['Pendiente', 'nd'], emitiendo: ['Emitiendo…', 'nd'], facturada: ['Facturada', 'ok'], a_mano: ['Hecha en Contabilium', 'ok'],
  descartada: ['No se factura', 'nada'], anulado: ['Anulado en el posnet', 'nada'], revisar: ['Verificar', 'nc'],
}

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
    <div className="mp-cliente">
      <div className="mp-opciones">
        <button type="button" className="mp-opcion" onClick={() => onCambiar({ final: true })}><strong>Consumidor final</strong><span>Sin datos del cliente. Factura B.</span></button>
        <label className="mp-opcion"><strong>Con los datos del cliente</strong><span>Buscalo por nombre, DNI o CUIT. La letra (A o B) sale sola.</span>
          <input className="search-input" placeholder="Nombre, DNI o CUIT" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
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

function EditorFactura({ cobro, config, emite, notas, notaInicial, onCerrar, onFacturar, onUnauthorized }) {
  const [cliente, setCliente] = useState(null)
  const [observaciones, setObservaciones] = useState('')
  const tipo = !cliente ? null : cliente.final ? 'B' : cliente.nuevo ? LETRA[cliente.nuevo.condicion_iva] : cliente.tipo // la letra la define el cliente
  const [condicion, setCondicion] = useState((cobro.es_debito ? config.debito : config.credito) || '')
  const monto = Math.round(cobro.monto * 100)
  const [nota, setNota] = useState(notaInicial)
  const [items, setItems] = useState(() => (notaInicial ? repartir(notaInicial.items, monto) : []))
  const usarNota = (n) => { setNota(n); setItems(n ? repartir(n.items, monto) : []) }
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)

  const [sugeridos, setSugeridos] = useState(null)
  const [cargando, setCargando] = useState(null)
  useEffect(() => { pedir(`/mostrador/cobros/${cobro.id}/sugerencias`, {}, onUnauthorized).then(setSugeridos).catch(() => setSugeridos({ justos: [], frecuentes: [] })) }, [])

  const elegir = (p, cantidad = 1) => setItems((previos) => sumarProducto(previos, p, cantidad))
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
      await onFacturar({ tipo, condicion, observaciones, nota_id: nota?.id ?? null,
        ...(cliente.final ? { consumidor_final: true } : cliente.nuevo ? { cliente_nuevo: cliente.nuevo } : { id_cliente: cliente.id }),
        items: items.map((x) => ({ ...x, cantidad: parseInt(x.cantidad, 10), precio: (centavos(x.precio) / 100).toFixed(2) })) })
    } catch (e) {
      setError(e.message)
      setOcupado(false)
    }
  }

  // Lo que falta para poder emitir, en palabras
  const pendientes = [
    !cliente && 'Elegir a quién va la factura (paso 1)',
    cliente?.nuevo && !tipo && 'Elegir la condición de IVA del cliente (paso 1)',
    cliente?.nuevo && cliente.nuevo.nombre.trim().length < 2 && 'Completar el nombre del cliente (paso 1)',
    items.length === 0 ? 'Cargar qué vendiste (paso 2)' : falta > 0 ? `Cargar productos por ${pesos(falta / 100)} más (paso 2)` : falta < 0 && `Bajar ${pesos(-falta / 100)}: los productos suman más que lo cobrado (paso 2)`,
    items.some((x) => !x.concepto.trim() || centavos(x.precio) <= 0) && 'Completar el nombre y el precio de todos los productos (paso 2)',
    !condicion && 'Elegir la condición de venta (paso 3)',
  ].filter(Boolean)
  const nombreCliente = !cliente ? 'Sin elegir' : cliente.final ? 'Consumidor final' : cliente.nuevo ? cliente.nuevo.nombre || 'Cliente nuevo' : cliente.nombre

  return (
    <Pantalla titulo="Hacer la factura" detalle={`Cobro de ${pesos(cobro.monto)} con ${cobro.tarjeta}, transacción ${cobro.numero}`} onVolver={onCerrar} bloqueada={ocupado} resumen={
      <>
        <h3>Así va a salir</h3>
        <div className="mp-letra"><b>{tipo || '?'}</b><span>{tipo ? `Factura ${tipo}` : 'La letra depende del cliente'}</span></div>
        <dl>
          <dt>Cliente</dt><dd>{nombreCliente}</dd>
          <dt>Pago</dt><dd>{condicion || 'Sin elegir'}</dd>
          <dt>Productos</dt><dd>{items.length ? items.map((x, i) => <div key={i}>{x.cantidad || 0} × {x.concepto || '…'}</div>) : 'Ninguno'}</dd>
          <dt>Observaciones</dt><dd>{cobro.tarjeta} {cobro.numero}{observaciones.trim() && ` - ${observaciones.trim()}`}</dd>
        </dl>
        <div className="mp-total"><span>Total</span><strong className="mono">{pesos(cobro.monto)}</strong></div>
        {pendientes.length > 0 && <div className="mp-pendientes"><strong>Para emitirla falta:</strong><ul>{pendientes.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {error && <div className="error-state" role="alert">{error}</div>}
        <button className="scan-btn mp-principal" onClick={facturar} disabled={!listo || ocupado}>{ocupado ? 'Enviando…' : `${emite ? 'Emitir' : 'Probar'} Factura${tipo ? ` ${tipo}` : ''}`}</button>
        <p className="mg-nota">{emite ? 'Es una factura real. Si después hay un error, se corrige con una nota de crédito.' : 'Modo de prueba: no se emite nada.'}</p>
      </>
    }>
      <Paso n={1} titulo="¿A quién va la factura?" listo={!!tipo}>
        <SelectorCliente valor={cliente} onCambiar={setCliente} onUnauthorized={onUnauthorized} />
      </Paso>
      <Paso n={2} titulo="¿Qué vendiste?" ayuda={`Cargá los productos hasta llegar a ${pesos(cobro.monto)}, que es lo que se cobró.`} listo={falta === 0 && items.length > 0}>
        {nota ? (
          <div className="mo-cliente"><div className="mo-fila mo-entre">
            <span>📝 Productos de la notita {nota.titulo && <strong>«{nota.titulo}»</strong>}{nota.suma !== monto && <span className="mg-sku"> · sumaba {pesos(nota.suma / 100)}, repartí la diferencia</span>}</span>
            <button className="sort-btn" onClick={() => usarNota(null)}>No es esta</button>
          </div></div>
        ) : notas.length > 0 && (
          <select className="search-input" aria-label="Traer de una notita" value="" onChange={(e) => usarNota(notas.find((n) => String(n.id) === e.target.value))}>
            <option value="">📝 Traer productos de una notita…</option>
            {notas.map((n) => <option key={n.id} value={n.id}>{pesos(n.total / 100)} · {n.titulo || n.items.map((x) => x.concepto).join(', ').slice(0, 50)}</option>)}
          </select>
        )}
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
        <Renglones items={items} setItems={setItems} />
        <div className={`mo-falta ${falta === 0 ? 'ok' : ''}`} role="status">
          {falta === 0 ? `✓ Suma justo ${pesos(cobro.monto)}` : falta > 0 ? `Faltan ${pesos(falta / 100)}` : `Te pasaste por ${pesos(-falta / 100)}`}
        </div>
        {falta > 0 && (
          <button className="mo-generico" onClick={() => setItems([...items.filter((x) => x.concepto !== GENERICO || x.id_concepto), { concepto: GENERICO, cantidad: '1', iva: '21',
            precio: String((falta + items.filter((x) => x.concepto === GENERICO && !x.id_concepto).reduce((t, x) => t + centavos(x.precio) * (parseInt(x.cantidad, 10) || 0), 0)) / 100) }])}>
            {items.length ? `Completar los ${pesos(falta / 100)} que faltan con «${GENERICO}»` : `Seguir sin detallar («${GENERICO}» × 1)`}
          </button>
        )}
      </Paso>
      <Paso n={3} titulo="Pago y observaciones" ayuda="Ya viene completo con los datos del posnet. Cambialo solo si hace falta." listo={!!condicion}>
        <label className="mp-campo">Condición de venta
          <select className="search-input" value={condicion} onChange={(e) => setCondicion(e.target.value)}>
            <option value="">Elegir…</option>
            {config.condiciones.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {config.condiciones.length === 0 && <div className="error-state">Contabilium no devolvió las condiciones de venta. Volvé y recargá la página en un minuto.</div>}
        <label className="mp-campo">Observaciones
          <span className="mg-nota">Siempre arranca con «{cobro.tarjeta} {cobro.numero}». Acá podés agregar algo más.</span>
          <input className="search-input" placeholder="Patente, referencia… (opcional)" aria-label="Observaciones" maxLength={200} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
        </label>
      </Paso>
    </Pantalla>
  )
}

// Vista previa de la factura (el PDF de Contabilium), para imprimirla o descargarla
export function VerFactura({ cobro, onCerrar, onUnauthorized }) {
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
        const res = await apiFetch(cobro.pdf_ruta || `/facturacion/comprobantes/${cobro.id_comprobante}/pdf`, {}, onUnauthorized)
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

// Tres pasos para quien lo usa por primera vez. Se puede ocultar (queda recordado en este dispositivo).
function ComoFunciona() {
  const [visible, setVisible] = useState(() => { try { return localStorage.getItem('mostrador_ayuda') !== 'no' } catch { return true } })
  const cambiar = (v) => { setVisible(v); try { localStorage.setItem('mostrador_ayuda', v ? 'si' : 'no') } catch { /* sin guardar: vuelve a aparecer */ } }
  if (!visible) return <button className="mo-generico" onClick={() => cambiar(true)}>¿Cómo funciona?</button>
  return (
    <div className="mp-ayuda">
      <ol>
        <li><strong>Anotá la venta</strong><span>Tocá «Nueva venta» y cargá lo que se lleva el cliente.</span></li>
        <li><strong>Cobrá</strong><span>Con tarjeta, pasala por el posnet: el cobro aparece solo en la lista de abajo.</span></li>
        <li><strong>Facturá</strong><span>Tocá «Facturar» en ese cobro. Los productos ya vienen cargados.</span></li>
      </ol>
      <button className="sort-btn" onClick={() => cambiar(false)}>Ocultar</button>
    </div>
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
  const [notas, setNotas] = useState([])
  const [preguntar, setPreguntar] = useState(null) // lo vendido, para anotar los pedidos
  const [stock, setStock] = useState(null)
  const [version, setVersion] = useState(0)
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
    setStock(null)
    try {
      const r = await pedir(`/mostrador/cobros/${cobro.id}/facturar`, enviar(factura), onUnauthorized)
      setMensaje(r.simulado
        ? `Prueba, no se emitió nada. Saldría: Factura ${r.factura.TipoFc.slice(-1)} a ${r.cliente} por ${pesos(cobro.monto)}, condición "${r.factura.CondicionVenta}", observaciones "${r.factura.Observaciones}", productos: ${r.factura.Items.map((x) => `${x.Cantidad} × ${x.Concepto}`).join(", ")}.`
        : `Factura ${r.cobro.numero_factura} emitida.`)
      if (!r.simulado) {
        setEmitida(r.cobro)
        setVersion((v) => v + 1)
        const vendido = factura.items.filter((x) => x.concepto !== GENERICO)
        if (vendido.length) setPreguntar(vendido)
        const codigos = Object.keys(r.stock_antes || {})
        if (codigos.length) {
          // Contabilium tarda un momento: se vuelve a mirar el stock para confirmar que la factura lo bajó
          setTimeout(() => pedir(`/mostrador/stock?codigos=${encodeURIComponent(codigos.join('|'))}`, {}, onUnauthorized)
            .then((d) => setStock(codigos.map((k) => `${k}: ${r.stock_antes[k]} → ${d.stock[k] ?? '?'}`))).catch(() => {}), 6000)
        }
      }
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

  // Un cobro es de una notita si el total es el mismo (si hay varias iguales, se elige a mano)
  const notaDe = (c) => {
    const iguales = notas.filter((n) => n.items.length > 0 && n.total === Math.round(c.monto * 100))
    return iguales.length === 1 ? iguales[0] : null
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
      {stock && <div className="mg-aviso">Stock en Contabilium, antes → después: {stock.join(' · ')}</div>}
      <ComoFunciona />
      <NotasVenta notas={notas} setNotas={setNotas} version={version} onVendido={(v) => { setEmitida(null); setMensaje(null); setPreguntar(v) }} onUnauthorized={onUnauthorized} />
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
                    {c.estado === 'pendiente' && notaDe(c) && <div className="mg-sku">📝 Coincide con la notita {notaDe(c).titulo && `«${notaDe(c).titulo}»`}</div>}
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
      {editando && config && <EditorFactura cobro={editando} config={config} emite={data?.emite} notas={notas.filter((n) => n.items.length > 0)} notaInicial={notaDe(editando)} onCerrar={() => setEditando(null)} onFacturar={(f) => facturar(editando, f)} onUnauthorized={onUnauthorized} />}
      {preguntar && <PreguntaPedidos vendido={preguntar} aviso={emitida && <div className="mg-aviso mp-exito"><span>✓ Factura {emitida.tipo_fc?.slice(-1)} {emitida.numero_factura} emitida.</span>{emitida.id_comprobante && <button className="scan-btn" onClick={() => setViendo(emitida)}>🖨 Imprimir factura</button>}</div>} onCerrar={() => { setPreguntar(null); setVersion((v) => v + 1) }} onUnauthorized={onUnauthorized} />}
      {viendo && <VerFactura cobro={viendo} onCerrar={() => setViendo(null)} onUnauthorized={onUnauthorized} />}
      <details>
        <summary style={{ cursor: 'pointer', color: 'var(--gray-muted)' }}>Conexión con Clover</summary>
        <ProbarConexiones que="clover" onUnauthorized={onUnauthorized} />
        {config && <p className="mg-nota">Según las últimas {config.facturas_miradas} facturas con tarjeta: débito → «{config.debito || 'sin definir'}», crédito → «{config.credito || 'sin definir'}», punto de venta {config.punto_venta_numero ?? 'por defecto'}. Así las anotaban: {config.ejemplos.join(' · ') || 'no encontré ninguna'}.</p>}
      </details>
    </div>
  )
}
