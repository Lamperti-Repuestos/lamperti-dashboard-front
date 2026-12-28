export const centavos = (texto) => Math.round((Number(String(texto).replace(',', '.')) || 0) * 100)
const cant = (x) => parseInt(x.cantidad, 10) || 0
export const sumar = (items) => items.reduce((t, x) => t + centavos(x.precio) * cant(x), 0)

// Cuando se redondea el total ("dejámelo en 50.000"), ajusta los precios para que la suma dé justo. Los deja en pesos
// enteros y el pico que no se puede repartir va a una sola unidad (si hace falta, separa una del renglón más caro).
export function repartir(items, total) {
  const suma = sumar(items)
  if (!suma || !total || suma === total) return items
  const nuevos = items.map((x) => {
    const c = Math.max(100, Math.round((centavos(x.precio) * total) / suma / 100) * 100)
    return { ...x, precio: String((centavos(x.precio) ? c : 0) / 100) }
  })
  const pico = total - sumar(nuevos)
  if (!pico) return nuevos
  const caros = nuevos.map((x, i) => i).sort((a, b) => centavos(nuevos[b].precio) - centavos(nuevos[a].precio))
  const i = caros.find((k) => cant(nuevos[k]) === 1 && centavos(nuevos[k].precio) + pico > 0) ?? caros.find((k) => centavos(nuevos[k].precio) + pico > 0)
  if (i == null) return items // montos muy chicos: se acomoda a mano
  const ajustado = { ...nuevos[i], cantidad: '1', precio: String((centavos(nuevos[i].precio) + pico) / 100) }
  if (cant(nuevos[i]) === 1) return nuevos.map((x, k) => (k === i ? ajustado : x))
  return nuevos.flatMap((x, k) => (k === i ? [{ ...x, cantidad: String(cant(x) - 1) }, ajustado] : [x]))
}
