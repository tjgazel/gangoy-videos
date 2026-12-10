// narracao-primeiro · 6.4 · Job exportar pelo render da linha do tempo (export-video):
// renderizador e ffmpeg fakes; etapas de progresso, metadados com `lufs`, revalidação, ffmpeg ausente e cancelamento.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { marca_linha } from '../../../backend/montagem/montagem'
import { criar_manipulador_exportar } from '../../../backend/montagem/job_exportar'
import { criar_job } from '../../../backend/fila/fila_jobs'
import { executar_como_job, type ApoioJob } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { rodar_job } from '../../apoio/rodar_job'
import { ffmpeg_fake, gravar_arquivos_da_linha, linha_exemplo, renderizador_fake, type Registro } from '../../apoio/exportar_fakes'

// Sem ffmpeg detectado no painel Ferramentas (só vale quando o teste não injeta um).
vi.mock('../../../backend/ferramentas/ferramentas', async (original) => {
  const mod = await original<typeof import('../../../backend/ferramentas/ferramentas')>()
  return { ...mod, probes_reais: () => ({ ...mod.probes_reais(), ffmpeg_binario: () => null }) }
})

let dir_app: string
let workspace: string
let banco: DatabaseSync
let registro: Registro
const pasta = () => path.join(workspace, 'projetos', 'meu-video')
const dados = () => ({ alias: 'meu-video', workspace, linha_do_tempo: linha_exemplo() })

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-exp-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-exp-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})
afterAll(() => {
  banco.close()
  rmSync(dir_app, { recursive: true, force: true })
  rmSync(workspace, { recursive: true, force: true })
})
beforeEach(() => {
  rmSync(pasta(), { recursive: true, force: true })
  gravar_arquivos_da_linha(pasta(), linha_exemplo())
  registro = { render: [], ffmpeg: [] }
})

function manipulador(extra: Parameters<typeof criar_manipulador_exportar>[0] = {}) {
  return criar_manipulador_exportar({ renderizar: renderizador_fake(registro), ffmpeg: ffmpeg_fake(registro), sondar: async () => 10.02, ...extra })
}

describe('job exportar — render da linha do tempo', () => {
  it('Exportação com linha do tempo completa: o renderizador recebe a linha e video_final.mp4 é criado', async () => {
    const job = await rodar_job(banco, 'exportar', manipulador(), dados())
    expect(job.status, String(job.mensagem)).toBe('concluido')
    expect(registro.render).toHaveLength(1)
    expect(registro.render[0].linha_do_tempo).toEqual(linha_exemplo())
    expect(registro.render[0].pasta_projeto).toBe(pasta())
    expect(registro.render[0].saida).toMatch(/\.render\.tmp\.mp4$/)
    expect(existsSync(path.join(pasta(), 'video_final.mp4'))).toBe(true)
    // nada de temporário sobra e não há concat nem lista de clipes
    expect(readdirSync(pasta()).filter((f) => f.includes('.tmp') || f.startsWith('lista_clipes'))).toEqual([])
  })

  it('Progresso por etapa: Renderizando, Ajustando o volume e Gravando legendas, crescente, 100 no fim', async () => {
    const m = manipulador()
    const job = criar_job(banco, { nome: 'exportar', parametros: dados() })
    const chamadas: Array<{ progresso: number; etapa: string | null | undefined }> = []
    const final = await executar_como_job({ banco, relogio: relogio_real }, { job_id: job.id, signal: new AbortController().signal }, (apoio: ApoioJob) =>
      m({ ...apoio, reportar: (progresso, etapa) => { chamadas.push({ progresso, etapa }); apoio.reportar(progresso, etapa) } }),
    )
    const etapas = chamadas.filter((c) => c.etapa).map((c) => c.etapa)
    expect([...new Set(etapas)]).toEqual(['Renderizando', 'Ajustando o volume', 'Gravando legendas'])
    const render = chamadas.filter((c) => c.etapa === 'Renderizando').map((c) => c.progresso)
    expect(render.length).toBeGreaterThanOrEqual(3) // início + 50% + 100% dos quadros
    expect(chamadas.map((c) => c.progresso)).toEqual([...chamadas.map((c) => c.progresso)].sort((a, b) => a - b))
    expect(final!.status).toBe('concluido')
    expect(final!.progresso).toBe(100)
  })

  it('Metadados gravados: duração sondada, tamanho, data e lufs medido', async () => {
    await rodar_job(banco, 'exportar', manipulador(), dados())
    const meta = JSON.parse(readFileSync(path.join(pasta(), 'video_final.json'), 'utf8'))
    expect(meta).toEqual({ duracao_s: 10.02, tamanho_bytes: expect.any(Number), criado_em: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), lufs: -14.2, linha_marca: marca_linha(linha_exemplo()) })
    expect(meta.tamanho_bytes).toBeGreaterThan(0)
  })

  it('normaliza o volume do render para -14 LUFS sem recodificar o vídeo', async () => {
    await rodar_job(banco, 'exportar', manipulador(), dados())
    const norm = registro.ffmpeg.filter((a) => a.join(' ').includes('loudnorm=I=-14:TP=-1'))
    expect(norm).toHaveLength(2)
    expect(norm[1]).toContain('copy')
  })

  it('Arquivo citado que sumiu desde o pedido: erro 422 com problemas, sem renderizar', async () => {
    rmSync(path.join(pasta(), 'cena_2', 'audio.wav'))
    const job = await rodar_job(banco, 'exportar', manipulador(), dados())
    expect(job.status).toBe('erro')
    expect(job.mensagem as string).toContain('cena_2')
    expect(job.mensagem as string).toContain('audio.wav')
    expect(registro.render).toHaveLength(0)
  })

  it('Parâmetros sem linha do tempo: erro em pt-BR', async () => {
    const job = await rodar_job(banco, 'exportar', manipulador(), { alias: 'meu-video', workspace })
    expect(job.status).toBe('erro')
    expect(job.sugestao).toBeTruthy()
  })

  it('ffmpeg ausente: falha antes de renderizar, apontando o painel Ferramentas', async () => {
    const job = await rodar_job(banco, 'exportar', criar_manipulador_exportar({ renderizar: renderizador_fake(registro), sondar: async () => 1 }), dados())
    expect(job.status).toBe('erro')
    expect(job.sugestao as string).toContain('painel Ferramentas')
    expect(registro.render).toHaveLength(0)
  })

  it('Falha no render preserva o final anterior', async () => {
    await rodar_job(banco, 'exportar', manipulador(), dados())
    const antes = readFileSync(path.join(pasta(), 'video_final.mp4'), 'utf8')
    const falha = async () => { throw new Error('chrome caiu') }
    const job = await rodar_job(banco, 'exportar', manipulador({ renderizar: falha }), dados())
    expect(job.status).toBe('erro')
    expect(readFileSync(path.join(pasta(), 'video_final.mp4'), 'utf8')).toBe(antes)
  })

  it('Falha ao gerar um anexo (.m4a) não troca nem o MP4 nem os anexos: tudo ou nada', async () => {
    const antigos = { 'video_final.mp4': 'ANTIGO_MP4', 'video_final.srt': 'ANTIGO_SRT', 'video_final.vtt': 'ANTIGO_VTT', 'video_final.json': '{"antigo":true}', 'video_final.m4a': 'ANTIGO_M4A' }
    for (const [nome, conteudo] of Object.entries(antigos)) writeFileSync(path.join(pasta(), nome), conteudo)
    const base = ffmpeg_fake(registro)
    const ffmpeg_com_falha: typeof base = async (args, opcoes) => {
      if (args.includes('-vn') && args.includes('-c:a') && !args.includes('-af')) throw new Error('disco cheio')
      await base(args, opcoes)
    }
    const job = await rodar_job(banco, 'exportar', manipulador({ ffmpeg: ffmpeg_com_falha }), dados())
    expect(job.status).toBe('erro')
    for (const [nome, conteudo] of Object.entries(antigos)) expect(readFileSync(path.join(pasta(), nome), 'utf8'), nome).toBe(conteudo)
    expect(readdirSync(pasta()).filter((f) => f.includes('.tmp'))).toEqual([])
  })

  it('Episódio sem fala (loudnorm mede -inf): exporta mesmo assim, com lufs null no json', async () => {
    const mudo: typeof registro.ffmpeg = []
    const base = ffmpeg_fake({ render: [], ffmpeg: mudo })
    const ffmpeg_mudo: typeof base = async (args, opcoes) => {
      const filtro = args[args.indexOf('-af') + 1] ?? ''
      if (filtro.includes('loudnorm') && args[args.length - 1] === '-') {
        const medida = { input_i: '-inf', input_tp: '-inf', input_lra: '0.00', input_thresh: '-70.00', target_offset: 'inf' }
        for (const l of JSON.stringify(medida, null, 2).split('\n')) opcoes.ao_stderr_linha?.(l)
        return
      }
      await base(args, opcoes)
    }
    const job = await rodar_job(banco, 'exportar', manipulador({ ffmpeg: ffmpeg_mudo }), dados())
    expect(job.status, String(job.mensagem)).toBe('concluido')
    expect(JSON.parse(readFileSync(path.join(pasta(), 'video_final.json'), 'utf8')).lufs).toBeNull()
  })

  it('Cancelamento: o signal chega ao renderizador e o job fica interrompido', async () => {
    const signals: Array<AbortSignal | undefined> = []
    const travado = (o: { signal?: AbortSignal }) =>
      new Promise<{ quadros: number }>((_ok, rejeitar) => {
        signals.push(o.signal)
        o.signal?.addEventListener('abort', () => rejeitar(new Error('render cancelado')), { once: true })
      })
    const job = criar_job(banco, { nome: 'exportar', parametros: dados() })
    const ctl = new AbortController()
    const execucao = executar_como_job({ banco, relogio: relogio_real }, { job_id: job.id, signal: ctl.signal }, manipulador({ renderizar: travado }))
    await vi.waitFor(() => expect(signals).toHaveLength(1))
    expect(signals[0]).toBe(ctl.signal)
    ctl.abort()
    expect((await execucao)!.status).toBe('interrompido')
    expect(readdirSync(pasta()).filter((f) => f.includes('.tmp'))).toEqual([])
  })
})
