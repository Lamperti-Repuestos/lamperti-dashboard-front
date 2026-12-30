import { Component, useEffect, useRef, useState } from 'react'
import { ARRIBA, ENTRADA_DE, MENU, buscarPantallas } from './marco.js'
import { pedir, pesos } from './mostradorComun.jsx'
import logo70 from './logo-70.webp'

// Dónde se puede seguir buscando el mismo texto, sin volver a escribirlo
const SEGUIR_EN = [
  ['picking', 'Para separar'], ['publications', 'Publicaciones'], ['facturacionventas', 'Ventas de ML'],
  ['historicoproductos', 'Facturas con este producto', 'producto'], ['postventa', 'Reclamos'],
]
const SEGUIR_TEXTO = [
  ...SEGUIR_EN.slice(0, 4), ['historicoproductos', 'Facturas de este cliente', 'cliente'], SEGUIR_EN[4],
]

// Buscador general: pantallas al instante, productos de Contabilium y el mismo texto en las otras pantallas.
function BuscadorGeneral({ onIr, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [productos, setProductos] = useState(null)
  const [error, setError] = useState(null)
  const [elegido, setElegido] = useState(null) // producto: { codigo, nombre, precio }
  const [stock, setStock] = useState(null)
  const [marcado, setMarcado] = useState(-1) // opción marcada con las flechas
  const caja = useRef(null)
  const input = useRef(null)
  const texto = q.trim()

  useEffect(() => {
    const tecla = (e) => {
      const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable
      if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !escribiendo)) {
        if (document.querySelector('.mp, .modal-overlay, .tutorial-overlay')) return // hay algo abierto encima
        e.preventDefault()
        input.current?.focus()
        input.current?.select()
      }
    }
    const afuera = (e) => { if (!caja.current?.contains(e.target)) setAbierto(false) }
    document.addEventListener('keydown', tecla)
    document.addEventListener('pointerdown', afuera)
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', afuera) }
  }, [])

  useEffect(() => {
    setProductos(null)
    setError(null)
    setElegido(null)
    setMarcado(-1)
    if (texto.length < 3) return undefined
    let vigente = true
    // Pausa larga: cada búsqueda le pega a Contabilium, que tiene límite de pedidos
    const t = setTimeout(() => pedir(`/mostrador/productos?q=${encodeURIComponent(texto)}`, {}, onUnauthorized)
      .then((d) => { if (vigente) setProductos(d.productos.slice(0, 6)) }).catch((e) => { if (vigente) setError(e.message) }), 700)
    return () => { vigente = false; clearTimeout(t) }
  }, [texto])

  useEffect(() => {
    setStock(null)
    if (!elegido) return undefined
    let vigente = true
    pedir(`/mostrador/stock?codigos=${encodeURIComponent(elegido.codigo)}`, {}, onUnauthorized)
      .then((d) => { if (vigente) setStock(d.stock[elegido.codigo] ?? '?') }).catch(() => { if (vigente) setStock('?') })
    return () => { vigente = false }
  }, [elegido])

  const ir = (vista, buscar, campo) => { setAbierto(false); setQ(''); input.current?.blur(); onIr(vista, buscar ? { texto: buscar, campo } : null) }

  const pantallas = buscarPantallas(texto)
  const grupos = elegido
    ? [{ titulo: 'Verlo en', opciones: SEGUIR_EN.map(([v, n, campo]) => ({ clave: `${v}${campo}`, nombre: n, elegir: () => ir(v, elegido.codigo, campo) })) }]
    : [
        { titulo: 'Pantallas', opciones: pantallas.map((p) => ({ clave: p.id, nombre: p.nombre, detalle: p.grupo, elegir: () => ir(p.id) })) },
        { titulo: 'Productos', opciones: (productos || []).map((p) => ({ clave: `p${p.id}`, nombre: p.nombre || p.codigo, codigo: p.codigo, detalle: pesos(p.precio), elegir: () => { setElegido(p); setMarcado(-1); input.current?.focus() } })) },
        { titulo: `Buscar «${texto}» en`, opciones: texto.length < 3 ? [] : SEGUIR_TEXTO.map(([v, n, campo]) => ({ clave: `${v}${campo}`, nombre: n, elegir: () => ir(v, texto, campo) })) },
      ]
  const todas = grupos.flatMap((g) => g.opciones)
  const tecla = (e) => {
    if (e.key === 'Escape') { if (elegido) setElegido(null); else { setAbierto(false); input.current.blur() } }
    else if (e.key === 'ArrowDown' && todas.length) { e.preventDefault(); setMarcado((marcado + 1) % todas.length) }
    else if (e.key === 'ArrowUp' && todas.length) { e.preventDefault(); setMarcado(marcado <= 0 ? todas.length - 1 : marcado - 1) }
    else if (e.key === 'Enter' && todas.length) {
      e.preventDefault()
      if (marcado < 0 && !pantallas.length && !productos && !error) return // todavía está buscando el producto
      ;(todas[marcado] || todas[0]).elegir()
    }
  }
  let n = -1
  return (
    <div className="mn-buscar" ref={caja}>
      <input ref={input} className="search-input" type="search" autoComplete="off" placeholder="Buscar un producto, una venta o una pantalla" aria-label="Buscador general"
        role="combobox" aria-expanded={abierto && !!texto} aria-controls="mn-resultados" aria-activedescendant={marcado >= 0 ? `mn-op-${marcado}` : undefined}
        value={q} onFocus={() => setAbierto(true)} onChange={(e) => { setQ(e.target.value); setAbierto(true) }} onKeyDown={tecla} />
      {abierto && texto && (
        <div className="mn-resultados" id="mn-resultados" role="listbox" aria-label="Resultados">
          {elegido && (
            <div className="mn-producto">
              <button type="button" className="sort-btn" onClick={() => setElegido(null)}>← Volver</button>
              <strong>{elegido.nombre}</strong>
              <span className="mono">{elegido.codigo}</span>
              <span>{pesos(elegido.precio)} · Stock en Contabilium: <strong>{stock ?? '…'}</strong></span>
            </div>
          )}
          {grupos.map((g) => g.opciones.length > 0 && (
            <div key={g.titulo} role="group" aria-label={g.titulo}>
              <div className="mn-titulo">{g.titulo}</div>
              {g.opciones.map((o) => {
                n += 1
                const i = n
                return (
                  <button type="button" key={o.clave} id={`mn-op-${i}`} role="option" aria-selected={marcado === i} className={`mn-opcion ${marcado === i ? 'marcada' : ''}`} onClick={o.elegir}>
                    <span>{o.nombre} {o.codigo && <span className="mg-sku mono">{o.codigo}</span>}</span>{o.detalle && <span className="mg-sku">{o.detalle}</span>}
                  </button>
                )
              })}
            </div>
          ))}
          {!elegido && texto.length >= 3 && !productos && !error && <p className="mn-aviso">Buscando productos…</p>}
          {!elegido && productos?.length === 0 && <p className="mn-aviso">Ningún producto de Contabilium coincide.</p>}
          {error && <p className="mn-aviso">No se pudieron buscar productos: {error}</p>}
          {texto.length < 3 && pantallas.length === 0 && <p className="mn-aviso">Seguí escribiendo…</p>}
        </div>
      )}
    </div>
  )
}

// Si una pantalla falla, se avisa ahí y el resto de Miguelito sigue andando
class Protegida extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="error-state" role="alert">
        Esta pantalla tuvo un problema: {String(this.state.error?.message || this.state.error)}. Podés seguir usando el resto del menú.{' '}
        <button className="sort-btn" onClick={() => this.setState({ error: null })}>Reintentar</button>
      </div>
    )
  }
}

export default function MarcoNuevo({ view, onIr, tema, onTema, onTutorial, onSalir, onClasico, onUnauthorized, children }) {
  const actual = ENTRADA_DE[view]
  const [abiertos, setAbiertos] = useState(() => (actual ? [actual.grupo.id] : ['despachar']))
  const [menu, setMenu] = useState(false) // celular: menú desplegado
  useEffect(() => { if (actual) setAbiertos((a) => (a.includes(actual.grupo.id) ? a : [...a, actual.grupo.id])) }, [view])
  useEffect(() => {
    document.documentElement.setAttribute('data-marco', 'nuevo')
    return () => document.documentElement.removeAttribute('data-marco')
  }, [])
  useEffect(() => {
    if (!menu) return undefined
    const tecla = (e) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [menu])
  const ir = (vista, busqueda = null) => { setMenu(false); onIr(vista, busqueda) }
  const pestañas = actual?.entrada.vistas.length > 1 ? actual.entrada.vistas : null

  return (
    <>
      {menu && <div className="mn-fondo" onClick={() => setMenu(false)} />}
      <aside className={`mn-lateral ${menu ? 'abierto' : ''}`}>
        <div className="mn-marca"><img src={logo70} alt="Lamperti 70° Aniversario" /><strong>Miguelito</strong><span>2.0</span></div>
        <nav aria-label="Menú principal">
          {MENU.map((g) => {
            const directo = g.entradas.length === 1
            const abierto = abiertos.includes(g.id)
            const activo = actual?.grupo.id === g.id
            return (
              <div key={g.id}>
                <button type="button" className={`mn-grupo ${activo && directo ? 'activo' : ''}`} aria-current={activo && directo ? 'page' : undefined} aria-expanded={directo ? undefined : abierto}
                  onClick={() => (directo ? ir(g.entradas[0].vistas[0][0]) : setAbiertos(abierto ? abiertos.filter((x) => x !== g.id) : [...abiertos, g.id]))}>
                  <span aria-hidden="true">{g.icono}</span>{g.nombre}{!directo && <i aria-hidden="true">{abierto ? '−' : '+'}</i>}
                </button>
                {!directo && abierto && g.entradas.map((e) => (
                  <button key={e.nombre} type="button" className={`mn-entrada ${actual?.entrada === e ? 'activo' : ''}`} aria-current={actual?.entrada === e ? 'page' : undefined} onClick={() => ir(e.vistas[0][0])}>{e.nombre}</button>
                ))}
              </div>
            )
          })}
        </nav>
        <div className="mn-pie">
          <button type="button" className="mn-clasico" onClick={onClasico}>↩ Volver al clásico</button>
          <div>
            <button type="button" onClick={onTema} title="Cambiar tema" aria-label="Cambiar tema">{tema === 'oscuro' ? '☀️' : '🌙'}</button>
            <button type="button" onClick={() => { setMenu(false); onTutorial() }} title="Ver el tutorial" aria-label="Ver el tutorial">?</button>
            <button type="button" onClick={onSalir}>Salir</button>
          </div>
        </div>
      </aside>

      <header className="mn-arriba">
        <BuscadorGeneral onIr={ir} onUnauthorized={onUnauthorized} />
        {ARRIBA.map(([id, nombre, icono]) => (
          <button key={id} type="button" className={`sort-btn mn-acceso ${view === id ? 'active-outline' : ''}`} aria-label={nombre} aria-current={view === id ? 'page' : undefined} onClick={() => ir(id)}>{icono} <span>{nombre}</span></button>
        ))}
      </header>

      <main className="mn-contenido">
        {pestañas && (
          <nav className="mn-pestañas" aria-label={actual.entrada.nombre}>
            <strong>{actual.entrada.nombre}</strong>
            {pestañas.map(([id, nombre]) => <button key={id} type="button" className={view === id ? 'activo' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => ir(id)}>{nombre}</button>)}
          </nav>
        )}
        <Protegida key={view}>{children}</Protegida>
      </main>

      <nav className="mn-abajo" aria-label="Accesos rápidos">
        {[['resumen', '🏠', 'Hoy'], ['picking', '📦', 'Separar'], ['mostrador', '🛒', 'Mostrador'], ['pedidor', '🚚', 'Pedidos']].map(([id, icono, nombre]) => (
          <button key={id} type="button" className={view === id ? 'activo' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => ir(id)}><span aria-hidden="true">{icono}</span>{nombre}</button>
        ))}
        <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}><span aria-hidden="true">☰</span>Menú</button>
      </nav>
    </>
  )
}
