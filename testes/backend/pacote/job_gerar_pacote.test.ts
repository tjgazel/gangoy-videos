// pacote-publicacao · 2.3 (D3) · Job `gerar_pacote` com chat fake e `POST .../pacote/gerar` (spec pacote-episodio:
// "Pedido de geração do pacote", "Conteúdo gerado do pacote", "Gerar de novo sobre pacote aprovado" e "Nova tentativa
// na geração do pacote"; ferramentas-ollama: "Jobs de IA usam o modelo do sistema").
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco, definir_config } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_pacotes } from '../../../backend/pacote/pacotes'
import { criar_manipulador_gerar_pacote, deps_gerar_pacote_padrao, type DepsGerarPacote } from '../../../backend/pacote/job_gerar_pacote'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import type { RespostaIaPacote } from '../../../compartilhado/contratos/pacote'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
let dir: string
let banco: DatabaseSync

const valido = (sufixo = ''): RespostaIaPacote => ({
  titulos: ['Título um' + sufixo + ' aqui', 'Título dois' + sufixo + ' aqui', 'Título três' + sufixo + ' aqui', 'Título quatro' + sufixo + ' aqui', 'Título cinco' + sufixo + ' aqui'],
  promessa: 'Promessa' + sufixo,
  capa: { conceito: 'Conceito' + sufixo, texto: 'TEXTO' + sufixo, prompt: 'prompt' + sufixo },
})
const resposta = (obj: unknown) => ({ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } })

function semear(b: DatabaseSync): void {
  b.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato, enredo, plano_aprovado_em) VALUES ('p1', 'S', 1, 1, ?, ?, 'Enredo da série', 5)").run(canal_semente(b), formato_json_padrao_teste())
  b.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo, blocos) VALUES ('p1', 1, 'Episódio 1', 'Resumo 1', '[\"Momento A\"]'), ('p1', 2, 'Episódio 2', 'Resumo 2', '[\"Momento B\",\"Momento C\"]')").run()
}

beforeEach(() => {
  mkdirSync(RAIZ_TMP, { recursive: true })
  dir = mkdtempSync(path.join(RAIZ_TMP, 'job-pacote-'))
  banco = abrir_banco(path.join(dir, 'g.sqlite'), { dir_migrations: DIR_MIGRATIONS, log: () => {} })
  semear(banco)
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

function deps_base(extra: Partial<DepsGerarPacote> = {}): DepsGerarPacote {
  return { ...deps_gerar_pacote_padrao({ banco, chat: vi.fn(async () => resposta(valido())) }), modelo: vi.fn(() => 'modelo-x'), ...extra }
}
const apoio = (parametros: unknown = { projeto_id: 'p1', numero: 2 }): ApoioJob =>
  ({ job: { id: 'j1' } as Job, parametros, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() })
const pacote = () => criar_pacotes({ banco }).ler('p1', 2)

describe('job gerar_pacote', () => {
  it('grava o pacote como rascunho com título nulo; o pedido leva o modelo, o episódio e os anteriores', async () => {
    const deps = deps_base()
    await criar_manipulador_gerar_pacote(deps)(apoio())
    const { estado, pacote: p } = pacote()
    expect(estado).toBe('rascunho')
    expect(p?.titulo).toBeNull()
    expect(p?.titulos).toHaveLength(5)
    expect(p?.promessa).toBe('Promessa')
    expect(p?.capa_texto).toBe('TEXTO')
    const pedido = (deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    expect(pedido.model).toBe('modelo-x')
    expect(pedido.format).toBe('json')
    const prompt = pedido.messages[0].content
    expect(prompt).toContain('Resumo 2')
    expect(prompt).toContain('Momento B')
    expect(prompt).toContain('Momento C')
    expect(prompt).toContain('Episódio 1')
    expect(prompt).toContain('Enredo da série')
  })

  it('a instrução do usuário vai para o prompt', async () => {
    const deps = deps_base()
    await criar_manipulador_gerar_pacote(deps)(apoio({ projeto_id: 'p1', numero: 2, instrucao: 'Títulos mais curtos' }))
    expect(((deps.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama).messages[0].content).toContain('Títulos mais curtos')
  })

  it('primeira resposta com 3 títulos: nova tentativa cita o motivo e grava os 5 da segunda', async () => {
    const curta = { ...valido(), titulos: valido().titulos.slice(0, 3) }
    const chat = vi.fn().mockResolvedValueOnce(resposta(curta)).mockResolvedValueOnce(resposta(valido(' B')))
    await criar_manipulador_gerar_pacote(deps_base({ chat }))(apoio())
    expect(chat).toHaveBeenCalledTimes(2)
    const segundo = chat.mock.calls[1][0] as PedidoChatOllama
    expect(segundo.messages[0].content).toMatch(/recusada/)
    expect(segundo.messages[0].content).toContain('titulos')
    expect(segundo.model).toBe('modelo-x')
    expect(pacote().pacote?.titulos[0]).toBe('Título um B aqui')
  })

  it('duas respostas inválidas: erro em pt-BR e o pacote anterior continua igual', async () => {
    criar_pacotes({ banco }).gravar_gerado('p1', 2, valido(' antigo'))
    const antes = pacote().pacote
    const longo = { ...valido(), titulos: ['x'.repeat(120), ...valido().titulos.slice(1)] }
    const chat = vi.fn(async () => resposta(longo))
    await expect(criar_manipulador_gerar_pacote(deps_base({ chat }))(apoio())).rejects.toMatchObject({ mensagem: expect.stringMatching(/pacote/i), sugestao: expect.any(String) })
    expect(chat).toHaveBeenCalledTimes(2)
    expect(pacote().pacote).toEqual(antes)
  })

  it('sobre pacote aprovado: desfaz a aprovação, mantém descrição e tags e o título do episódio', async () => {
    const repo = criar_pacotes({ banco })
    repo.gravar_gerado('p1', 2, valido(' antigo'))
    repo.editar('p1', 2, { titulo: 'Título escolhido', descricao: 'Descrição', tags: ['a', 'b'] })
    banco.prepare('UPDATE pacotes SET aprovado_em = 9 WHERE projeto_id = ? AND numero = 2').run('p1')
    banco.prepare("UPDATE episodios SET titulo = 'Título escolhido' WHERE projeto_id = 'p1' AND numero = 2").run()
    await criar_manipulador_gerar_pacote(deps_base())(apoio())
    const { estado, pacote: p } = pacote()
    expect(estado).toBe('rascunho')
    expect(p?.titulo).toBeNull()
    expect(p?.titulos[0]).toBe('Título um aqui')
    expect(p?.descricao).toBe('Descrição')
    expect(p?.tags).toEqual(['a', 'b'])
    expect((banco.prepare("SELECT titulo FROM episodios WHERE projeto_id = 'p1' AND numero = 2").get() as { titulo: string }).titulo).toBe('Título escolhido')
  })

  it('sem modelo do sistema: erro padrão, nenhum pedido ao Ollama e pacote intacto', async () => {
    definir_config(banco, 'ollama_modelo', '')
    const chat = vi.fn()
    const deps = { ...deps_gerar_pacote_padrao({ banco, chat }) }
    await expect(criar_manipulador_gerar_pacote(deps)(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(chat).not.toHaveBeenCalled()
    expect(pacote().estado).toBe('sem')
    definir_config(banco, 'ollama_modelo', 'modelo-y')
    expect(deps_gerar_pacote_padrao({ banco, chat: vi.fn() }).modelo()).toBe('modelo-y')
  })

  it('sem parâmetros do episódio: erro em pt-BR', async () => {
    await expect(criar_manipulador_gerar_pacote(deps_base())(apoio({}))).rejects.toMatchObject({ mensagem: expect.stringMatching(/episódio/i) })
  })
})

describe('POST /api/projetos/:id/episodios/:n/pacote/gerar', () => {
  let inst: InstanciaServidor
  let base = ''
  const controlado = criar_manipulador_controlado()
  beforeEach(async () => {
    inst = criar_servidor({ caminho_banco: path.join(dir, 'srv.sqlite'), porta: 0, url_ollama: 'http://127.0.0.1:1', url_comfyui: 'http://127.0.0.1:1', manipuladores: { gerar_pacote: controlado.manipulador } })
    await inst.iniciar()
    base = `http://127.0.0.1:${inst.porta}`
    semear(inst.banco)
  })
  afterEach(async () => { await inst.parar() })
  const gerar = (n: number, corpo?: unknown) =>
    fetch(`${base}/api/projetos/p1/episodios/${n}/pacote/gerar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo ?? {}) })
  const jobs_de_pacote = () => (inst.banco.prepare("SELECT parametros, referencia FROM jobs WHERE nome = 'gerar_pacote'").all() as { parametros: string; referencia: string }[])

  it('202 com o job; referência pacote:<id>:ep_<n> e parâmetros com a instrução', async () => {
    const r = await gerar(2, { instrucao: 'Mais curtos' })
    expect(r.status).toBe(202)
    const { jobs } = (await r.json()) as { jobs: { id: string; referencia: string }[] }
    expect(jobs).toHaveLength(1)
    expect(jobs[0].referencia).toBe('pacote:p1:ep_2')
    expect(JSON.parse(jobs_de_pacote()[0].parametros)).toMatchObject({ projeto_id: 'p1', numero: 2, instrucao: 'Mais curtos' })
  })

  it('plano não aprovado: 409 em pt-BR e nenhum job', async () => {
    inst.banco.prepare("UPDATE projetos SET plano_aprovado_em = NULL WHERE id = 'p1'").run()
    const r = await gerar(1)
    expect(r.status).toBe(409)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/plano/i)
    expect(jobs_de_pacote()).toHaveLength(0)
  })

  it('pedido repetido com o primeiro job pendente: segundo 409; outro episódio segue 202', async () => {
    expect((await gerar(1)).status).toBe(202)
    const r = await gerar(1)
    expect(r.status).toBe(409)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/pacote/i)
    expect((await gerar(2)).status).toBe(202)
    expect(jobs_de_pacote()).toHaveLength(2)
  })

  it('episódio inexistente 404; instrução com mais de 500 caracteres 400', async () => {
    expect((await gerar(9)).status).toBe(404)
    expect((await gerar(1, { instrucao: 'x'.repeat(501) })).status).toBe(400)
  })
})
