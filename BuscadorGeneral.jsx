import { useEffect, useRef, useState } from 'react'
import { ALERTAS, FUENTES, evaluarAlertas } from './alertasResumen.js'
import { Costumbre, rutaCliente } from './FichaCliente.jsx'
import { buscarPantallas, normal } from './marco.js'
import { Escaner, HAY_ESCANER, pedir, pesos } from './mostradorComun.jsx'
import { Foto, fechaCorta, mismoSku, nombreDe, numero, pedirPausa, plata, plataCorta, traer, useDatos, useFicha } from './fichaComun.jsx'
import { escucharUnaVez } from './voz.js'

// Buscador de Miguelito 2.0: reconoce lo que se escribe (un SKU, una venta de ML, un cliente) y muestra eso, no una lista de lugares.
const RECIENTES = 'mn_recientes'
const leerRecientes = () => { try { const r = JSON.parse(localStorage.getItem(RECIENTES)); return Array.isArray(r) ? r : [] } catch { return [] } }
function recordar(r) {
  try { localStorage.setItem(RECIENTES, JSON.stringify([r, ...leerRecientes().filter((x) => !(x.tipo === r.tipo && x.clave === r.clave))].slice(0, 5))) } catch { /* sin guardar */ }
}
const hoy = () => new Date().toLocaleDateString('en-CA')

function Baldosa({ titulo, valor, detalle, tono, onClick }) {
  return (
    <button type="button" className={`bs-baldosa ${tono || ''}`} onClick={onClick} disabled={!onClick}>
      <span>{titulo}</span><strong>{valor}</strong><small>{detalle}</small>
    </button>
  )
}

// ---------- Un producto
function TarjetaProducto({ base, version, onIr, onFicha, onPedir, setConfirmacion, onAviso, onUnauthorized }) {
  const sku = base.codigo
  const { datos: d, error } = useFicha(sku, onUnauthorized, version)
  const separar = useDatos('/ml/picking-list', 60, onUnauthorized)
  const reclamos = useDatos('/postventa/reclamos', 120, onUnauthorized)
  useEffect(() => { if (d) recordar({ tipo: 'producto', clave: sku, titulo: nombreDe(d, base), sub: sku }) }, [d])
  const pausa = d && pedirPausa({ ficha: d, setConfirmacion, onListo: onAviso, onUnauthorized })
  const pendientes = separar.datos && [...separar.datos.items.filter((x) => mismoSku(x.sku, sku)).map((x) => x.pendiente),
    ...separar.datos.grupos.flatMap((g) => g.productos).filter((x) => mismoSku(x.sku, sku) && !x.checked).map((x) => x.cantidad)].reduce((a, b) => a + (b || 0), 0)
  const conReclamo = reclamos.datos?.reclamos.filter((r) => String(r.sku || '').split(', ').some((x) => mismoSku(x, sku))).length
  const activas = d?.publicaciones?.filter((p) => p.estado === 'active') || []
  const stock = d?.stock?.stock_con_reservas
  const f = d?.facturado
  const ir = (v, campo) => onIr(v, sku, campo)
  const esperando = (x) => (x.error ? ['?', 'No se pudo leer'] : ['…', 'Mirando'])
  return (
    <div className="bs-tarjetas">
      <div className="bs-tarjeta">
        <div className="fp-titulo"><Foto src={d?.publicaciones?.[0]?.foto} /><div><h2>{nombreDe(d, base)}</h2><span className="mono">{sku}</span><strong className="bs-precio">{pesos(d?.concepto?.precio ?? base.precio)}</strong></div></div>
        {error ? <div className="error-state">{error}</div> : (
          <div className="bs-tres">
            <div className={!d ? '' : stock > 0 ? 'bien' : d.stock ? 'mal' : ''}><strong>{!d ? '…' : d.stock ? numero(stock) : '—'}</strong><span>{d && !d.stock && d.concepto?.es_combo ? 'es un combo' : 'en stock'}</span></div>
            <div><strong>{f ? f.unidades_30 : '…'}</strong><span>facturadas, 30 días</span></div>
            <div className={d?.margen?.pct < 0 ? 'mal' : ''}><strong>{!d ? '…' : d.margen ? `${numero(d.margen.pct)}%` : '—'}</strong><span>de margen en ML</span></div>
          </div>
        )}
        {d?.precio_viejo && <button type="button" className="fp-alerta" onClick={() => onIr('preciosproveedor')}><span>El precio quedó viejo: hoy corresponde <strong>{pesos(d.precio_viejo.corresponde)}</strong></span><span aria-hidden="true">›</span></button>}
        <div className="bs-botones">
          <button type="button" className="fp-principal" onClick={() => onFicha(sku)}>Abrir ficha</button>
          <button type="button" className="sort-btn" disabled={!d} onClick={() => onPedir({ concepto: nombreDe(d, base), codigo: sku, cantidad: 1 })}>Pedir</button>
          {pausa && <button type="button" className="sort-btn" onClick={pausa.abrir}>{pausa.texto}</button>}
        </div>
      </div>
      <section>
      <h3>Dónde aparece este SKU</h3>
      <div className="bs-mosaico">
        <Baldosa titulo="Para separar" {...(pendientes == null ? { valor: esperando(separar)[0], detalle: esperando(separar)[1] } : pendientes ? { valor: pendientes, detalle: pendientes === 1 ? 'Falta separar' : 'Faltan separar', tono: 'atencion' } : { valor: 'Nada', detalle: 'pendiente', tono: 'apagada' })} onClick={() => ir('picking')} />
        <Baldosa titulo="Facturas" {...(!f ? { valor: '…', detalle: 'Mirando' } : f.facturas ? { valor: f.facturas, detalle: `Última: ${fechaCorta(f.ultima.fecha)}` } : { valor: 'Ninguna', detalle: 'en 6 meses', tono: 'apagada' })} onClick={() => ir('historicoproductos', 'producto')} />
        <Baldosa titulo="Publicaciones" {...(!d ? { valor: '…', detalle: 'Mirando' } : !d.publicaciones ? { valor: '?', detalle: 'No se pudo leer' } : activas.length ? { valor: `${activas.length} ${activas.length === 1 ? 'activa' : 'activas'}`, detalle: `Desde ${plata(Math.min(...activas.map((p) => p.precio)))}` } : d.publicaciones.length ? { valor: 'Pausada', detalle: 'No se está vendiendo', tono: 'atencion' } : { valor: 'Ninguna', detalle: 'No está en ML', tono: 'apagada' })} onClick={() => ir('publications')} />
        <Baldosa titulo="Reclamos" {...(conReclamo == null ? { valor: esperando(reclamos)[0], detalle: esperando(reclamos)[1] } : conReclamo ? { valor: `${conReclamo} ${conReclamo === 1 ? 'abierto' : 'abiertos'}`, detalle: 'Tocá para verlo', tono: 'critica' } : { valor: 'Ninguno', detalle: 'abierto', tono: 'apagada' })} onClick={() => ir('postventa')} />
      </div>
      </section>
    </div>
  )
}

// ---------- Una venta de ML
function Paso({ nombre, listo, detalle }) {
  return <li className={listo ? 'listo' : ''}><i aria-hidden="true">{listo ? '✓' : ''}</i><span>{nombre}</span><small>{detalle}</small></li>
}
function TarjetaVenta({ numeroVenta, onIr, onVerProducto, onVerFactura, onUnauthorized }) {
  const { datos: v, error, cargando } = useDatos(`/fichas/venta/${numeroVenta}`, 30, onUnauthorized)
  // Para separar también tilda por producto: ahí se sabe si a esta venta ya le tocó
  const separar = useDatos(v && v.separada == null && !v.full ? '/ml/picking-list' : null, 60, onUnauthorized)
  useEffect(() => { if (v) recordar({ tipo: 'venta', clave: numeroVenta, titulo: `Venta ${numeroVenta}`, sub: v.productos[0]?.titulo || '' }) }, [v])
  if (cargando) return <p className="mn-aviso">Buscando la venta…</p>
  if (error) return <div className="error-state">{error}</div>
  const enLista = separar.datos?.items.flatMap((x) => x.ventas).filter((x) => v.ordenes.includes(String(x.order_id))) || []
  const separada = v.separada ?? (enLista.length ? enLista.every((x) => x.separada) : null)
  const abre = (x) => (x == null ? 'Sin dato' : x ? '' : 'Todavía no')
  return (
    <div className="bs-tarjetas">
      <div className="bs-tarjeta">
        <div className="bs-entre"><h2>{v.comprador || v.usuario || 'Comprador'}</h2><strong className="bs-precio">{plata(v.total)}</strong></div>
        <p className="bs-detalle">{v.productos.map((p) => `${p.cantidad} × ${p.titulo}`).join(', ')}<br />{v.envio.tipo} · {fechaCorta(v.fecha)}</p>
        {v.cancelada && <div className="error-state">Esta venta está cancelada.</div>}
        {v.margen && <div className="bs-tres dos"><div className={v.margen.monto >= 0 ? 'bien' : 'mal'}><strong>{plata(v.margen.monto)}</strong><span>{v.margen.monto >= 0 ? 'de ganancia' : 'de pérdida'}</span></div><div><strong>{numero(v.margen.pct)}%</strong><span>de margen</span></div></div>}
      </div>
      <section>
      <h3>En qué está</h3>
      <ol className="bs-pasos">
        <Paso nombre="Cobrada" listo={v.pagada} detalle={v.pagada ? '' : 'Todavía no'} />
        {v.full ? <Paso nombre="La prepara Mercado Libre" listo detalle="Full" /> : <><Paso nombre="Separada" listo={!!separada} detalle={separar.cargando ? 'Mirando' : abre(separada)} /><Paso nombre="Embalada" listo={!!v.embalada} detalle={abre(v.embalada)} /></>}
        <Paso nombre={v.entregada ? 'Entregada' : 'Despachada'} listo={v.despachada} detalle={v.despachada ? '' : 'Todavía no'} />
        <Paso nombre="Facturada" listo={!!v.factura} detalle={v.factura ? `${v.factura.tipo_fc.slice(-1)} ${v.factura.numero || ''}` : 'Falta'} />
      </ol>
      <div className="bs-botones">
        {v.factura?.pdf_ruta ? <button type="button" className="fp-principal" onClick={() => onVerFactura({ ...v.factura, numero_factura: v.factura.numero })}>Ver la factura</button>
          : !v.factura && !v.cancelada && <button type="button" className="fp-principal" onClick={() => onIr('facturacionventas', numeroVenta)}>Ir a facturarla</button>}
        {!v.despachada && !v.full && !v.cancelada && <button type="button" className="sort-btn" onClick={() => onIr('picking', v.usuario || v.productos[0]?.sku)}>Ver en Para separar</button>}
      </div>
      {v.productos.some((p) => p.sku) && <h3>Productos de esta venta</h3>}
      {v.productos.filter((p) => p.sku).map((p) => <button key={p.sku} type="button" className="mn-opcion bs-suelta" onClick={() => onVerProducto(p.sku, p.titulo)}><span>{p.titulo}</span><span className="mg-sku mono">{p.sku}</span></button>)}
      </section>
    </div>
  )
}

// ---------- Un cliente
function TarjetaCliente({ cliente, onFichaCliente, onVerProducto, onVerFactura, onUnauthorized }) {
  const { datos: d, error, cargando } = useDatos(rutaCliente(cliente), 60, onUnauthorized)
  useEffect(() => { if (d?.facturas.length) recordar({ tipo: 'cliente', clave: cliente, titulo: d.nombre, sub: 'Cliente' }) }, [d])
  if (cargando) return <p className="mn-aviso">Juntando sus compras…</p>
  if (error) return <div className="error-state">{error}</div>
  return (
    <div className="bs-tarjetas">
      <div className="bs-tarjeta">
        <div className="fc-nombre"><h2>{d.nombre}</h2>{(d.documento || d.contacto?.nrodoc) && <span>{d.documento || d.contacto.nrodoc}</span>}</div>
        {d.facturas.length === 0 ? <p className="bs-detalle">No tiene facturas en el último año.</p> : (
          <>
            <div className="bs-tres dos">
              <div><strong>{plataCorta(d.total)}</strong><span>en el último año</span></div>
              <div><strong>{d.facturas_cantidad}</strong><span>{d.facturas_cantidad === 1 ? 'factura' : 'facturas'}</span></div>
            </div>
            <Costumbre d={d} />
          </>
        )}
        <div className="bs-botones"><button type="button" className="fp-principal" onClick={() => onFichaCliente(cliente)}>Abrir ficha</button></div>
      </div>
      {d.facturas.length > 0 && <div className="bs-columna">
      {d.productos.length > 0 && <section><h3>Lo que más lleva</h3><ul className="fc-productos">{d.productos.slice(0, 3).map((p) => (
        <li key={p.codigo || p.nombre}><button type="button" disabled={!p.codigo} onClick={() => onVerProducto(p.codigo, p.nombre)}>
          <span><strong>{p.nombre}</strong><small>{numero(p.unidades)} {p.unidades === 1 ? 'unidad' : 'unidades'}</small></span>
          <span className="fc-precio"><b>{plata(p.ultimo_precio)}</b><small>{fechaCorta(p.ultima)}</small></span>
        </button></li>))}</ul></section>}
      <section><h3>Últimas facturas</h3><ul className="bs-facturas">{d.facturas.slice(0, 3).map((f) => (
        <li key={f.id}><div><strong>{fechaCorta(f.fecha)}</strong><small>{f.es_nota_credito ? 'NC ' : ''}{f.tipo_fc?.slice(-1)} {f.numero_factura}</small></div><strong>{plata(f.total)}</strong>
          {f.pdf_ruta && <button type="button" className="sort-btn" aria-label={`Imprimir ${f.numero_factura}`} onClick={() => onVerFactura(f)}>🖨</button>}</li>
      ))}</ul></section></div>}
    </div>
  )
}

// ---------- Recién abierto
function Inicio({ onIr, onElegir, onEscanear, onHablar, escuchando, onUnauthorized }) {
  const [recientes] = useState(leerRecientes)
  const [datos, setDatos] = useState({})
  const cobros = useDatos(`/mostrador/cobros?dia=${hoy()}`, 30, onUnauthorized)
  useEffect(() => {
    let vigente = true
    for (const [k, f] of Object.entries(FUENTES)) traer(f.url, 300, onUnauthorized).then((d) => { if (vigente) setDatos((x) => ({ ...x, [k]: d })) }).catch(() => {})
    return () => { vigente = false }
  }, [])
  const alertas = evaluarAlertas(datos, ALERTAS).filter((a) => a.gravedad !== 'neutra').map((a) => ({ id: a.id, n: a.valor, texto: a.titulo, tono: a.gravedad, ir: a.destino }))
  const sinFacturar = cobros.datos?.resumen?.pendientes
  if (sinFacturar) alertas.push({ id: 'cobros', n: sinFacturar, texto: 'Cobros del posnet sin facturar', tono: 'atencion', ir: 'mostrador' })
  alertas.sort((a, b) => (a.tono === 'critica' ? 0 : 1) - (b.tono === 'critica' ? 0 : 1))
  return (
    <div className="bs-tarjetas">
      <div className="bs-columna">
        <div className="bs-atajos">
          {HAY_ESCANER && <button type="button" onClick={onEscanear}>📷 Escanear</button>}
          <button type="button" onClick={onHablar}>{escuchando ? '🔴 Escuchando' : '🎤 Decirlo'}</button>
        </div>
        {recientes.length > 0 && <section><h3>Lo último que buscaste</h3><div>{recientes.map((r) => (
          <button key={r.tipo + r.clave} type="button" className="mn-opcion" onClick={() => onElegir(r)}><span className="bs-reciente"><span>{r.titulo}</span><small>{r.sub}</small></span><span aria-hidden="true">›</span></button>
        ))}</div></section>}
      </div>
      <div className="bs-columna">
        {alertas.length > 0 && <section><h3>Para hacer ahora</h3>{alertas.slice(0, 4).map((a) => (
          <button key={a.id} type="button" className={`bs-alerta ${a.tono}`} onClick={() => onIr(a.ir)}><strong>{a.n}</strong><span>{a.texto}</span><span aria-hidden="true">›</span></button>
        ))}</section>}
        <section><h3>Ir a</h3>
          <div className="bs-chips">{[['picking', 'Para separar'], ['mostrador', 'Mostrador'], ['pedidor', 'Pedidos'], ['margenes', 'Márgenes']].map(([v, n]) => <button key={v} type="button" onClick={() => onIr(v)}>{n}</button>)}</div>
        </section>
      </div>
    </div>
  )
}

const SEGUIR = [['picking', 'Para separar'], ['publications', 'Publicaciones'], ['facturacionventas', 'Ventas de ML'], ['historicoproductos', 'Facturas, por producto', 'producto'], ['historicoproductos', 'Facturas, por cliente', 'cliente'], ['postventa', 'Reclamos']]

export default function BuscadorGeneral({ version, onIr, onFicha, onFichaCliente, onPedir, onVerFactura, onAviso, setConfirmacion, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [productos, setProductos] = useState(null)
  const [clientes, setClientes] = useState(null)
  const [error, setError] = useState(null)
  const [tocado, setTocado] = useState(null) // lo elegido a mano: { tipo, clave, base }
  const [comoTexto, setComoTexto] = useState(false)
  const [camara, setCamara] = useState(false)
  const [escuchando, setEscuchando] = useState(false)
  const [marcado, setMarcado] = useState(-1)
  const caja = useRef(null)
  const input = useRef(null)
  const texto = q.trim()
  const digitos = texto.replace(/[\s.-]/g, '')
  const esVenta = /^2\d{15}$/.test(digitos)
  const esDocumento = /^(\d{7,8}|\d{11})$/.test(digitos)

  useEffect(() => {
    const tecla = (e) => {
      const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable
      if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !escribiendo)) {
        if (document.querySelector('.mp, .modal-overlay, .tutorial-overlay, .fp-fondo')) return // hay algo abierto encima
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    const afuera = (e) => { if (!caja.current?.contains(e.target) && !e.target.closest?.('.modal-overlay, .mp, .fp-fondo')) { setAbierto(false); setCamara(false) } }
    document.addEventListener('keydown', tecla)
    document.addEventListener('pointerdown', afuera)
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', afuera) }
  }, [])

  useEffect(() => {
    setProductos(null)
    setClientes(null)
    setError(null)
    setMarcado(-1)
    if (texto.length < 3 || (esVenta && !comoTexto)) return undefined
    let vigente = true
    // Pausa: cada búsqueda de producto le pega a Contabilium, que tiene límite de pedidos
    const t = setTimeout(() => {
      traer(`/mostrador/productos?q=${encodeURIComponent(texto)}`, 120, onUnauthorized).then((d) => { if (vigente) setProductos(d.productos) }).catch((e) => { if (vigente) { setError(e.message); setProductos([]) } })
      if (/[a-zñáéíóú]{3}/i.test(texto)) pedir(`/facturacion/historico/clientes?q=${encodeURIComponent(texto)}`, {}, onUnauthorized).then((d) => { if (vigente) setClientes(d.clientes) }).catch(() => { if (vigente) setClientes([]) })
      else setClientes([])
    }, 600)
    return () => { vigente = false; clearTimeout(t) }
  }, [texto, comoTexto])

  const escribir = (t) => { setQ(t); setTocado(null); setComoTexto(false); setAbierto(true) }
  const cerrar = () => { setAbierto(false); setCamara(false); input.current?.blur() }
  const ir = (vista, buscar, campo) => { cerrar(); setQ(''); setTocado(null); onIr(vista, buscar ? { texto: String(buscar), campo } : null) }
  const elegir = (r) => { setTocado({ ...r, base: r.base || { codigo: r.clave, nombre: r.titulo } }); setMarcado(-1) }
  const verProducto = (codigo, nombre) => elegir({ tipo: 'producto', clave: codigo, titulo: nombre })

  // Qué es lo que se escribió
  const exacto = productos?.find((p) => mismoSku(p.codigo, texto))
  let visto = tocado
  if (!visto && !comoTexto && texto) {
    if (esVenta) visto = { tipo: 'venta', clave: digitos, reconocido: 'Es una venta de ML' }
    else if (exacto) visto = { tipo: 'producto', clave: exacto.codigo, base: exacto, reconocido: 'Es un SKU de Contabilium' }
    else if (esDocumento && productos) visto = { tipo: 'cliente', clave: digitos, reconocido: digitos.length === 11 ? 'Es un CUIT' : 'Es un DNI' }
    else if (productos?.length === 1 && clientes?.length === 0) visto = { tipo: 'producto', clave: productos[0].codigo, base: productos[0], reconocido: 'Es un producto' }
    else if (productos?.length === 0 && clientes?.length === 1 && !error) visto = { tipo: 'cliente', clave: clientes[0], reconocido: 'Es un cliente' }
  }
  const pantallas = buscarPantallas(texto)
  const otros = (lista, clave) => (lista || []).filter((x) => !(visto && mismoSku(clave(x), visto.clave)))
  const grupos = [
    { titulo: 'Pantallas', opciones: pantallas.map((p) => ({ clave: p.id, nombre: p.nombre, detalle: p.grupo, elegir: () => ir(p.id) })) },
    { titulo: visto?.tipo === 'producto' ? 'Otros productos parecidos' : 'Productos', opciones: otros(productos, (p) => p.codigo).slice(0, 6).map((p) => ({ clave: `p${p.id}`, nombre: nombreDe(null, p), codigo: p.codigo, detalle: pesos(p.precio), elegir: () => elegir({ tipo: 'producto', clave: p.codigo, titulo: p.nombre, base: p }) })) },
    { titulo: 'Clientes', opciones: otros(clientes, (c) => c).slice(0, 5).map((c) => ({ clave: `c${c}`, nombre: c, elegir: () => elegir({ tipo: 'cliente', clave: c, titulo: c }) })) },
    { titulo: `Buscar «${texto}» en`, opciones: visto || texto.length < 3 ? [] : SEGUIR.map(([v, n, campo]) => ({ clave: `${v}${campo}`, nombre: n, elegir: () => ir(v, texto, campo) })) },
  ]
  const todas = tocado || !texto ? [] : grupos.flatMap((g) => g.opciones)
  const buscando = texto.length >= 3 && !esVenta && !productos
  const tecla = (e) => {
    if (e.key === 'Escape') { if (tocado) setTocado(null); else cerrar() }
    else if (e.key === 'ArrowDown' && todas.length) { e.preventDefault(); setMarcado((marcado + 1) % todas.length) }
    else if (e.key === 'ArrowUp' && todas.length) { e.preventDefault(); setMarcado(marcado <= 0 ? todas.length - 1 : marcado - 1) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (marcado >= 0) todas[marcado].elegir()
      else if (visto?.tipo === 'producto') { input.current.blur(); onFicha(visto.clave) }
      else if (visto?.tipo === 'cliente') { input.current.blur(); onFichaCliente(visto.clave) }
      else if (visto) input.current.blur()
      else if (pantallas.length && normal(pantallas[0].nombre).includes(normal(texto))) ir(pantallas[0].id)
      else if (!buscando && todas.length) todas[0].elegir()
    }
  }
  const hablar = () => { if (!escucharUnaVez({ onTexto: (t) => escribir(t.replace(/[.,]+$/, '')), onEscuchando: setEscuchando })) setError('Este navegador no tiene reconocimiento de voz (probá con Chrome).') }
  const comun = { onVerProducto: verProducto, onVerFactura, onUnauthorized, onIr: ir }
  let n = -1
  return (
    <div className="mn-buscar" ref={caja}>
      <input ref={input} className="search-input" type="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="SKU, venta, cliente o pantalla" aria-label="Buscador general"
        role="combobox" aria-expanded={abierto} aria-controls="mn-resultados" aria-activedescendant={marcado >= 0 ? `mn-op-${marcado}` : undefined}
        value={q} onFocus={() => setAbierto(true)} onChange={(e) => escribir(e.target.value)} onKeyDown={tecla} />
      {abierto && (
        <div className={`mn-resultados ${visto ? 'con-tarjeta' : ''}`} id="mn-resultados" aria-label="Resultados">
          {camara && <Escaner onCerrar={() => setCamara(false)} onCodigo={(c) => { setCamara(false); escribir(c) }} />}
          {!texto && !tocado && !camara && <Inicio onIr={ir} onElegir={elegir} onEscanear={() => setCamara(true)} onHablar={hablar} escuchando={escuchando} onUnauthorized={onUnauthorized} />}
          {error && <p className="mn-aviso">No se pudo buscar: {error}</p>}
          {visto && (
            <div className="bs-principal">
              <div className="bs-entre">
                {tocado ? <button type="button" className="sort-btn" onClick={() => setTocado(null)}>← Volver</button> : <><span className="bs-chip" role="status">{visto.reconocido}</span><button type="button" className="fp-enlace suave" onClick={() => setComoTexto(true)}>Buscarlo como texto</button></>}
              </div>
              {visto.tipo === 'producto' && <TarjetaProducto key={visto.clave} base={visto.base} version={version} onFicha={onFicha} onPedir={onPedir} onAviso={onAviso} setConfirmacion={setConfirmacion} {...comun} />}
              {visto.tipo === 'venta' && <TarjetaVenta key={visto.clave} numeroVenta={visto.clave} {...comun} />}
              {visto.tipo === 'cliente' && <TarjetaCliente key={visto.clave} cliente={visto.clave} onFichaCliente={onFichaCliente} {...comun} />}
            </div>
          )}
          {texto && !tocado && (buscando || todas.length > 0 || !visto) && (
            <div className="bs-otros">
              {grupos.map((g) => g.opciones.length > 0 && (
                <div key={g.titulo} role="group" aria-label={g.titulo}>
                  <div className="mn-titulo">{g.titulo}</div>
                  {g.opciones.map((o) => {
                    n += 1
                    const i = n
                    return (
                      <button type="button" key={o.clave} id={`mn-op-${i}`} className={`mn-opcion ${marcado === i ? 'marcada' : ''}`} onClick={o.elegir}>
                        <span>{o.nombre} {o.codigo && <span className="mg-sku mono">{o.codigo}</span>}</span>{o.detalle && <span className="mg-sku">{o.detalle}</span>}
                      </button>
                    )
                  })}
                </div>
              ))}
              {buscando && <p className="mn-aviso">Buscando…</p>}
              {!visto && productos?.length === 0 && clientes?.length === 0 && !error && <p className="mn-aviso">Ningún producto ni cliente coincide.</p>}
              {texto.length < 3 && pantallas.length === 0 && <p className="mn-aviso">Seguí escribiendo…</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
