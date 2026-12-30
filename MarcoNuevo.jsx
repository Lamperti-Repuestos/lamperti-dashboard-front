import { Component, useCallback, useEffect, useState } from 'react'
import BuscadorGeneral from './BuscadorGeneral.jsx'
import ConfirmModal from './ConfirmModal.jsx'
import FichaCliente from './FichaCliente.jsx'
import FichaProducto from './FichaProducto.jsx'
import FichaProveedor from './FichaProveedor.jsx'
import { VerFactura } from './MostradorView.jsx'
import { PreguntaPedidos } from './NotasVenta.jsx'
import JuegosEscondidos from './JuegosEscondidos.jsx'
import { AbrirFicha, olvidarFicha } from './fichaComun.jsx'
import { ARRIBA, ENTRADA_DE, MENU } from './marco.js'
import logo70 from './logo-70.webp'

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
  const [oculto, setOculto] = useState(() => { try { return localStorage.getItem('mn_menu_oculto') === 'si' } catch { return false } }) // compu: menú escondido
  const alternarMenu = () => { const o = !oculto; setOculto(o); try { localStorage.setItem('mn_menu_oculto', o ? 'si' : 'no') } catch { /* sin guardar */ } }
  const [fichas, setFichas] = useState([]) // las abiertas, una sobre otra: de un cliente se pasa a un producto y al cerrar se vuelve al cliente
  const ficha = fichas[fichas.length - 1]
  const abrirFicha = (tipo) => (clave) => setFichas((f) => [...f, { tipo, clave }])
  const abrirProducto = useCallback(abrirFicha('producto'), [])
  const abrirCliente = useCallback(abrirFicha('cliente'), [])
  const abrirProveedor = useCallback(abrirFicha('proveedor'), [])
  const cerrarFicha = () => setFichas((f) => f.slice(0, -1))
  const [pedido, setPedido] = useState(null) // producto que se está por pedir al proveedor
  const [factura, setFactura] = useState(null)
  const [confirmacion, setConfirmacion] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [version, setVersion] = useState(0) // sube cuando algo cambió y la ficha tiene que leerse de nuevo
  const avisar = (texto) => { setAviso(texto); olvidarFicha(); setVersion((v) => v + 1) }
  useEffect(() => {
    if (!aviso) return undefined
    const t = setTimeout(() => setAviso(null), 6000)
    return () => clearTimeout(t)
  }, [aviso])
  const confirmar = async () => {
    const c = confirmacion
    setConfirmacion(null)
    try { await c.hacer() } catch (e) { setAviso(`No se pudo: ${e.message}`) }
  }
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
  const ir = (vista, busqueda = null) => { setMenu(false); setFichas([]); onIr(vista, busqueda) }
  const pestañas = actual?.entrada.vistas.length > 1 ? actual.entrada.vistas : null

  return (
    <>
      {menu && <div className="mn-fondo" onClick={() => setMenu(false)} />}
      <aside id="mn-lateral" className={`mn-lateral ${menu ? 'abierto' : ''} ${oculto ? 'oculto' : ''}`}>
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

      <header className={`mn-arriba ${oculto ? 'ancho' : ''}`}>
        <button type="button" className="sort-btn mn-alternar" aria-expanded={!oculto} aria-controls="mn-lateral" title={oculto ? 'Mostrar el menú' : 'Ocultar el menú'} aria-label={oculto ? 'Mostrar el menú' : 'Ocultar el menú'} onClick={alternarMenu}><span aria-hidden="true">{oculto ? '☰' : '«'}</span></button>
        <Protegida><BuscadorGeneral version={version} onIr={ir} onPedir={setPedido} onVerFactura={setFactura} onAviso={avisar} setConfirmacion={setConfirmacion} onUnauthorized={onUnauthorized} /></Protegida>
        {ARRIBA.map(([id, nombre, icono]) => (
          <button key={id} type="button" className={`sort-btn mn-acceso ${view === id ? 'active-outline' : ''}`} aria-label={nombre} aria-current={view === id ? 'page' : undefined} onClick={() => ir(id)}>{icono} <span>{nombre}</span></button>
        ))}
      </header>

      <main className={`mn-contenido ${oculto ? 'ancho' : ''}`}>
        {pestañas && (
          <nav className="mn-pestañas" aria-label={actual.entrada.nombre}>
            <strong>{actual.entrada.nombre}</strong>
            {pestañas.map(([id, nombre]) => <button key={id} type="button" className={view === id ? 'activo' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => ir(id)}>{nombre}</button>)}
          </nav>
        )}
        <AbrirFicha.Provider value={abrirProducto}><Protegida key={view}>{children}</Protegida></AbrirFicha.Provider>
      </main>

      <nav className="mn-abajo" aria-label="Accesos rápidos">
        {[['resumen', '🏠', 'Hoy'], ['picking', '📦', 'Separar'], ['mostrador', '🛒', 'Mostrador'], ['pedidor', '🚚', 'Pedidos']].map(([id, icono, nombre]) => (
          <button key={id} type="button" className={view === id ? 'activo' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => ir(id)}><span aria-hidden="true">{icono}</span>{nombre}</button>
        ))}
        <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)}><span aria-hidden="true">☰</span>Menú</button>
      </nav>

      {ficha?.tipo === 'cliente' && <Protegida key={ficha.clave}><FichaCliente key={ficha.clave} cliente={ficha.clave} onCerrar={cerrarFicha} onProducto={abrirProducto} onIr={ir} onVerFactura={setFactura} onUnauthorized={onUnauthorized} /></Protegida>}
      {ficha?.tipo === 'producto' && <Protegida key={ficha.clave}><FichaProducto key={ficha.clave} sku={ficha.clave} version={version} onAviso={avisar} onCerrar={cerrarFicha} onCliente={abrirCliente} onProducto={abrirProducto} onProveedor={abrirProveedor} onIr={ir} onPedir={setPedido} onVerFactura={setFactura} setConfirmacion={setConfirmacion} onUnauthorized={onUnauthorized} /></Protegida>}
      {ficha?.tipo === 'proveedor' && <Protegida key={ficha.clave}><FichaProveedor key={ficha.clave} proveedor={ficha.clave} onCerrar={cerrarFicha} onProducto={abrirProducto} onIr={ir} onPedir={setPedido} onUnauthorized={onUnauthorized} /></Protegida>}
      {pedido && <PreguntaPedidos suelto vendido={[pedido]} onCerrar={(anotado) => { setPedido(null); if (anotado === true) avisar('Pedido anotado.') }} onUnauthorized={onUnauthorized} />}
      {factura && <VerFactura cobro={factura} onCerrar={() => setFactura(null)} onUnauthorized={onUnauthorized} />}
      {confirmacion && <ConfirmModal titulo={confirmacion.titulo} mensaje={confirmacion.mensaje} textoConfirmar={confirmacion.boton} onConfirmar={confirmar} onCancelar={() => setConfirmacion(null)} />}
      <JuegosEscondidos onUnauthorized={onUnauthorized} />
      {aviso && <div className="mn-cartel" role="status">{aviso}</div>}
    </>
  )
}
