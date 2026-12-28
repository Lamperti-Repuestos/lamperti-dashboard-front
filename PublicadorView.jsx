import { useEffect, useRef, useState } from 'react'
import { apiFetch } from './api.js'

const EJEMPLO = `SKU123
SKU456\t5
SKU789\t2\t18500\thttps://ejemplo.com/foto.jpg\tFiltro de aceite Fram PH5796`

const COLORES = {
  listo: 'var(--ok)',
  publicado: 'var(--ok)',
  simulado: 'var(--info)',
  error: 'var(--alerta)',
}

// Una fila por línea: SKU [cantidad] [precio] [foto] [título]. Separador: tab, ; o coma
// (tab = pegado directo desde Excel). Lo que falta lo completa Contabilium.
function parsearTexto(texto) {
  return texto
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((linea) => {
      const [sku, cant, precio, foto, titulo] = linea.split(/\t|;|,/).map((x) => x.trim())
      const cantidad = cant ? parseInt(cant, 10) : null
      const p = precio ? parseFloat(precio.replace(',', '.')) : null
      return {
        sku,
        cantidad: Number.isNaN(cantidad) ? null : cantidad,
        precio: Number.isNaN(p) ? null : p,
        fotos: foto ? [foto] : [],
        titulo: titulo || null,
      }
    })
    .filter((f) => f.sku)
}

// Solo lectura: muestra cómo guarda Contabilium productos o combos que ya existen.
function FichaContabilium({ onUnauthorized, inp }) {
  const [codigos, setCodigos] = useState('')
  const [texto, setTexto] = useState('')
  const [cargando, setCargando] = useState(false)
  const [copiado, setCopiado] = useState(false)

  const consultar = async (e) => {
    e.preventDefault()
    const lista = codigos.split(/[,;\n]/).map((c) => c.trim()).filter(Boolean).slice(0, 4)
    if (!lista.length) return
    setCargando(true)
    setCopiado(false)
    const salida = []
    for (const codigo of lista) {
      try {
        const res = await apiFetch(`/publicador/contabilium/ficha?codigo=${encodeURIComponent(codigo)}`, {}, onUnauthorized)
        const d = await res.json()
        salida.push(res.ok ? d : { codigo, error: d.detail || `Error ${res.status}` })
      } catch (err) {
        salida.push({ codigo, error: err.message })
      }
    }
    setTexto(JSON.stringify(salida, null, 2))
    setCargando(false)
  }

  const copiar = () => navigator.clipboard.writeText(texto).then(() => setCopiado(true)).catch(() => {})

  return (
    <details style={{ marginTop: 24 }}>
      <summary style={{ cursor: 'pointer', color: 'var(--gray-muted)' }}>Ver cómo guarda Contabilium un producto (solo lectura)</summary>
      <form onSubmit={consultar} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
        <input value={codigos} onChange={(e) => setCodigos(e.target.value)} aria-label="Códigos SKU"
          placeholder="Hasta 4 SKU separados por coma" style={{ ...inp, width: 340, maxWidth: '100%' }} />
        <button className="sort-btn" type="submit" disabled={cargando || !codigos.trim()}>{cargando ? 'Consultando…' : 'Consultar'}</button>
        {texto && <button className="sort-btn" type="button" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar todo'}</button>}
      </form>
      {texto && <pre style={{ ...inp, maxHeight: 360, overflow: 'auto', fontSize: 12, padding: 10 }}>{texto}</pre>}
    </details>
  )
}

const plataExacta = (n) => Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' })

function TablaCampos({ campos, encabezado = 'Mandé' }) {
  const ver = (v) => (v === null || v === '' || v === undefined ? 'vacío' : String(v))
  return (
    <div className="hist-tabla-wrap">
      <table className="hist-tabla">
        <thead><tr><th>Campo</th><th>{encabezado}</th><th>Quedó guardado</th><th>Resultado</th></tr></thead>
        <tbody>
          {campos.map((c) => (
            <tr key={c.campo}>
              <td>{c.nombre}</td>
              <td style={{ wordBreak: 'break-all' }}>{ver(c.enviado)}</td>
              <td style={{ wordBreak: 'break-all' }}>{ver(c.guardado)}</td>
              <td><span className={`hist-chip ${c.ok ? 'fc' : 'nc'}`}>{c.ok ? 'Bien' : 'Se perdió'}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Crea UN producto de prueba en Contabilium y muestra qué campos quedaron guardados.
function PruebaAlta({ onUnauthorized, simulacion }) {
  const [confirmando, setConfirmando] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState(null)

  const probar = async () => {
    setConfirmando(false)
    setCargando(true)
    setError(null)
    setResultado(null)
    try {
      const res = await apiFetch('/publicador/contabilium/prueba-alta', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      }, onUnauthorized)
      const d = await res.json()
      if (!res.ok) throw new Error(d.detail || `Error ${res.status}`)
      setResultado(d)
    } catch (e) {
      setError(e.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <details style={{ marginTop: 12 }}>
      <summary style={{ cursor: 'pointer', color: 'var(--gray-muted)' }}>Probar alta en Contabilium (un producto)</summary>
      <p style={{ fontSize: 14 }}>
        Crea <strong>PRUEBA-MIGUELITO</strong> sin stock, con imagen, proveedor Expoyer y observaciones. Después le cambia el precio y revisa si se perdió algo.
        {simulacion ? ' Contabilium está en modo simulación: no se va a crear nada.' : ' Se crea en tu cuenta real: después borralo desde Contabilium.'}
      </p>
      {!confirmando && <button className="sort-btn" onClick={() => setConfirmando(true)} disabled={cargando}>{cargando ? 'Probando…' : 'Probar alta'}</button>}
      {confirmando && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong>¿Crear el producto de prueba?</strong>
          <button className="scan-btn" onClick={probar}>Sí, crear</button>
          <button className="revert-btn" onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      )}
      {error && <div role="alert" style={{ color: 'var(--alerta)', marginTop: 8 }}>{error}</div>}
      {resultado?.simulado && <p>Simulación: no se creó nada. Falta poner CONTABILIUM_DRY_RUN en false para probar de verdad.</p>}
      {resultado && !resultado.simulado && (
        <>
          <h3 style={{ margin: '14px 0 6px', fontSize: 15 }}>1. Al crearlo</h3>
          <TablaCampos campos={resultado.campos} />
          <h3 style={{ margin: '14px 0 6px', fontSize: 15 }}>2. Al cambiarle el precio</h3>
          {resultado.cambio_precio?.error
            ? <div role="alert" style={{ color: 'var(--alerta)' }}>No se pudo cambiar (HTTP {resultado.cambio_precio.http}): {resultado.cambio_precio.error}</div>
            : <TablaCampos campos={resultado.cambio_precio?.campos || []} encabezado="Tenía que quedar" />}
        </>
      )}
    </details>
  )
}

// Solo lectura: los precios que informa Expoyer de un producto.
function PreciosExpoyer({ onUnauthorized, inp }) {
  const [codigo, setCodigo] = useState('')
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState(null)

  const buscar = async (e) => {
    e.preventDefault()
    setError(null)
    setDatos(null)
    try {
      const res = await apiFetch(`/publicador/expoyer/precios?codigo=${encodeURIComponent(codigo.trim())}`, {}, onUnauthorized)
      const d = await res.json()
      if (!res.ok) throw new Error(d.detail || `Error ${res.status}`)
      setDatos(d)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <details style={{ marginTop: 12 }}>
      <summary style={{ cursor: 'pointer', color: 'var(--gray-muted)' }}>Ver precios de Expoyer (solo lectura)</summary>
      <form onSubmit={buscar} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
        <input value={codigo} onChange={(e) => setCodigo(e.target.value)} aria-label="Código de Expoyer" placeholder="Ej: 1081571" style={{ ...inp, width: 220 }} />
        <button className="sort-btn" type="submit" disabled={!codigo.trim()}>Buscar</button>
      </form>
      {error && <div role="alert" style={{ color: 'var(--alerta)' }}>{error}</div>}
      {datos && (
        <>
          <p style={{ margin: '0 0 8px' }}><strong>{datos.codigo_comercial}</strong> · {datos.descripcion}</p>
          <div className="hist-tabla-wrap">
            <table className="hist-tabla">
              <thead><tr><th>Precio</th><th className="num">Como viene</th><th className="num">Sumándole IVA</th></tr></thead>
              <tbody>{datos.precios.map((p) => <tr key={p.campo}><td>{p.campo}</td><td className="num">{plataExacta(p.valor)}</td><td className="num">{plataExacta(p.mas_iva)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
    </details>
  )
}

export default function PublicadorView({ onUnauthorized }) {
  const [status, setStatus] = useState(null)
  const [texto, setTexto] = useState('')
  const [factor, setFactor] = useState('1')
  const [filas, setFilas] = useState([])
  const [progreso, setProgreso] = useState(null) // { hechos, total, tipo }
  const [error, setError] = useState(null)
  const timer = useRef(null)

  useEffect(() => {
    apiFetch('/publicador/status', {}, onUnauthorized)
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus)
      .catch(() => {})
    return () => clearInterval(timer.current)
  }, [])

  const ocupado = progreso !== null

  const seguirJob = (jobId) => {
    clearInterval(timer.current)
    timer.current = setInterval(async () => {
      try {
        const res = await apiFetch(`/publicador/jobs/${jobId}`, {}, onUnauthorized)
        if (!res.ok) throw new Error((await res.json()).detail || `Error ${res.status}`)
        const job = await res.json()
        setProgreso({ hechos: job.hechos, total: job.total, tipo: job.tipo })
        setFilas((prev) => (job.filas.length >= prev.length || job.terminado ? job.filas : prev))
        if (job.terminado) {
          clearInterval(timer.current)
          setProgreso(null)
          if (job.error) setError(job.error)
        }
      } catch (e) {
        clearInterval(timer.current)
        setProgreso(null)
        setError(e.message)
      }
    }, 1500)
  }

  const lanzar = async (path, body, tipo, cantidad) => {
    setError(null)
    setProgreso({ hechos: 0, total: cantidad, tipo })
    try {
      const res = await apiFetch(
        path,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
        onUnauthorized
      )
      if (!res.ok) throw new Error((await res.json()).detail || `Error ${res.status}`)
      const { job_id } = await res.json()
      if (tipo === 'preparar') setFilas([])
      seguirJob(job_id)
    } catch (e) {
      setProgreso(null)
      setError(e.message)
    }
  }

  const preparar = () => {
    const parsed = parsearTexto(texto)
    if (!parsed.length) return setError('Pegá al menos un SKU.')
    lanzar('/publicador/preparar', { filas: parsed, factor_precio: parseFloat(factor) || 1 }, 'preparar', parsed.length)
  }

  const publicar = () => {
    const pendientes = filas.filter((f) => f.estado !== 'publicado')
    if (!pendientes.length) return
    const real = status && !status.dry_run
    if (real && !window.confirm(`Se van a publicar/actualizar ${pendientes.length} publicaciones en Mercado Libre. ¿Seguir?`)) return
    lanzar('/publicador/publicar', { filas: pendientes }, 'publicar', pendientes.length)
    // Las ya publicadas quedan fuera de la próxima tanda; las volvemos a ver al terminar
    setFilas((prev) => prev.filter((f) => f.estado === 'publicado'))
  }

  const editar = (i, campo, valor) =>
    setFilas((prev) => prev.map((f, idx) => (idx === i ? { ...f, [campo]: valor } : f)))

  const listas = filas.filter((f) => f.estado === 'listo' || f.estado === 'error').length
  const conteo = (e) => filas.filter((f) => f.estado === e).length

  const inp = { width: '100%', boxSizing: 'border-box', padding: '4px 6px', border: '1px solid var(--gray-line)', borderRadius: 6, background: 'var(--card-bg)', color: 'var(--charcoal)' }

  return (
    <div>
      <h2>Publicador masivo</h2>
      <p style={{ color: 'var(--gray-muted)', marginTop: 0 }}>
        Pegá los SKUs del stock físico. Si el SKU está en Contabilium, ahí se toma nombre, precio y stock;
        si no está, completás título, precio y cantidad y se da de alta en Contabilium al publicar. Si ya está
        publicado en ML repone stock, y si no, lo crea. Antes de publicar, ML valida cada uno.
      </p>

      {status && status.dry_run && (
        <div style={{ background: 'var(--bg-aviso)', color: '#2E2E2E', padding: 10, borderRadius: 'var(--radius)', marginBottom: 12 }}>
          Modo de prueba: valida contra ML pero no publica nada.
        </div>
      )}
      {status && !status.contabilium_configurado && (
        <div style={{ background: 'var(--bg-faltante)', color: '#2E2E2E', padding: 10, borderRadius: 'var(--radius)', marginBottom: 12 }}>
          Contabilium no está conectado. Avisale a Tom.
        </div>
      )}

      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder={`Un producto por línea: SKU [cantidad] [precio] [foto] [título]\n\n${EJEMPLO}`}
        rows={7}
        style={{ ...inp, fontFamily: 'monospace', padding: 10 }}
        disabled={ocupado}
      />
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '10px 0' }}>
        <label>
          Multiplicador de precio{' '}
          <input value={factor} onChange={(e) => setFactor(e.target.value)} style={{ ...inp, width: 70 }} disabled={ocupado} />
        </label>
        <button className="sort-btn" onClick={preparar} disabled={ocupado || !texto.trim()}>
          1. Preparar y validar
        </button>
        <button className="sort-btn" onClick={publicar} disabled={ocupado || !listas}>
          2. {status && status.dry_run ? 'Validar de nuevo (prueba)' : `Publicar ${listas}`}
        </button>
      </div>

      {progreso && (
        <div style={{ margin: '8px 0' }}>
          {progreso.tipo === 'preparar' ? 'Consultando Contabilium y ML' : 'Publicando'}: {progreso.hechos}/{progreso.total}
          <div style={{ height: 6, background: 'var(--gray-line)', borderRadius: 3, marginTop: 4 }}>
            <div style={{ height: 6, width: `${(progreso.hechos / Math.max(progreso.total, 1)) * 100}%`, background: 'var(--info)', borderRadius: 3 }} />
          </div>
        </div>
      )}
      {error && <div style={{ color: 'var(--alerta)', margin: '8px 0' }}>{error}</div>}

      {filas.length > 0 && (
        <>
          <p>
            <strong>{filas.length}</strong> filas · {conteo('listo')} listas · {conteo('error')} con error
            {conteo('simulado') > 0 && ` · ${conteo('simulado')} simuladas`}
            {conteo('publicado') > 0 && ` · ${conteo('publicado')} publicadas`}
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--gray-line)' }}>
                  <th>Estado</th><th>SKU</th><th>Acción</th><th style={{ minWidth: 220 }}>Título</th>
                  <th>Cant.</th><th>Precio</th><th>Categoría</th><th style={{ minWidth: 180 }}>Foto (URL)</th><th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => {
                  // Si no está en Contabilium, todo es editable: ahí se completa lo que falta para darlo de alta
                  const crear = f.accion === 'crear' || f.en_contabilium === false
                  return (
                    <tr key={f.sku} style={{ borderBottom: '1px solid var(--gray-line)', verticalAlign: 'top' }}>
                      <td style={{ color: COLORES[f.estado], fontWeight: 600 }}>{f.estado}</td>
                      <td>{f.sku}{f.en_contabilium === false && <div style={{ fontSize: 12, color: 'var(--atencion)' }}>nuevo en Contabilium</div>}</td>
                      <td>{f.accion || '-'}</td>
                      <td><input style={inp} value={f.titulo || ''} disabled={!crear} maxLength={60} onChange={(e) => editar(i, 'titulo', e.target.value)} /></td>
                      <td><input style={{ ...inp, width: 60 }} type="number" min="0" value={f.cantidad ?? ''} onChange={(e) => editar(i, 'cantidad', e.target.value === '' ? null : parseInt(e.target.value, 10))} /></td>
                      <td><input style={{ ...inp, width: 90 }} type="number" min="0" value={f.precio ?? ''} disabled={!crear} onChange={(e) => editar(i, 'precio', e.target.value === '' ? null : parseFloat(e.target.value))} /></td>
                      <td><input style={{ ...inp, width: 100 }} value={f.categoria || ''} disabled={!crear} onChange={(e) => editar(i, 'categoria', e.target.value)} /></td>
                      <td><input style={inp} value={(f.fotos && f.fotos[0]) || ''} disabled={!crear} onChange={(e) => editar(i, 'fotos', e.target.value ? [e.target.value] : [])} /></td>
                      <td style={{ color: f.estado === 'error' ? 'var(--alerta)' : 'var(--gray-muted)' }}>
                        {f.mensaje}{' '}
                        {f.permalink && <a href={f.permalink} target="_blank" rel="noreferrer">ver</a>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <FichaContabilium onUnauthorized={onUnauthorized} inp={inp} />
      <PreciosExpoyer onUnauthorized={onUnauthorized} inp={inp} />
      {status && <PruebaAlta onUnauthorized={onUnauthorized} simulacion={status.contabilium_dry_run} />}
    </div>
  )
}
