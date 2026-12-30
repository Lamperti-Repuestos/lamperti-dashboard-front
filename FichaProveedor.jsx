import { useState } from 'react'
import { Hoja, fechaCorta, mesCorto, numero, plata, plataCorta, useDatos } from './fichaComun.jsx'
import { whatsapp } from './FichaCliente.jsx'
import { normal } from './marco.js'

const unidades = (n) => `${numero(n)} ${n === 1 ? 'unidad' : 'unidades'}`
const limpio = (n) => String(n || '').replace(/[\u007f-\u009f\ufffd]/g, '·')
const alcanza = (x) => (x.stock <= 0 ? 'Sin stock' : x.alcanza === 0 ? 'Se termina hoy' : `Alcanza para ${x.alcanza} ${x.alcanza === 1 ? 'día' : 'días'}`)

function Producto({ x, detalle, derecha, abajo, onProducto }) {
  return (
    <button type="button" onClick={() => onProducto(x.sku, x.nombre)}>
      <span><strong>{limpio(x.nombre) || x.sku}</strong><small><span className="mono">{x.sku}</span> · {detalle}</small></span>
      <span className="fc-precio"><b>{derecha}</b>{abajo && <small>{abajo}</small>}</span>
    </button>
  )
}

// Todo lo de un proveedor: qué pedirle, qué se vende, qué aumentó y qué hay pendiente. Es lo mismo en el buscador y en la ficha.
export function CuerpoProveedor({ proveedor, onProducto, onIr, onPedir, onUnauthorized }) {
  const { datos: d, error, cargando } = useDatos(`/fichas/proveedor?nombre=${encodeURIComponent(proveedor)}`, 120, onUnauthorized)
  const [cuantosPedir, setCuantosPedir] = useState(6)
  const [busca, setBusca] = useState('')
  const [cuantosVendidos, setCuantosVendidos] = useState(6)
  const [cuantosCambios, setCuantosCambios] = useState(5)
  if (cargando) return <div className="loading-state">Juntando lo de este proveedor… La primera vez puede tardar unos segundos.</div>
  if (error) return <div className="error-state" role="alert">{error}</div>
  const c = d.contacto
  const wa = whatsapp(c?.telefono)
  const tope = Math.max(1, ...d.por_mes.map((m) => m.total))
  const palabras = normal(busca).split(/\s+/).filter(Boolean)
  const vendidos = d.vendidos.filter((p) => palabras.every((x) => normal(`${p.nombre} ${p.sku}`).includes(x)))
  const dev = d.devoluciones
  const desde = new Date(`${d.desde}T12:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
  return (
    <div className="ficha-cols">
      <div className="bs-columna">
        <div className="bs-tarjeta">
          <div className="fc-nombre"><h2>{d.nombre}</h2><span>{c?.nrodoc ? `CUIT ${c.nrodoc} · ` : ''}{numero(d.productos_cantidad)} {d.productos_cantidad === 1 ? 'producto cargado' : 'productos cargados'}</span></div>
          {d.avisos.length > 0 && <p className="fp-falta">No se pudieron leer {d.avisos.join(', ')}. El resto está al día.</p>}
          <div className="bs-tres">
            <div><strong>{plataCorta(d.total)}</strong><span>vendido en 12 meses</span></div>
            <div><strong>{numero(d.unidades_30)}</strong><span>unidades, 30 días</span></div>
            <div className={d.margen?.pct < 0 ? 'mal' : ''}><strong>{d.margen ? `${numero(d.margen.pct)}%` : '—'}</strong><span>de margen en ML</span></div>
          </div>
          <div className={`fc-costumbre ${d.reponer_cantidad ? 'atrasado' : ''}`}>
            <strong>{d.stock_leido === 0 ? 'Todavía no hay stock leído.' : d.reponer_cantidad ? `${d.reponer_cantidad} ${d.reponer_cantidad === 1 ? 'producto no llega' : 'productos no llegan'} a ${d.cubrir} días.` : `El stock alcanza para ${d.cubrir} días.`}</strong>
            <span>{d.stock_leido === 0 ? 'Aparece cuando termina el escaneo.' : `Se miró el stock de ${numero(d.stock_leido)}, los que están publicados en Mercado Libre.`}</span>
          </div>
          {(c?.telefono || c?.email) && (
            <div className="fc-contacto">
              {c.telefono && <a className="sort-btn" href={`tel:${c.telefono.replace(/[^\d+]/g, '')}`}>📞 {c.telefono}</a>}
              {wa && <a className="sort-btn" href={wa} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
              {c.email && <a className="sort-btn" href={`mailto:${c.email}`}>✉️ {c.email}</a>}
            </div>
          )}
          {(c?.domicilio || c?.observaciones) && <p className="fc-datos">{[c.domicilio, c.ciudad].filter(Boolean).join(', ')}{c.observaciones && <><br />{c.observaciones}</>}</p>}
          {!c?.telefono && !c?.email && d.avisos.length === 0 && <p className="mg-nota">Sin teléfono ni mail en Contabilium.</p>}
        </div>

        {d.reponer.length > 0 && (
          <section>
            <h3>Qué conviene pedirle</h3>
            <p className="mg-nota">Lo que se termina antes de {d.cubrir} días, según lo que salió en los últimos 90. Cuenta los combos y lo de Mercado Libre sin facturar.</p>
            <ul className="fc-productos con-boton">{d.reponer.slice(0, cuantosPedir).map((x) => (
              <li key={x.sku}>
                <Producto x={x} detalle={`${unidades(x.vendidas)} en 90 días`} derecha={alcanza(x)} abajo={x.stock > 0 ? `${numero(x.stock)} en stock` : x.stock < 0 ? `figura ${numero(x.stock)}` : null} onProducto={onProducto} />
                <div className="fv-pedir"><span>{x.pedido ? `Ya se ${x.pedido.cantidad === 1 ? 'pidió' : 'pidieron'} ${numero(x.pedido.cantidad)} el ${fechaCorta(x.pedido.fecha)}` : `Para ${d.cubrir} días ${x.faltan === 1 ? 'falta' : 'faltan'} ${numero(x.faltan)}`}</span>
                  <button type="button" className="sort-btn" onClick={() => onPedir({ concepto: x.nombre, codigo: x.sku, cantidad: x.faltan })}>{x.pedido ? 'Pedir más' : `Pedir ${numero(x.faltan)}`}</button></div>
              </li>
            ))}</ul>
            {d.reponer.length > cuantosPedir && <button type="button" className="fp-enlace" onClick={() => setCuantosPedir(cuantosPedir + 20)}>Ver más ({d.reponer_cantidad - cuantosPedir})</button>}
          </section>
        )}

        <section>
          <h3>Pendiente con este proveedor</h3>
          <div className="bs-mosaico">
            <button type="button" className={`bs-baldosa ${dev.pendientes ? 'atencion' : 'apagada'}`} onClick={() => onIr('devoluciones', dev.filas[0] ? { texto: dev.filas[0].nombre_usado } : null)}>
              <span>Para devolverle</span><strong>{dev.pendientes || 'Nada'}</strong><small>{dev.pendientes ? (dev.pendientes_total ? `${plata(dev.pendientes_total)} sin IVA` : 'sin precio cargado') : 'en el estante'}</small></button>
            <button type="button" className={`bs-baldosa ${dev.sin_resolver ? 'atencion' : 'apagada'}`} onClick={() => onIr('devoluciones', dev.filas[0] ? { texto: dev.filas[0].nombre_usado } : null)}>
              <span>Nos debe respuesta</span><strong>{dev.sin_resolver || 'Nada'}</strong><small>{dev.sin_resolver ? (dev.sin_resolver_total ? `${plata(dev.sin_resolver_total)} ya retirado` : 'ya retirado') : 'pendiente'}</small></button>
            {d.precios && <button type="button" className={`bs-baldosa ${d.precios.viejos ? 'atencion' : 'apagada'}`} onClick={() => onIr('preciosproveedor')}>
              <span>Precios viejos</span><strong>{d.precios.viejos || 'Ninguno'}</strong><small>{d.precios.dudosos ? `y ${d.precios.dudosos} para confirmar` : 'para corregir'}</small></button>}
            <div className="bs-baldosa apagada"><span>Pedidos anotados</span><strong>{d.pedidos_cantidad || 'Ninguno'}</strong><small>en 30 días</small></div>
          </div>
        </section>

        {d.pedidos.length > 0 && (
          <section>
            <h3>Lo último que se le pidió</h3>
            <ul className="bs-facturas">{d.pedidos.map((p) => <li key={p.id}><div><strong>{limpio(p.descripcion)}</strong><small>{fechaCorta(p.fecha)} · <span className="mono">{p.codigo}</span>{p.estado === 'pendiente' ? ' · falta pasarlo a la planilla' : ''}</small></div><span className="fc-precio"><b>{unidades(p.cantidad)}</b></span></li>)}</ul>
          </section>
        )}
      </div>

      <div className="bs-columna">
        <section>
          <h3>Lo que se vendió, mes a mes</h3>
          <div className="fc-total"><strong>{plata(d.total)}</strong><span>desde {desde}, {unidades(d.unidades)}</span></div>
          <div className="fc-meses" role="img" aria-label={d.por_mes.map((m) => `${m.mes}: ${plata(m.total)}`).join(', ')}>
            {d.por_mes.map((m, i, a) => <div key={m.mes} title={`${mesCorto(m.mes)}: ${plata(m.total)}`}><b>{m.total === tope ? plataCorta(m.total) : ''}</b><i className={i === a.length - 1 ? 'actual' : ''} style={{ height: `${Math.max(0, m.total) / tope * 90}px` }} /><span>{mesCorto(m.mes).slice(0, 3)}</span></div>)}
          </div>
          <p className="mg-nota">Lo facturado con IVA. Los combos no están sumados acá.</p>
        </section>

        {d.cambios.length > 0 && (
          <section>
            <h3>Cambios de costo que se vieron</h3>
            <p className="mg-nota">En los últimos 60 días. El costo es el de hoy, con IVA.</p>
            <ul className="fc-productos">{d.cambios.slice(0, cuantosCambios).map((x) => (
              <li key={x.sku}><Producto x={x} detalle={fechaCorta(x.fecha)} derecha={`${x.pct > 0 ? 'Subió' : 'Bajó'} ${numero(Math.abs(x.pct))}%`} abajo={plata(x.costo)} onProducto={onProducto} /></li>
            ))}</ul>
            {d.cambios.length > cuantosCambios && <button type="button" className="fp-enlace" onClick={() => setCuantosCambios(20)}>Ver más cambios</button>}
          </section>
        )}

        {d.vendidos.length > 0 && (
          <section>
            <h3>Lo que más se vende</h3>
            <p className="mg-nota">Ordenado por plata, 12 meses.</p>
            {d.vendidos.length > 6 && <input className="search-input" type="search" placeholder="Buscar entre lo que se vende" aria-label="Buscar entre lo que se vende" value={busca} onChange={(e) => setBusca(e.target.value)} />}
            <ul className="fc-productos">{vendidos.slice(0, palabras.length ? 30 : cuantosVendidos).map((x) => (
              <li key={x.sku}><Producto x={x} detalle={x.stock == null ? unidades(x.unidades) : `${unidades(x.unidades)}, ${numero(x.stock)} en stock`} derecha={plataCorta(x.monto)} abajo={x.ultima && `última ${fechaCorta(x.ultima)}`} onProducto={onProducto} /></li>
            ))}</ul>
            {vendidos.length === 0 && <p className="mg-nota">No hay nada con ese nombre entre lo más vendido.</p>}
            {!palabras.length && vendidos.length > cuantosVendidos && <button type="button" className="fp-enlace" onClick={() => setCuantosVendidos(cuantosVendidos + 20)}>Ver más</button>}
          </section>
        )}

        {d.parado.length > 0 && (
          <section>
            <h3>Stock quieto</h3>
            <p className="mg-nota">{d.parado_cantidad} {d.parado_cantidad === 1 ? 'producto con stock que no se vendió' : 'productos con stock que no se vendieron'} desde {desde}. A precio de venta son {plata(d.parado_valor)}.</p>
            <ul className="fc-productos">{d.parado.map((x) => <li key={x.sku}><Producto x={x} detalle={`${numero(x.stock)} en stock`} derecha={plata(x.valor)} onProducto={onProducto} /></li>)}</ul>
          </section>
        )}
      </div>
    </div>
  )
}

// La misma información, encima de lo que se estaba haciendo (en el celular, desde abajo)
export default function FichaProveedor({ onCerrar, ...resto }) {
  return <Hoja titulo="Ficha de proveedor" onCerrar={onCerrar}><CuerpoProveedor {...resto} /></Hoja>
}
