// episodio-concluido-e-continuacao 1.6 · Memória dos episódios concluídos no prompt do bloco (D5).
import { describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { gerar_cenas_bloco, ler_episodio, montar_prompt_bloco, TETO_CENAS_PADRAO } from '../../../backend/roteiro/enredo'
import { memoria_ate } from '../../../backend/roteiro/memoria_episodio'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste } from '../../apoio/auxiliar_enredo'
import { aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

function plano(banco: DatabaseSync, id: string, n: number): void {
  for (let i = 1; i <= n; i++) {
    banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES (?, ?, ?, ?, ?)')
      .run(id, i, `Episódio ${i}`, `Resumo ${i}`, JSON.stringify(['Momento 1.']))
  }
  aprovar_pacotes_de_teste(banco, id)
}

function concluir(banco: DatabaseSync, id: string, numero: number, memoria: string | null): void {
  banco.prepare('UPDATE episodios SET concluido_em = ?, memoria = ? WHERE projeto_id = ? AND numero = ?').run(Date.now(), memoria, id, numero)
}

describe('episodio-concluido-e-continuacao 1.6 — memória no prompt do bloco', () => {
  it('bloco 1 do episódio 3: o prompt traz as memórias dos episódios 1 e 2, a do 1 antes da do 2', async () => {
    const tmp = banco_temporario()
    try {
      const id = projeto_de_teste(tmp.banco)
      plano(tmp.banco, id, 3)
      concluir(tmp.banco, id, 1, 'Lia chegou na ilha.')
      concluir(tmp.banco, id, 2, 'Lia achou o farol.')
      const { chat, pedidos } = chat_fake_fases({ episodios: episodios_fake(3), cenas_por_episodio: () => [{}] })
      pedidos.push({} as never) // pula a resposta do plano: a 1ª chamada do fake devolve o plano
      await gerar_cenas_bloco(tmp.banco, id, 3, 1, { chat })
      const prompt = pedidos[1].messages.map((m) => m.content).join('\n')
      expect(prompt).toContain('Memória da história (o que já aconteceu nos episódios anteriores):')
      const i1 = prompt.indexOf('Episódio 1: Lia chegou na ilha.')
      const i2 = prompt.indexOf('Episódio 2: Lia achou o farol.')
      expect(i1).toBeGreaterThan(-1)
      expect(i2).toBeGreaterThan(i1)
    } finally {
      tmp.fechar()
    }
  })

  it('memoria_ate ignora episódios não concluídos, sem memória ou de número >= n; sem nenhum devolve vazio', () => {
    const tmp = banco_temporario()
    try {
      const id = projeto_de_teste(tmp.banco)
      plano(tmp.banco, id, 4)
      expect(memoria_ate(tmp.banco, id, 3)).toBe('')
      tmp.banco.prepare('UPDATE episodios SET memoria = ? WHERE projeto_id = ? AND numero = 1').run('Sem concluir.', id)
      concluir(tmp.banco, id, 2, 'Dois.')
      concluir(tmp.banco, id, 3, 'Três.')
      expect(memoria_ate(tmp.banco, id, 3)).toBe('Episódio 2: Dois.')
      expect(memoria_ate(tmp.banco, id, 4)).toBe('Episódio 2: Dois.\n\nEpisódio 3: Três.')
    } finally {
      tmp.fechar()
    }
  })

  it('memórias somando 12.000: o trecho fica em até 8.000 e a do episódio n−1 vem inteira', () => {
    const tmp = banco_temporario()
    try {
      const id = projeto_de_teste(tmp.banco)
      plano(tmp.banco, id, 3)
      const m1 = 'a'.repeat(6000)
      const m2 = 'b'.repeat(6000)
      concluir(tmp.banco, id, 1, m1)
      concluir(tmp.banco, id, 2, m2)
      const t = memoria_ate(tmp.banco, id, 3)
      expect(t.length).toBeLessThanOrEqual(8000)
      expect(t).toContain(m2)
      expect(t).toContain('Episódio 2: ')
    } finally {
      tmp.fechar()
    }
  })

  it('sem concluídos o prompt é igual ao de antes (sem a seção)', () => {
    const tmp = banco_temporario()
    try {
      const id = projeto_de_teste(tmp.banco)
      plano(tmp.banco, id, 2)
      const projeto = obter_projeto(tmp.banco, id)!
      const ep = ler_episodio(tmp.banco, id, 2)!
      const ant = ler_episodio(tmp.banco, id, 1)
      const bloco = { numero: 1, total: 1, texto: 'Momento 1.', com_documento: false, falas_recentes: [], alvo_s: 60, limite_s: 90 }
      const sem = montar_prompt_bloco(projeto, [], ep, ant, bloco)
      const vazio = montar_prompt_bloco(projeto, [], ep, ant, bloco, TETO_CENAS_PADRAO, true, '')
      expect(vazio).toBe(sem)
      expect(sem).not.toContain('Memória da história')
      expect(memoria_ate(tmp.banco, id, 2)).toBe('')
      const com = montar_prompt_bloco(projeto, [], ep, ant, bloco, TETO_CENAS_PADRAO, true, 'Episódio 1: algo.')
      expect(com).toContain('Memória da história (o que já aconteceu nos episódios anteriores):\nEpisódio 1: algo.')
    } finally {
      tmp.fechar()
    }
  })
})
