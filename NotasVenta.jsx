import { useEffect, useRef, useState } from 'react'
import Modal from './Modal.jsx'
import { Buscador, Renglones, enviar, pedir, pesos, sumarProducto } from './mostradorComun.jsx'
import { centavos, sumar } from './repartir.js'

const conJson = (method, cuerpo) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
const limpios = (items) => items.filter((x) => x.concepto.trim() && parseInt(x.cantidad, 10) > 0)
  .map((x) => ({ ...x, cantidad: parseInt(x.cantidad, 10), precio: (centavos(x.precio) / 100).toFixed(2) }))
// Del servidor a la pantalla: los renglones se editan como texto
const editables = (n) => ({ ...n, items: n.items.map((x) => ({ ...x, cantidad: String(x.cantidad), precio: String(Number(x.precio)) })) })

// La notita: se va anotando mientras se atiende y se guarda sola
function EditorNota({ nota, onCerrar, onCambio, onVendido, onUnauthorized }) {
  const [titulo, setTitulo] = useState(nota.titulo)
  const [items, setItems] = useState(nota.items)
  const [acordado, setAcordado] = useState(nota.centavos_acordados ? String(nota.centavos_acordados / 100) : '')
  const [estado, setEstado] = useState('')
  const [error, setError] = useState(null)
  const [cobrando, setCobrando] = useState(false)
  const primera = useRef(true)
  const pendiente = useRef(null) // lo que falta guardar
  const enCurso = useRef(Promise.resolve())

  const suma = sumar(items)
  const total = centavos(acordado) || suma

  const guardar = () => {
    // Los guardados van en fila: uno viejo no puede pisar a uno nuevo
    enCurso.current = enCurso.current.then(async () => {
      const cuerpo = pendiente.current
      if (!cuerpo) return
      pendiente.current = null
      try {
        onCambio(editables(await pedir(`/mostrador/notas/${nota.id}`, conJson('PUT', cuerpo), onUnauthorized)))
        setEstado('Guardado')
        setError(null)
      } catch (e) {
        pendiente.current = pendiente.current || cuerpo
        setEstado('')
        setError(`No se guardó: ${e.message}`)
        throw e
      }
    })
    const esta = enCurso.current
    enCurso.current = esta.catch(() => {})
    return esta
  }
  useEffect(() => {
    if (primera.current) { primera.current = false; return undefined }
    pendiente.current = { titulo, items: limpios(items), centavos_acordados: centavos(acordado) || null }
    setEstado('Guardando…')
    const t = setTimeout(() => guardar().catch(() => {}), 600)
    return () => clearTimeout(t)
  }, [titulo, items, acordado])

  const terminar = async (medio) => {
    setCobrando(true)
    try {
      await guardar()
      await pedir(`/mostrador/notas/${nota.id}/${medio === 'descartar' ? 'descartar' : `cerrar?medio=${medio}`}`, enviar(), onUnauthorized)
      if (medio !== 'descartar') onVendido(limpios(items))
      onCambio(null, nota.id)
      onCerrar()
    } catch (e) {
      setError(e.message)
      setCobrando(false)
    }
  }

  const cerrar = async () => {
    if (!items.length && !titulo.trim()) { terminar('descartar'); return } // se abrió sin querer: no deja notitas vacías
    try { await guardar(); onCerrar() } catch { /* el error queda a la vista */ }
  }

  return (
    <Modal titulo={`Venta · ${pesos(total / 100)}`} onCerrar={cerrar} footer={
      <>
        <span className="mg-sku" style={{ marginRight: 'auto' }}>{estado}</span>
        <button className="scan-btn" onClick={cerrar} disabled={cobrando}>Guardar y salir</button>
      </>
    }>
      <div className="mo-editor">
        <Buscador onElegir={(p) => setItems((previos) => sumarProducto(previos, p))}
          onManual={(texto) => setItems((previos) => [...previos, { concepto: texto, cantidad: '1', precio: '', iva: '21' }])} falta={0} onUnauthorized={onUnauthorized} />
        <Renglones items={items} setItems={setItems} />
        {items.length > 0 && (
          <div className="mo-cliente">
            <div className="mo-fila mo-entre"><span>Suma</span><strong className="mono">{pesos(suma / 100)}</strong></div>
            <label className="mo-fila mo-entre">Se lo dejo en
              <input className="search-input" style={{ width: 140, flex: 'none' }} inputMode="decimal" placeholder={String(suma / 100)} aria-label="Total acordado" value={acordado} onChange={(e) => setAcordado(e.target.value.replace(/[^\d.,]/g, ''))} />
            </label>
            {centavos(acordado) > 0 && centavos(acordado) !== suma && <p className="mg-nota">{total < suma ? 'Descuento' : 'Recargo'} de {pesos(Math.abs(suma - total) / 100)}: se reparte entre los productos en la factura.</p>}
          </div>
        )}
        <input className="search-input" placeholder="Referencia (opcional): señor del Gol, patente…" aria-label="Referencia" maxLength={100} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
        {items.length > 0 && (
          <div>
            <p className="mg-nota"><strong>¿Cómo paga?</strong> Con tarjeta, cobrá {pesos(total / 100)} en el posnet: el cobro aparece abajo, en la lista, y al tocar Facturar ya trae estos productos.</p>
            <div className="mo-acciones" style={{ marginTop: 6 }}>
              <button className="sort-btn" disabled={cobrando} onClick={() => terminar('efectivo')}>Pagó en efectivo</button>
              <button className="sort-btn" disabled={cobrando} onClick={() => terminar('transferencia')}>Pagó por transferencia</button>
            </div>
          </div>
        )}
        <button className="mo-generico" disabled={cobrando} onClick={() => terminar('descartar')}>No compró: borrar esta notita</button>
        {error && <div className="error-state">{error}</div>}
      </div>
    </Modal>
  )
}

// "7033802-Q" es un código; "LIQUIDO REFRIGERANTE" no: una sola palabra, con algún número
const pareceCodigo = (t) => /^(?=.*\d)[\w./-]{3,30}$/.test(t.trim())

// Después de vender: cuánto pedir de cada cosa y a quién
export function PreguntaPedidos({ vendido, onCerrar, onUnauthorized }) {
  const [filas, setFilas] = useState(null)
  const [proveedores, setProveedores] = useState([])
  const [aviso, setAviso] = useState(null)
  const [error, setError] = useState(null)
  const [enviando, setEnviando] = useState(false)
  useEffect(() => {
    pedir('/mostrador/pedidos/sugerir', enviar(vendido.map((x) => ({ concepto: x.concepto, codigo: x.codigo || null, cantidad: x.cantidad }))), onUnauthorized)
      .then((d) => { setFilas(d.filas.map((f) => ({ ...f, codigo: f.codigo || (pareceCodigo(f.descripcion) ? f.descripcion.trim() : ''), cantidad: String(f.cantidad), pedir: true }))); setProveedores(d.proveedores); setAviso(d.aviso) })
      .catch((e) => setError(e.message))
  }, [])
  const cambiar = (i, campo, valor) => setFilas(filas.map((x, k) => (k === i ? { ...x, [campo]: valor } : x)))
  const [copiado, setCopiado] = useState(null)
  const copiar = (i) => {
    const texto = filas[i].descripcion.trim()
    cambiar(i, 'codigo', texto)
    navigator.clipboard?.writeText(texto).catch(() => {}) // también al portapapeles, por si lo querés pegar en otro lado
    setCopiado(i)
  }
  const elegidas = (filas || []).filter((f) => f.pedir)
  const listo = elegidas.length > 0 && elegidas.every((f) => f.codigo.trim() && f.proveedor.trim() && parseInt(f.cantidad, 10) > 0)
  const anotar = async () => {
    setEnviando(true)
    try {
      await pedir('/mostrador/pedidos', enviar(elegidas.map((f) => ({ sku: f.sku, codigo: f.codigo.trim(), descripcion: f.descripcion, proveedor: f.proveedor.trim(), cantidad: parseInt(f.cantidad, 10), destino: f.destino.trim() }))), onUnauthorized)
      onCerrar()
    } catch (e) {
      setError(e.message)
      setEnviando(false)
    }
  }
  return (
    <Modal titulo="¿Qué hay que pedir?" onCerrar={onCerrar} footer={
      <>
        <button className="sort-btn" onClick={onCerrar} disabled={enviando}>No pedir nada</button>
        <button className="scan-btn" onClick={anotar} disabled={!listo || enviando}>{enviando ? 'Anotando…' : `Anotar ${elegidas.length || ''}`}</button>
      </>
    }>
      <div className="mo-editor">
        {!filas && !error && <div className="loading-state">Buscando proveedor y código…</div>}
        {aviso && <div className="mg-aviso">{aviso}</div>}
        {filas?.map((f, i) => (
          <div key={i} className="mo-cliente" style={f.pedir ? undefined : { opacity: 0.55 }}>
            <div className="mo-fila mo-entre">
              <label className="mo-fila" style={{ alignItems: 'center' }}><input type="checkbox" checked={f.pedir} onChange={(e) => cambiar(i, 'pedir', e.target.checked)} /><span><strong>{f.descripcion}</strong> <span className="mg-sku">vendiste {f.vendidas}</span></span></label>
              {f.pedir && <button type="button" className="sort-btn" title="Usar como código del proveedor" aria-label={`Copiar ${f.descripcion} al código`} onClick={() => copiar(i)}>{copiado === i ? '✓ Copiado' : '📋 Copiar'}</button>}
            </div>
            {f.pedir && (
              <div className="mo-pedido">
                <label>Pedir<input className="search-input" inputMode="numeric" aria-label={`Cantidad de ${f.descripcion}`} value={f.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value.replace(/\D/g, ''))} /></label>
                <label>Proveedor
                  {proveedores.length > 0 ? (
                    <select className="search-input" aria-label={`Proveedor de ${f.descripcion}`} value={f.proveedor} onChange={(e) => cambiar(i, 'proveedor', e.target.value)}>
                      <option value="">Elegir…</option>
                      {[...new Set([...proveedores, f.proveedor].filter(Boolean))].map((p) => <option key={p}>{p}</option>)}
                    </select>
                  ) : <input className="search-input" aria-label={`Proveedor de ${f.descripcion}`} value={f.proveedor} onChange={(e) => cambiar(i, 'proveedor', e.target.value)} />}
                </label>
                <label>Código<input className="search-input" aria-label={`Código de ${f.descripcion}`} value={f.codigo} onChange={(e) => cambiar(i, 'codigo', e.target.value)} /></label>
                <label className="mo-ancho">Observaciones<input className="search-input" aria-label={`Observaciones de ${f.descripcion}`} value={f.destino} onChange={(e) => cambiar(i, 'destino', e.target.value)} /></label>
              </div>
            )}
          </div>
        ))}
        {error && <div className="error-state">{error}</div>}
      </div>
    </Modal>
  )
}

export function NotasVenta({ notas, setNotas, version, onVendido, onUnauthorized }) {
  const [abierta, setAbierta] = useState(null)
  const [pedidos, setPedidos] = useState({ pedidos: [], planilla: false })
  const [error, setError] = useState(null)
  const [copiado, setCopiado] = useState(false)
  const [creando, setCreando] = useState(false)

  const cargar = () => Promise.all([pedir('/mostrador/notas', {}, onUnauthorized), pedir('/mostrador/pedidos', {}, onUnauthorized)])
    .then(([n, p]) => { setNotas(n.notas.map(editables)); setPedidos(p); setError(null) }).catch((e) => setError(e.message))
  useEffect(() => {
    if (abierta) return undefined // mientras se escribe no se pisa
    cargar()
    const t = setInterval(() => { if (!document.hidden) cargar() }, 10000)
    return () => clearInterval(t)
  }, [version, !!abierta])

  const nueva = async () => {
    setCreando(true)
    try { setAbierta(editables(await pedir('/mostrador/notas', enviar(), onUnauthorized))) } catch (e) { setError(e.message) } finally { setCreando(false) }
  }
  const cambio = (n, borrada) => setNotas((previas) => (borrada ? previas.filter((x) => x.id !== borrada) : [n, ...previas.filter((x) => x.id !== n.id)].sort((a, b) => b.id - a.id)))
  const accion = (p, ruta) => pedir(`/mostrador/pedidos/${p.id}/${ruta}`, enviar(), onUnauthorized).then(cargar).catch((e) => setError(e.message))
  const copiar = () => navigator.clipboard.writeText(pedidos.pedidos.map((p) => `${p.proveedor}\t${p.cantidad}\t${p.codigo}\t${p.descripcion}\t${p.destino}`).join('\n')).then(() => setCopiado(true)).catch(() => setError('No se pudo copiar.'))

  return (
    <div className="mg">
      <div className="mo-notas">
        <button className="scan-btn" onClick={nueva} disabled={creando}>📝 Nueva venta</button>
        {notas.map((n) => (
          <button key={n.id} className="sort-btn mo-nota" onClick={() => setAbierta(n)}>
            <strong className="mono">{pesos(n.total / 100)}</strong>
            <span>{n.titulo || n.items.map((x) => x.concepto).join(', ').slice(0, 40) || 'Vacía'}</span>
          </button>
        ))}
      </div>
      {error && <div className="error-state">{error}</div>}
      {pedidos.pedidos.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer' }}>🛒 Para pedir a proveedores: {pedidos.pedidos.length} {pedidos.planilla ? 'que no entraron en la planilla' : 'para pasar a la planilla'}</summary>
          <div className="mo-acciones" style={{ margin: '8px 0' }}><button className="sort-btn" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar todo'}</button></div>
          {pedidos.pedidos.map((p) => (
            <div key={p.id} className="mo-fila mo-entre mo-linea">
              <span><strong>{p.cantidad} × <span className="mono">{p.codigo}</span></strong> {p.descripcion} <span className="mg-sku">· {p.proveedor}{p.error && ` · ${p.error}`}</span></span>
              <span className="mo-acciones">
                {pedidos.planilla && <button className="sort-btn" onClick={() => accion(p, 'reintentar')}>Reintentar</button>}
                <button className="sort-btn" onClick={() => accion(p, 'listo')}>Ya lo anoté</button>
                <button className="sort-btn mo-quitar" aria-label="Borrar pedido" onClick={() => accion(p, 'borrar')}>✕</button>
              </span>
            </div>
          ))}
        </details>
      )}
      {abierta && <EditorNota key={abierta.id} nota={abierta} onCerrar={() => setAbierta(null)} onCambio={cambio} onVendido={onVendido} onUnauthorized={onUnauthorized} />}
    </div>
  )
}
