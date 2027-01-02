import { useEffect, useState } from 'react'
import Codigo from './Codigo.jsx'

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

// El dibujo de Fiat y qué número buscar en él. numeros: [{ numero, ref, lamina, lado, aplica, fiat }]
export default function LaminaFiat({ titulo, numeros, laminas, onCerrar }) {
  const codigos = [...new Set(numeros.map((n) => n.lamina))].filter((c) => laminas.some((l) => l.codigo === c))
  const [codigo, setCodigo] = useState(codigos[0])
  const lamina = laminas.find((l) => l.codigo === codigo)
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
  return (
    <div className="pl-fondo" role="dialog" aria-modal="true" aria-label={`Lámina: ${titulo}`} onClick={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="pl-caja">
        <div className="pl-cab">
          <h3>{titulo}</h3>
          <button type="button" className="sort-btn" onClick={onCerrar} autoFocus>Cerrar</button>
        </div>
        {codigos.length > 1 && <div className="pf-modos">{codigos.map((c, i) => <button key={c} type="button" className={`sort-btn ${c === codigo ? 'active-outline' : ''}`} onClick={() => setCodigo(c)}>Lámina {i + 1}</button>)}</div>}
        <ul className="pl-lista">
          {numeros.filter((n) => n.lamina === codigo).map((n) => <li key={n.numero}><span className="pl-ref" title="Número en el dibujo">{n.ref}</span><QueEs n={n} /><Codigo>{n.numero}</Codigo></li>)}
        </ul>
        <div className="pl-dibujo">{lamina ? <img src={lamina.imagen} alt={`Despiece ${codigo}`} /> : <p className="pf-nada">Fiat no tiene el dibujo de esta pieza.</p>}</div>
      </div>
    </div>
  )
}
