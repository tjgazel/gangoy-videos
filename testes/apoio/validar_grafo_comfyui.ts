// imagem-real-por-cena · D8 · Validador de grafo ComfyUI contra a fixture de nós do core.
// Confere classe, entradas obrigatórias/desconhecidas, tipos literais e tipos das ligações.
import { readFileSync } from 'node:fs'
import path from 'node:path'

interface EsquemaNo {
  entradas: Record<string, string>
  saidas: string[]
}

const LITERAIS = new Set(['INT', 'FLOAT', 'STRING', 'COMBO'])

export function carregar_esquema_nos(): Record<string, EsquemaNo> {
  const bruto = JSON.parse(
    readFileSync(path.join(__dirname, '..', 'fixtures', 'comfyui_nos_core.json'), 'utf-8'),
  ) as Record<string, unknown>
  delete bruto._origem
  return bruto as Record<string, EsquemaNo>
}

function literal_valido(tipo: string, valor: unknown): boolean {
  if (tipo === 'INT') return typeof valor === 'number' && Number.isInteger(valor)
  if (tipo === 'FLOAT') return typeof valor === 'number' && Number.isFinite(valor)
  return typeof valor === 'string' // STRING e COMBO
}

// Devolve a lista de problemas (vazia = grafo válido).
export function validar_grafo_comfyui(
  grafo: Record<string, unknown>,
  esquema: Record<string, EsquemaNo> = carregar_esquema_nos(),
): string[] {
  const problemas: string[] = []
  const nos = grafo as Record<string, { class_type?: string; inputs?: Record<string, unknown> }>
  for (const [id, no] of Object.entries(nos)) {
    const def = no.class_type ? esquema[no.class_type] : undefined
    if (!def) {
      problemas.push(`nó ${id}: classe desconhecida "${no.class_type}"`)
      continue
    }
    const inputs = no.inputs ?? {}
    for (const nome of Object.keys(inputs)) {
      if (!(nome in def.entradas)) problemas.push(`nó ${id} (${no.class_type}): entrada desconhecida "${nome}"`)
    }
    for (const [nome, tipo] of Object.entries(def.entradas)) {
      if (!(nome in inputs)) {
        problemas.push(`nó ${id} (${no.class_type}): falta a entrada "${nome}"`)
        continue
      }
      const valor = inputs[nome]
      if (LITERAIS.has(tipo)) {
        if (!literal_valido(tipo, valor)) problemas.push(`nó ${id}: "${nome}" deveria ser ${tipo}`)
        continue
      }
      if (!Array.isArray(valor) || valor.length !== 2 || typeof valor[1] !== 'number') {
        problemas.push(`nó ${id}: "${nome}" deveria ser uma ligação [id, saída] do tipo ${tipo}`)
        continue
      }
      const origem = nos[String(valor[0])]
      const def_origem = origem?.class_type ? esquema[origem.class_type] : undefined
      if (!def_origem) {
        problemas.push(`nó ${id}: "${nome}" aponta para o nó inexistente ${valor[0]}`)
        continue
      }
      const tipo_saida = def_origem.saidas[valor[1]]
      if (tipo_saida !== tipo) {
        problemas.push(`nó ${id}: "${nome}" espera ${tipo}, mas ${valor[0]}.${valor[1]} entrega ${tipo_saida ?? 'nada'}`)
      }
    }
  }
  return problemas
}
