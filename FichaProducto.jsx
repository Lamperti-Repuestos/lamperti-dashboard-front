import { useState } from 'react'
import { pesos } from './mostradorComun.jsx'
import { Foto, Hoja, fechaCorta, mesCorto, mismoSku, nombreDe, numero, pedirPausa, plata, useDatos, useFicha } from './fichaComun.jsx'

const ESTADO_PUBLI = { active: 'activa', paused: 'pausada', closed: 'cerrada', under_review: 'en revisión' }
const unidades = (n) => `${numero(n)} ${n === 1 ? 'unidad' : 'unidades'}`

function Dato({ nombre, children }) { return <div className="fp-dato"><dt>{nombre}</dt><dd>{children}</dd></div> }
function Baldosa({ titulo, valor, detalle, tono, onClick }) {
  return <button type="button" className={`bs-baldosa ${tono || ''}`} onClick={onClick}><span>{titulo}</span><strong>{valor}</strong><small>{detalle}</small></button>
}

// Para cuánto alcanza el stock al ritmo de los últimos 3 meses. Con menos de 3 vendidas no hay ritmo.
function alcanza(stock, vendidas90) {
  if (!(stock > 0) || !(vendidas90 >= 3)) return null
  const dias = Math.round(stock / (vendidas90 / 90))
  return dias > 365 ? 'más de un año' : dias > 60 ? `unos ${Math.round(dias / 30)} meses` : dias === 1 ? 'un día' : `unos ${dias} días`
}

// Todo lo de un producto. Es lo mismo en el buscador y en la ficha que se abre desde otra pantalla.
export function CuerpoProducto({ sku, base, version, onAviso, onCliente, onIr, onPedir, onProducto, onProveedor, onVerFactura, setConfirmacion, onUnauthorized }) {
  const { datos: d, error } = useFicha(sku, onUnauthorized, version)
  const separar = useDatos('/ml/picking-list', 60, onUnauthorized)
  const reclamos = useDatos('/postventa/reclamos', 120, onUnauthorized)
  const [cuantas, setCuantas] = useState(6)
  const c = d?.concepto
  const f = d?.facturado
  const stock = d?.stock?.stock_con_reservas
  const pausa = d && pedirPausa({ ficha: d, setConfirmacion, onListo: onAviso, onUnauthorized })
  const activas = d?.publicaciones?.filter((p) => p.estado === 'active') || []
  const pendientes = separar.datos && [...separar.datos.items.filter((x) => mismoSku(x.sku, sku)).map((x) => x.pendiente),
    ...separar.datos.grupos.flatMap((g) => g.productos).filter((x) => mismoSku(x.sku, sku) && !x.checked).map((x) => x.cantidad)].reduce((a, b) => a + (b || 0), 0)
  const conReclamo = reclamos.datos?.reclamos?.filter((r) => String(r.sku || '').split(', ').some((x) => mismoSku(x, sku))).length
  const tope = Math.max(1, ...(f?.por_mes || []).map((m) => m.unidades))
  const faltaFacturar = d?.sin_facturar?.unidades || 0
  const dura = d && alcanza(stock, f.unidades_90 + faltaFacturar)
  const [costo, costoAntes] = d?.costos || []
  const sinLeer = (x) => (x.error ? { valor: '?', detalle: 'No se pudo leer' } : { valor: '…', detalle: 'Mirando' })
  return (
    <div className="ficha-cols">
      <div className="bs-columna">
        <div className="bs-tarjeta">
          <div className="fp-titulo"><Foto src={d?.publicaciones?.[0]?.foto} grande /><div><h2>{nombreDe(d, base || { codigo: sku })}</h2><span className="mono">{d?.sku || sku}</span><strong className="bs-precio">{pesos(c?.precio ?? base?.precio)}</strong></div></div>
          {error ? <div className="error-state" role="alert">{error}</div> : (
            <div className="bs-tres">
              <div className={!d ? '' : stock > 0 ? 'bien' : d.stock ? 'mal' : ''}><strong>{!d ? '…' : d.stock ? numero(stock) : '—'}</strong><span>{d && !d.stock && c?.es_combo ? 'es un combo' : 'en stock'}</span></div>
              <div><strong>{f ? numero(f.unidades_30) : '…'}</strong><span>facturadas, 30 días</span></div>
              <div className={d?.margen?.pct < 0 ? 'mal' : ''}><strong>{!d ? '…' : d.margen ? `${numero(d.margen.pct)}%` : '—'}</strong><span>de margen en ML</span></div>
            </div>
          )}
          {d?.avisos.length > 0 && <p className="fp-falta">No se pudo leer: {d.avisos.join(', ')}. El resto está al día.</p>}
          {dura && <div className="fc-costumbre"><strong>El stock alcanza para {dura}.</strong><span>En 90 días se {f.unidades_90 === 1 ? 'facturó' : 'facturaron'} {unidades(f.unidades_90)}{faltaFacturar > 0 ? `, y hay ${numero(faltaFacturar)} más ${faltaFacturar === 1 ? 'vendida' : 'vendidas'} en Mercado Libre sin facturar` : '. No hay ventas de Mercado Libre sin facturar'}.</span></div>}
          {d?.precio_viejo && <button type="button" className="fp-alerta" onClick={() => onIr('preciosproveedor')}><span>El precio quedó viejo: hoy corresponde <strong>{pesos(d.precio_viejo.corresponde)}</strong> ({d.precio_viejo.dif_pct > 0 ? '+' : ''}{numero(d.precio_viejo.dif_pct)}%)</span><span aria-hidden="true">›</span></button>}
          <div className="bs-botones">
            <button type="button" className="fp-principal" disabled={!d} onClick={() => onPedir({ concepto: nombreDe(d, base), codigo: d.sku, cantidad: 1 })}>Pedir al proveedor</button>
            {pausa && <button type="button" className="sort-btn" onClick={pausa.abrir}>{pausa.texto}</button>}
          </div>
        </div>
        <section>
          <h3>Pendiente con este producto</h3>
          <div className="bs-mosaico">
            <Baldosa titulo="Para separar" {...(pendientes == null ? sinLeer(separar) : pendientes ? { valor: numero(pendientes), detalle: pendientes === 1 ? 'Falta separar' : 'Faltan separar', tono: 'atencion' } : { valor: 'Nada', detalle: 'pendiente', tono: 'apagada' })} onClick={() => onIr('picking', { texto: sku })} />
            <Baldosa titulo="Reclamos" {...(conReclamo == null ? sinLeer(reclamos) : conReclamo ? { valor: `${conReclamo} ${conReclamo === 1 ? 'abierto' : 'abiertos'}`, detalle: 'Tocá para verlo', tono: 'critica' } : { valor: 'Ninguno', detalle: 'abierto', tono: 'apagada' })} onClick={() => onIr('postventa', { texto: sku })} />
          </div>
        </section>
        {d && (
          <>
            <section>
              <h3>Compra</h3>
              <dl className="fp-lista">
                <Dato nombre="Proveedor">{c?.proveedor ? <button type="button" className="fp-enlace" onClick={() => onProveedor(c.proveedor)}>{c.proveedor}</button> : 'Sin cargar'}</Dato>
                <Dato nombre="Código del proveedor">{c?.codigo_proveedor ? <span className="mono">{c.codigo_proveedor}</span> : 'Sin cargar'}</Dato>
                {costo && <Dato nombre="Costo con IVA">{pesos(costo.costo)} <small>al {fechaCorta(costo.visto_hasta)}</small></Dato>}
                {costoAntes && <Dato nombre="Costo anterior">{pesos(costoAntes.costo)} <small>hasta el {fechaCorta(costo.desde)}, {costo.costo > costoAntes.costo ? 'subió' : 'bajó'} {numero(Math.abs(costo.costo / costoAntes.costo - 1) * 100)}%</small></Dato>}
                <Dato nombre="Último pedido">{d.pedidos[0] ? `${numero(d.pedidos[0].cantidad)} a ${d.pedidos[0].proveedor}, ${fechaCorta(d.pedidos[0].fecha)}` : 'Nada desde Miguelito en 30 días'}</Dato>
                <Dato nombre="Por devolver">{d.por_devolver > 0 ? <button type="button" className="fp-enlace" onClick={() => onIr('devoluciones')}>{unidades(d.por_devolver)}</button> : 'Nada'}</Dato>
                {d.stock?.stock_reservado > 0 && <Dato nombre="Stock en Principal">{numero(d.stock.stock_actual)} <small>menos {numero(d.stock.stock_reservado)} reservadas</small></Dato>}
                {d.margen && <Dato nombre="Ganancia por venta en ML">{plata(d.margen.promedio)} <small>en {d.margen.ventas} {d.margen.ventas === 1 ? 'venta' : 'ventas'}, 30 días</small></Dato>}
              </dl>
            </section>
            <section>
              <h3>Publicaciones{d.publicaciones?.length ? ` (${activas.length} ${activas.length === 1 ? 'activa' : 'activas'})` : ''}</h3>
              {d.publicaciones?.length ? (
                <ul className="fp-publis">{d.publicaciones.map((p) => (
                  <li key={p.id}><a href={p.link} target="_blank" rel="noreferrer">{p.titulo}</a><span>{plata(p.precio)} · {ESTADO_PUBLI[p.estado] || p.estado} · {p.stock} en stock</span></li>
                ))}</ul>
              ) : <p className="mg-nota">{d.publicaciones ? 'No está publicado en Mercado Libre.' : 'No se pudieron leer.'}</p>}
            </section>
          </>
        )}
      </div>
      <div className="bs-columna">
        {!d && !error && <p className="mn-aviso">Juntando sus ventas…</p>}
        {d && (
          <>
            <section>
              <h3>Lo que se vendió, mes a mes</h3>
              <div className="fc-total"><strong>{unidades(f.unidades)}</strong><span>desde {new Date(`${f.desde}T12:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}, en {f.facturas} {f.facturas === 1 ? 'factura' : 'facturas'}</span></div>
              <div className="fc-meses" role="img" aria-label={f.por_mes.map((m) => `${m.mes}: ${m.unidades}`).join(', ')}>
                {f.por_mes.map((m, i, a) => <div key={m.mes}><b>{m.unidades || ''}</b><i className={i === a.length - 1 ? 'actual' : ''} style={{ height: `${Math.max(0, m.unidades) / tope * 90}px` }} /><span>{mesCorto(m.mes).slice(0, 3)}</span></div>)}
              </div>
            </section>
            {f.clientes.length > 0 && (
              <section>
                <h3>Quién lo lleva</h3>
                <p className="mg-nota">{f.clientes_cantidad > f.clientes.length ? `Los ${f.clientes.length} que más llevaron, de ${f.clientes_cantidad}. ` : ''}El precio es el de su última compra, con IVA.</p>
                <ul className="fc-productos">{f.clientes.map((q) => (
                  <li key={q.nombre}><button type="button" onClick={() => onCliente(q.nombre)}>
                    <span><strong>{q.nombre}</strong><small>{unidades(q.unidades)} en {q.compras} {q.compras === 1 ? 'compra' : 'compras'}</small></span>
                    <span className="fc-precio"><b>{plata(q.ultimo_precio)}</b><small>{fechaCorta(q.ultima)}</small></span>
                  </button></li>
                ))}</ul>
              </section>
            )}
            <section>
              <h3>Últimas ventas</h3>
              {f.ventas.length === 0 && <p className="mg-nota">No hay facturas con este producto en el último año.</p>}
              <ul className="bs-facturas">{f.ventas.slice(0, cuantas).map((v) => (
                <li key={v.id}><div><strong>{v.comprador || 'Sin nombre'}</strong><small>{fechaCorta(v.fecha)} · {v.es_nota_credito ? 'Nota de crédito' : 'Factura'} {v.tipo_fc?.slice(-1)} {v.numero_factura}</small></div>
                  <span className="fc-precio"><b>{plata(v.precio)}</b><small>{v.es_nota_credito ? 'devolvió ' : ''}{unidades(Math.abs(v.cantidad))}</small></span>
                  {v.pdf_ruta && <button type="button" className="sort-btn" aria-label={`Ver la factura ${v.numero_factura}`} onClick={() => onVerFactura(v)}>🖨</button>}</li>
              ))}</ul>
              {f.ventas.length > cuantas ? <button type="button" className="fp-enlace" onClick={() => setCuantas(20)}>Ver más ventas</button>
                : f.ventas.length > 0 && <button type="button" className="fp-enlace" onClick={() => onIr('historicoproductos', { texto: d.sku, campo: 'producto' })}>Buscarlo en todas las facturas</button>}
            </section>
            {d.combos.length > 0 && (
              <section>
                <h3>Combos que lo llevan</h3>
                <ul className="fc-productos">{d.combos.map((x) => (
                  <li key={x.sku}><button type="button" onClick={() => onProducto(x.sku, x.nombre)}><span><strong>{x.nombre}</strong><small><span className="mono">{x.sku}</span>, lleva {numero(x.cantidad)}</small></span><span className="fc-precio"><b>{plata(x.precio)}</b></span></button></li>
                ))}</ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// La misma información, encima de lo que se estaba haciendo (en el celular, desde abajo)
export default function FichaProducto({ onCerrar, ...resto }) {
  return <Hoja titulo="Ficha de producto" onCerrar={onCerrar}><CuerpoProducto {...resto} /></Hoja>
}
