// Tarefa 8.1 · todo botão só com ícone tem aria-label (design-estudio: botões só com ícone acessíveis).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.resolve(__dirname, '../../frontend/src')

// Lista todos os .vue de uma pasta, em profundidade.
function listar_vues(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = path.join(pasta, nome)
    if (statSync(caminho).isDirectory()) return listar_vues(caminho)
    return nome.endsWith('.vue') ? [caminho] : []
  })
}

// Extrai as tags de abertura <v-btn ...> (podem ocupar várias linhas).
function tags_v_btn(fonte: string): string[] {
  return fonte.match(/<v-btn\b[^>]*>/g) ?? []
}

describe('botões com ícone', () => {
  it('todo v-btn com icon tem aria-label', () => {
    const falhas: string[] = []

    for (const arquivo of listar_vues(raiz)) {
      const fonte = readFileSync(arquivo, 'utf-8')
      for (const tag of tags_v_btn(fonte)) {
        const tem_icone = /\s:?icon(?=[\s=/>])/.test(tag)
        const tem_rotulo = /\s:?aria-label(?=[\s=/>])/.test(tag)
        if (tem_icone && !tem_rotulo) {
          falhas.push(`${path.relative(raiz, arquivo)}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`)
        }
      }
    }

    expect(falhas).toEqual([])
  })
})
