import { useEffect, useRef, useState } from 'react'
import { ALERTAS, FUENTES, evaluarAlertas } from './alertasResumen.js'
import { CuerpoCliente } from './FichaCliente.jsx'
import { CuerpoProducto } from './FichaProducto.jsx'
import { CuerpoProveedor } from './FichaProveedor.jsx'
import { buscarPantallas, normal } from './marco.js'
import { Escaner, HAY_ESCANER, pedir, pesos } from './mostradorComun.jsx'
import { fechaCorta, mismoSku, nombreDe, numero, plata, traer, useDatos } from './fichaComun.jsx'
import { escucharUnaVez } from './voz.js'

// Buscador de Miguelito 2.0: reconoce lo que se escribe (un SKU, una venta de ML, un cliente) y muestra eso, no una lista de lugares.
const RECIENTES = 'mn_recientes'
const leerRecientes = () => { try { const r = JSON.parse(localStorage.getItem(RECIENTES)); return Array.isArray(r) ? r : [] } catch { return [] } }
function recordar(r) {
  try { localStorage.setItem(RECIENTES, JSON.stringify([r, ...leerRecientes().filter((x) => !(x.tipo === r.tipo && x.clave === r.clave))].slice(0, 5))) } catch { /* sin guardar */ }
}
const hoy = () => new Date().toLocaleDateString('en-CA')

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

export default function BuscadorGeneral({ version, onIr, onPedir, onVerFactura, onAviso, setConfirmacion, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [productos, setProductos] = useState(null)
  const [clientes, setClientes] = useState(null)
  const [proveedores, setProveedores] = useState(null)
  const [error, setError] = useState(null)
  const [tocado, setTocado] = useState(null) // lo elegido a mano: { tipo, clave, base }
  const [comoTexto, setComoTexto] = useState(false)
  const [camara, setCamara] = useState(false)
  const [escuchando, setEscuchando] = useState(false)
  const [marcado, setMarcado] = useState(-1)
  const caja = useRef(null)
  const input = useRef(null)
  const panel = useRef(null)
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
    setProveedores(null)
    setError(null)
    setMarcado(-1)
    if (texto.length < 3 || (esVenta && !comoTexto)) return undefined
    let vigente = true
    // Pausa: cada búsqueda de producto le pega a Contabilium, que tiene límite de pedidos
    const t = setTimeout(() => {
      traer(`/mostrador/productos?q=${encodeURIComponent(texto)}`, 120, onUnauthorized).then((d) => { if (vigente) setProductos(d.productos) }).catch((e) => { if (vigente) { setError(e.message); setProductos([]) } })
      if (/[a-zñáéíóú]{3}/i.test(texto)) pedir(`/facturacion/historico/clientes?q=${encodeURIComponent(texto)}`, {}, onUnauthorized).then((d) => { if (vigente) setClientes(d.clientes) }).catch(() => { if (vigente) setClientes([]) })
      else setClientes([])
      if (/[a-zñáéíóú]{3}/i.test(texto)) traer(`/fichas/proveedores?q=${encodeURIComponent(texto)}`, 300, onUnauthorized).then((d) => { if (vigente) setProveedores(d.proveedores || []) }).catch(() => { if (vigente) setProveedores([]) })
      else setProveedores([])
    }, 600)
    return () => { vigente = false; clearTimeout(t) }
  }, [texto, comoTexto])

  const escribir = (t) => { setQ(t); setTocado(null); setComoTexto(false); setAbierto(true) }
  const cerrar = () => { setAbierto(false); setCamara(false); input.current?.blur() }
  const ir = (vista, buscar, campo) => { cerrar(); setQ(''); setTocado(null); onIr(vista, buscar ? { texto: String(buscar), campo } : null) }
  const elegir = (r) => { setTocado({ ...r, base: r.base || { codigo: r.clave, nombre: r.titulo }, previo: tocado }); setMarcado(-1) }
  const volver = () => setTocado(tocado.previo || null)
  const verProducto = (codigo, nombre) => elegir({ tipo: 'producto', clave: codigo, titulo: nombre || codigo })
  const verProveedor = (nombre) => elegir({ tipo: 'proveedor', clave: nombre, titulo: nombre })
  const verCliente = (nombre) => elegir({ tipo: 'cliente', clave: nombre, titulo: nombre })

  // Qué es lo que se escribió
  const exacto = productos?.find((p) => mismoSku(p.codigo, texto))
  let visto = tocado
  if (!visto && !comoTexto && texto) {
    if (esVenta) visto = { tipo: 'venta', clave: digitos, reconocido: 'Es una venta de ML' }
    else if (exacto) visto = { tipo: 'producto', clave: exacto.codigo, base: exacto, reconocido: 'Es un SKU de Contabilium' }
    else if (esDocumento && productos) visto = { tipo: 'cliente', clave: digitos, reconocido: digitos.length === 11 ? 'Es un CUIT' : 'Es un DNI' }
    // Un nombre que también está en los productos («fiat») muestra la lista; uno que es solo del proveedor («expoyer») abre la ficha
    else if (productos && proveedores?.length === 1 && !productos.some((p) => normal(p.nombre || '').includes(normal(texto)))) visto = { tipo: 'proveedor', clave: proveedores[0].nombre, reconocido: 'Es un proveedor' }
    else if (productos?.length === 1 && clientes?.length === 0 && proveedores?.length === 0) visto = { tipo: 'producto', clave: productos[0].codigo, base: productos[0], reconocido: 'Es un producto' }
    else if (productos?.length === 0 && clientes?.length === 1 && proveedores?.length === 0 && !error) visto = { tipo: 'cliente', clave: clientes[0], reconocido: 'Es un cliente' }
  }
  // Lo que se mira queda en «Lo último que buscaste», y cada ficha se empieza a leer desde arriba
  const claveVista = visto && visto.tipo !== 'venta' ? `${visto.tipo}|${visto.clave}` : null
  useEffect(() => {
    panel.current?.scrollTo(0, 0)
    if (claveVista && abierto) recordar({ tipo: visto.tipo, clave: visto.clave, titulo: visto.tipo === 'producto' ? nombreDe(null, visto.base) : visto.titulo || visto.clave, sub: visto.tipo === 'producto' ? visto.clave : visto.tipo === 'proveedor' ? 'Proveedor' : 'Cliente' })
  }, [claveVista])
  const pantallas = buscarPantallas(texto)
  const otros = (lista, clave) => (lista || []).filter((x) => !(visto && mismoSku(clave(x), visto.clave)))
  const grupos = [
    { titulo: 'Pantallas', opciones: pantallas.map((p) => ({ clave: p.id, nombre: p.nombre, detalle: p.grupo, elegir: () => ir(p.id) })) },
    { titulo: 'Proveedores', opciones: otros(proveedores, (p) => p.nombre).slice(0, 4).map((p) => ({ clave: `v${p.nombre}`, nombre: p.nombre, detalle: `${numero(p.productos)} productos`, elegir: () => verProveedor(p.nombre) })) },
    { titulo: 'Productos', opciones: otros(productos, (p) => p.codigo).slice(0, 6).map((p) => ({ clave: `p${p.id}`, nombre: nombreDe(null, p), codigo: p.codigo, detalle: pesos(p.precio), elegir: () => elegir({ tipo: 'producto', clave: p.codigo, titulo: p.nombre, base: p }) })) },
    { titulo: 'Clientes', opciones: otros(clientes, (c) => c).slice(0, 5).map((c) => ({ clave: `c${c}`, nombre: c, elegir: () => elegir({ tipo: 'cliente', clave: c, titulo: c }) })) },
    { titulo: `Buscar «${texto}» en`, opciones: visto || texto.length < 3 ? [] : SEGUIR.map(([v, n, campo]) => ({ clave: `${v}${campo}`, nombre: n, elegir: () => ir(v, texto, campo) })) },
  ]
  const otrosResultados = visto && !tocado ? grupos.reduce((a, g) => a + g.opciones.length, 0) : 0
  const todas = visto || !texto ? [] : grupos.flatMap((g) => g.opciones)
  const buscando = texto.length >= 3 && !esVenta && !productos
  const tecla = (e) => {
    if (e.key === 'Escape') { if (tocado) volver(); else cerrar() }
    else if (e.key === 'ArrowDown' && todas.length) { e.preventDefault(); setMarcado((marcado + 1) % todas.length) }
    else if (e.key === 'ArrowUp' && todas.length) { e.preventDefault(); setMarcado(marcado <= 0 ? todas.length - 1 : marcado - 1) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (marcado >= 0) todas[marcado].elegir()
      else if (visto) input.current.blur()
      else if (pantallas.length && normal(pantallas[0].nombre).includes(normal(texto))) ir(pantallas[0].id)
      else if (!buscando && todas.length) todas[0].elegir()
    }
  }
  const hablar = () => { if (!escucharUnaVez({ onTexto: (t) => escribir(t.replace(/[.,]+$/, '')), onEscuchando: setEscuchando })) setError('Este navegador no tiene reconocimiento de voz (probá con Chrome).') }
  const comun = { onVerFactura, onUnauthorized }
  const irDesdeFicha = (v, b) => ir(v, b?.texto, b?.campo)
  let n = -1
  return (
    <div className="mn-buscar" ref={caja}>
      <input ref={input} className="search-input" type="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="SKU, venta, cliente, proveedor o pantalla" aria-label="Buscador general"
        role="combobox" aria-expanded={abierto} aria-controls="mn-resultados" aria-activedescendant={marcado >= 0 ? `mn-op-${marcado}` : undefined}
        value={q} onFocus={() => setAbierto(true)} onChange={(e) => escribir(e.target.value)} onKeyDown={tecla} />
      {abierto && (
        <div className={`mn-resultados ${visto ? 'con-tarjeta' : ''}`} id="mn-resultados" ref={panel} aria-label="Resultados">
          {camara && <Escaner onCerrar={() => setCamara(false)} onCodigo={(c) => { setCamara(false); escribir(c) }} />}
          {!texto && !tocado && !camara && <Inicio onIr={ir} onElegir={elegir} onEscanear={() => setCamara(true)} onHablar={hablar} escuchando={escuchando} onUnauthorized={onUnauthorized} />}
          {error && <p className="mn-aviso">No se pudo buscar: {error}</p>}
          {visto && (
            <div className="bs-principal">
              <div className="bs-entre">
                {tocado ? <button type="button" className="sort-btn" onClick={volver}>← Volver</button> : <><span className="bs-chip" role="status">{visto.reconocido}</span><button type="button" className="fp-enlace suave" onClick={() => setComoTexto(true)}>{otrosResultados ? `Ver ${otrosResultados === 1 ? 'el otro resultado' : `los otros ${otrosResultados} resultados`}` : 'Buscarlo como texto'}</button></>}
              </div>
              {visto.tipo === 'producto' && <CuerpoProducto key={visto.clave} sku={visto.clave} base={visto.base} version={version} onIr={irDesdeFicha} onPedir={onPedir} onProducto={verProducto} onCliente={verCliente} onProveedor={verProveedor} onAviso={onAviso} setConfirmacion={setConfirmacion} {...comun} />}
              {visto.tipo === 'venta' && <TarjetaVenta key={visto.clave} numeroVenta={visto.clave} onIr={ir} onVerProducto={verProducto} {...comun} />}
              {visto.tipo === 'proveedor' && <CuerpoProveedor key={visto.clave} proveedor={visto.clave} onIr={irDesdeFicha} onPedir={onPedir} onProducto={verProducto} onUnauthorized={onUnauthorized} />}
              {visto.tipo === 'cliente' && <CuerpoCliente key={visto.clave} cliente={visto.clave} onIr={irDesdeFicha} onProducto={verProducto} {...comun} />}
            </div>
          )}
          {texto && !visto && (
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
              {!visto && productos?.length === 0 && clientes?.length === 0 && proveedores?.length === 0 && !error && <p className="mn-aviso">Ningún producto, cliente ni proveedor coincide.</p>}
              {texto.length < 3 && pantallas.length === 0 && <p className="mn-aviso">Seguí escribiendo…</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
