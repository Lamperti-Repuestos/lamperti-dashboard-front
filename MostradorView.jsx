import ProbarConexiones from './ProbarConexiones.jsx'

// Ventas de mostrador cobradas con el posnet (Clover). Por ahora solo la conexión: la lista de cobros para facturar se
// arma cuando se sepa cómo vienen los datos.
export default function MostradorView({ onUnauthorized }) {
  return (
    <div className="mg">
      <h2 className="section-title">Ventas de mostrador</h2>
      <p className="mg-nota">En preparación: acá van a aparecer los cobros del posnet para facturarlos con un toque. Primero hay que conectar Clover.</p>
      <ProbarConexiones que="clover" onUnauthorized={onUnauthorized} />
    </div>
  )
}
