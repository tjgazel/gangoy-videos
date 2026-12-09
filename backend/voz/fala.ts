// Fala: remove rubricas de diálogo ("— disse ela, baixinho.") para que só o texto falado vá ao TTS.
const VERBOS = 'disse|falou|perguntou|respondeu|gritou|sussurrou|murmurou|exclamou|contou|pediu|explicou|continuou|completou|retrucou'
const CORTE = new RegExp(String.raw`\s*(?:[—–]\s*|,\s*)(?=(?:${VERBOS})(?![\p{L}]))[\s\S]*$`, 'iu')
const INICIO = /^(["“‘'«]\s*)?(?:[—–]|-\s)[\s—–-]*/
const FECHA_ASPAS = /["”’'»]$/

export function limpar_rubrica(texto: string): string {
  let t = texto.trim()
  if (!t) return ''
  const inicio = INICIO.exec(t)
  const abriu_aspas = !!inicio?.[1]
  if (inicio) t = t.slice(inicio[0].length)
  // Rubrica que continua de uma cena anterior ("— com os olhos brilhando. — Foi o seu avô…"): depois do
  // travessão inicial, um trecho em minúscula seguido de outro travessão é narração, não fala.
  const continuacao = inicio ? /^\p{Ll}[^—–]*[—–]\s*/u.exec(t) : null
  if (continuacao) t = t.slice(continuacao[0].length)
  const antes_corte = t
  t = t.replace(CORTE, '')
  // Sem rubrica removida, a fala fica como veio (só os espaços são normalizados): um trecho de narração
  // que termina em vírgula continua terminando em vírgula.
  if (!inicio && t === antes_corte) return t.replace(/\s+/g, ' ').trim()
  t = t.replace(/\s+/g, ' ').trim()
  if (abriu_aspas) t = t.replace(FECHA_ASPAS, '').trim()
  t = t.replace(/[\s,—–-]+$/, '')
  if (!t) return ''
  if (!/[.!?…]$/.test(t)) t += '.'
  return t
}
