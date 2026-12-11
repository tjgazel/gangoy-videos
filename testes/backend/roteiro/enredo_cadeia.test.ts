// episodios-e-documento · 4.4 · 4.10 · resumo-geral-aprovado 1.2 · Jobs em cadeia (D2/D9): `gerar_enredo`
// só grava o plano (nenhum episódio é enfileirado); cada bloco, ao concluir, enfileira só o bloco seguinte
// do mesmo episódio. Quem enfileira um episódio é a aprovação/rota de gerar episódio (aqui, `enfileirar_episodio`).
//  - Plano: o job de enredo grava o plano e não cria cenas nem jobs `gerar_cenas_episodio`
//  - Cadeia completa: 2 episódios × 2 momentos × 3 cenas, gerando o episódio 1 → 6 cenas do episódio 1 (ordem 1..6),
//    jobs ep_1_b1 e ep_1_b2, nenhum job do episódio 2
//  - Mais de 30 cenas: 3 episódios gerados um depois do outro, 20 cenas cada → num_cenas 60
//  - Erro num bloco: a cadeia para, o job do bloco fica em erro e o que já foi gravado fica intacto
// Executor real + registro real de manipuladores, com o Ollama fake de duas fases.
import { describe, expect, it } from 'vitest'
import { criar_executor, type ExecutorJobs } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import { enfileirar_enredo, enfileirar_episodio } from '../../../backend/roteiro/job_enredo'
import { gerar_cenas_bloco, listar_cenas, type FuncaoChatOllama } from '../../../backend/roteiro/enredo'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { obter_projeto } from '../../../backend/projetos/projetos'
import type { DatabaseSync } from 'node:sqlite'
import { banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacote_de_teste, aprovar_pacotes_de_teste } from '../../apoio/pacote_aprovado'

function montar(chat: FuncaoChatOllama): { tmp: BancoTemporario; executor: ExecutorJobs; projeto_id: string } {
  const tmp = banco_temporario()
  const projeto_id = projeto_de_teste(tmp.banco)
  let executor: ExecutorJobs | null = null
  const manipuladores = criar_manipuladores({
    banco: tmp.banco,
    relogio: relogio_real,
    url_ollama: 'http://127.0.0.1:1',
    chat,
    obter_executor: () => executor!,
  })
  executor = criar_executor({ banco: tmp.banco, relogio: relogio_real, manipuladores, gpus: [] })
  return { tmp, executor, projeto_id }
}

const tres_cenas = () => [{}, {}, {}]

// Enfileira o episódio n (bloco 1) e espera os blocos em cadeia; devolve os jobs do episódio em ordem.
async function gerar_episodio(executor: ExecutorJobs, banco: DatabaseSync, projeto_id: string, n: number) {
  aprovar_pacote_de_teste(banco, projeto_id, n)
  const jobs = [await executor.aguardar(enfileirar_episodio(executor, projeto_id, n).id)]
  const vistos = new Set([jobs[0].id])
  for (let k = 2; jobs[jobs.length - 1].status === 'concluido'; k++) {
    const proximo = listar_jobs(banco).find((j) => j.referencia === `enredo:${projeto_id}:ep_${n}_b${k}` && !vistos.has(j.id))
    if (!proximo) break
    vistos.add(proximo.id)
    jobs.push(await executor.aguardar(proximo.id))
  }
  return jobs
}

describe('episodios-e-documento 4.10 — enredo em cadeia por bloco', () => {
  it('Job de enredo concluído: plano gravado, nenhuma cena e nenhum job gerar_cenas_episodio', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(2), cenas_por_episodio: tres_cenas })
    const { tmp, executor, projeto_id } = montar(chat)
    try {
      const final = await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      expect(final.status).toBe('concluido')
      expect(final.referencia).toBe(`enredo:${projeto_id}:final`)
      const linhas = tmp.banco.prepare('SELECT numero FROM episodios WHERE projeto_id = ? ORDER BY numero').all(projeto_id) as Array<{ numero: number }>
      expect(linhas.map((l) => l.numero)).toEqual([1, 2])
      expect(listar_cenas(tmp.banco, projeto_id)).toHaveLength(0)
      expect(listar_jobs(tmp.banco).filter((j) => j.nome === 'gerar_cenas_episodio')).toHaveLength(0)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('Último bloco do episódio 1 num plano de 2 episódios devolve proximo nulo (nunca o episódio 2)', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(2), cenas_por_episodio: tres_cenas })
    const { tmp, executor, projeto_id } = montar(chat)
    try {
      await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      aprovar_pacotes_de_teste(tmp.banco, projeto_id)
      const deps = { chat }
      expect(await gerar_cenas_bloco(tmp.banco, projeto_id, 1, 1, deps)).toEqual({ cenas: 3, proximo: { episodio: 1, bloco: 2 } })
      expect(await gerar_cenas_bloco(tmp.banco, projeto_id, 1, 2, deps)).toEqual({ cenas: 3, proximo: null })
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('Cadeia completa: 2 episódios × 2 momentos × 3 cenas, gerando o episódio 1 → 6 cenas do episódio 1, sem job do 2', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(2), cenas_por_episodio: tres_cenas })
    const { tmp, executor, projeto_id } = montar(chat)
    try {
      await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      const jobs = await gerar_episodio(executor, tmp.banco, projeto_id, 1)
      expect(jobs.map((j) => j.referencia)).toEqual([`enredo:${projeto_id}:ep_1_b1`, `enredo:${projeto_id}:ep_1_b2`])
      expect(jobs.every((j) => j.status === 'concluido')).toBe(true)
      expect(jobs.every((j) => j.nome === 'gerar_cenas_episodio' && j.prioridade === 'interativo' && j.gpu === null)).toBe(true)
      expect(JSON.parse(jobs[0].parametros ?? 'null')).toEqual({ projeto_id, episodio: 1, bloco: 1 })
      expect(JSON.parse(jobs[1].parametros ?? 'null')).toEqual({ projeto_id, episodio: 1, bloco: 2 })
      const cenas = listar_cenas(tmp.banco, projeto_id)
      expect(cenas.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5, 6])
      expect(cenas.every((c) => c.episodio === 1)).toBe(true)
      expect(obter_projeto(tmp.banco, projeto_id)?.num_cenas).toBe(6)
      const refs = listar_jobs(tmp.banco).map((j) => j.referencia)
      expect(refs.some((x) => x?.startsWith(`enredo:${projeto_id}:ep_2`))).toBe(false)
      expect(refs.filter((x) => x?.startsWith(`enredo:${projeto_id}:ep_`))).toHaveLength(2)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('Mais de 30 cenas: 3 episódios enfileirados um depois do outro, 20 cenas cada → num_cenas 60', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(3), cenas_por_episodio: () => Array.from({ length: 10 }, () => ({})) })
    const { tmp, executor, projeto_id } = montar(chat)
    try {
      await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      for (const n of [1, 2, 3]) {
        const jobs = await gerar_episodio(executor, tmp.banco, projeto_id, n)
        expect(jobs).toHaveLength(2)
        expect(jobs.every((j) => j.status === 'concluido')).toBe(true)
      }
      const cenas = listar_cenas(tmp.banco, projeto_id)
      expect(cenas.map((c) => c.ordem)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1))
      expect(cenas.map((c) => c.episodio)).toEqual(Array.from({ length: 60 }, (_, i) => Math.floor(i / 20) + 1))
      expect(obter_projeto(tmp.banco, projeto_id)?.num_cenas).toBe(60)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('Erro no bloco 2 do episódio 1: a cadeia para e o bloco 1 fica intacto', async () => {
    const fases = chat_fake_fases({ episodios: episodios_fake(2), cenas_por_episodio: tres_cenas })
    let chamadas = 0
    const chat: FuncaoChatOllama = async (pedido, signal) => {
      chamadas++
      // 1ª: plano; 2ª: ep 1 bloco 1; 3ª e 4ª (nova tentativa, 4.7): ep 1 bloco 2 → resposta sem `cenas`.
      if (chamadas === 3 || chamadas === 4) return { message: { role: 'assistant', content: JSON.stringify({ ok: true }) } }
      return fases.chat(pedido, signal)
    }
    const { tmp, executor, projeto_id } = montar(chat)
    try {
      const final = await executor.aguardar(enfileirar_enredo(executor, projeto_id).id)
      const jobs = [final, ...(await gerar_episodio(executor, tmp.banco, projeto_id, 1))]
      expect(jobs.map((j) => [j.referencia, j.status])).toEqual([
        [`enredo:${projeto_id}:final`, 'concluido'],
        [`enredo:${projeto_id}:ep_1_b1`, 'concluido'],
        [`enredo:${projeto_id}:ep_1_b2`, 'erro'],
      ])
      expect(jobs[2].mensagem).toBeTruthy()
      expect(listar_jobs(tmp.banco).some((j) => j.referencia === `enredo:${projeto_id}:ep_2_b1`)).toBe(false)
      const cenas = listar_cenas(tmp.banco, projeto_id)
      expect(cenas.map((c) => [c.ordem, c.episodio])).toEqual([[1, 1], [2, 1], [3, 1]])
      expect(chamadas).toBe(4)
    } finally {
      await executor.parar()
      tmp.fechar()
    }
  })

  it('enfileirar_episodio: referência ep_<n>_b<k>, parâmetros { projeto_id, episodio, bloco } e prioridade interativo', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(1) })
    const { tmp, executor, projeto_id } = montar(chat)
    try {
      await executor.parar()
      const job = enfileirar_episodio(executor, projeto_id, 4)
      expect(job.nome).toBe('gerar_cenas_episodio')
      expect(job.referencia).toBe(`enredo:${projeto_id}:ep_4_b1`)
      expect(job.prioridade).toBe('interativo')
      expect(job.projeto_id).toBe(projeto_id)
      expect(JSON.parse(job.parametros ?? 'null')).toEqual({ projeto_id, episodio: 4, bloco: 1 })
      const b3 = enfileirar_episodio(executor, projeto_id, 4, 'interativo', 3)
      expect(b3.referencia).toBe(`enredo:${projeto_id}:ep_4_b3`)
      expect(JSON.parse(b3.parametros ?? 'null')).toEqual({ projeto_id, episodio: 4, bloco: 3 })
    } finally {
      tmp.fechar()
    }
  })
})
