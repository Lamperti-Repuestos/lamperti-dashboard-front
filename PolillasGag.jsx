import { useMemo } from 'react'

// Gag: las ventas del día, en polillas.
//   1 venta (carrito)                         = 1 polilla
//   cada producto extra de un multiproducto   = 1 polillita (la cría que se prendió de la grande)
// Se dibujan hasta MAX_GRANDES; si hay más, se avisa con "+N".
const MAX_GRANDES = 80
const MAX_CHICAS = 40

// numeritos repetibles (sin Math.random) para que no se reacomoden en cada render
const azar = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function Polilla({ size, style, className }) {
  return (
    <svg className={`polilla ${className || ''}`} style={style} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g className="polilla-ala-izq"><path d="M16 15 C9 5 1 8 2 15 C3 22 10 21 16 17Z" fill="#b7a48a" stroke="#6d5c45" strokeWidth="1" /><circle cx="8" cy="14" r="2" fill="#6d5c45" opacity=".55" /></g>
      <g className="polilla-ala-der"><path d="M16 15 C23 5 31 8 30 15 C29 22 22 21 16 17Z" fill="#b7a48a" stroke="#6d5c45" strokeWidth="1" /><circle cx="24" cy="14" r="2" fill="#6d5c45" opacity=".55" /></g>
      <ellipse cx="16" cy="17" rx="1.8" ry="6.5" fill="#6d5c45" />
      <path d="M15 10 Q12 4 9 4 M17 10 Q20 4 23 4" stroke="#6d5c45" strokeWidth="1" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export default function PolillasGag({ ventas, productosExtra }) {
  const grandes = Math.min(ventas, MAX_GRANDES)
  const chicas = Math.min(Math.max(productosExtra, 0), MAX_CHICAS)

  const bichos = useMemo(() => {
    const lista = []
    for (let i = 0; i < grandes; i++) lista.push({ k: `g${i}`, size: 26, i, chica: false })
    for (let i = 0; i < chicas; i++) lista.push({ k: `c${i}`, size: 15, i: i + 500, chica: true })
    return lista
  }, [grandes, chicas])

  return (
    <div className="polillas" role="img" aria-label={`${ventas} ventas son ${ventas} polillas y ${productosExtra} polillitas`}>
      <div className="polillas-cielo">
        {bichos.map((b) => (
          <Polilla
            key={b.k}
            size={b.size}
            className="polilla-vuela"
            style={{
              left: `${3 + azar(b.i, 1) * 90}%`,
              top: `${4 + azar(b.i, 2) * 78}%`,
              animationDelay: `${(azar(b.i, 3) * 3).toFixed(2)}s`,
              animationDuration: `${(2.4 + azar(b.i, 4) * 2.4).toFixed(2)}s`,
            }}
          />
        ))}
      </div>
      <div className="polillas-leyenda">
        🦋 <strong>{ventas}</strong> {ventas === 1 ? 'polilla' : 'polillas'}
        {productosExtra > 0 && <> + <strong>{productosExtra}</strong> {productosExtra === 1 ? 'polillita' : 'polillitas'}</>}
        {ventas > MAX_GRANDES && <> (dibujé {MAX_GRANDES}, el resto se fue volando)</>}
      </div>
      <div className="polillas-regla">1 venta = 1 polilla · cada producto extra de un multiproducto = 1 polillita</div>
    </div>
  )
}
