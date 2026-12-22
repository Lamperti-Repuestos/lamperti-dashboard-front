// Búsqueda y comandos por voz, compartido por Control Embalaje y Para separar.
// Comandos:
//   "traer colecta" / "traer flex" / "traer todos"   -> cambia el filtro de envío
//   "<búsqueda> marcar" / "marcar segundo" / "marcar el tres" / "<búsqueda> marcar todos"
//   cualquier otra cosa                               -> se usa como búsqueda

export function extraerComandoFiltro(textoOriginal, tipos = ['colecta', 'flex']) {
  const texto = textoOriginal.toLowerCase().trim()
  if (/^(traer|mostrar)\s+todos?$/.test(texto)) return 'todos'
  return tipos.find((t) => new RegExp(`^(traer|mostrar)\\s+${t}$`).test(texto)) || null
}

export function extraerComandoMarcar(textoOriginal) {
  const texto = textoOriginal.toLowerCase().trim()
  const patrones = [
    { patron: /\s*marca(r)?(los)?\s+todos?$/, indice: 'todos' },
    { patron: /\s*marca(r)?(lo)?\s*(el\s+)?(primero|uno)?$/, indice: 0 },
    { patron: /\s*marca(r)?\s+(el\s+)?(segundo|dos)$/, indice: 1 },
    { patron: /\s*marca(r)?\s+(el\s+)?(tercero|tres)$/, indice: 2 },
  ]
  for (const { patron, indice } of patrones) {
    const m = texto.match(patron)
    if (m && m.index !== undefined) {
      return { busqueda: texto.slice(0, m.index).trim(), indice }
    }
  }
  return null
}

export function hablar(texto) {
  if (!window.speechSynthesis) return
  const utter = new SpeechSynthesisUtterance(texto)
  utter.lang = 'es-AR'
  window.speechSynthesis.speak(utter)
}

// Escucha UNA frase. Devuelve false si el navegador no tiene reconocimiento de voz.
export function escucharUnaVez({ onTexto, onEscuchando }) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SpeechRecognition) return false
  const recognition = new SpeechRecognition()
  recognition.lang = 'es-AR'
  recognition.interimResults = false
  recognition.maxAlternatives = 1
  recognition.onstart = () => onEscuchando(true)
  recognition.onend = () => onEscuchando(false)
  recognition.onerror = () => onEscuchando(false)
  recognition.onresult = (event) => onTexto(event.results[0][0].transcript)
  recognition.start()
  return true
}
