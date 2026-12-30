import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'

// Productos y combos de Contabilium con el precio viejo respecto de Expoyer. Solo muestra: no cambia precios.

const plata = (n) => (n == null ? '—' : Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' }))
const fecha = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })
const fechaHora = (iso) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const pct = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${String(n).replace('.', ',')}%`)
const NOMBRE_CORTO = { 'EXPOYER S.A.': 'Expoyer', 'PEUGEOT CITROEN ARGENTINA S.A.': 'Peugeot Citroën', 'FIAT AUTO ARGENTINA S.A.': 'Fiat' }
const CAMBIO_GRANDE = 30

const PESTANIAS = [
  { id: 'viejo', texto: 'Precio viejo', cuenta: 'viejos' },
  { id: 'dudoso', texto: '¿Es el mismo producto?', cuenta: 'dudosos' },
  { id: 'combo_aumento', texto: 'Combos a revisar', cuenta: 'combos' },
  { id: 'no_encontrado', texto: 'No encontrados', cuenta: 'no_encontrados' },
]

const ORIGEN = { codigo_proveedor: 'del campo Código de proveedor', observaciones: 'de Observaciones', sku: 'es el mismo SKU' }

function descargarCsv(nombre, filas) {
  const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const url = URL.createObjectURL(new Blob([`\uFEFF${filas.map((f) => f.map(celda).join(';')).join('\n')}`], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  a.click()
  URL.revokeObjectURL(url)
}

export default function PreciosProveedorView({ onUnauthorized }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [pestania, setPestania] = useState('viejo')
  const [q, setQ] = useState('')
  const [limite, setLimite] = useState(100)
  const timer = useRef(null)
  const vivo = useRef(true)

  const cargar = () => {
    clearTimeout(timer.current)
    return apiFetch('/precios-proveedor', {}, onUnauthorized)
      .then(async (res) => {
        const d = await res.json()
        if (!res.ok) throw new Error(d.detail || 'Error')
        if (!vivo.current) return
        setData(d)
        setError(null)
        if (d.proceso.corriendo) timer.current = setTimeout(cargar, 4000)
      })
      .catch((e) => { if (vivo.current) setError(e.message) })
  }

  useEffect(() => {
    vivo.current = true
    cargar()
    return () => { vivo.current = false; clearTimeout(timer.current) }
  }, [])

  const revisar = () => apiFetch('/precios-proveedor/revisar', { method: 'POST' }, onUnauthorized)
    .then(async (res) => {
      if (!res.ok) throw new Error((await res.json()).detail || 'Error')
      return cargar()
    })
    .catch((e) => setError(e.message))

  const [confirmando, setConfirmando] = useState(null)
  const esElMismo = (fila) => {
    setConfirmando(fila.id)
    apiFetch(`/precios-proveedor/${fila.id}/es-el-mismo`, { method: 'POST' }, onUnauthorized).then((res) => (res.ok ? cargar() : null)).catch(() => {}).finally(() => setConfirmando(null))
  }
  const listo = (fila) => apiFetch(`/precios-proveedor/combos/${fila.id}/listo`, { method: 'POST' }, onUnauthorized)
    .then((res) => { if (!res.ok) throw new Error('No se pudo marcar el combo.'); return cargar() })
    .catch((e) => setError(e.message))

  if (!data) return error ? <div className="error-state">Error: {error}</div> : <div className="loading-state">Cargando…</div>

  const r = data.resumen
  const p = data.proceso
  const palabras = q.toLowerCase().split(/\s+/).filter(Boolean)
  const filas = data.filas
    .filter((f) => f.estado === pestania)
    .filter((f) => palabras.every((w) => `${f.nombre} ${f.sku} ${f.codigo} ${(f.piezas || []).map((x) => `${x.sku} ${x.nombre}`).join(' ')}`.toLowerCase().includes(w)))
    .sort((a, b) => Math.abs(b.dif_pct ?? 0) - Math.abs(a.dif_pct ?? 0) || String(a.nombre).localeCompare(String(b.nombre)))
  const visibles = filas.slice(0, limite)

  const exportar = () => descargarCsv(`precios-${pestania}.csv`, pestania === 'combo_aumento'
    ? [['SKU', 'Combo', 'Precio del combo', 'Suma de piezas hoy', 'Piezas'], ...filas.map((f) => [f.sku, f.nombre, String(f.precio_actual ?? '').replace('.', ','), String(f.precio_nuevo ?? '').replace('.', ','), f.piezas.map((x) => `${x.cantidad} x ${x.sku}`).join(' + ')])]
    : [['SKU', 'Producto', 'Proveedor', 'Código Expoyer', 'Precio en Contabilium', 'Precio que corresponde', 'Diferencia %'], ...filas.map((f) => [f.sku, f.nombre, NOMBRE_CORTO[f.proveedor] || f.proveedor, f.codigo, String(f.precio_actual ?? '').replace('.', ','), String(f.precio_nuevo ?? '').replace('.', ','), String(f.dif_pct ?? '').replace('.', ',')])])

  return (
    <div className="mg">
      <div>
        <h2 style={{ margin: '0 0 4px' }}>Precios desactualizados</h2>
        <p className="mg-nota">Compara Contabilium con el precio de hoy en Expoyer, para productos de Expoyer, Peugeot Citroën y Fiat. Solo muestra: no cambia ningún precio.</p>
      </div>

      <div className="controls" style={{ padding: 0 }}>
        <button className="scan-btn" onClick={revisar} disabled={p.corriendo}>{p.corriendo ? 'Revisando…' : 'Revisar ahora'}</button>
        <span className="mg-nota">{r.revisado_en ? `Última revisión: ${fechaHora(r.revisado_en)} · ${r.productos} productos` : 'Todavía no se hizo ninguna revisión.'}</span>
      </div>

      {error && <div className="error-state">Error: {error}</div>}
      {p.corriendo && (
        <div className="mg-aviso" role="status">{p.paso}{p.total > 0 ? `: ${p.hechos} de ${p.total}` : '…'} Podés cerrar la pantalla, sigue sola.</div>
      )}
      {p.error && !p.corriendo && <div className="mg-aviso" role="alert">⚠ La última revisión no terminó: {p.error}</div>}
      {p.sin_confirmar > 0 && (
        <div className="mg-aviso" role="alert">⚠ En {p.sin_confirmar} productos el precio calculado (costo × {String(data.factor).replace('.', ',')}) no coincide con ninguno de los que informa Expoyer. Comparalos con su web antes de usarlos.</div>
      )}

      {r.revisado_en && (
        <>
          <div className="controls" style={{ padding: 0 }}>
            <div className="tabs">
              {PESTANIAS.map((t) => (
                <button key={t.id} className={`tab ${pestania === t.id ? 'active' : ''}`} onClick={() => { setPestania(t.id); setLimite(100) }}>{t.texto} ({r[t.cuenta] ?? 0})</button>
              ))}
            </div>
            <input className="search-input" style={{ flex: '1 1 200px', maxWidth: 340 }} placeholder="Buscar producto o código…" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="sort-btn" onClick={exportar} disabled={!filas.length}>Descargar Excel</button>
          </div>
          {r.errores > 0 && <p className="mg-nota">{r.errores} productos no se pudieron consultar en Expoyer. Se reintentan en la próxima revisión.</p>}
          {pestania === 'combo_aumento' && <p className="mg-nota">Una pieza aumentó y el precio del combo no cambió desde entonces. Revisá el precio y tocá Listo, o cambialo en Contabilium y desaparece solo.</p>}
          {pestania === 'dudoso' && <p className="mg-nota">El código cargado en Contabilium existe en Expoyer, pero el nombre no se parece o el precio salta demasiado. Compará los dos nombres: si es el mismo, tocá «Es el mismo»; si no, corregí el código en Contabilium. Mientras tanto no cuentan como precio viejo.</p>}
          {pestania === 'no_encontrado' && <p className="mg-nota">Expoyer no tiene estos códigos. La macro los deja con el precio viejo sin avisar. Suele faltar el código en Observaciones.</p>}

          <div className="hist-tabla-wrap">
            <table className="hist-tabla mg-tabla">
              {pestania === 'combo_aumento' ? (
                <>
                  <thead><tr><th>Combo</th><th>Piezas</th><th className="num">Precio del combo</th><th className="num">Suma de piezas hoy</th><th></th></tr></thead>
                  <tbody>
                    {visibles.map((f) => (
                      <tr key={f.id}>
                        <td>{f.nombre}<div className="mg-sku mono">{f.sku}</div></td>
                        <td>{f.piezas.map((x) => (
                          <div key={x.sku}>{x.cantidad} × {x.nombre}{x.aumento_pct > 0 && x.aumento_en && <strong style={{ color: 'var(--alerta)' }}> {pct(x.aumento_pct)} el {fecha(x.aumento_en)}</strong>}</div>
                        ))}</td>
                        <td className="num">{plata(f.precio_actual)}</td>
                        <td className="num">{f.precio_nuevo == null ? <span title="Alguna pieza no es de estos proveedores o no se encontró">sin dato</span> : plata(f.precio_nuevo)}</td>
                        <td><button className="sort-btn" onClick={() => listo(f)}>Listo</button></td>
                      </tr>
                    ))}
                  </tbody>
                </>
              ) : (
                <>
                  <thead><tr><th>Producto</th><th>Proveedor</th><th className="num">En Contabilium</th>{pestania === 'dudoso' && <th>En Expoyer</th>}{pestania !== 'no_encontrado' && <><th className="num">{pestania === 'dudoso' ? 'Correspondería' : 'Corresponde'}</th><th className="num">Diferencia</th></>}{pestania === 'dudoso' && <th />}</tr></thead>
                  <tbody>
                    {visibles.map((f) => (
                      <tr key={f.id}>
                        <td>{f.nombre}<div className="mg-sku mono">{f.sku}</div>{pestania === 'viejo' && f.codigo && <div className="mg-sku">En Expoyer: {f.descripcion_proveedor || 'sin nombre'} · <span className="mono">{f.codigo}</span>{f.codigo_origen && ` (${ORIGEN[f.codigo_origen]})`}</div>}</td>
                        <td>{NOMBRE_CORTO[f.proveedor] || f.proveedor}</td>
                        <td className="num">{plata(f.precio_actual)}</td>
                        {pestania === 'dudoso' && <td>{f.descripcion_proveedor || 'Sin nombre'}<div className="mg-sku"><span className="mono">{f.codigo}</span>{f.codigo_origen && `, ${ORIGEN[f.codigo_origen]}`}</div></td>}
                        {pestania !== 'no_encontrado' && (
                          <>
                            <td className="num" style={{ fontWeight: 700 }}>{plata(f.precio_nuevo)}</td>
                            <td className="num" style={{ fontWeight: 700, color: f.dif_pct > 0 ? 'var(--alerta)' : 'var(--ok)' }}>
                              {pct(f.dif_pct)}{pestania === 'viejo' && Math.abs(f.dif_pct ?? 0) >= CAMBIO_GRANDE && <div className="mg-sku">revisar a mano</div>}
                            </td>
                          </>
                        )}
                        {pestania === 'dudoso' && <td><button className="sort-btn" disabled={confirmando === f.id} onClick={() => esElMismo(f)}>Es el mismo</button></td>}
                      </tr>
                    ))}
                  </tbody>
                </>
              )}
              {filas.length === 0 && <tbody><tr><td colSpan={7} style={{ color: 'var(--gray-muted)' }}>{q ? 'Nada coincide con la búsqueda.' : 'No hay nada para revisar.'}</td></tr></tbody>}
            </table>
          </div>
          {filas.length > limite && <button className="sort-btn mg-mas" onClick={() => setLimite(limite + 200)}>Ver más ({filas.length - limite} restantes)</button>}
        </>
      )}
    </div>
  )
}
