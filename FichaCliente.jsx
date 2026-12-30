import { useState } from 'react'
import { Hoja, fechaCorta, mesCorto, numero, plata, plataCorta, useDatos } from './fichaComun.jsx'
import { normal } from './marco.js'

export const rutaCliente = (q) => `/fichas/cliente?q=${encodeURIComponent(q)}`
const dias = (n) => `${n} ${n === 1 ? 'día' : 'días'}`

// "Compra cada 12 días. Hace 16 que no viene." Solo si hay una costumbre (4 compras o más)
export function Costumbre({ d }) {
  if (d.dias_sin_comprar == null) return null
  const hace = d.dias_sin_comprar === 0 ? 'Compró hoy.' : `Hace ${dias(d.dias_sin_comprar)} que no compra.`
  return (
    <div className={`fc-costumbre ${d.atrasado ? 'atrasado' : ''}`}>
      <strong>{hace}</strong>
      <span>{d.compra_cada ? `Suele comprar cada ${dias(d.compra_cada)}.${d.atrasado ? ' Ya debería haber vuelto.' : ''}` : 'Todavía no compró lo suficiente para saber cada cuánto viene.'}</span>
    </div>
  )
}

// Solo si el teléfono está completo: con uno a medias, el chat se abriría con otra persona
export function whatsapp(tel) {
  let t = String(tel || '').replace(/\D/g, '').replace(/^54/, '').replace(/^9(?=\d{10}$)/, '').replace(/^0/, '')
  return t.length === 10 ? `https://wa.me/549${t}` : null
}

function Factura({ f, onVerFactura }) {
  const [abierta, setAbierta] = useState(false)
  return (
    <li>
      <button type="button" className="fc-factura" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
        <span><strong>{fechaCorta(f.fecha)}</strong><small>{f.es_nota_credito ? 'Nota de crédito' : 'Factura'} {f.tipo_fc?.slice(-1)} {f.numero_factura}</small></span>
        <b>{f.es_nota_credito ? '−' : ''}{plata(f.total)}</b><i aria-hidden="true">{abierta ? '−' : '+'}</i>
      </button>
      {abierta && (
        <div className="fc-detalle">
          {f.productos.length === 0 && <p className="mg-nota">Esta factura no tiene cargado qué se vendió.</p>}
          {f.productos.map((p, i) => <div key={i}><span>{numero(p.cantidad)} × {p.nombre}</span>{p.precio ? <span>{plata(p.precio)}</span> : null}</div>)}
          {f.observaciones && <p className="mg-nota">{f.observaciones}</p>}
          {f.pdf_ruta && <button type="button" className="sort-btn" onClick={() => onVerFactura(f)}>🖨 Ver e imprimir</button>}
        </div>
      )}
    </li>
  )
}

// Todo lo de un cliente. Es lo mismo en el buscador y en la ficha que se abre desde otra pantalla.
export function CuerpoCliente({ cliente, onProducto, onIr, onVerFactura, onUnauthorized }) {
  const { datos: d, error, cargando } = useDatos(rutaCliente(cliente), 60, onUnauthorized)
  const [busca, setBusca] = useState('')
  const [todos, setTodos] = useState(false)
  const [cuantas, setCuantas] = useState(6)
  const c = d?.contacto
  const wa = whatsapp(c?.telefono)
  const tope = Math.max(1, ...(d?.por_mes || []).map((m) => m.total))
  const palabras = normal(busca).split(/\s+/).filter(Boolean)
  const encontrados = (d?.productos || []).filter((p) => palabras.every((x) => normal(`${p.nombre} ${p.codigo || ''}`).includes(x)))
  const productos = todos || palabras.length ? encontrados : encontrados.slice(0, 6)
  if (cargando) return <div className="loading-state">Juntando sus compras…</div>
  if (error) return <div className="error-state" role="alert">{error}</div>
  return (
    <div className="ficha-cols">
      <div className="bs-columna">
        <div className="bs-tarjeta">
          <div className="fc-nombre"><h2>{d.nombre}</h2>{(d.documento || c?.nrodoc) && <span>{d.documento || `${c.tipodoc || ''} ${c.nrodoc}`}</span>}</div>
          {d.avisos.length > 0 && <p className="fp-falta">No se pudieron leer {d.avisos.join(', ')}. El resto está al día.</p>}
          {d.aviso && <p className="fp-falta">{d.aviso}</p>}
          {d.facturas.length === 0 ? <p className="bs-detalle">No tiene facturas en el último año.</p> : (
            <>
              <div className="bs-tres">
                <div><strong>{plataCorta(d.total)}</strong><span>en el último año</span></div>
                <div><strong>{d.facturas_cantidad}</strong><span>{d.facturas_cantidad === 1 ? 'factura' : 'facturas'}</span></div>
                <div><strong>{plataCorta(d.promedio)}</strong><span>por factura</span></div>
              </div>
              <Costumbre d={d} />
            </>
          )}
          {c && (c.telefono || c.email) && (
            <div className="fc-contacto">
              {c.telefono && <a className="sort-btn" href={`tel:${c.telefono.replace(/[^\d+]/g, '')}`}>📞 {c.telefono}</a>}
              {wa && <a className="sort-btn" href={wa} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
              {c.email && <a className="sort-btn" href={`mailto:${c.email}`}>✉️ {c.email}</a>}
            </div>
          )}
          {c && (c.domicilio || c.observaciones) && <p className="fc-datos">{[c.domicilio, c.ciudad].filter(Boolean).join(', ')}{c.observaciones && <><br />{c.observaciones}</>}</p>}
          {c && !c.telefono && !c.email && <p className="mg-nota">Sin teléfono ni mail en Contabilium.</p>}
        </div>
        {d.facturas.length > 0 && (
          <section>
            <h3>Lo que compró, mes a mes</h3>
            <div className="fc-total"><strong>{plata(d.total)}</strong><span>desde {new Date(`${d.desde}T12:00`).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}, en {d.facturas_cantidad} {d.facturas_cantidad === 1 ? 'factura' : 'facturas'}</span></div>
            <div className="fc-meses" role="img" aria-label={d.por_mes.map((m) => `${m.mes}: ${plata(m.total)}`).join(', ')}>
              {d.por_mes.map((m, i, a) => <div key={m.mes} title={`${mesCorto(m.mes)}: ${plata(m.total)}`}><b>{m.total === tope ? plataCorta(m.total) : ''}</b><i className={i === a.length - 1 ? 'actual' : ''} style={{ height: `${Math.max(0, m.total) / tope * 90}px` }} /><span>{mesCorto(m.mes).slice(0, 3)}</span></div>)}
            </div>
          </section>
        )}
        {d.dejo_de_llevar.length > 0 && (
          <section>
            <h3>Lo llevaba seguido y dejó</h3>
            <p className="mg-nota">Para preguntarle la próxima vez que venga.</p>
            <ul className="fc-productos">{d.dejo_de_llevar.map((p) => (
              <li key={p.codigo || p.nombre}><button type="button" disabled={!p.codigo} onClick={() => onProducto(p.codigo, p.nombre)}><span><strong>{p.nombre}</strong><small>Lo llevaba cada {dias(p.cada)}. Hace {dias(p.hace)} que no.</small></span></button></li>
            ))}</ul>
          </section>
        )}
      </div>
      {d.facturas.length > 0 && (
        <div className="bs-columna">
          {d.productos.length > 0 && (
            <section>
              <h3>Qué lleva y a cuánto se lo cobraste</h3>
              <p className="mg-nota">El precio es el de la última vez, con IVA. Tocá un producto para abrir su ficha.</p>
              {d.productos.length > 6 && <input className="search-input" type="search" placeholder="Buscar entre lo que compró" aria-label="Buscar entre lo que compró" value={busca} onChange={(e) => setBusca(e.target.value)} />}
              <ul className="fc-productos">{productos.map((p) => (
                <li key={p.codigo || p.nombre}><button type="button" disabled={!p.codigo} onClick={() => onProducto(p.codigo, p.nombre)}>
                  <span><strong>{p.nombre}</strong><small>{numero(p.unidades)} {p.unidades === 1 ? 'unidad' : 'unidades'} en {p.veces} {p.veces === 1 ? 'compra' : 'compras'}</small></span>
                  <span className="fc-precio"><b>{plata(p.ultimo_precio)}</b><small>{fechaCorta(p.ultima)}</small></span>
                </button></li>
              ))}</ul>
              {productos.length === 0 && <p className="mg-nota">No compró nada con ese nombre en el último año.</p>}
              {!todos && !palabras.length && encontrados.length > 6 && <button type="button" className="fp-enlace" onClick={() => setTodos(true)}>Ver los {encontrados.length}</button>}
            </section>
          )}
          <section>
            <h3>Sus facturas</h3>
            <ul className="fc-facturas">{d.facturas.slice(0, cuantas).map((f) => <Factura key={f.id} f={f} onVerFactura={onVerFactura} />)}</ul>
            {d.facturas.length > cuantas && <button type="button" className="fp-enlace" onClick={() => setCuantas(cuantas + 10)}>Ver más facturas</button>}
            <button type="button" className="fp-enlace" onClick={() => onIr('historicoproductos', { texto: cliente, campo: 'cliente' })}>Buscar en todo lo que compró</button>
          </section>
        </div>
      )}
    </div>
  )
}

// La misma información, encima de lo que se estaba haciendo (en el celular, desde abajo)
export default function FichaCliente({ onCerrar, ...resto }) {
  return <Hoja titulo="Ficha de cliente" onCerrar={onCerrar}><CuerpoCliente {...resto} /></Hoja>
}
