import { useEffect, useRef } from 'react'
import { pesos } from './mostradorComun.jsx'
import { Foto, fechaCorta, nombreDe, numero, pedirPausa, plata, useEscape, useFicha } from './fichaComun.jsx'

const ESTADO_PUBLI = { active: 'activa', paused: 'pausada', closed: 'cerrada', under_review: 'en revisión' }

function Dato({ nombre, children }) { return <div className="fp-dato"><dt>{nombre}</dt><dd>{children}</dd></div> }

// La ficha de un producto: se abre encima de lo que se estaba haciendo (en el celular, desde abajo)
export default function FichaProducto({ sku, version, onAviso, onCerrar, onIr, onPedir, onVerFactura, setConfirmacion, onUnauthorized }) {
  const { datos: d, error, cargando } = useFicha(sku, onUnauthorized, version)
  const cerrar = useRef(null)
  useEscape(onCerrar)
  useEffect(() => {
    const antes = document.activeElement
    cerrar.current?.focus()
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previo; antes?.focus?.() }
  }, [])
  const c = d?.concepto
  const pausa = d && pedirPausa({ ficha: d, setConfirmacion, onListo: onAviso, onUnauthorized })
  const activas = d?.publicaciones?.filter((p) => p.estado === 'active').length
  const tope = Math.max(1, ...(d?.facturado.por_mes || []).map((m) => m.unidades))
  return (
    <div className="fp-fondo" onClick={onCerrar}>
      <section className="fp" role="dialog" aria-modal="true" aria-label="Ficha de producto" onClick={(e) => e.stopPropagation()}>
        <header className="fp-cabeza"><strong>Ficha de producto</strong><button ref={cerrar} type="button" className="fp-cerrar" aria-label="Cerrar la ficha" onClick={onCerrar}>✕</button></header>
        <div className="fp-cuerpo">
          {cargando && <div className="loading-state">Juntando los datos…</div>}
          {error && <div className="error-state" role="alert">{error}</div>}
          {d && (
            <>
              <div className="fp-titulo"><Foto src={d.publicaciones?.[0]?.foto} grande /><div><h2>{nombreDe(d)}</h2><span className="mono">{d.sku}</span></div></div>
              {d.avisos.length > 0 && <p className="fp-falta">No se pudo leer: {d.avisos.join(', ')}. El resto está al día.</p>}
              {d.precio_viejo && (
                <div className="fp-alerta"><span>El precio quedó viejo: hoy corresponde <strong>{pesos(d.precio_viejo.corresponde)}</strong> ({d.precio_viejo.dif_pct > 0 ? '+' : ''}{numero(d.precio_viejo.dif_pct)}%).</span>
                  <button type="button" className="sort-btn" onClick={() => onIr('preciosproveedor')}>Ver</button></div>
              )}
              <dl className="fp-lista">
                <Dato nombre="Precio en Contabilium">{pesos(c?.precio)}</Dato>
                <Dato nombre="Stock en Principal">{d.stock ? <>{numero(d.stock.stock_con_reservas)}{d.stock.stock_reservado > 0 && <small> ({numero(d.stock.stock_actual)} menos {numero(d.stock.stock_reservado)} reservadas)</small>}</> : c?.es_combo ? 'Es un combo' : 'Sin dato'}</Dato>
                <Dato nombre="Proveedor">{c?.proveedor || 'Sin cargar'}</Dato>
                <Dato nombre="Código del proveedor">{c?.codigo_proveedor ? <span className="mono">{c.codigo_proveedor}</span> : 'Sin cargar'}</Dato>
                <Dato nombre="Margen en ML, 30 días">{d.margen ? <>{numero(d.margen.pct)}% <small>({plata(d.margen.promedio)} por venta, {d.margen.ventas})</small></> : 'Sin ventas para calcularlo'}</Dato>
              </dl>
              <h3>Unidades facturadas por mes</h3>
              <div className="fp-barras" role="img" aria-label={d.facturado.por_mes.map((m) => `${m.mes}: ${m.unidades}`).join(', ')}>
                {d.facturado.por_mes.map((m, i, a) => (
                  <div key={m.mes}><b>{m.unidades}</b><i className={i === a.length - 1 ? 'actual' : ''} style={{ height: `${Math.max(0, m.unidades) / tope * 64}px` }} /><span>{new Date(`${m.mes}-15T12:00`).toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}</span></div>
                ))}
              </div>
              <dl className="fp-lista">
                <Dato nombre="Última factura">{d.facturado.ultima ? (
                  d.facturado.ultima.pdf_ruta
                    ? <button type="button" className="fp-enlace" onClick={() => onVerFactura(d.facturado.ultima)}>{d.facturado.ultima.tipo_fc?.slice(-1)} {d.facturado.ultima.numero_factura}, {fechaCorta(d.facturado.ultima.fecha)}</button>
                    : `${d.facturado.ultima.numero_factura}, ${fechaCorta(d.facturado.ultima.fecha)}`) : 'Ninguna en 6 meses'}</Dato>
                <Dato nombre="Pedido al proveedor">{d.pedidos[0] ? `${d.pedidos[0].cantidad} a ${d.pedidos[0].proveedor}, ${fechaCorta(d.pedidos[0].fecha)}` : 'Nada desde Miguelito en 30 días'}</Dato>
                <Dato nombre="Por devolver al proveedor">{d.por_devolver > 0 ? <button type="button" className="fp-enlace" onClick={() => onIr('devoluciones')}>{d.por_devolver} {d.por_devolver === 1 ? 'unidad' : 'unidades'}</button> : 'Nada'}</Dato>
              </dl>
              <h3>Publicaciones{d.publicaciones?.length ? ` (${activas} ${activas === 1 ? 'activa' : 'activas'})` : ''}</h3>
              {d.publicaciones?.length ? (
                <ul className="fp-publis">{d.publicaciones.map((p) => (
                  <li key={p.id}><a href={p.link} target="_blank" rel="noreferrer">{p.titulo}</a><span>{plata(p.precio)} · {ESTADO_PUBLI[p.estado] || p.estado} · {p.stock} en stock</span></li>
                ))}</ul>
              ) : <p className="mg-nota">{d.publicaciones ? 'No está publicado en Mercado Libre.' : 'No se pudieron leer.'}</p>}
            </>
          )}
        </div>
        {d && (
          <footer className="fp-pie">
            <button type="button" className="fp-principal" onClick={() => onPedir({ concepto: nombreDe(d), codigo: d.sku, cantidad: 1 })}>Pedir al proveedor</button>
            {pausa && <button type="button" className="sort-btn" onClick={pausa.abrir}>{pausa.texto}</button>}
          </footer>
        )}
      </section>
    </div>
  )
}
