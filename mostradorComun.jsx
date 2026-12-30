import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'
import { centavos } from './repartir.js'
import { escucharUnaVez } from './voz.js'

// Lo que comparten la factura del posnet (MostradorView) y la notita de la venta (NotasVenta)
export const pesos = (n) => (n == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(n))
export const GENERICO = 'Repuestos'

export async function pedir(ruta, opciones, onUnauthorized) {
  const res = await apiFetch(ruta, opciones, onUnauthorized)
  const d = await res.json()
  if (!res.ok) throw new Error(typeof d.detail === 'string' ? d.detail : 'Revisá los datos: hay un campo vacío o mal escrito.')
  return d
}
export const enviar = (cuerpo) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo || {}) })

// Escáner en vivo con la cámara (Chrome en Android). onCodigo recibe lo que dice el código de barras o el QR.
export function Escaner({ onCodigo, onCerrar }) {
  const video = useRef(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    let stream = null
    let timer = null
    let cancelado = false
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (cancelado) { stream.getTracks().forEach((t) => t.stop()); return }
        video.current.srcObject = stream
        await video.current.play()
        const detector = new window.BarcodeDetector()
        timer = setInterval(async () => {
          try {
            const codigos = await detector.detect(video.current)
            if (codigos.length && !cancelado) {
              cancelado = true
              if (navigator.vibrate) navigator.vibrate(80)
              onCodigo(codigos[0].rawValue.trim())
            }
          } catch { /* un cuadro que no se pudo leer: seguimos */ }
        }, 300)
      } catch {
        if (!cancelado) setError('No pude abrir la cámara. Revisá el permiso del navegador o escribí el código.')
      }
    })()
    return () => { cancelado = true; clearInterval(timer); if (stream) stream.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <div className="mo-escaner">
      {error ? <div className="error-state">{error}</div> : <video ref={video} playsInline muted />}
      <button type="button" className="sort-btn" onClick={onCerrar}>Cerrar cámara</button>
    </div>
  )
}
export const HAY_ESCANER = 'BarcodeDetector' in window && !!navigator.mediaDevices

export function Buscador({ onElegir, onManual, falta, onUnauthorized }) {
  const [q, setQ] = useState('')
  const [lista, setLista] = useState(null)
  const [error, setError] = useState(null)
  const [escuchando, setEscuchando] = useState(false)
  const [camara, setCamara] = useState(false)
  const directo = useRef(false) // Enter o escáner: si hay un solo candidato claro, se agrega sin tocar nada más
  useEffect(() => {
    setLista(null)
    if (q.trim().length < 3) return undefined
    let vigente = true
    const t = setTimeout(() => pedir(`/mostrador/productos?q=${encodeURIComponent(q.trim())}`, {}, onUnauthorized)
      .then((d) => {
        if (!vigente) return
        setError(null)
        const exacto = d.productos.find((p) => String(p.codigo).toUpperCase() === q.trim().toUpperCase()) || (d.productos.length === 1 ? d.productos[0] : null)
        if (directo.current && exacto) { onElegir(exacto); setQ('') } else setLista(d.productos)
        directo.current = false
      }).catch((e) => vigente && setError(e.message)), 400)
    return () => { vigente = false; clearTimeout(t) }
  }, [q])
  const hablar = () => {
    if (!escucharUnaVez({ onTexto: (t) => setQ(t.replace(/[.,]+$/, '')), onEscuchando: setEscuchando })) setError('Este navegador no tiene reconocimiento de voz (probá con Chrome).')
  }
  return (
    <div>
      <div className="mo-fila">
        <input className="search-input" placeholder="Escribí el código o el nombre del producto" aria-label="Buscar producto" value={q} onChange={(e) => { directo.current = false; setQ(e.target.value) }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !q.trim()) return
            if (!lista) { directo.current = true; return } // todavía está buscando (lector de códigos USB)
            if (lista.length > 0) onElegir(lista[0])
            else onManual(q.trim())
            setQ('')
          }} />
        {HAY_ESCANER && <button type="button" className="sort-btn" onClick={() => setCamara(!camara)} aria-label="Escanear">📷 Escanear</button>}
        <button type="button" className="sort-btn" onClick={hablar} aria-label="Buscar por voz">{escuchando ? '🔴 Escuchando' : '🎤 Decirlo'}</button>
      </div>
      {camara && <Escaner onCerrar={() => setCamara(false)} onCodigo={(c) => { setCamara(false); directo.current = true; setQ(c) }} />}
      {error && <div className="error-state">Error: {error}</div>}
      {lista?.length === 0 && <p className="mg-nota">«{q.trim()}» no está en Contabilium. Podés agregarlo igual:</p>}
      {lista?.map((p) => (
        <button key={p.id} type="button" className="sort-btn mo-opcion" onClick={() => { onElegir(p); setQ('') }}>
          <span>{p.nombre} <span className="mg-sku mono">{p.codigo}</span></span><span className="mono">{pesos(p.precio)}</span>
        </button>
      ))}
      {q.trim() && (
        <button type="button" className="sort-btn mo-opcion" onClick={() => { onManual(q.trim()); setQ('') }}>
          <span>+ Agregar «{q.trim()}» y poner el precio a mano</span>{falta > 0 && <span className="mono">{pesos(falta / 100)}</span>}
        </button>
      )}
    </div>
  )
}

// Suma un producto: si ya estaba, aumenta la cantidad. El renglón genérico se saca (se vuelve a completar con lo que falte).
export const sumarProducto = (previos, p, cantidad = 1) => {
  const productos = previos.filter((x) => x.concepto !== GENERICO || x.id_concepto)
  const repetido = productos.findIndex((x) => x.id_concepto === p.id)
  if (repetido >= 0) return productos.map((x, k) => (k === repetido ? { ...x, cantidad: String((parseInt(x.cantidad, 10) || 0) + cantidad) } : x))
  return [...productos, { concepto: p.nombre || p.codigo, codigo: p.codigo, cantidad: String(cantidad), precio: String(p.precio || ''), iva: p.iva, id_concepto: p.id }]
}

// Pantalla completa: título y Volver arriba, los pasos a la izquierda y el resumen con el botón final a la derecha
// (en el celular, el resumen va abajo de los pasos). No se cierra con Escape ni tocando afuera: no se pierde lo cargado.
export function Pantalla({ titulo, detalle, onVolver, volver = 'Volver', bloqueada, aviso, resumen, children }) {
  useEffect(() => {
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previo }
  }, [])
  return (
    <div className="mp" role="dialog" aria-modal="true" aria-label={titulo}>
      <header className="mp-cabeza">
        <button type="button" className="sort-btn" onClick={onVolver} disabled={bloqueada}>← {volver}</button>
        <div><h2>{titulo}</h2>{detalle && <p>{detalle}</p>}</div>
      </header>
      <div className="mp-cuerpo">
        <div className="mp-pasos">{aviso}{children}</div>
        <aside className="mp-resumen">{resumen}</aside>
      </div>
    </div>
  )
}

// Un paso numerado. Cuando está completo, el número pasa a ser un tilde verde.
export function Paso({ n, titulo, ayuda, listo, children }) {
  return (
    <section className={`mp-paso ${listo ? 'listo' : ''}`}>
      <div className="mp-paso-titulo"><span className="mp-numero" aria-hidden="true">{listo ? '✓' : n}</span><div><h3>{titulo}</h3>{ayuda && <p>{ayuda}</p>}</div></div>
      {children}
    </section>
  )
}

export function Renglones({ items, setItems }) {
  const cambiar = (i, campo, valor) => setItems(items.map((x, k) => (k === i ? { ...x, [campo]: valor } : x)))
  if (items.length === 0) return <div className="mp-vacio">Todavía no cargaste ningún producto.</div>
  return (
    <div className="mp-tabla">
      <div className="mp-renglon mp-encabezado" aria-hidden="true"><span>Producto</span><span>Cantidad</span><span>Precio con IVA</span><span className="num">Subtotal</span><span /></div>
      {items.map((x, i) => (
        <div key={i} className="mp-renglon">
          <div className="mp-producto">
            <input className="search-input" aria-label="Producto" value={x.concepto} onChange={(e) => cambiar(i, 'concepto', e.target.value)} />
            <small>{x.id_concepto ? <><span className="mono">{x.codigo}</span> · producto de Contabilium</> : 'Cargado a mano, sin vincular a Contabilium'}</small>
          </div>
          <label><span className="mp-solo-cel">Cantidad</span><input className="search-input" aria-label="Cantidad" inputMode="numeric" value={x.cantidad} onChange={(e) => cambiar(i, 'cantidad', e.target.value.replace(/\D/g, ''))} /></label>
          <label><span className="mp-solo-cel">Precio con IVA</span><input className="search-input" aria-label="Precio con IVA" inputMode="decimal" placeholder="0" value={x.precio} onChange={(e) => cambiar(i, 'precio', e.target.value.replace(/[^\d.,]/g, ''))} /></label>
          <div className="num mp-subtotal"><span className="mp-solo-cel">Subtotal</span><strong className="mono">{pesos((centavos(x.precio) * (parseInt(x.cantidad, 10) || 0)) / 100)}</strong></div>
          <button type="button" className="sort-btn mo-quitar" aria-label="Quitar" title="Quitar" onClick={() => setItems(items.filter((_, k) => k !== i))}>✕</button>
        </div>
      ))}
    </div>
  )
}
