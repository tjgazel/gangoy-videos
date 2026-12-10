// descobrir-canais · 4.4 · Job `triar_canal` (spec radar-nichos: "Veredito \"é dark?\" pela visão
// local"). Download das thumbnails e Ollama simulados; a pasta do tema é um workspace temporário.
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { Job } from '../../../backend/fila/fila_jobs'
import { pasta_radar_tema } from '../../../backend/nucleo/caminhos'
import { definir_config } from '../../../backend/nucleo/banco'
import { modelo_do_sistema } from '../../../backend/ollama/modelo_sistema'
import { MSG_SEM_MODELO_IA, SUGESTAO_SEM_MODELO_IA } from '../../../compartilhado/contratos/modelo_ia'
import type { PedidoChatOllama } from '../../../backend/ollama/servico_ollama'
import { criar_manipulador_triar_canal, deps_triar_canal_padrao, referencia_triar_canal, type DepsTriarCanal } from '../../../backend/radar/job_triar_canal'
import { criar_radar, type Radar } from '../../../backend/radar/radar'
import type { Candidato, Tema, VideoAmostra } from '../../../compartilhado/contratos/radar'

let tmp: BancoTemporario
let workspace: string
let radar: Radar
let tema: Tema
let candidato: Candidato

function amostra(n: number): VideoAmostra[] {
  return Array.from({ length: n }, (_, i) => ({
    video_id: `v${i}`, titulo: `Vídeo ${i}`, views: 100, publicado_em: '2026-11-01T00:00:00Z', duracao_s: 600,
    thumbnail: `https://i.ytimg.com/vi/v${i}/hqdefault.jpg`,
  }))
}

function criar_candidato(v: VideoAmostra[]): Candidato {
  const busca = radar.criar_busca(tema.id, { termos: {}, fonte: 'api', custo_estimado: null })
  return radar.gravar_candidato(tema.id, busca.id, {
    canal_yt_id: 'UC123', nome: 'Canal', url: 'https://www.youtube.com/channel/UC123', idioma: 'pt', pais: 'BR',
    inscritos: 1000, views_total: 5000, num_videos: 10, criado_no_youtube: '2026-01-01T00:00:00Z', amostra: v,
    nota: 50, componentes: null, parcial: false,
  })
}

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-radar-'))
  radar = criar_radar({ banco: tmp.banco, resolver_workspace: () => workspace })
  tema = radar.criar_tema({ nome: 'T', palavras_chave: ['a'], exclusoes: [], idiomas: ['pt'] })
  candidato = criar_candidato(amostra(8))
})
afterEach(() => {
  tmp.fechar()
  rmSync(workspace, { recursive: true, force: true })
})

const resposta = (obj: unknown) => ({ message: { content: typeof obj === 'string' ? obj : JSON.stringify(obj) } })
const VEREDITO = { veredito: 'sim', tem_rosto: false, estilo: 'animação 2D', motivo: 'Só ilustrações e narração.' }

function deps_base(extra: Partial<DepsTriarCanal> = {}): DepsTriarCanal {
  return {
    radar,
    resolver_workspace: () => workspace,
    chat: vi.fn(async () => resposta(VEREDITO)),
    modelo: vi.fn(() => 'visao'),
    baixar: vi.fn(async (_url: string, destino: string) => writeFileSync(destino, 'jpeg')),
    ...extra,
  }
}

function apoio(parametros: unknown = { candidato_id: candidato.id }): ApoioJob {
  return { job: { id: 'j1' } as Job, parametros, signal: new AbortController().signal, url_comfyui: null, reportar: vi.fn() }
}

const pasta_thumbs = () => path.join(pasta_radar_tema(workspace, tema.id), 'thumbs', 'UC123')

describe('job triar_canal', () => {
  it('baixa até 6 thumbnails na pasta do tema e grava o veredito', async () => {
    const deps = deps_base({ chat: vi.fn(async () => resposta(VEREDITO)) })
    await criar_manipulador_triar_canal(deps)(apoio())
    expect(deps.baixar).toHaveBeenCalledTimes(6)
    expect(readdirSync(pasta_thumbs())).toHaveLength(6)
    const t = radar.obter_candidato(candidato.id)!.triagem!
    expect(t).toEqual(VEREDITO)
  })

  it('quando um lote diz "não", o motivo mostra só o dos lotes que decidiram (sem frases que se contradizem)', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(resposta({ veredito: 'nao', tem_rosto: true, estilo: 'vlog', motivo: 'rosto do apresentador' }))
      .mockResolvedValueOnce(resposta({ veredito: 'sim', tem_rosto: false, estilo: 'animação', motivo: 'sem apresentador' }))
    await criar_manipulador_triar_canal(deps_base({ chat }))(apoio())
    const t = radar.obter_candidato(candidato.id)!.triagem!
    expect(t.veredito).toBe('nao')
    expect(t.motivo).toBe('rosto do apresentador')
  })

  it('manda as imagens em lotes de 4 (base64) e junta os vereditos dos lotes', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(resposta({ veredito: 'sim', tem_rosto: false, estilo: 'animação', motivo: 'sem rosto' }))
      .mockResolvedValueOnce(resposta({ veredito: 'incerto', tem_rosto: true, estilo: 'colagem', motivo: 'um rosto' }))
    await criar_manipulador_triar_canal(deps_base({ chat }))(apoio())
    const pedidos = chat.mock.calls.map((c) => c[0] as PedidoChatOllama)
    expect(pedidos.map((p) => p.messages[0].images?.length)).toEqual([4, 2])
    expect(pedidos[0].messages[0].images![0]).toBe(Buffer.from('jpeg').toString('base64'))
    const t = radar.obter_candidato(candidato.id)!.triagem!
    expect(t.veredito).toBe('incerto')
    expect(t.tem_rosto).toBe(true)
    expect(t.motivo).toContain('sem rosto')
    expect(t.motivo).toContain('um rosto')
  })

  it('lote com JSON inválido: nova tentativa; falhando de novo, o lote é ignorado', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(resposta('lixo'))
      .mockResolvedValueOnce(resposta(VEREDITO))
      .mockResolvedValue(resposta('lixo'))
    await criar_manipulador_triar_canal(deps_base({ chat }))(apoio())
    expect(chat).toHaveBeenCalledTimes(4)
    expect(radar.obter_candidato(candidato.id)!.triagem!.veredito).toBe('sim')
  })

  it('todos os lotes inválidos: erro em pt-BR e candidato não avaliado', async () => {
    const chat = vi.fn(async () => resposta({ veredito: 'talvez' }))
    await expect(criar_manipulador_triar_canal(deps_base({ chat }))(apoio())).rejects.toThrow(/veredito/i)
    expect(radar.obter_candidato(candidato.id)!.triagem).toBeNull()
  })

  it('sem modelo do sistema: erro com a sugestão e nenhum pedido; com modelo gravado, as deps o devolvem', async () => {
    definir_config(tmp.banco, 'ollama_modelo', '')
    const deps = deps_base({ modelo: () => modelo_do_sistema(tmp.banco) })
    await expect(criar_manipulador_triar_canal(deps)(apoio())).rejects.toMatchObject({ mensagem: MSG_SEM_MODELO_IA, sugestao: SUGESTAO_SEM_MODELO_IA })
    expect(deps.baixar).not.toHaveBeenCalled()
    expect(radar.obter_candidato(candidato.id)!.triagem).toBeNull()
    definir_config(tmp.banco, 'ollama_modelo', 'modelo-x')
    expect(deps_triar_canal_padrao({ banco: tmp.banco, resolver_workspace: () => '', chat: deps.chat }).modelo()).toBe('modelo-x')
  })

  it('download que falha em algumas thumbnails: usa as que baixaram', async () => {
    let n = 0
    const baixar = vi.fn(async (_u: string, destino: string) => {
      if (n++ % 2 === 0) throw new Error('rede')
      writeFileSync(destino, 'jpeg')
    })
    await criar_manipulador_triar_canal(deps_base({ baixar }))(apoio())
    expect(readdirSync(pasta_thumbs())).toHaveLength(3)
    expect(radar.obter_candidato(candidato.id)!.triagem).not.toBeNull()
  })

  it('nenhuma thumbnail disponível: erro em pt-BR', async () => {
    const c = criar_candidato([{ ...amostra(1)[0], thumbnail: null }])
    await expect(criar_manipulador_triar_canal(deps_base())(apoio({ candidato_id: c.id }))).rejects.toThrow(/thumbnails/)
    const baixar = vi.fn(async () => { throw new Error('rede') })
    await expect(criar_manipulador_triar_canal(deps_base({ baixar }))(apoio())).rejects.toThrow(/thumbnails/)
  })

  it('refaz a triagem sem acumular arquivos antigos', async () => {
    mkdirSync(pasta_thumbs(), { recursive: true })
    writeFileSync(path.join(pasta_thumbs(), 'velha.jpg'), 'x')
    await criar_manipulador_triar_canal(deps_base())(apoio())
    expect(existsSync(path.join(pasta_thumbs(), 'velha.jpg'))).toBe(false)
  })

  it('candidato inexistente ou parâmetros sem candidato: erro em pt-BR', async () => {
    await expect(criar_manipulador_triar_canal(deps_base())(apoio({ candidato_id: 'x' }))).rejects.toThrow(/não foi encontrado/)
    await expect(criar_manipulador_triar_canal(deps_base())(apoio({}))).rejects.toThrow(/candidato/)
  })

  it('referência do job na fila', () => {
    expect(referencia_triar_canal('t1', 'UC9')).toBe('radar:t1:UC9')
  })
})
