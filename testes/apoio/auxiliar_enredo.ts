// projetos-e-cast · Auxiliares dos testes de enredo: banco temporário, projeto e chat fake.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../backend/nucleo/banco'
import { gravar_modelo_do_sistema } from '../../backend/ollama/modelo_sistema'
import { canal_semente } from './canal_semente'
import { criar_projeto, obter_projeto } from '../../backend/projetos/projetos'
import { listar_cenas, type Cena, type FuncaoChatOllama } from '../../backend/roteiro/enredo'
import type { PedidoChatOllama } from '../../backend/ollama/servico_ollama'
import type { ExecutorJobs } from '../../backend/fila/executor_jobs'
import { listar_jobs, type Job } from '../../backend/fila/fila_jobs'
import { enfileirar_episodio } from '../../backend/roteiro/job_enredo'
import { aprovar_pacotes_de_teste } from './pacote_aprovado'

export interface BancoTemporario {
  banco: DatabaseSync
  fechar: () => void
}

// modelo-padrao · D10 · Grava o modelo de IA do sistema nos testes que abrem o banco direto e rodam job de IA.
export function definir_modelo_de_teste(banco: DatabaseSync): void {
  gravar_modelo_do_sistema(banco, 'modelo-fake')
}

export function banco_temporario(): BancoTemporario {
  const pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-enredo-'))
  const banco = abrir_banco(path.join(pasta, 'b.sqlite'))
  definir_modelo_de_teste(banco)
  return {
    banco,
    fechar: () => {
      banco.close()
      try { rmSync(pasta, { recursive: true, force: true }) } catch { /* já removido */ }
    },
  }
}

export function projeto_de_teste(banco: DatabaseSync, num_cenas = 5, canal_id?: string): string {
  return criar_projeto(banco, {
    titulo: `Projeto ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'projeto de teste',
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas,
    modo_voz: 'narrado',
    voz_narrador: 'pf_dora',
    canal_id: canal_id ?? canal_semente(banco),
  }).id
}

export type CenaFake = {
  descricao?: string
  falante?: string
  duracao_s?: number
  prompt_visual?: string
  prompt_visual_pt?: string
  prompt_movimento?: string
  prompt_movimento_pt?: string
  texto_fala?: string
}

// Chat fake: devolve o enredo montado a partir de `cenas` e `personagens`.
export function chat_fake(
  cenas: CenaFake[],
  personagens: Array<{ nome: string; descricao_visual: string; descricao_visual_en?: string; genero: 'feminino' | 'masculino' | null }> = [],
): FuncaoChatOllama {
  const corpo = {
    ok: true,
    enredo: 'Enredo de teste.',
    personagens,
    cenas: cenas.map((c, i) => ({
      ordem: i + 1,
      descricao: c.descricao ?? `Cena ${i + 1}`,
      texto_fala: c.texto_fala ?? `Fala ${i + 1}.`,
      falante: c.falante ?? 'narrador',
      duracao_s: c.duracao_s ?? 5,
      prompt_visual: c.prompt_visual ?? 'a quiet scene, wide shot',
      ...(c.prompt_visual_pt ? { prompt_visual_pt: c.prompt_visual_pt } : {}),
      ...(c.prompt_movimento ? { prompt_movimento: c.prompt_movimento } : {}),
      ...(c.prompt_movimento_pt ? { prompt_movimento_pt: c.prompt_movimento_pt } : {}),
    })),
  }
  return async () => ({ message: { role: 'assistant', content: JSON.stringify(corpo) } })
}

// episodios-e-documento · 4.2 · 4.10 · Chat fake de duas fases: a 1ª chamada devolve o plano (fase 1)
// e a k-ésima seguinte devolve as cenas da k-ésima chamada da fase 2 (os blocos em sequência). `pedidos` guarda cada pedido recebido.
export type PersonagemFake = { nome: string; descricao_visual: string; descricao_visual_en?: string; genero: 'feminino' | 'masculino' | null }

export type EpisodioFake = { titulo: string; resumo: string; momentos?: string[] }

// 4.9 · D9: `n` momentos "Momento k." para o plano sem documento.
export function momentos_fake(n = 2): string[] {
  return Array.from({ length: n }, (_, i) => `Momento ${i + 1}.`)
}

function com_momentos(e: EpisodioFake): EpisodioFake {
  return 'momentos' in e ? e : { ...e, momentos: momentos_fake() }
}

export interface OpcoesChatFases {
  enredo?: string
  personagens?: PersonagemFake[]
  // Episódios do plano (podem ser 0 ou mais de 20, para testar o limite). 4.9: sem a chave
  // `momentos`, o fake põe 2; com `momentos: undefined`, o episódio sai sem eles.
  episodios: EpisodioFake[]
  // Cenas de cada episódio, por número (1-based); padrão: uma cena.
  cenas_por_episodio?: (numero: number) => CenaFake[]
}

export interface ChatFases {
  chat: FuncaoChatOllama
  pedidos: PedidoChatOllama[]
}

function corpo_cenas(cenas: CenaFake[]) {
  return cenas.map((c, i) => ({
    ordem: i + 1,
    descricao: c.descricao ?? `Cena ${i + 1}`,
    texto_fala: c.texto_fala ?? `Fala ${i + 1}.`,
    falante: c.falante ?? 'narrador',
    duracao_s: c.duracao_s ?? 5,
    prompt_visual: c.prompt_visual ?? 'a quiet scene, wide shot',
    ...(c.prompt_visual_pt ? { prompt_visual_pt: c.prompt_visual_pt } : {}),
    ...(c.prompt_movimento ? { prompt_movimento: c.prompt_movimento } : {}),
    ...(c.prompt_movimento_pt ? { prompt_movimento_pt: c.prompt_movimento_pt } : {}),
  }))
}

export function chat_fake_fases(opcoes: OpcoesChatFases): ChatFases {
  const pedidos: PedidoChatOllama[] = []
  const cenas_de = opcoes.cenas_por_episodio ?? (() => [{}])
  const chat: FuncaoChatOllama = async (pedido) => {
    pedidos.push(pedido)
    const corpo = pedidos.length === 1
      ? {
          ok: true,
          enredo: opcoes.enredo ?? 'Enredo de teste.',
          personagens: opcoes.personagens ?? [],
          episodios: opcoes.episodios.map(com_momentos),
        }
      : { ok: true, cenas: corpo_cenas(cenas_de(pedidos.length - 1)) }
    return { message: { role: 'assistant', content: JSON.stringify(corpo) } }
  }
  return { chat, pedidos }
}

// Plano com `n` episódios "Episódio k" / "Resumo k" e `num_momentos` momentos cada (4.9).
export function episodios_fake(n: number, num_momentos = 2): EpisodioFake[] {
  return Array.from({ length: n }, (_, i) => ({
    titulo: `Episódio ${i + 1}`,
    resumo: `Resumo ${i + 1}`,
    momentos: momentos_fake(num_momentos),
  }))
}

// episodios-e-documento · 4.4 · D2 · Adapta a resposta de um Ollama fake legado (uma fase:
// `{ ok, enredo, personagens?, cenas }`) ao enredo em cadeia: no pedido da fase 2 (cenas de um
// episódio) devolve `{ ok, cenas }`; na fase 1 devolve o plano com 1 episódio. Sem `cenas`, a
// resposta segue como veio (o job falha, como antes). `corpo_pedido` é o JSON de `/api/chat`.
export function resposta_fake_em_fases(corpo_pedido: string, legado: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(legado.cenas)) return legado
  let prompt = ''
  try {
    const mensagens = (JSON.parse(corpo_pedido) as { messages?: Array<{ content?: string }> }).messages ?? []
    prompt = mensagens.map((m) => m.content ?? '').join('\n')
  } catch { /* corpo inválido: trata como fase 1 */ }
  if (prompt.includes('Escreva as cenas de um episódio')) {
    // 4.10 · D9: o episódio sai em blocos (`parte k de N` no prompt); as cenas do legado são
    // repartidas entre eles, na ordem, para o episódio somar as mesmas cenas de antes.
    const parte = /parte (\d+) de (\d+)/.exec(prompt)
    const k = parte ? Number(parte[1]) : 1
    const total = parte ? Number(parte[2]) : 1
    const cenas = legado.cenas as unknown[]
    const fatia = cenas.slice(Math.floor(((k - 1) * cenas.length) / total), Math.floor((k * cenas.length) / total))
    return { ok: true, cenas: fatia.length > 0 ? fatia : cenas.slice(-1) }
  }
  const { cenas: _cenas, ...resto } = legado
  return { ...resto, episodios: [{ titulo: 'Episódio 1', resumo: 'Resumo do episódio 1.', momentos: momentos_fake() }] }
}

// episodios-e-documento · 4.4 · 4.10 · resumo-geral-aprovado 1.2 · Espera o enredo completo: o job `final`
// só grava o plano; depois, como a aprovação faria, enfileira cada episódio do plano em ordem (`enfileirar_episodio`)
// e segue os blocos `enredo:<id>:ep_<n>_b<k>` que cada job enfileirou, até o episódio acabar. Para no primeiro erro.
// Devolve os jobs em ordem (o primeiro é o `final`).
export async function aguardar_cadeia_enredo(
  executor: ExecutorJobs,
  banco: DatabaseSync,
  projeto_id: string,
  id_final: string,
): Promise<Job[]> {
  const cadeia = [await executor.aguardar(id_final)]
  if (cadeia[0].status !== 'concluido') return cadeia
  const total = (banco.prepare('SELECT COUNT(*) AS n FROM episodios WHERE projeto_id = ?').get(projeto_id) as { n: number }).n
  const vistos = new Set([id_final])
  // pacote-publicacao · 3.2: as cenas só rodam com o pacote aprovado; aqui ele já vem aprovado.
  aprovar_pacotes_de_teste(banco, projeto_id)
  for (let n = 1; n <= total; n++) {
    let atual: Job | undefined = enfileirar_episodio(executor, projeto_id, n)
    for (let k = 1; atual; k++) {
      vistos.add(atual.id)
      cadeia.push(await executor.aguardar(atual.id))
      if (cadeia[cadeia.length - 1].status !== 'concluido') return cadeia
      atual = listar_jobs(banco).filter((j) => j.referencia === `enredo:${projeto_id}:ep_${n}_b${k + 1}` && !vistos.has(j.id)).pop()
    }
  }
  return cadeia
}

// episodios-e-documento · 4.4 · Como `gerar_enredo_e_aguardar` (testes/apoio), mas espera a cadeia
// inteira (plano + episódios): devolve o job `final`, o enredo e as cenas já gravadas.
export async function gerar_enredo_e_aguardar_cadeia(
  inst: { porta: number; banco: DatabaseSync; executor: ExecutorJobs },
  projeto_id: string,
): Promise<{ job: Job; enredo: string; cenas: Cena[] }> {
  const res = await fetch(`http://127.0.0.1:${inst.porta}/api/projetos/${projeto_id}/gerar-enredo`, { method: 'POST' })
  if (res.status !== 202) throw new Error(`gerar-enredo devolveu ${res.status} (esperado 202)`)
  const { jobs } = (await res.json()) as { jobs: Array<{ id: string; referencia: string }> }
  if (jobs[0]?.referencia !== `enredo:${projeto_id}:final`) throw new Error(`referência inesperada: ${jobs[0]?.referencia}`)
  const [job] = await aguardar_cadeia_enredo(inst.executor, inst.banco, projeto_id, jobs[0].id)
  return { job, enredo: obter_projeto(inst.banco, projeto_id)?.enredo ?? '', cenas: listar_cenas(inst.banco, projeto_id) }
}

// vozes-padrao · 2.2: o elenco automático lê as vozes do banco (tabela vozes_locais). Os testes
// semeiam vozes desenhadas na ordem dada (criada_em crescente); o id do elenco vira `voxcpm/<id>`.
export interface VozSemeada {
  id: string
  genero: 'feminino' | 'masculino' | null
  faixa_etaria?: 'crianca' | 'adulto' | 'idoso' | null
  idioma?: 'pt' | 'en' | null
}

export function semear_vozes(banco: DatabaseSync, vozes: VozSemeada[]): void {
  const inserir = banco.prepare(
    `INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, genero, faixa_etaria, idioma, criada_em)
     VALUES (?, ?, 'desenhada', 'voz de teste', 1, ?, ?, ?, ?)`,
  )
  vozes.forEach((v, i) => inserir.run(v.id, v.id, v.genero, v.faixa_etaria ?? null, v.idioma ?? null, i + 1))
}
