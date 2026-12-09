// estudio-base · 3.5 · Rotas novas (D4, D9; spec shell-workspace — "Rota raiz").
import { describe, expect, it } from 'vitest'
import { roteador } from '../../frontend/src/router'
import NovoProjeto from '../../frontend/src/telas/novo_projeto.vue'
import LayoutCanal from '../../frontend/src/telas/canal/layout_canal.vue'
import Inicio from '../../frontend/src/telas/inicio.vue'
import Canais from '../../frontend/src/telas/canais.vue'
import Modelos from '../../frontend/src/telas/modelos.vue'
import Jobs from '../../frontend/src/telas/jobs.vue'
import Referencias from '../../frontend/src/telas/referencias.vue'

async function destino(caminho: string): Promise<string> {
  await roteador.push(caminho)
  return roteador.currentRoute.value.fullPath
}

describe('rotas do estúdio', () => {
  it.each([
    ['/', '/inicio'],
    ['/jobs', '/fila'],
    ['/referencias', '/descobrir'],
    ['/projetos', '/canais'],
    ['/projetos/novo', '/canais'],
    ['/canais/x', '/canais/x/visao-geral'],
    ['/canais/x/inexistente', '/canais/x/visao-geral'],
  ])('%s redireciona para %s', async (de, para) => {
    expect(await destino(de)).toBe(para)
  })

  it('abas válidas do canal ficam no layout do canal', async () => {
    for (const aba of ['visao-geral', 'series', 'identidade', 'referencias']) {
      expect(await destino(`/canais/x/${aba}`)).toBe(`/canais/x/${aba}`)
      expect(roteador.currentRoute.value.matched.at(-1)?.components?.default).toBe(LayoutCanal)
    }
  })

  it('/canais/x/series/nova resolve para o wizard, não para o layout do canal', () => {
    const rota = roteador.resolve('/canais/x/series/nova')
    expect(rota.matched.at(-1)?.components?.default).toBe(NovoProjeto)
    expect(rota.params.id).toBe('x')
    expect(rota.meta.migalha).toEqual(['Canais', 'Nova série'])
  })

  it('telas novas e reaproveitadas com a migalha', () => {
    const casos: [string, unknown, string][] = [
      ['/inicio', Inicio, 'Início'],
      ['/canais', Canais, 'Canais'],
      ['/canais/x/series', LayoutCanal, 'Canais'],
      ['/fila', Jobs, 'Fila e GPU'],
      ['/descobrir', Referencias, 'Descobrir'],
      ['/modelos', Modelos, 'Modelos'],
    ]
    for (const [caminho, componente, migalha] of casos) {
      const rota = roteador.resolve(caminho)
      expect(rota.matched.at(-1)?.components?.default, caminho).toBe(componente)
      expect(rota.meta.migalha, caminho).toBe(migalha)
    }
  })

  it('/projetos/abc/plano continua resolvendo', () => {
    const rota = roteador.resolve('/projetos/abc/plano')
    expect(rota.name).toBe('aba-plano')
    expect(rota.params.id).toBe('abc')
  })
})
