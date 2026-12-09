// Todo botão só com ícone tem aria-label (design-estudio: botões só com ícone acessíveis).
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.resolve(__dirname, '../../../frontend/src')

// Lista todos os .tsx de uma pasta, em profundidade.
function listar_tsx(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = path.join(pasta, nome)
    if (statSync(caminho).isDirectory()) return listar_tsx(caminho)
    return nome.endsWith('.tsx') ? [caminho] : []
  })
}

// Extrai as tags de abertura <Button ...> (podem ocupar várias linhas e ter `=>` dentro).
function tags_button(fonte: string): string[] {
  return fonte.match(/<Button\b(?:=>|[^>])*>/g) ?? []
}

describe('botões com ícone', () => {
  it('todo Button com size="icon*" tem aria-label', () => {
    const falhas: string[] = []

    for (const arquivo of listar_tsx(raiz)) {
      const fonte = readFileSync(arquivo, 'utf-8')
      for (const tag of tags_button(fonte)) {
        const tem_icone = /\ssize=["{]\s*['"]?icon/.test(tag)
        const tem_rotulo = /\saria-label(?=[\s=/>])/.test(tag) || /\{\.\.\.[a-z_]+\}/i.test(tag)
        if (tem_icone && !tem_rotulo) {
          falhas.push(`${path.relative(raiz, arquivo)}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`)
        }
      }
    }

    expect(falhas).toEqual([])
  })
})
