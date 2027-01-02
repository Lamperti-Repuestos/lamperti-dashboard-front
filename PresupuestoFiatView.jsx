import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AbrirFicha, plata, useDatos } from './fichaComun.jsx'
import Codigo from './Codigo.jsx'
import LaminaFiat, { QueEs } from './LaminaFiat.jsx'
import { buscarCodigos, esPatente } from './codigosFiat.js'
import { enviar, pedir } from './mostradorComun.jsx'

// Presupuestos con el catálogo de Fiat, Expoyer y el stock del local. Solo lee: no pide ni carga nada en ningún lado.
const STOCK = { hay: ['Hay en Expoyer', 'ok'], poco: ['Queda poco en Expoyer', 'poco'], sin: ['Sin stock en Expoyer', 'sin'], local: ['Cargado en Contabilium', 'nada'] }
const LADO = { der: 'Derecho', izq: 'Izquierdo' }
const skusDe = (o) => o.items.flatMap((i) => i.locales.map((l) => l.sku))
const hayExpoyer = (o) => o.items.every((i) => i.stock === 'hay' || i.stock === 'poco')
const enLocal = (o, stock) => o.items.every((i) => i.locales.some((l) => stock[l.sku] >= i.cantidad))
const segura = (o, stock) => !o.dudoso && !o.otra_version && !o.incompleta && !o.aviso && (hayExpoyer(o) || enLocal(o, stock))
// Lo que sale en Contabilium, cuando está todo en el local y no es el mismo precio que Expoyer
function precioLocal(o, stock) {
  if (!enLocal(o, stock)) return null
  const t = o.items.reduce((s, i) => s + (i.locales.find((l) => stock[l.sku] >= i.cantidad)?.precio ?? NaN) * i.cantidad, 0)
  return Number.isFinite(t) && Math.abs(t - o.total) >= 1 ? t : null
}
const pausa = (ms) => new Promise((ok) => { setTimeout(ok, ms) })

// Qué se elige solo para el total: la más barata que esté completa, con stock y sea segura. Si no hay, lo decide la persona.
function elegir(pieza, stock) {
  const i = pieza.opciones.findIndex((o) => segura(o, stock))
  return i < 0 ? null : i
}

function Stock({ item, stock }) {
  const [texto, clase] = STOCK[item.stock] || ['Expoyer no informa stock', 'nada']
  return (
    <div className="pf-stocks">
      <span className={`pf-stock ${clase}`}>{texto}</span>
      {item.locales.map((l) => {
        const n = stock[l.sku]
        return <span key={l.sku} className={`pf-stock ${n > 0 ? 'local' : 'nada'}`}>{n === undefined ? 'Mirando el local…' : n === null ? 'No pude ver el stock del local' : n > 0 ? `${n} en el local` : 'En el local no hay'}</span>
      })}
    </div>
  )
}

function Opcion({ o, elegida, onElegir, stock, nombre }) {
  const abrirFicha = useContext(AbrirFicha)
  const deAca = precioLocal(o, stock)
  return (
    <div className={`pf-opcion ${elegida ? 'elegida' : ''}`}>
      <label className="pf-opcion-cab">
        <input type="radio" name={nombre} checked={elegida} onChange={onElegir} />
        <strong>{o.marca}</strong>
        {o.original && <span className="pf-sello">Original</span>}
        <span className="pf-precio">{plata(o.total)}</span>
      </label>
      {enLocal(o, stock) && <p className="pf-tengo">{deAca ? `Está en el local. En Contabilium figura a ${plata(deAca)}.` : 'Está en el local.'}</p>}
      {o.dudoso && <p className="pf-aviso">El lado no coincide con lo que dicen las otras marcas. Mirá la pieza antes de venderla.</p>}
      {o.incompleta && !o.dudoso && <p className="pf-aviso">Solo un lado: falta el {o.falta}.</p>}
      {o.aviso && <p className="pf-aviso">{o.aviso}.</p>}
      {!o.confirmado && !o.otra_version && <p className="pf-aviso">La encontré por el nombre del auto, no por el número original. Confirmala.</p>}
      {o.items.map((i) => (
        <div key={i.codigo} className="pf-item">
          {i.imagen && <img src={i.imagen} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
          <div>
            <p className="pf-item-nombre">{i.descripcion}</p>
            <p className="pf-item-dato">
              <Codigo>{i.codigo}</Codigo>{i.lado && ` · ${LADO[i.lado]}`} · {i.cantidad > 1 ? `${i.cantidad} × ${plata(i.precio)}` : plata(i.precio)}
              {i.por_paquete > 1 && ` · Expoyer lo vende de a ${i.por_paquete}`}
            </p>
            <Stock item={i} stock={stock} />
            {i.locales.map((l) => (
              <div key={l.sku} className="pf-sku">
                {l.sku !== i.codigo && <>SKU del local <Codigo>{l.sku}</Codigo></>}
                {abrirFicha && <button type="button" className="pf-enlace" onClick={() => abrirFicha(l.sku)}>Ver ficha</button>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function Pieza({ p, elegida, onElegir, stock, onLamina }) {
  const conIndice = p.opciones.map((o, i) => [o, i])
  const seguras = conIndice.filter(([o]) => !o.otra_version)
  const otras = conIndice.filter(([o]) => o.otra_version)
  const pintar = ([o, i]) => <Opcion key={i} o={o} nombre={`pf-${p.id}`} elegida={i === elegida} onElegir={() => onElegir(i)} stock={stock} />
  return (
    <section className="pf-pieza" aria-label={p.nombre}>
      <div className="pf-pieza-cab">
        <h3>{p.nombre}</h3>
        {p.numeros.length > 0 && <button type="button" className="sort-btn" onClick={() => onLamina(p)}>🔍 Ver en lámina</button>}
      </div>
      {p.numeros.length > 0 && (
        <ul className="pf-numeros">
          {p.numeros.map((n) => (
            <li key={n.numero}>
              <QueEs n={n} /> <Codigo>{n.numero}</Codigo>
              {n.anteriores.length > 0 && <span className="pf-antes">antes {n.anteriores.map((x) => <Codigo key={x}>{x}</Codigo>)}</span>}
            </li>
          ))}
        </ul>
      )}
      {!p.opciones.length && <p className="pf-nada">{p.numeros.length ? 'Fiat tiene el número, pero no lo encontré ni en Expoyer ni en el local.' : 'No la encontré en las láminas de este auto ni en Expoyer. Puede que no la lleve.'}</p>}
      {p.opciones.length > 0 && elegida == null && <p className="pf-nada">No está sumada en el total. Elegí una para sumarla.</p>}
      {seguras.length > 0 && <div className="pf-opciones">{seguras.map(pintar)}</div>}
      {otras.length > 0 && (
        <>
          <p className="pf-aviso"><strong>Ojo con {otras.length === 1 ? 'esta' : `estas ${otras.length}`}:</strong> aparecen solo por el nombre del auto y pueden ser de otra generación. Comparalas antes de ofrecerlas.</p>
          <div className="pf-opciones">{otras.map(pintar)}</div>
        </>
      )}
      {elegida != null && <div className="pf-pie"><button type="button" className="sort-btn" onClick={() => onElegir(null)}>Sacar del presupuesto</button></div>}
    </section>
  )
}

// El stock del local va aparte y después: Contabilium se consulta de a un producto
function useStock(skus, onUnauthorized) {
  const [stock, setStock] = useState({})
  const clave = skus.join('|')
  useEffect(() => {
    setStock({})
    let vigente = true
    ;(async () => {
      for (let i = 0; i < skus.length && vigente; i += 6) {
        const tanda = skus.slice(i, i + 6)
        const d = await pedir(`/presupuesto-fiat/stock?skus=${encodeURIComponent(tanda.join('|'))}`, {}, onUnauthorized).catch(() => ({ stock: Object.fromEntries(tanda.map((s) => [s, null])) }))
        if (vigente) setStock((s) => ({ ...s, ...d.stock }))
      }
    })()
    return () => { vigente = false }
  }, [clave])
  return stock
}

function Presupuesto({ d, version, onUnauthorized }) {
  // Casi todas las versiones ya traen el nombre del auto: "CRONOS DRIVE 1.3"
  const auto = version.toUpperCase().includes(d.auto.toUpperCase()) ? version : `${d.auto} ${version}`.trim()
  const [elegidas, setElegidas] = useState({})
  const [enLamina, setEnLamina] = useState(null)
  const [copiado, setCopiado] = useState(null)
  const skus = useMemo(() => [...new Set(d.piezas.flatMap((p) => p.opciones.flatMap(skusDe)))], [d])
  const stock = useStock(skus, onUnauthorized)
  const tocado = useRef(false)
  // Los dibujos se bajan de entrada, para que la lámina abra en el momento
  useEffect(() => { d.laminas.forEach((l) => { new Image().src = l.imagen }) }, [d])
  // Cuando llega el stock del local puede haber algo mejor para elegir, pero no se pisa lo que la persona ya tocó
  useEffect(() => { if (!tocado.current) setElegidas(Object.fromEntries(d.piezas.map((p) => [p.id, elegir(p, stock)]))) }, [stock])

  const renglones = d.piezas.map((p) => ({ p, o: p.opciones[elegidas[p.id]] })).filter((r) => r.o)
  const total = renglones.reduce((s, r) => s + r.o.total, 0)
  const faltan = d.piezas.filter((p) => !p.opciones[elegidas[p.id]])
  const copiar = async () => {
    const texto = [`*Presupuesto ${auto}*`, 'Tren delantero', '',
      ...renglones.map(({ p, o }) => `• ${p.nombre} (${o.marca}${o.incompleta ? ', un solo lado' : ''}): ${plata(o.total)}`), '',
      `*Total: ${plata(total)}*`, `Precios del ${new Date().toLocaleDateString('es-AR')}, sujetos a disponibilidad.`, 'Lamperti Repuestos'].join('\n')
    try { await navigator.clipboard.writeText(texto); setCopiado('Copiado. Pegalo en WhatsApp.') } catch { setCopiado('El navegador no me dejó copiar.') }
    setTimeout(() => setCopiado(null), 3000)
  }
  return (
    <>
      <div className="pf-titulo">
        <h2>{auto}</h2>
        <p>Tren delantero</p>
      </div>
      {d.expoyer_fallo > 0 && <p className="pf-alerta" role="alert">Expoyer no contestó {d.expoyer_fallo} de {d.expoyer_total} búsquedas. Puede faltar algo: probá de nuevo en un minuto.</p>}
      <div className="pf-cuerpo">
        <div className="pf-piezas">
          {d.piezas.map((p) => <Pieza key={p.id} p={p} elegida={elegidas[p.id] ?? null} onElegir={(i) => { tocado.current = true; setElegidas((e) => ({ ...e, [p.id]: i })) }} stock={stock} onLamina={setEnLamina} />)}
        </div>
        <aside className="pf-resumen">
          <h3>Presupuesto</h3>
          {renglones.map(({ p, o }) => <div key={p.id} className="pf-renglon"><span>{p.nombre}<small>{o.marca}{o.incompleta ? ' · un solo lado' : ''}</small></span><strong>{plata(o.total)}</strong></div>)}
          <div className="pf-total"><span>Total</span><strong>{plata(total)}</strong></div>
          {faltan.length > 0 && <p className="pf-nota">No está incluido: {faltan.map((p) => p.nombre.toLowerCase()).join(', ')}.</p>}
          <button type="button" className="pf-principal" onClick={copiar} disabled={!renglones.length}>Copiar para WhatsApp</button>
          {copiado && <p className="pf-nota" role="status">{copiado}</p>}
          <p className="pf-nota">Precios y stock de Expoyer: consultados recién. Láminas de Fiat: leídas el {new Date(d.leido_en).toLocaleDateString('es-AR')}.</p>
        </aside>
      </div>
      {enLamina && <LaminaFiat titulo={enLamina.nombre} numeros={enLamina.numeros} laminas={d.laminas} onCerrar={() => setEnLamina(null)} />}
    </>
  )
}

function PorNumero({ onUnauthorized }) {
  const [texto, setTexto] = useState('')
  const [n, setN] = useState(null)
  const { datos: d, error, cargando } = useDatos(n ? `/presupuesto-fiat/numero?n=${encodeURIComponent(n)}` : null, 60, onUnauthorized)
  const productos = d ? [...d.productos, ...d.en_local.map((l) => ({ codigo: l.sku, descripcion: l.nombre, marca: 'Del local', precio: l.precio, stock: 'local', locales: [l], por_paquete: 1 }))] : []
  const stock = useStock([...new Set(productos.flatMap((p) => p.locales.map((l) => l.sku)))], onUnauthorized)
  return (
    <>
      <form className="pf-busqueda" onSubmit={(e) => { e.preventDefault(); setN(texto.trim() || null) }}>
        <label>Número original<input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Por ejemplo 7095468" autoComplete="off" /></label>
        <button type="submit" className="pf-principal" disabled={!texto.trim() || cargando}>Buscar</button>
      </form>
      {cargando && <p className="loading-state">Buscando en Fiat y en Expoyer…</p>}
      {error && <p className="pf-alerta" role="alert">{error}</p>}
      {d && (
        <section className="pf-pieza">
          <h3>{d.fiat.descripcion || 'Sin datos en el catálogo de Fiat'} <Codigo>{d.numero}</Codigo></h3>
          {d.avisos.map((a) => <p key={a} className="pf-aviso">{a}</p>)}
          {d.numeros.length > 1 && <p className="pf-item-dato">Busqué con todos sus números: {d.numeros.map((x) => <Codigo key={x}>{x}</Codigo>)}</p>}
          {d.fiat.precio && <p className="pf-item-dato">Precio en el catálogo de Fiat: {plata(d.fiat.precio)}</p>}
          {!productos.length && <p className="pf-nada">No lo encontré ni en Expoyer ni en el local.</p>}
          {productos.map((p) => (
            <div key={p.codigo} className="pf-opcion">
              <div className="pf-opcion-cab"><strong>{p.marca}</strong>{p.original && <span className="pf-sello">Original</span>}<span className="pf-precio">{plata(p.precio)}</span></div>
              <div className="pf-item">
                {p.imagen && <img src={p.imagen} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
                <div><p className="pf-item-nombre">{p.descripcion}</p><p className="pf-item-dato"><Codigo>{p.codigo}</Codigo>{p.por_paquete > 1 && ` · Expoyer lo vende de a ${p.por_paquete}`}</p><Stock item={p} stock={stock} /></div>
              </div>
            </div>
          ))}
          {d.fiat.aplica.length > 0 && <details className="pf-aplica"><summary>A qué autos va, según Fiat ({d.fiat.aplica.length})</summary><ul>{d.fiat.aplica.map((a) => <li key={a}>{a}</li>)}</ul></details>}
        </section>
      )}
    </>
  )
}

function PorAuto({ onUnauthorized }) {
  const { datos: lista, error: errorLista } = useDatos('/presupuesto-fiat/autos', 3600, onUnauthorized)
  const [auto, setAuto] = useState('')
  const [modelo, setModelo] = useState('')
  const { datos: vers, error: errorVers } = useDatos(auto ? `/presupuesto-fiat/versiones?auto=${auto}` : null, 3600, onUnauthorized)
  const { datos: indice } = useDatos('/presupuesto-fiat/codigos', 3600, onUnauthorized)
  const [patente, setPatente] = useState('')
  const [encontrados, setEncontrados] = useState(null)
  const [buscando, setBuscando] = useState(false)
  const [avance, setAvance] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState(null)
  const turno = useRef(0)
  useEffect(() => () => { turno.current += 1 }, [])

  const armar = async (a, m, version) => {
    const mio = ++turno.current
    setError(null); setResultado(null); setAvance({ paso: 'Buscando' })
    try {
      for (let vuelta = 0; ; vuelta += 1) {
        const d = await pedir(`/presupuesto-fiat/tren?auto=${a}&modelo=${m}${vuelta ? '' : '&reintentar=true'}`, {}, onUnauthorized)
        if (mio !== turno.current) return
        if (d.listo) { setResultado({ d, version }); break }
        setAvance(d.total && d.hechos >= d.total ? { paso: 'Buscando precio y stock en Expoyer' } : d)
        await pausa(1000)
        if (mio !== turno.current) return
      }
    } catch (e) { if (mio === turno.current) setError(e.message) }
    if (mio === turno.current) setAvance(null)
  }
  const usar = (x) => { setEncontrados(null); setPatente(''); setAuto(String(x.auto)); setModelo(String(x.modelo)); armar(x.auto, x.modelo, x.nombre) }
  const { lista: parecidos, aproximado } = useMemo(() => buscarCodigos(indice?.versiones || [], patente), [indice, patente])
  const buscarPatente = async (e) => {
    e.preventDefault()
    if (parecidos.length === 1 && !aproximado) { usar(parecidos[0]); return }
    const entero = patente.replace(/[^A-Z0-9]/g, '')
    if (!esPatente(patente) && entero.length < 17) return // el código parcial se elige de la lista
    setBuscando(true); setError(null); setEncontrados(null)
    try {
      const { encontrados: es } = await pedir('/presupuesto-fiat/patente', enviar({ texto: patente }), onUnauthorized)
      if (es.length === 1) usar(es[0])
      else setEncontrados(es)
    } catch (er) { setError(er.message) }
    setBuscando(false)
  }

  return (
    <>
      <div className="pf-entrada">
        <form className="pf-busqueda" onSubmit={buscarPatente}>
          <label>Código del chasis, chasis entero o patente<input value={patente} onChange={(e) => { setPatente(e.target.value.toUpperCase()); setEncontrados(null) }} placeholder="Por ejemplo 171, 19647, 359A3" autoComplete="off" autoFocus /></label>
          {(esPatente(patente) || patente.replace(/[^A-Z0-9]/g, '').length >= 17) && <button type="submit" className="pf-principal" disabled={buscando}>{buscando ? 'Buscando…' : 'Buscar en Fiat'}</button>}
        </form>
        {parecidos.length > 0 && (
          <div className="pf-sugeridos">
            {aproximado && <p className="pf-aviso">No hay un código igual en el catálogo. Estos son los que más se parecen.</p>}
            <ul>
              {parecidos.map((v) => (
                <li key={`${v.auto}-${v.modelo}`}>
                  <button type="button" onClick={() => usar(v)}><span className="mono">{v.codigo}</span><strong>{v.auto_nombre}</strong><span>{v.nombre}</span></button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {patente.length > 2 && !parecidos.length && indice && !esPatente(patente) && patente.length < 17 && <p className="pf-nada">No hay ningún código de Fiat que empiece así.</p>}
        <p className="pf-o">o elegí el auto</p>
        <form className="pf-busqueda" onSubmit={(e) => { e.preventDefault(); armar(auto, modelo, vers.versiones.find((v) => String(v.id) === modelo)?.nombre || '') }}>
          <label>Auto
            <select value={auto} onChange={(e) => { setAuto(e.target.value); setModelo('') }} disabled={!lista}>
              <option value="">{lista ? 'Elegí…' : errorLista ? 'No se pudo leer' : 'Leyendo…'}</option>
              {(lista?.autos || []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </label>
          <label>Versión
            <select value={modelo} onChange={(e) => setModelo(e.target.value)} disabled={!vers}>
              <option value="">{!auto || vers ? 'Elegí…' : errorVers ? 'No se pudo leer' : 'Leyendo…'}</option>
              {(vers?.versiones || []).map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
            </select>
          </label>
          <button type="submit" className="pf-principal" disabled={!modelo || !!avance}>Armar tren delantero</button>
        </form>
      </div>
      {encontrados && (encontrados.length === 0 ? <p className="pf-nada">Fiat no reconoce esa patente o chasis. Probá con el código del medio del chasis.</p> : (
        <div className="pf-modos">{encontrados.map((x) => <button key={`${x.auto}-${x.modelo}`} type="button" className="sort-btn" onClick={() => usar(x)}>{x.auto_nombre} {x.nombre}</button>)}</div>
      ))}
      {[error, errorLista, errorVers].filter(Boolean).slice(0, 1).map((e) => <p key={e} className="pf-alerta" role="alert">{e}</p>)}
      {avance && (
        <div className="pf-avance" role="status">
          <p>{avance.paso}{avance.total ? `: ${avance.hechos} de ${avance.total}` : '…'}</p>
          <progress max={avance.total || undefined} value={avance.total ? avance.hechos : undefined} />
          {avance.total > 0 && <p className="pf-nota">Es la primera vez que se pide este auto. La próxima sale en segundos.</p>}
        </div>
      )}
      {resultado && <Presupuesto d={resultado.d} version={resultado.version} onUnauthorized={onUnauthorized} />}
    </>
  )
}

export default function PresupuestoFiatView({ onUnauthorized }) {
  const [modo, setModo] = useState('auto')
  return (
    <div className="pf">
      <div className="pf-modos">
        <button type="button" className={`sort-btn ${modo === 'auto' ? 'active-outline' : ''}`} onClick={() => setModo('auto')}>Por auto</button>
        <button type="button" className={`sort-btn ${modo === 'numero' ? 'active-outline' : ''}`} onClick={() => setModo('numero')}>Por número de pieza</button>
      </div>
      {modo === 'auto' ? <PorAuto onUnauthorized={onUnauthorized} /> : <PorNumero onUnauthorized={onUnauthorized} />}
    </div>
  )
}
