// pacote-publicacao · 5.1 (D8) · `aparar_tags`, job `gerar_descricao` com chat fake e `POST .../pacote/descricao`
// (spec pacote-episodio: "Descrição e tags depois do roteiro" e "Tags aparadas"; ferramentas-ollama: "Pacote com o modelo do sistema").
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_pacotes } from '../../../backend/pacote/pacotes'
import { aparar_tags } from '../../../backend/pacote/tags_pacote'
import { criar_manipulador_gerar_descricao, deps_gerar_descricao_padrao, type DepsGerarDescricao } from '../../../backend/pacote/job_gerar_descricao'
import { soma_tags } from '../../../compartilhado/contratos/pacote'
import { MSG_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'
import { aprovar_pacote_de_teste } from '../../apoio/pacote_aprovado'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'

const RAIZ_TMP = path.join(__dirname, '..', '..', '.tmp')
const DIR_MIGRATIONS = path.join(__dirname, '..', '..', '..', 'banco', 'migrations')
const resposta = (obj: unknown) => ({ message: { content: JSON.stringify(obj) } })
const valido = (n = 8) => ({ descricao: 'Descrição do vídeo.', tags: Array.from({ length: n }, (_, i) => `tag${i + 1}`) })

describe('aparar_tags', () => {
  it('tira #, repetidas sem diferenciar maiúsculas e corta em 30', () => {
    expect(aparar_tags(['#Mistério', 'mistério', ' rio ', 'x'.repeat(40), ''])).toEqual(['Mistério', 'rio', 'x'.repeat(30)])
  })
  it('descarta as últimas até somar no máximo 500 com vírgulas', () => {
    const tags = Array.from({ length: 30 }, (_, i) => `${String(i).padStart(2, '0')}${'a'.repeat(20)}`)
    const r = aparar_tags(tags)
    expect(soma_tags(r)).toBeLessThanOrEqual(500)
    expect(r.length).toBeLessThan(30)
    expect(r).toEqual(tags.slice(0, r.length))
  })
})

describe('job gerar_descricao', () => {
  let dir: string
  let banco: DatabaseSync
  beforeEach(() => {
    mkdirSync(RAIZ_TMP, { recursive: true })
    dir = mkdtempSync(path.join(RAIZ_TMP, 'job-descricao-'))
    banco = abrir_banco(path.join(dir, 'g.sqlite'), { dir_migrations: DIR_MIGRATIONS, log: () => {} })
    banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(canal_semente(banco), formato_json_padrao_teste())
    banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'Resumo do episódio')").run()
    aprovar_pacote_de_teste(banco, 'p1', 1, { titulo: 'Título final', promessa: 'Promessa final' })
    const c = banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, episodio, texto_fala) VALUES (?, 'p1', ?, 'd', 's', 1, 1, ?)")
    c.run('c1', 1, 'Primeira fala do narrador.')
    c.run('c2', 2, 'Z'.repeat(7000))
  })
  afterEach(() => { banco.close(); rmSync(dir, { recursive: true, force: true }) })

  const apoio = (): ApoioJob => ({ job: { id: 'j1' } as Job, parametros: { projeto_id: 'p1', numero: 1 }, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() })
  const deps = (extra: Partial<DepsGerarDescricao> = {}): DepsGerarDescricao =>
    ({ ...deps_gerar_descricao_padrao({ banco, chat: vi.fn(async () => resposta(valido())) }), modelo: () => 'modelo-x', ...extra })

  it('grava descrição e tags; o prompt traz título, promessa, resumo e falas cortadas em 6.000, no idioma do canal', async () => {
    const d = deps()
    await criar_manipulador_gerar_descricao(d)(apoio())
    const p = criar_pacotes({ banco }).ler('p1', 1).pacote!
    expect(p.descricao).toBe('Descrição do vídeo.')
    expect(p.tags).toHaveLength(8)
    const pedido = (d.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama
    expect(pedido.model).toBe('modelo-x')
    const prompt = pedido.messages[0].content
    for (const t of ['Título final', 'Promessa final', 'Resumo do episódio', 'Primeira fala do narrador.', 'português do Brasil']) expect(prompt).toContain(t)
    const z = prompt.match(/Z+/)![0].length
    expect(z).toBeLessThan(6000)
    expect(z).toBeGreaterThan(5000)
  })

  it('parágrafo repetido em sequência (a promessa duas vezes) vira um só; o prompt pede a promessa na abertura sem repetir', async () => {
    const promessa = 'Descubra como o céu vira rio.'
    const chat = vi.fn(async () => resposta({ descricao: `${promessa}\n\n${promessa}\n\nCorpo do texto.`, tags: valido().tags }))
    await criar_manipulador_gerar_descricao(deps({ chat }))(apoio())
    expect(criar_pacotes({ banco }).ler('p1', 1).pacote?.descricao).toBe(`${promessa}\n\nCorpo do texto.`)
    const prompt = (chat.mock.calls[0] as unknown as [PedidoChatOllama])[0].messages.map((m) => m.content).join('\n')
    expect(prompt).toMatch(/sem repetir a mesma frase/)
  })

  it('aplica aparar_tags às tags geradas', async () => {
    const chat = vi.fn(async () => resposta({ descricao: 'D', tags: ['#Mistério', 'mistério', 'a', 'b', 'c', 'd'] }))
    await criar_manipulador_gerar_descricao(deps({ chat }))(apoio())
    expect(criar_pacotes({ banco }).ler('p1', 1).pacote?.tags).toEqual(['Mistério', 'a', 'b', 'c', 'd'])
  })

  it('resposta inválida: nova tentativa; duas inválidas: erro e pacote intacto', async () => {
    const chat = vi.fn().mockResolvedValueOnce(resposta({ descricao: 'D', tags: ['a'] })).mockResolvedValueOnce(resposta(valido()))
    await criar_manipulador_gerar_descricao(deps({ chat }))(apoio())
    expect(chat).toHaveBeenCalledTimes(2)
    const ruim = vi.fn(async () => resposta({ descricao: 'D', tags: [] }))
    banco.prepare("UPDATE pacotes SET descricao = 'antiga'").run()
    await expect(criar_manipulador_gerar_descricao(deps({ chat: ruim }))(apoio())).rejects.toMatchObject({ mensagem: expect.stringMatching(/descrição/i) })
    expect(criar_pacotes({ banco }).ler('p1', 1).pacote?.descricao).toBe('antiga')
  })

  it('modelo do sistema nos pedidos; sem modelo: erro padrão e nenhum pedido', async () => {
    const d = deps_gerar_descricao_padrao({ banco, chat: vi.fn(async () => resposta(valido())) })
    banco.prepare("INSERT OR REPLACE INTO config (chave, valor) VALUES ('ollama_modelo', 'modelo-a')").run()
    await criar_manipulador_gerar_descricao(d)(apoio())
    expect(((d.chat as ReturnType<typeof vi.fn>).mock.calls[0][0] as PedidoChatOllama).model).toBe('modelo-a')
    banco.prepare("DELETE FROM config WHERE chave = 'ollama_modelo'").run()
    const antes = (d.chat as ReturnType<typeof vi.fn>).mock.calls.length
    await expect(criar_manipulador_gerar_descricao(d)(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA })
    expect((d.chat as ReturnType<typeof vi.fn>).mock.calls.length).toBe(antes)
  })
})

describe('POST .../pacote/descricao', () => {
  let dir = ''
  let inst: InstanciaServidor
  let base = ''
  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'gangoy-descricao-'))
    inst = criar_servidor({ caminho_banco: path.join(dir, 't.sqlite'), porta: 0, url_ollama: 'http://127.0.0.1:1', url_comfyui: 'http://127.0.0.1:1', manipuladores: { gerar_descricao: async () => {} } })
    await inst.iniciar()
    base = `http://127.0.0.1:${inst.porta}`
    inst.banco.prepare("INSERT INTO projetos (id, titulo, criado_em, atualizado_em, canal_id, formato) VALUES ('p1', 'S', 1, 1, ?, ?)").run(canal_semente(inst.banco), formato_json_padrao_teste())
    inst.banco.prepare("INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES ('p1', 1, 'E1', 'R1')").run()
  })
  afterEach(async () => { await inst?.parar(); rmSync(dir, { recursive: true, force: true }) })
  const pedir = () => fetch(`${base}/api/projetos/p1/episodios/1/pacote/descricao`, { method: 'POST' })
  const cena = () => inst.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, episodio) VALUES ('c', 'p1', 1, 'd', 's', 1, 1)").run()

  it('409 sem cenas e sem pacote aprovado, sem criar job', async () => {
    aprovar_pacote_de_teste(inst.banco, 'p1', 1)
    const r = await pedir()
    expect(r.status).toBe(409)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/cenas|roteiro/i)
    inst.banco.prepare('DELETE FROM pacotes').run()
    cena()
    expect((await pedir()).status).toBe(409)
    expect(inst.banco.prepare("SELECT COUNT(*) AS n FROM jobs WHERE nome = 'gerar_descricao'").get()).toEqual({ n: 0 })
  })

  it('202 com a referência descricao:<id>:ep_<n>; job ativo dá 409', async () => {
    aprovar_pacote_de_teste(inst.banco, 'p1', 1)
    cena()
    const r = await pedir()
    expect(r.status).toBe(202)
    expect(((await r.json()) as { jobs: Array<{ referencia: string }> }).jobs[0].referencia).toBe('descricao:p1:ep_1')
    inst.banco.prepare("INSERT INTO jobs (id, nome, status, prioridade, parametros, criado_em, referencia) VALUES ('x', 'gerar_descricao', 'pendente', 'interativo', '{}', 1, 'descricao:p1:ep_1')").run()
    expect((await pedir()).status).toBe(409)
  })
})
