// vozes-automaticas · 3.6 · Os jobs que montam o elenco (`gerar_enredo`, `gerar_cenas_episodio`) disparam a
// voz automática ao terminar: o quinto homem (voz repetida) ganha o job `criar_voz_personagem`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criar_manipuladores } from '../../../backend/fila/manipuladores_jobs'
import { criar_job } from '../../../backend/fila/fila_jobs'
import type { ExecutorJobs, PedidoJob } from '../../../backend/fila/executor_jobs'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { enfileirar_vozes_automaticas } from '../../../backend/voz/disparo_voz_automatica'
import { banco_temporario, chat_fake_fases, episodios_fake, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { aprovar_pacote_de_teste } from '../../apoio/pacote_aprovado'

let tmp: BancoTemporario
let pedidos: PedidoJob[]
let projeto: string
let quinto: string
beforeEach(() => {
  tmp = banco_temporario()
  pedidos = []
  projeto = projeto_de_teste(tmp.banco, 1)
  for (let n = 1; n <= 5; n++) {
    const p = criar_personagem(tmp.banco, projeto, { nome: `H${n}`, descricao_visual: `H${n}`, genero: 'masculino', faixa_etaria: 'adulto', voz: null })
    tmp.banco.prepare('UPDATE personagens SET voz = ?, criado_em = ? WHERE id = ?').run(`voxcpm/padrao-adulto_m${n === 5 ? 1 : n}`, n, p.id)
    if (n === 5) quinto = p.id
  }
})
afterEach(() => tmp.fechar())

const executor_falso = (): ExecutorJobs => ({ enfileirar: (p: PedidoJob) => { pedidos.push(p); return criar_job(tmp.banco, p) } }) as unknown as ExecutorJobs

function manipuladores(chat: ReturnType<typeof chat_fake_fases>['chat']) {
  const executor = executor_falso()
  return criar_manipuladores({
    banco: tmp.banco, relogio: relogio_real, url_ollama: 'http://127.0.0.1:1', chat,
    obter_executor: () => executor,
    disparar_vozes: (projeto_id) => enfileirar_vozes_automaticas(tmp.banco, executor, projeto_id, '/ws', () => true),
  })
}

const apoio = (parametros: unknown) => ({
  job: { id: 'j1', prioridade: 'interativo', projeto_id: projeto }, parametros, signal: new AbortController().signal,
  url_comfyui: null, reportar: () => {},
}) as unknown as ApoioJob

describe('voz automática ao montar o elenco', () => {
  it('gerar_enredo: enfileira criar_voz_personagem para o quinto homem', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(1) })
    await manipuladores(chat).gerar_enredo!(apoio({ projeto_id: projeto }))
    const voz = pedidos.filter((p) => p.nome === 'criar_voz_personagem')
    expect(voz).toHaveLength(1)
    expect(voz[0]).toMatchObject({ referencia: `voz_auto:${quinto}`, prioridade: 'batch', projeto_id: projeto })
  })

  it('gerar_cenas_episodio: enfileira criar_voz_personagem para o quinto homem', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(1), cenas_por_episodio: () => [{}] })
    const m = manipuladores(chat)
    await m.gerar_enredo!(apoio({ projeto_id: projeto }))
    pedidos.length = 0
    tmp.banco.prepare('DELETE FROM jobs').run()
    aprovar_pacote_de_teste(tmp.banco, projeto, 1)
    await m.gerar_cenas_episodio!(apoio({ projeto_id: projeto, episodio: 1 }))
    expect(pedidos.filter((p) => p.nome === 'criar_voz_personagem').map((p) => p.referencia)).toEqual([`voz_auto:${quinto}`])
  })

  it('falha no disparo não derruba o job do enredo', async () => {
    const { chat } = chat_fake_fases({ episodios: episodios_fake(1) })
    const m = criar_manipuladores({
      banco: tmp.banco, relogio: relogio_real, url_ollama: 'http://127.0.0.1:1', chat,
      disparar_vozes: async () => { throw new Error('fora') },
    })
    await expect(m.gerar_enredo!(apoio({ projeto_id: projeto }))).resolves.toBeUndefined()
  })
})
