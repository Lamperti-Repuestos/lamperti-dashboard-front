import { useEffect, useState } from 'react'
import Codigo from './Codigo.jsx'
import { useDatos } from './fichaComun.jsx'

// Qué es cada número: el lado si se sabe; si no, el nombre que le pone Fiat. Lo que sobra de "Aplica" (motor, versión) va aparte.
export function QueEs({ n }) {
  const frase = n.fiat.charAt(0).toUpperCase() + n.fiat.slice(1).toLowerCase()
  const resto = (n.aplica || '').replace(/\b(LADO|DER|IZQ|DERECH[OA]|IZQUIERD[OA])\b\.?/gi, '').replace(/\s+/g, ' ').trim()
  return (
    <span className="pf-quees">
      <strong>{n.lado ? `Lado ${n.lado === 'der' ? 'derecho' : 'izquierdo'}` : frase}</strong>
      {n.lado_por === 'descarte' && <small> (por descarte: Fiat no lo aclara)</small>}
      {resto && <small> {resto}</small>}
    </span>
  )
}

// El dibujo de Fiat con los números de una pieza resaltados. numeros: [{ numero, ref, lamina, aplica, fiat }]
export default function LaminaFiat({ titulo, numeros, laminas, auto, modelo, onCerrar, onUnauthorized }) {
  const codigos = [...new Set(numeros.map((n) => n.lamina))].filter((c) => laminas.some((l) => l.codigo === c))
  const [codigo, setCodigo] = useState(codigos[0])
  const lamina = laminas.find((l) => l.codigo === codigo)
  const { datos, error, cargando } = useDatos(`/presupuesto-fiat/lamina?auto=${auto}&modelo=${modelo}&codigo=${encodeURIComponent(codigo)}`, 3600, onUnauthorized)
  const deAca = numeros.filter((n) => n.lamina === codigo)
  const refs = new Set(deAca.map((n) => n.ref))
  const marcas = (datos?.marcas || []).filter((m) => refs.has(m.ref))
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
  // El círculo se dibuja en la escala de la lámina: así queda en su lugar en cualquier pantalla
  const radio = datos ? Math.max(datos.ancho, datos.alto) * 0.032 : 0
  return (
    <div className="pl-fondo" role="dialog" aria-modal="true" aria-label={`Lámina: ${titulo}`} onClick={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="pl-caja">
        <div className="pl-cab">
          <h3>{titulo}</h3>
          <button type="button" className="sort-btn" onClick={onCerrar} autoFocus>Cerrar</button>
        </div>
        {codigos.length > 1 && <div className="pf-modos">{codigos.map((c, i) => <button key={c} type="button" className={`sort-btn ${c === codigo ? 'active-outline' : ''}`} onClick={() => setCodigo(c)}>Lámina {i + 1}</button>)}</div>}
        <ul className="pl-lista">
          {deAca.map((n) => <li key={n.numero}><span className="pl-ref">{n.ref}</span><Codigo>{n.numero}</Codigo> <QueEs n={n} /></li>)}
        </ul>
        <div className="pl-dibujo">
          <img src={lamina.imagen} alt={`Despiece ${codigo}`} />
          {marcas.length > 0 && (
            <svg viewBox={`0 0 ${datos.ancho} ${datos.alto}`} aria-hidden="true">
              <defs><mask id="pl-mascara"><rect width="100%" height="100%" fill="white" />{marcas.map((m, i) => <circle key={i} cx={m.x * datos.ancho} cy={m.y * datos.alto} r={radio * 1.9} fill="black" />)}</mask></defs>
              <rect width="100%" height="100%" fill="white" opacity="0.45" mask="url(#pl-mascara)" />
              {marcas.map((m, i) => <circle key={i} className="pl-marca" cx={m.x * datos.ancho} cy={m.y * datos.alto} r={radio} strokeWidth={radio * 0.22} />)}
            </svg>
          )}
        </div>
        {cargando && <p className="pf-nota" role="status">Ubicando el número en el dibujo. La primera vez tarda unos segundos…</p>}
        {(error || (datos && !marcas.length)) && <p className="pf-aviso">No pude marcarlo. Buscá el número {[...refs].join(' o ')} en el dibujo.{error && ` (${error})`}</p>}
      </div>
    </div>
  )
}
