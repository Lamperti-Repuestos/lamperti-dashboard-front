import { useState } from 'react'
import { apiFetch } from './api.js'

// Prueba si Miguelito puede entrar a los proveedores (que="proveedores") o al posnet (que="clover"). Solo lee.
export default function ProbarConexiones({ que, onUnauthorized }) {
  const proveedores = que === 'proveedores'
  const [codigo, setCodigo] = useState('21153')
  const [resultado, setResultado] = useState(null)
  const [probando, setProbando] = useState(false)
  const [error, setError] = useState(null)
  const [copiado, setCopiado] = useState(false)

  const probar = () => {
    setProbando(true)
    setError(null)
    setCopiado(false)
    apiFetch(proveedores ? `/conexiones/proveedores?codigo_tecnorep=${encodeURIComponent(codigo.trim())}` : '/conexiones/clover', {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        setResultado(d)
      })
      .catch((e) => setError(e.message))
      .finally(() => setProbando(false))
  }
  const copiar = () => navigator.clipboard.writeText(JSON.stringify(resultado, null, 1)).then(() => setCopiado(true)).catch(() => setError('No se pudo copiar.'))

  return (
    <div className="mg">
      <p className="mg-nota">{proveedores ? 'Prueba si Miguelito puede leer los precios de Tecnorep y Cromosol. Solo mira: no compra nada.' : 'Prueba si Miguelito puede leer los cobros del posnet. Solo mira: no cobra ni factura nada.'}</p>
      <div className="controls" style={{ padding: 0 }}>
        {proveedores && <label className="mg-fecha">Código de Tecnorep
          <input className="search-input" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </label>}
        <button className="scan-btn" onClick={probar} disabled={probando || (proveedores && !codigo.trim())}>{probando ? 'Probando…' : 'Probar conexión'}</button>
        {resultado && <button className="sort-btn" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar datos'}</button>}
      </div>
      {error && <div className="error-state">Error: {error}</div>}
      {resultado && (
        <div className="hist-tabla-wrap">
          <table className="hist-tabla">
            <thead><tr><th>Conexión</th><th>Estado</th><th>Detalle</th></tr></thead>
            <tbody>
              {Object.entries(resultado).map(([nombre, r]) => (
                <tr key={nombre}><td>{nombre}</td><td><span className={`hist-chip ${r.ok ? 'fc' : 'nc'}`}>{r.ok ? 'Anda' : 'No anda'}</span></td><td style={{ whiteSpace: 'normal' }}>{r.detalle}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
