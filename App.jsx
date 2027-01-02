import { useEffect, useRef, useState } from 'react'
import PublicationsView from './PublicationsView.jsx'
import PublicadorView from './PublicadorView.jsx'
import PrecioAdicionalView from './PrecioAdicionalView.jsx'
import AltaRapidaView from './AltaRapidaView.jsx'
import PickingListView from './PickingListView.jsx'
import StockView from './StockView.jsx'
import FullView from './FullView.jsx'
import PedidosFullView from './PedidosFullView.jsx'
import ControlEmbalajeView from './ControlEmbalajeView.jsx'
import CotejoPackingListView from './CotejoPackingListView.jsx'
import PostventaView from './PostventaView.jsx'
import MetricasView from './MetricasView.jsx'
import PublicidadView from './PublicidadView.jsx'
import VentasFullView from './VentasFullView.jsx'
import CostosView from './CostosView.jsx'
import PreciosProveedorView from './PreciosProveedorView.jsx'
import MargenesView from './MargenesView.jsx'
import MostradorView from './MostradorView.jsx'
import ResumenView from './ResumenView.jsx'
import TutorialView from './TutorialView.jsx'
import LogisticaView from './LogisticaView.jsx'
import NotasView from './NotasView.jsx'
import DevolucionesProveedoresView from './DevolucionesProveedoresView.jsx'
import ExperienciaView from './ExperienciaView.jsx'
import SubagenteView from './SubagenteView.jsx'
import PedidorView from './PedidorView.jsx'
import FacturasEstadoView from './FacturasEstadoView.jsx'
import ControlRemitosView from './ControlRemitosView.jsx'
import PresupuestoFiatView from './PresupuestoFiatView.jsx'
import FacturacionVentasView from './FacturacionVentasView.jsx'
import HistoricoFacturasView from './HistoricoFacturasView.jsx'
import HistoricoProductosView from './HistoricoProductosView.jsx'
import MarcoNuevo from './MarcoNuevo.jsx'
import LoginForm from './LoginForm.jsx'
import GagSancor, { gagSancorVigente } from './GagSancor.jsx'
import { getAuthHeader, clearAuthHeader, apiFetch } from './api.js'
import logo70 from './logo-70.webp'

const VIEWS = ['resumen', 'picking', 'publications', 'altarapida', 'publicador', 'precioadicional', 'preciosproveedor', 'stock', 'full', 'pedidos', 'control', 'cotejo', 'logistica', 'notas', 'devoluciones', 'postventa', 'metricas', 'publicidad', 'costos', 'margenes', 'ventasfull', 'subagente', 'pedidor', 'facturasestado', 'controlremitos', 'facturacionventas', 'mostrador', 'historicofacturas', 'historicoproductos', 'experiencia', 'presupuestofiat']
const SOLO_NUEVO = ['presupuestofiat'] // pantallas que solo existen en Miguelito 2.0

const GRUPOS = [
  {
    id: 'operacion',
    nombre: 'Operación',
    vistas: [
      { id: 'picking', label: 'Para separar' },
      { id: 'publications', label: 'Publicaciones' },
      { id: 'altarapida', label: 'Alta rápida (celular)' },
      { id: 'publicador', label: 'Publicador masivo' },
      { id: 'precioadicional', label: 'Precio adicional' },
      { id: 'preciosproveedor', label: 'Precios desactualizados' },
      { id: 'stock', label: 'Stock' },
      { id: 'full', label: 'Gestión Full' },
      { id: 'pedidos', label: 'Envío Full' },
      { id: 'control', label: 'Embalaje' },
      { id: 'cotejo', label: 'Cotejo Packing List' },
      { id: 'logistica', label: 'Logística' },
      { id: 'notas', label: 'Notas' },
      { id: 'devoluciones', label: 'Devoluciones a proveedores' },
      { id: 'pedidor', label: 'Pedidor' },
    ],
  },
  {
    id: 'facturacion',
    nombre: 'Facturación',
    vistas: [
      { id: 'facturacionventas', label: 'Facturar ventas' },
      { id: 'mostrador', label: 'Ventas de mostrador' },
      { id: 'historicofacturas', label: 'Histórico de facturas' },
      { id: 'historicoproductos', label: 'Histórico de productos' },
      { id: 'controlremitos', label: 'Control de remitos' },
      { id: 'facturasestado', label: 'Estado de facturas' },
    ],
  },
  {
    id: 'postventa',
    nombre: 'Postventa',
    vistas: [
      { id: 'postventa', label: 'Postventa' },
      { id: 'experiencia', label: 'Problemas de experiencia' },
    ],
  },
  {
    id: 'datos',
    nombre: 'Datos',
    vistas: [
      { id: 'metricas', label: 'Métricas' },
      { id: 'publicidad', label: 'Publicidad' },
      { id: 'costos', label: 'Costos' },
      { id: 'margenes', label: 'Márgenes' },
      { id: 'ventasfull', label: 'Ventas Full' },
    ],
  },
]

const GRUPO_POR_VISTA = Object.fromEntries(
  GRUPOS.flatMap((g) => g.vistas.map((v) => [v.id, g.id]))
)

// En el 2.0 cada pantalla tiene su enlace (…/#/picking), así funciona el botón Atrás y se puede pasar o guardar
const vistaDelEnlace = () => {
  const v = window.location.hash.replace(/^#\//, '')
  return VIEWS.includes(v) ? v : null
}

export default function App() {
  const [marco, setMarco] = useState(() => (localStorage.getItem('dashboard_marco') === 'nuevo' ? 'nuevo' : 'clasico'))
  const [busqueda, setBusqueda] = useState(null) // { texto, campo, n }: lo que se escribió en el buscador general, para la pantalla que se abre
  const nroBusqueda = useRef(0)

  const [view, setView] = useState(() => {
    const enlace = vistaDelEnlace()
    if (localStorage.getItem('dashboard_marco') === 'nuevo' && enlace) return enlace
    const guardada = localStorage.getItem('dashboard_view')
    const enClasico = localStorage.getItem('dashboard_marco') !== 'nuevo'
    return VIEWS.includes(guardada) && !(enClasico && SOLO_NUEVO.includes(guardada)) ? guardada : 'resumen'
  })
  const [grupoAbierto, setGrupoAbierto] = useState(() => {
    // Lo guardado puede haber quedado desactualizado si una pantalla cambió de grupo del menú:
    // manda el grupo de la pantalla en la que se estaba, y un grupo que ya no existe se ignora.
    const guardado = localStorage.getItem('dashboard_grupo')
    const delaPantalla = GRUPO_POR_VISTA[view]
    if (delaPantalla) return delaPantalla
    return GRUPOS.some((g) => g.id === guardado) ? guardado : null
  })
  const [mostrarTutorial, setMostrarTutorial] = useState(
    () => localStorage.getItem('dashboard_tutorial_visto') !== 'si'
  )

  const cerrarTutorial = () => {
    localStorage.setItem('dashboard_tutorial_visto', 'si')
    setMostrarTutorial(false)
  }

  const [tema, setTema] = useState(() => localStorage.getItem('dashboard_tema') || 'claro')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', tema === 'oscuro' ? 'dark' : 'light')
    localStorage.setItem('dashboard_tema', tema)
  }, [tema])

  useEffect(() => {
    localStorage.setItem('dashboard_view', view)
    if (grupoAbierto) localStorage.setItem('dashboard_grupo', grupoAbierto)
    else localStorage.removeItem('dashboard_grupo')
  }, [view, grupoAbierto])

  const irA = (nuevaVista) => {
    setView(nuevaVista)
    setGrupoAbierto(GRUPO_POR_VISTA[nuevaVista] || null)
  }
  const irConBusqueda = (vista, b = null) => {
    nroBusqueda.current += 1
    setBusqueda(b ? { ...b, n: nroBusqueda.current } : null)
    irA(vista)
    window.scrollTo(0, 0)
  }
  const cambiarMarco = (m) => {
    localStorage.setItem('dashboard_marco', m)
    if (m === 'clasico') window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (m === 'clasico' && SOLO_NUEVO.includes(view)) irA('resumen')
    setMarco(m)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (marco !== 'nuevo') return
    const enlace = `#/${view}`
    if (window.location.hash === enlace) return
    // El primer enlace reemplaza (si no, Atrás volvería a la misma pantalla); los demás se suman al historial
    window.history[vistaDelEnlace() ? 'pushState' : 'replaceState'](null, '', enlace)
  }, [view, marco])
  useEffect(() => {
    if (marco !== 'nuevo') return undefined
    const volver = () => { const v = vistaDelEnlace(); if (v) { setBusqueda(null); irA(v) } }
    window.addEventListener('popstate', volver)
    return () => window.removeEventListener('popstate', volver)
  }, [marco])
  const [authed, setAuthed] = useState(null) // null = todavía chequeando
  const [mostrarGag, setMostrarGag] = useState(gagSancorVigente)

  useEffect(() => {
    if (!getAuthHeader()) {
      setAuthed(false)
      return
    }
    apiFetch('/auth/check', {}, () => setAuthed(false)).then((res) => {
      setAuthed(res.ok)
    })
  }, [])

  const handleUnauthorized = () => setAuthed(false)

  const handleLogout = () => {
    clearAuthHeader()
    setAuthed(false)
  }

  // Swipe para cambiar de pestaña en celular (izquierda/derecha)
  const touchStart = useRef(null)

  const elementoIgnoraSwipe = (el) => {
    let n = el
    while (n && n !== document.body) {
      const tag = n.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
      if (n.scrollWidth > n.clientWidth) return true
      n = n.parentElement
    }
    return false
  }

  const handleTouchStart = (e) => {
    const t = e.touches[0]
    touchStart.current = {
      x: t.clientX,
      y: t.clientY,
      ignorar: elementoIgnoraSwipe(e.target),
    }
  }

  const handleTouchEnd = (e) => {
    if (!touchStart.current) return
    const { x, y, ignorar } = touchStart.current
    touchStart.current = null
    if (ignorar) return

    const t = e.changedTouches[0]
    const dx = t.clientX - x
    const dy = t.clientY - y

    // Ignoramos gestos cortos o mayormente verticales (eso es scroll normal)
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return

    // El swipe se mueve solo dentro del grupo actual (o entre Resumen y
    // el primer/último ítem del grupo) - nunca salta a otro grupo sin
    // que se vea en el menú.
    const vistasNavegables = grupoAbierto
      ? GRUPOS.find((g) => g.id === grupoAbierto).vistas.map((v) => v.id)
      : ['resumen']
    const currentIndex = vistasNavegables.indexOf(view)
    if (currentIndex === -1) return

    if (dx < 0 && currentIndex < vistasNavegables.length - 1) {
      irA(vistasNavegables[currentIndex + 1])
    } else if (dx > 0 && currentIndex > 0) {
      irA(vistasNavegables[currentIndex - 1])
    }
  }


  if (authed === null) {
    return <div className="loading-state">Cargando...</div>
  }

  if (!authed) {
    if (mostrarGag) {
      return <GagSancor onTerminar={() => setMostrarGag(false)} />
    }
    return <LoginForm onSuccess={() => setAuthed(true)} />
  }

  const pantalla = (
    <>
      {view === 'resumen' && <ResumenView onUnauthorized={handleUnauthorized} onIrA={irA} />}
      {view === 'subagente' && <SubagenteView onUnauthorized={handleUnauthorized} />}
      {view === 'picking' && <PickingListView key={busqueda?.n} busquedaInicial={busqueda} onUnauthorized={handleUnauthorized} />}
      {view === 'publications' && <PublicationsView key={busqueda?.n} busquedaInicial={busqueda} onUnauthorized={handleUnauthorized} />}
      {view === 'altarapida' && <AltaRapidaView onUnauthorized={handleUnauthorized} />}
      {view === 'publicador' && <PublicadorView onUnauthorized={handleUnauthorized} />}
      {view === 'precioadicional' && <PrecioAdicionalView onUnauthorized={handleUnauthorized} />}
      {view === 'preciosproveedor' && <PreciosProveedorView onUnauthorized={handleUnauthorized} />}
      {view === 'stock' && <StockView onUnauthorized={handleUnauthorized} />}
      {view === 'full' && <FullView onUnauthorized={handleUnauthorized} />}
      {view === 'pedidos' && <PedidosFullView onUnauthorized={handleUnauthorized} />}
      {view === 'control' && <ControlEmbalajeView onUnauthorized={handleUnauthorized} />}
      {view === 'cotejo' && <CotejoPackingListView onUnauthorized={handleUnauthorized} />}
      {view === 'logistica' && <LogisticaView onUnauthorized={handleUnauthorized} />}
      {view === 'notas' && <NotasView onUnauthorized={handleUnauthorized} />}
      {view === 'devoluciones' && <DevolucionesProveedoresView key={busqueda?.n} busquedaInicial={busqueda} onUnauthorized={handleUnauthorized} />}
      {view === 'experiencia' && <ExperienciaView onUnauthorized={handleUnauthorized} />}
      {view === 'pedidor' && <PedidorView onUnauthorized={handleUnauthorized} />}
      {view === 'facturasestado' && <FacturasEstadoView onUnauthorized={handleUnauthorized} />}
      {view === 'controlremitos' && <ControlRemitosView onUnauthorized={handleUnauthorized} />}
      {view === 'facturacionventas' && <FacturacionVentasView key={busqueda?.n} busquedaInicial={busqueda} onUnauthorized={handleUnauthorized} />}
      {view === 'historicofacturas' && <HistoricoFacturasView onUnauthorized={handleUnauthorized} />}
      {view === 'historicoproductos' && <HistoricoProductosView key={busqueda?.n} busquedaInicial={busqueda} onUnauthorized={handleUnauthorized} />}
      {view === 'postventa' && <PostventaView key={busqueda?.n} busquedaInicial={busqueda} onUnauthorized={handleUnauthorized} />}
      {view === 'metricas' && <MetricasView onUnauthorized={handleUnauthorized} />}
      {view === 'publicidad' && <PublicidadView onUnauthorized={handleUnauthorized} />}
      {view === 'costos' && <CostosView onUnauthorized={handleUnauthorized} />}
      {view === 'mostrador' && <MostradorView onUnauthorized={handleUnauthorized} />}
      {view === 'presupuestofiat' && <PresupuestoFiatView onUnauthorized={handleUnauthorized} />}
      {view === 'margenes' && <MargenesView onUnauthorized={handleUnauthorized} />}
      {view === 'ventasfull' && <VentasFullView onUnauthorized={handleUnauthorized} />}
    </>
  )

  if (marco === 'nuevo') {
    return (
      <>
        <MarcoNuevo view={view} onIr={irConBusqueda} tema={tema} onTema={() => setTema((t) => (t === 'oscuro' ? 'claro' : 'oscuro'))}
          onTutorial={() => setMostrarTutorial(true)} onSalir={handleLogout} onClasico={() => cambiarMarco('clasico')} onUnauthorized={handleUnauthorized}>
          <div className="view-wrap">{pantalla}</div>
        </MarcoNuevo>
        {mostrarTutorial && <TutorialView onCerrar={cerrarTutorial} nuevo />}
      </>
    )
  }

  return (
    <>
      <header className="header">
        <div className="header-brand">
          <img src={logo70} alt="Lamperti 70° Aniversario" className="header-logo" />
          <div className="header-text">
            <h1>Dashboard</h1>
            <button className="probar-nuevo" onClick={() => cambiarMarco('nuevo')}>✨ Probar Miguelito 2.0</button>
          </div>
          <button
            className={`view-tab header-ayuda ${view === 'subagente' ? 'active' : ''}`}
            onClick={() => { setView('subagente'); setGrupoAbierto(null) }}
            title="Asistente"
          >
            🤖
          </button>
          <button
            className="view-tab header-ayuda"
            onClick={() => setMostrarTutorial(true)}
            title="Ver el tutorial"
          >
            ?
          </button>
          <button
            className="view-tab header-ayuda"
            onClick={() => setTema((t) => (t === 'oscuro' ? 'claro' : 'oscuro'))}
            title="Cambiar tema"
          >
            {tema === 'oscuro' ? '☀️' : '🌙'}
          </button>
          <button className="view-tab logout-tab header-logout" onClick={handleLogout}>
            Salir
          </button>
        </div>

        <button
          className={`view-tab view-tab-full ${view === 'resumen' ? 'active' : ''}`}
          onClick={() => { setView('resumen'); setGrupoAbierto(null) }}
        >
          Resumen
        </button>

        <nav className="view-nav">
          {GRUPOS.map((g) => (
            <button
              key={g.id}
              className={`view-tab view-tab-grow ${grupoAbierto === g.id ? 'active' : ''}`}
              onClick={() => setGrupoAbierto(grupoAbierto === g.id ? null : g.id)}
            >
              {g.nombre} {grupoAbierto === g.id ? '▲' : '▼'}
            </button>
          ))}
        </nav>

        {grupoAbierto && (
          <nav className="view-nav view-nav-sub">
            {GRUPOS.find((g) => g.id === grupoAbierto).vistas.map((v) => (
              <button
                key={v.id}
                className={`view-tab ${view === v.id ? 'active' : ''}`}
                onClick={() => setView(v.id)}
              >
                {v.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <div className="view-wrap" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        {pantalla}
      </div>

      {mostrarTutorial && <TutorialView onCerrar={cerrarTutorial} />}
    </>
  )
}
