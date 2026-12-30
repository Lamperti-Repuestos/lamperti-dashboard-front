import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiFetch } from './api.js'
import ImageLightbox from './ImageLightbox.jsx'
import { AbrirFicha } from './fichaComun.jsx'
import { escucharUnaVez, extraerComandoFiltro, extraerComandoMarcar, hablar } from './voz.js'

const REFRESH_MS = 3 * 60 * 1000 // se actualiza sola cada 3 minutos

const TIPO_LABELS = {
  cross_docking: 'Colecta',
  self_service: 'Flex',
  acordar: 'Acordar entrega',
}

function ItemRow({ item, onToggleChecked, onToggleFaltante, onZoom }) {
  const abrirFicha = useContext(AbrirFicha) // solo en el 2.0
  const conFicha = abrirFicha && item.sku && item.sku !== '-'
  return (
    <div
      className={`pick-row ${item.checked ? 'pick-row-checked' : ''} ${item.faltante ? 'pick-row-faltante' : ''} ${conFicha ? 'pick-row-con-ficha' : ''}`}
    >
      <input
        type="checkbox"
        className="pick-checkbox"
        checked={item.checked}
        onChange={() => onToggleChecked(item)}
      />
      {item.foto_url && (
        <img
          src={item.foto_url}
          alt=""
          className="pick-thumb"
          loading="lazy"
          onClick={() => onZoom(item.foto_grande || item.foto_url)}
        />
      )}
      {/* En la otra punta del tilde, para no tocarla sin querer al separar */}
      {conFicha && <button type="button" className="pick-ficha" aria-label={`Ficha de ${item.title}`} onClick={() => abrirFicha(item.sku)}>{item.faltante ? 'Pedir o pausar ›' : 'Ficha ›'}</button>}
      <div className="pick-title">
        {item.title}
        <span className="id-cell mono">SKU: {item.sku}</span>
        {item.ya_separado > 0 && (
          <span className="id-cell" style={{ color: '#2E7D46' }}>
            Ya separaste {item.ya_separado} - falta {item.pendiente ?? item.total}
          </span>
        )}
      </div>
      <div className="pick-badges">
        {item.cross_docking > 0 && (
          <span className="badge badge-colecta">Colecta ×{item.cross_docking}</span>
        )}
        {item.self_service > 0 && (
          <span className="badge badge-flex">Flex ×{item.self_service}</span>
        )}
        {item.acordar > 0 && (
          <span className="badge badge-acordar">Acordar ×{item.acordar}</span>
        )}
        {item.publicacion_pausada && (
          <span className="badge badge-sin-explicar">⏸ Quedó pausada la publicación</span>
        )}
      </div>
      <button
        type="button"
        className={`faltante-btn ${item.faltante ? 'faltante-btn-active' : ''}`}
        onClick={() => onToggleFaltante(item)}
        title="Marcar como faltante en el local"
      >
        {item.faltante ? '⚠ Faltante' : 'Faltante'}
      </button>
      <div className="pick-total mono">{item.pendiente ?? item.total}</div>
    </div>
  )
}

// Filtrado y orden de la lista. Fuera del componente porque los comandos de voz
// necesitan saber qué queda en pantalla ANTES de que se vuelva a dibujar.
function filtrarLista(data, { typeFilter, hideChecked, onlyChecked, onlyFaltantes, busqueda }) {
  if (!data) return { items: [], grupos: [] }

  let items = data.items
  let grupos = data.grupos

  if (typeFilter !== 'all') {
    items = items.filter((it) => it[typeFilter] > 0)
    grupos = grupos.filter((g) => g.tipo === typeFilter)
  }

  if (onlyChecked) {
    items = items.filter((it) => it.checked)
    grupos = grupos
      .map((g) => ({ ...g, productos: g.productos.filter((p) => p.checked) }))
      .filter((g) => g.productos.length > 0)
  } else if (hideChecked) {
    items = items.filter((it) => !it.checked)
    grupos = grupos.filter((g) => g.productos.some((p) => !p.checked))
  }

  if (onlyFaltantes) {
    items = items.filter((it) => it.faltante)
    grupos = grupos.filter((g) => g.productos.some((p) => p.faltante))
  }

  // buscador: cada palabra tiene que aparecer en título, SKU, ID de publicación o comprador
  const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const palabras = norm(busqueda).split(/\s+/).filter(Boolean)
  if (palabras.length > 0) {
    const textoProd = (p) => norm(`${p.title} ${p.sku} ${p.item_id}`)
    // o todo junto sin espacios: el dictado separa "juan gomez" y el usuario es "JUANGOMEZ"
    const junto = palabras.join('')
    const cumple = (txt) => palabras.every((w) => txt.includes(w)) || txt.replace(/\s+/g, '').includes(junto)
    items = items.filter((it) => cumple(`${textoProd(it)} ${norm((it.ventas || []).map((v) => v.comprador).join(' '))}`))
    grupos = grupos.filter((g) => cumple(`${norm(g.comprador)} ${g.productos.map(textoProd).join(' ')}`))
  }

  return { items, grupos }
}

// Mezclamos grupos e items sueltos en una sola lista, ordenada por lo
// último vendido primero - lo ya separado se hunde al final. Así, al
// entrar, arriba de todo siempre está lo más nuevo, sea multiproducto
// o no.
function ordenarEntradas(filtrado) {
  const entradas = [
    ...filtrado.grupos.map((g) => ({ tipo: 'grupo', data: g, completado: g.completado, fecha: g.fecha_iso })),
    ...filtrado.items.map((it) => ({ tipo: 'item', data: it, completado: it.checked, fecha: it.ultima_venta })),
  ]
  entradas.sort((a, b) => {
    if (a.completado !== b.completado) return a.completado ? 1 : -1
    return new Date(b.fecha) - new Date(a.fecha)
  })
  return entradas
}

export default function PickingListView({ onUnauthorized, busquedaInicial = null }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [typeFilter, setTypeFilter] = useState('all') // all | cross_docking | self_service | acordar
  const [corteFlex, setCorteFlex] = useState('14:00')
  const [corteColecta, setCorteColecta] = useState('11:00')
  const [hideChecked, setHideChecked] = useState(false)
  const [onlyChecked, setOnlyChecked] = useState(false)
  const [onlyFaltantes, setOnlyFaltantes] = useState(false)
  const [mostrarCortes, setMostrarCortes] = useState(false)
  const [busqueda, setBusqueda] = useState(busquedaInicial?.texto || '')
  const [escuchando, setEscuchando] = useState(false)
  const [avisoVoz, setAvisoVoz] = useState(null)
  const [mostrarDiagnostico, setMostrarDiagnostico] = useState(false)

  const estadoFiltro = onlyChecked ? 'separados' : hideChecked ? 'pendientes' : 'todos'
  const setEstadoFiltro = (v) => {
    setOnlyChecked(v === 'separados')
    setHideChecked(v === 'pendientes')
  }
  const [expanded, setExpanded] = useState(() => new Set())
  const [zoomUrl, setZoomUrl] = useState(null)

  const toggleExpanded = (itemId) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  const fetchList = useCallback(() => {
    const params = new URLSearchParams({
      corte_flex: corteFlex,
      corte_colecta: corteColecta,
    })
    apiFetch(`/ml/picking-list?${params}`, {}, onUnauthorized)
      .then((res) => {
        if (!res.ok) throw new Error(`No se pudo cargar (error ${res.status}). Probá de nuevo; si sigue, avisale a Tom.`)
        return res.json()
      })
      .then((json) => {
        setData(json)
        setError(null)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [corteFlex, corteColecta, onUnauthorized])

  useEffect(() => {
    setLoading(true)
    fetchList()
  }, [fetchList])

  useEffect(() => {
    const id = setInterval(fetchList, REFRESH_MS)
    return () => clearInterval(id)
  }, [fetchList])

  // Actualiza un producto (suelto o dentro de un grupo) en el estado local.
  // Matchea por estado_id + period_key juntos: el mismo producto puede
  // aparecer en dos filas distintas (una por cada ventana de corte
  // pendiente), y no queremos tocar las dos a la vez por error.
  const patchItem = (estadoId, periodKey, patch) => {
    const coincide = (x) => x.estado_id === estadoId && x.period_key === periodKey
    setData((prev) => ({
      ...prev,
      items: prev.items.map((it) => (coincide(it) ? { ...it, ...patch } : it)),
      grupos: prev.grupos.map((g) => ({
        ...g,
        productos: g.productos.map((p) => (coincide(p) ? { ...p, ...patch } : p)),
      })),
    }))
  }

  const toggleChecked = (item) => {
    const newChecked = !item.checked
    if (newChecked) {
      patchItem(item.estado_id, item.period_key, { checked: true, pendiente: 0, ya_separado: item.total, ventas: (item.ventas || []).map((v) => ({ ...v, separada: true })) })
    } else {
      patchItem(item.estado_id, item.period_key, { checked: false, pendiente: item.total, ya_separado: 0, ventas: (item.ventas || []).map((v) => ({ ...v, separada: false })) })
    }
    apiFetch('/ml/picking-list/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        period_key: item.period_key,
        item_id: item.estado_id,
        checked: newChecked,
        cantidad_actual: newChecked ? item.total : null,
      }),
    }).catch(() => patchItem(item.estado_id, item.period_key, { checked: !newChecked }))
  }

  // Tilda de a UNA venta: el producto queda pendiente solo por las ventas que faltan.
  const toggleVenta = (item, venta) => {
    const separada = !venta.separada
    const ventas = (item.ventas || []).map((v) => (v.order_id === venta.order_id ? { ...v, separada } : v))
    const ya = Math.min(item.total, ventas.reduce((acc, v) => acc + (v.separada ? v.cantidad : 0), 0))
    patchItem(item.estado_id, item.period_key, { ventas, ya_separado: ya, pendiente: item.total - ya, checked: ya >= item.total })
    apiFetch('/ml/picking-list/venta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        period_key: item.period_key,
        item_id: item.estado_id,
        order_id: venta.order_id,
        cantidad: venta.cantidad,
        separada,
        // estado de TODAS las ventas antes del click: si el producto estaba tildado entero, el servidor lo reparte
        ventas: (item.ventas || []).map((v) => ({ order_id: v.order_id, cantidad: v.cantidad, separada: !!v.separada })),
      }),
    }).then((res) => { if (!res.ok) throw new Error() })
      .catch(() => { patchItem(item.estado_id, item.period_key, { ventas: item.ventas, ya_separado: item.ya_separado, pendiente: item.pendiente, checked: item.checked }); fetchList() })
  }

  const toggleFaltante = (item) => {
    const newFaltante = !item.faltante
    patchItem(item.estado_id, item.period_key, { faltante: newFaltante })
    apiFetch('/ml/picking-list/faltante', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        period_key: item.period_key,
        item_id: item.estado_id,
        faltante: newFaltante,
      }),
    }).catch(() => patchItem(item.estado_id, item.period_key, { faltante: !newFaltante }))
  }

  const filtered = useMemo(
    () => filtrarLista(data, { typeFilter, hideChecked, onlyChecked, onlyFaltantes, busqueda }),
    [data, typeFilter, hideChecked, onlyChecked, onlyFaltantes, busqueda],
  )
  const entradasOrdenadas = useMemo(() => ordenarEntradas(filtered), [filtered])

  // Lo que todavía falta separar de una tarjeta (un producto suelto o un multiproducto)
  const pendientesDe = (entrada) => {
    if (entrada.tipo === 'grupo') return entrada.data.productos.filter((p) => !p.checked)
    return entrada.data.checked ? [] : [entrada.data]
  }
  const nombreDe = (entrada) => (entrada.tipo === 'grupo' ? `el pedido de ${entrada.data.comprador}` : entrada.data.title)

  const marcarPorVoz = (textoBusqueda, indice) => {
    const visibles = ordenarEntradas(filtrarLista(data, { typeFilter, hideChecked, onlyChecked, onlyFaltantes, busqueda: textoBusqueda }))
    if (indice === 'todos') {
      const pendientes = visibles.flatMap(pendientesDe)
      if (visibles.length === 0) return hablar(`No encontré ningún producto para "${textoBusqueda}"`)
      if (pendientes.length === 0) return hablar('Ya estaban todos marcados')
      pendientes.forEach((p) => toggleChecked(p))
      return hablar(`Marqué ${pendientes.length} producto${pendientes.length === 1 ? '' : 's'}`)
    }
    const entrada = visibles[indice]
    if (!entrada) return hablar(`No encontré ningún producto en esa posición para "${textoBusqueda}"`)
    const pendientes = pendientesDe(entrada)
    if (pendientes.length === 0) return hablar(`${nombreDe(entrada)} ya estaba marcado`)
    pendientes.forEach((p) => toggleChecked(p))
    return hablar(`Marqué: ${nombreDe(entrada)}`)
  }

  const buscarPorVoz = () => {
    setAvisoVoz(null)
    const ok = escucharUnaVez({
      onEscuchando: setEscuchando,
      onTexto: (texto) => {
        const filtro = extraerComandoFiltro(texto, ['colecta', 'flex', 'acordar'])
        if (filtro) {
          setTypeFilter({ todos: 'all', colecta: 'cross_docking', flex: 'self_service', acordar: 'acordar' }[filtro])
          setBusqueda('')
          hablar(filtro === 'todos' ? 'Mostrando todos' : `Mostrando ${filtro}`)
          return
        }
        const comando = extraerComandoMarcar(texto)
        if (!comando) {
          setBusqueda(texto)
          return
        }
        const textoBusqueda = comando.busqueda || busqueda
        setBusqueda(textoBusqueda)
        marcarPorVoz(textoBusqueda, comando.indice)
      },
    })
    if (!ok) setAvisoVoz('Este navegador no tiene reconocimiento de voz (probá con Chrome).')
  }

  const pendingCount = data
    ? data.items.filter((it) => !it.checked).length +
      data.grupos.reduce((acc, g) => acc + g.productos.filter((p) => !p.checked).length, 0)
    : 0

  const faltantesCount = data
    ? data.items.filter((it) => it.faltante).length +
      data.grupos.reduce((acc, g) => acc + g.productos.filter((p) => p.faltante).length, 0)
    : 0

  // "fulfillment" (Full) queda afuera a propósito, lo empaqueta ML - no es
  // un problema. Cualquier OTRO tipo no reconocido sí merece mirarse.
  const huboTipoInesperado = data?.debug
    ? Object.keys(data.debug.logistic_type_no_reconocido || {}).some((t) => t !== 'fulfillment')
    : false

  return (
    <>
      <div className="controls">
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
          <input
            type="search"
            className="corte-input"
            style={{ width: '100%', maxWidth: 'none', boxSizing: 'border-box', padding: '8px 34px 8px 12px' }}
            placeholder="🔎 Buscar por producto, SKU o comprador…"
            aria-label="Buscar en Para separar"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          {busqueda && (
            <button type="button" aria-label="Borrar búsqueda" onClick={() => setBusqueda('')}
              style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: 'var(--gray-muted)' }}>✕</button>
          )}
        </div>
        <button
          type="button"
          className={`sort-btn ${escuchando ? 'toggle-on-red' : ''}`}
          onClick={buscarPorVoz}
          disabled={escuchando}
          title='Buscar por voz. También: "traer flex", "marcar", "marcar segundo", "marcar todos"'
        >
          {escuchando ? '🔴 Escuchando...' : '🎤 Voz'}
        </button>
        <button className="sort-btn" onClick={() => setMostrarCortes((v) => !v)}>
          ⚙ Cortes {mostrarCortes ? '▲' : '▼'}
        </button>

        {data?.debug && (
          <button
            className={`sort-btn ${(data.debug.shipment_fetch_fallo > 0 || huboTipoInesperado) ? 'toggle-on-red' : ''}`}
            onClick={() => setMostrarDiagnostico((v) => !v)}
            title="Por qué un pedido puede no aparecer acá - para chequear que no se esté perdiendo ninguno"
          >
            🔎 Diagnóstico {mostrarDiagnostico ? '▲' : '▼'}
          </button>
        )}

        {mostrarCortes && (
          <div className="corte-inputs">
            <label className="corte-label">
              Corte Flex
              <input
                type="time"
                value={corteFlex}
                onChange={(e) => setCorteFlex(e.target.value)}
                className="corte-input"
              />
            </label>
            <label className="corte-label">
              Corte Colecta
              <input
                type="time"
                value={corteColecta}
                onChange={(e) => setCorteColecta(e.target.value)}
                className="corte-input"
              />
            </label>
          </div>
        )}

        <div className="tabs">
          <button className={`tab ${typeFilter === 'all' ? 'active' : ''}`} onClick={() => setTypeFilter('all')}>
            Todos
          </button>
          <button
            className={`tab tab-colecta ${typeFilter === 'cross_docking' ? 'active' : ''}`}
            onClick={() => setTypeFilter('cross_docking')}
          >
            Colecta
          </button>
          <button
            className={`tab tab-flex ${typeFilter === 'self_service' ? 'active' : ''}`}
            onClick={() => setTypeFilter('self_service')}
          >
            Flex
          </button>
          <button
            className={`tab tab-acordar ${typeFilter === 'acordar' ? 'active' : ''}`}
            onClick={() => setTypeFilter('acordar')}
          >
            Acordar
          </button>
        </div>

        <div className="tabs">
          <button className={`tab ${estadoFiltro === 'todos' ? 'active' : ''}`} onClick={() => setEstadoFiltro('todos')}>
            Todos
          </button>
          <button className={`tab ${estadoFiltro === 'pendientes' ? 'active' : ''}`} onClick={() => setEstadoFiltro('pendientes')}>
            Pendientes
          </button>
          <button className={`tab ${estadoFiltro === 'separados' ? 'active' : ''}`} onClick={() => setEstadoFiltro('separados')}>
            Separados
          </button>
        </div>

        <div className="toggle-group">
          <button
            className="sort-btn btn-toggle"
            aria-pressed={onlyFaltantes}
            onClick={() => setOnlyFaltantes((v) => !v)}
          >
            Solo faltantes
          </button>
        </div>
      </div>

      {avisoVoz && <div className="error-state" role="alert">{avisoVoz}</div>}

      {mostrarDiagnostico && data?.debug && (
        <div className="scan-result" style={{ display: 'block' }}>
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>
            De {data.debug.orders_encontradas} pedido(s) pagos encontrados en el rango:
          </p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>{data.debug.procesadas_flex_colecta} son Colecta/Flex y están en la lista de arriba.</li>
            <li>{data.debug.sin_shipping_id_acordar} son Acordar entrega (sin envío, normal).</li>
            {Object.entries(data.debug.logistic_type_no_reconocido || {}).map(([tipo, cant]) => (
              <li key={tipo} style={tipo !== 'fulfillment' ? { color: '#B23A2E', fontWeight: 600 } : undefined}>
                {cant} con tipo de envío "{tipo}"
                {tipo === 'fulfillment'
                  ? ' (Full - queda afuera a propósito, lo empaqueta ML)'
                  : ' - ⚠ tipo no reconocido, revisar a mano'}
              </li>
            ))}
            {Object.entries(data.debug.status_excluido || {}).map(([estado, cant]) => (
              <li key={estado}>{cant} con envío ya en estado "{estado}" (no hace falta separarlos)</li>
            ))}
            {data.debug.shipment_fetch_fallo > 0 && (
              <li style={{ color: '#B23A2E', fontWeight: 600 }}>
                ⚠ {data.debug.shipment_fetch_fallo} pedido(s) no se pudieron chequear (falló la consulta a
                ML) - estos NO aparecen en la lista de arriba y conviene revisarlos a mano en Mercado Libre.
              </li>
            )}
          </ul>
        </div>
      )}

      {!loading && !error && data && (
        <div className="summary">
          <div className="summary-item">
            <div className="value mono">{data.total_productos + data.grupos.length}</div>
            <div className="label">Productos / grupos</div>
          </div>
          <div className="summary-item warn">
            <div className="value mono">{pendingCount}</div>
            <div className="label">Sin separar</div>
          </div>
          <div className="summary-item warn">
            <div className="value mono">{faltantesCount}</div>
            <div className="label">Faltantes</div>
          </div>
        </div>
      )}

      <div className="list">
        {loading && <div className="loading-state">Buscando ventas pendientes...</div>}
        {error && <div className="error-state">Error: {error}</div>}

        {!loading && !error && data && (
          <>
            {filtered.items.length === 0 && filtered.grupos.length === 0 && (
              <div className="empty-state">{busqueda ? `Nada coincide con "${busqueda}".` : "No hay nada para separar con este filtro. 🎉"}</div>
            )}

            {entradasOrdenadas.map((entrada) =>
              entrada.tipo === 'grupo' ? (
                <div key={entrada.data.pack_id} className="multi-group">
                  <div className="multi-group-header">
                    <span className="badge badge-multi">Multiproducto</span>
                    <span className="multi-meta mono">{entrada.data.fecha_hora}</span>
                    <span className="multi-meta">{entrada.data.comprador}</span>
                    <span className={`badge badge-${entrada.data.tipo === 'cross_docking' ? 'colecta' : entrada.data.tipo === 'self_service' ? 'flex' : 'acordar'}`}>
                      {TIPO_LABELS[entrada.data.tipo]}
                    </span>
                  </div>
                  {entrada.data.productos.map((p) => (
                    <ItemRow
                      key={p.estado_id}
                      item={{ ...p, cross_docking: 0, self_service: 0, acordar: 0, total: p.cantidad }}
                      onToggleChecked={() => toggleChecked(p)}
                      onToggleFaltante={() => toggleFaltante(p)}
                      onZoom={setZoomUrl}
                    />
                  ))}
                </div>
              ) : (
                <div key={`${entrada.data.estado_id}-${entrada.data.period_key}`} className="pick-group">
                  <ItemRow
                    item={entrada.data}
                    onToggleChecked={toggleChecked}
                    onToggleFaltante={toggleFaltante}
                    onZoom={setZoomUrl}
                  />

                  <button
                    type="button"
                    className="detail-toggle"
                    onClick={() => toggleExpanded(entrada.data.item_id)}
                  >
                    {expanded.has(entrada.data.item_id)
                      ? '▲ ocultar ventas'
                      : `▼ ver ${entrada.data.ventas.length} ${entrada.data.ventas.length === 1 ? 'venta' : 'ventas'}${entrada.data.ventas.some((v) => v.separada) ? ` · ${entrada.data.ventas.filter((v) => v.separada).length} separada${entrada.data.ventas.filter((v) => v.separada).length === 1 ? '' : 's'}` : ''}`}
                  </button>

                  {expanded.has(entrada.data.item_id) && (
                    <div className="sale-detail">
                      {entrada.data.ventas.map((venta, i) => (
                        <label className={`sale-line sale-line-check ${venta.separada ? 'sale-line-hecha' : ''}`} key={venta.order_id ?? i}>
                          <input
                            type="checkbox"
                            className="pick-checkbox sale-checkbox"
                            checked={!!venta.separada}
                            onChange={() => toggleVenta(entrada.data, venta)}
                            aria-label={`Separé la venta de ${venta.comprador}`}
                          />
                          <span className="mono">{venta.fecha_hora}</span>
                          <span>{venta.comprador}</span>
                          <span className="mono">×{venta.cantidad}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
          </>
        )}
      </div>

      <ImageLightbox url={zoomUrl} onClose={() => setZoomUrl(null)} />
    </>
  )
}
