// F2 · T-3 · Job exportar (spec: export-video):
//  - exportar_com_todos_clipes: 3 cenas com video.mp4 → video_final.mp4 em
//    projetos/<alias>/ + job 'concluido' + lista de concat na ordem das cenas
//  - cena_sem_video: faltando vídeo → ok=false com as cenas citadas,
//    mensagem em pt-BR e job NÃO enfileirado (exigência da spec)
//  - exportar_com_audio (F4): mescla video.mp4 e audio.wav por cena
//  - cena_sem_audio (F4): escena sem audio.wav continua ok (só vídeo)
//  - audio_maior_que_video (F4): áudio longo é cortado no fim do vídeo
// ffmpeg é injetado (padrão de injeção da F1: job_enredo injeta o chat Ollama);
// o fake simula o resultado (arquivo final no diretório) sem processar bytes.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_manipulador_exportar, type FuncaoFfmpeg } from '../../../backend/montagem/job_exportar'
import { criar_job, listar_jobs } from '../../../backend/fila/fila_jobs'
import { executar_como_job, type ApoioJob } from '../../../backend/fila/ciclo_job'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { rodar_job } from '../../apoio/rodar_job'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { mensagem_problemas, validar_montagem } from '../../../backend/montagem/montagem'
import { ffmpeg_padrao } from '../../../backend/montagem/job_exportar'
import type { FuncaoSondar } from '../../../backend/nucleo/executar_ffmpeg'

// estabilizar-base 3.3: sem ffmpeg detectado, o padrão rejeita com ErroOperacional.
vi.mock('../../../backend/ferramentas/ferramentas', async (original) => {
  const mod = await original<typeof import('../../../backend/ferramentas/ferramentas')>()
  return { ...mod, probes_reais: () => ({ ...mod.probes_reais(), ffmpeg_binario: () => null }) }
})

let dir_app: string
let workspace: string
let banco: DatabaseSync

function pasta_projeto(): string {
  return path.join(workspace, 'projetos', 'meu-video')
}

function preparar_cena(ordem: number): void {
  const pasta = path.join(pasta_projeto(), `cena_${ordem}`)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'video.mp4'), Buffer.from(`FAKE_CLIPE_${ordem}`))
}

beforeAll(() => {
  dir_app = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-exp-app-'))
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-f2-exp-ws-'))
  banco = abrir_banco(path.join(dir_app, 'teste.sqlite'))
})

afterAll(() => {
  banco.close()
  try { rmSync(dir_app, { recursive: true, force: true }) } catch { /* já removido */ }
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

// Roda o manipulador pelo ciclo único com os parâmetros que a rota grava no job.
function exportar(ffmpeg: FuncaoFfmpeg, num_cenas = 3) {
  return rodar_job(
    banco,
    'exportar',
    criar_manipulador_exportar({ ffmpeg }),
    { alias: 'meu-video', num_cenas, workspace },
  )
}

describe('F2 T-3 — job exportar', () => {
  it('exportar_com_todos_clipes: video_final.mp4 na raiz do projeto + job concluido + ordem das cenas', async () => {
    for (const ordem of [1, 2, 3]) preparar_cena(ordem)

    const chamadas: Array<{ args: string[]; diretorio: string }> = []
    const ffmpeg_fake: FuncaoFfmpeg = async (_binario, args, diretorio) => {
      chamadas.push({ args, diretorio })
      writeFileSync(args[args.length - 1], Buffer.from('MP4_FINAL_F2'))
    }

    const job = await exportar(ffmpeg_fake)

    expect(job.status, 'job deve concluir').toBe('concluido')
    const esperado = path.join(pasta_projeto(), 'video_final.mp4')
    expect(existsSync(esperado), 'video_final.mp4 deve existir').toBe(true)
    expect(readFileSync(esperado).toString()).toContain('MP4_FINAL_F2')

    const lista = readFileSync(path.join(pasta_projeto(), 'lista_clipes.txt'), 'utf8')
    const posi = lista.match(/cena_\d+/g)
    expect(posi, 'a lista deve citar as 3 cenas').toHaveLength(3)
    expect(posi?.join(' > ')).toContain('cena_1')

    expect(listar_jobs(banco).filter((j) => j.nome === 'exportar').at(-1)!.id).toBe(job.id)
  })

  it('cena_sem_video: validar_montagem lista as faltantes e a mensagem pt-BR as cita', () => {
    for (const ordem of [1, 2, 3]) preparar_cena(ordem)
    rmSync(path.join(pasta_projeto(), 'cena_2', 'video.mp4'), { force: true })
    rmSync(path.join(pasta_projeto(), 'cena_3', 'video.mp4'), { force: true })

    const problemas = validar_montagem(workspace, 'meu-video', [1, 2, 3].map((ordem) => ({ ordem, texto_fala: '', descricao: '' })))
    expect(problemas, 'lista exata das cenas sem vídeo').toEqual([
      { campo: 'cena_2', mensagem: 'sem video.mp4' },
      { campo: 'cena_3', mensagem: 'sem video.mp4' },
    ])
    const { erro, sugestao } = mensagem_problemas(problemas)
    expect(erro).toContain('cena_2')
    expect(erro).toContain('cena_3')
    expect(sugestao, 'sugestão preenchida').toBeTruthy()
  })

  it('cena_sem_video: se o vídeo sumir antes de rodar, o job termina "erro" sem chamar o ffmpeg', async () => {
    for (const ordem of [1, 2, 3]) preparar_cena(ordem)
    rmSync(path.join(pasta_projeto(), 'cena_3', 'video.mp4'), { force: true })
    const ffmpeg_fake: FuncaoFfmpeg = async () => {
      throw new Error('ffmpeg NÃO deve ser chamado quando faltam cenas')
    }

    const job = await exportar(ffmpeg_fake)

    expect(job.status).toBe('erro')
    expect(job.mensagem as string).toContain('cena_3')
    expect(job.sugestao, 'sugestão preenchida').toBeTruthy()
  })

  describe('F4 — Montagem Final (Mix de Áudio + Vídeo)', () => {
    it('exportar_com_audio: mescla video.mp4 e audio.wav por cena (F4, teste automatizado)', async () => {
      for (const ordem of [1, 2, 3]) preparar_cena(ordem)
      
      for (const ordem of [1, 2, 3]) {
        writeFileSync(path.join(pasta_projeto(), `cena_${ordem}`, 'audio.wav'), Buffer.from(`FAKE_AUDIO_${ordem}`))
      }

      const chamadas: Array<{ args: string[]; diretorio: string }> = []
      const ffmpeg_fake: FuncaoFfmpeg = async (_binario, args, diretorio) => {
        chamadas.push({ args, diretorio })
        writeFileSync(args[args.length - 1], Buffer.from('MP4_FINAL_F4_MIX'))
      }

      const job = await exportar(ffmpeg_fake)

      expect(job.status, 'deve concluir com áudio mesclado').toBe('concluido')
      
      expect(chamadas).toHaveLength(5) // 3 mux + concat + extração do .m4a

      for (let i = 0; i < 3; i++) {
        const muxArgs = chamadas[i].args.join(' ')
        expect(muxArgs).toContain('audio.wav')
        expect(muxArgs).toContain('aac')
      }
    })

    it('cena_sem_audio: exporta cena apenas com vídeo e não falha (F4, teste automatizado)', async () => {
      for (const ordem of [1, 2, 3]) preparar_cena(ordem)
      rmSync(path.join(pasta_projeto(), 'cena_2', 'audio.wav'), { force: true })

      const chamadas: Array<{ args: string[]; diretorio: string }> = []
      const ffmpeg_fake: FuncaoFfmpeg = async (binario, args, diretorio) => {
        chamadas.push({ args, diretorio })
        writeFileSync(args[args.length - 1], Buffer.from('MP4_FINAL_F4_SEM_AUDIO'))
      }

      const job = await exportar(ffmpeg_fake)

      expect(job.status, 'não deve falhar se falta apenas o áudio').toBe('concluido')
      const muxSemAudioArgs = chamadas[1].args.join(' ')
      expect(muxSemAudioArgs).toContain('anullsrc')
      expect(muxSemAudioArgs).toContain('copy')
    })

    it('audio_maior_que_video: áudio longo é cortado (F4, teste automatizado)', async () => {
      for (const ordem of [1, 2, 3]) preparar_cena(ordem)
      writeFileSync(path.join(pasta_projeto(), 'cena_1', 'audio.wav'), Buffer.from('LONG_AUDIO'))

      const chamadas: Array<{ args: string[]; diretorio: string }> = []
      const ffmpeg_fake: FuncaoFfmpeg = async (_binario, args, diretorio) => {
        chamadas.push({ args, diretorio })
        writeFileSync(args[args.length - 1], Buffer.from('MP4_FINAL_F4_AUDIO_LONG'))
      }

      await exportar(ffmpeg_fake)

      const muxArgs = chamadas[0].args.join(' ')
      expect(muxArgs).toContain('shortest')
      expect(muxArgs).toContain('apad')
    })
  })
})

// voz-e-montagem-na-tela · 3.1 · D7: lista do concat portável e mux uniforme.
describe('voz-e-montagem-na-tela 3.1 — concat e mux', () => {
  it('lista_sem_crlf: lista de 3 cenas sem \\r, uma linha por cena na ordem', async () => {
    for (const ordem of [1, 2, 3]) preparar_cena(ordem)
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
      writeFileSync(args[args.length - 1], Buffer.from('X'))
    }
    const job = await exportar(ffmpeg_fake)
    expect(job.status).toBe('concluido')
    const lista = readFileSync(path.join(pasta_projeto(), 'lista_clipes.txt'), 'utf8')
    expect(lista.includes('\r')).toBe(false)
    expect(lista.split('\n').filter((l) => l !== '')).toEqual([
      "file 'cena_1/completo.mp4'",
      "file 'cena_2/completo.mp4'",
      "file 'cena_3/completo.mp4'",
    ])
  })

  it('mux_forca_48k_estereo: os dois ramos (com e sem audio.wav) forçam -ar 48000 -ac 2 -c:a aac', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    writeFileSync(path.join(pasta_projeto(), 'cena_1', 'audio.wav'), Buffer.from('A'))
    rmSync(path.join(pasta_projeto(), 'cena_2', 'audio.wav'), { force: true })
    const chamadas: string[][] = []
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
      chamadas.push(args)
      writeFileSync(args[args.length - 1], Buffer.from('X'))
    }
    const job = await exportar(ffmpeg_fake, 2)
    expect(job.status).toBe('concluido')
    expect(chamadas[0].join(' ')).toContain('audio.wav')
    expect(chamadas[1].join(' ')).toContain('anullsrc')
    for (const args of [chamadas[0], chamadas[1]]) {
      expect(args.join(' ')).toContain('-ar 48000 -ac 2 -c:a aac')
    }
  })
})

describe('estabilizar-base 3.3 — ffmpeg ausente', () => {
  it('ffmpeg ausente vira ErroOperacional', async () => {
    const rejeicao = ffmpeg_padrao('ffmpeg', [], '.')
    await expect(rejeicao).rejects.toBeInstanceOf(ErroOperacional)
    await expect(rejeicao).rejects.toMatchObject({ sugestao: expect.stringContaining('painel Ferramentas') })
  })
})

// executor-jobs · 3.7 · Manipulador `exportar` rodando por `executar_como_job`.
describe('executor-jobs — manipulador exportar', () => {
  const dados = (num_cenas: number) => ({ alias: 'meu-video', num_cenas, workspace })

  it('2 cenas: etapas "Cena 1 de 2", "Cena 2 de 2", "Juntando clipes" com progresso crescente', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const ffmpeg_fake: FuncaoFfmpeg = async (_binario, args) => {
      writeFileSync(args[args.length - 1], Buffer.from('MP4_FINAL_EXEC'))
    }
    const manipulador = criar_manipulador_exportar({ ffmpeg: ffmpeg_fake })
    const job = criar_job(banco, { nome: 'exportar', parametros: dados(2) })
    const chamadas: Array<{ progresso: number; etapa: string | null | undefined }> = []

    const final = await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal },
      (apoio: ApoioJob) =>
        manipulador({
          ...apoio,
          reportar: (progresso, etapa) => {
            chamadas.push({ progresso, etapa })
            apoio.reportar(progresso, etapa)
          },
        }),
    )

    expect(chamadas.filter((c) => c.etapa).map((c) => c.etapa)).toEqual(['Cena 1 de 2', 'Cena 2 de 2', 'Juntando clipes'])
    expect(chamadas[0].progresso).toBe(0)
    expect(chamadas[1].progresso).toBeCloseTo(100 / 3)
    expect(chamadas[2].progresso).toBeCloseTo(200 / 3)
    expect(final!.status).toBe('concluido')
    expect(final!.progresso).toBe(100)
  })

  it('abort → FuncaoFfmpeg recebe o signal e o job fica interrompido', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const signals: Array<AbortSignal | undefined> = []
    const ffmpeg_fake: FuncaoFfmpeg = (_binario, _args, _diretorio, signal) =>
      new Promise<void>((_resolve, rejeitar) => {
        signals.push(signal)
        signal?.addEventListener('abort', () => rejeitar(new Error('ffmpeg abortado')), { once: true })
      })
    const manipulador = criar_manipulador_exportar({ ffmpeg: ffmpeg_fake })
    const job = criar_job(banco, { nome: 'exportar', parametros: dados(2) })
    const ctl = new AbortController()
    const execucao = executar_como_job({ banco, relogio: relogio_real }, { job_id: job.id, signal: ctl.signal }, manipulador)

    await vi.waitFor(() => expect(signals).toHaveLength(1))
    expect(signals[0]).toBe(ctl.signal)
    ctl.abort()
    const final = await execucao

    expect(final!.status).toBe('interrompido')
    expect(signals).toHaveLength(1)
  })
})

describe('permissao-na-origem 1.2 — gravação direta no workspace', () => {
  it('as saídas do ffmpeg ficam dentro do workspace e os arquivos finais aparecem nele', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const saidas: string[] = []
    const ffmpeg_fake: FuncaoFfmpeg = async (_binario, args) => {
      saidas.push(args[args.length - 1])
      writeFileSync(args[args.length - 1], Buffer.from('X'))
    }
    const job = await exportar(ffmpeg_fake, 2)
    expect(job.status).toBe('concluido')
    expect(saidas).toHaveLength(4)
    for (const s of saidas) expect(s.startsWith(workspace)).toBe(true)
    expect(saidas[2]).toBe(path.join(pasta_projeto(), 'video_final.tmp.mp4'))
    expect(existsSync(path.join(pasta_projeto(), 'cena_1', 'completo.mp4'))).toBe(true)
    expect(existsSync(path.join(pasta_projeto(), 'video_final.mp4'))).toBe(true)
    expect(existsSync(path.join(pasta_projeto(), 'video_final.tmp.mp4'))).toBe(false)
  })

  it('abort não deixa arquivos .tmp', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const ctl = new AbortController()
    const ffmpeg_fake: FuncaoFfmpeg = (_b, args, _d, signal) =>
      new Promise<void>((_ok, rejeitar) => {
        writeFileSync(args[args.length - 1], 'parcial')
        signal?.addEventListener('abort', () => rejeitar(new Error('abortado')), { once: true })
        setTimeout(() => ctl.abort(), 10)
      })
    const manipulador = criar_manipulador_exportar({ ffmpeg: ffmpeg_fake })
    const job = criar_job(banco, { nome: 'exportar', parametros: { alias: 'meu-video', num_cenas: 2, workspace } })
    const final = await executar_como_job({ banco, relogio: relogio_real }, { job_id: job.id, signal: ctl.signal }, manipulador)
    expect(final!.status).toBe('interrompido')
    expect(readdirSync(pasta_projeto(), { recursive: true }).filter((n) => String(n).includes('.tmp'))).toEqual([])
  })

  it('"Permission denied" do ffmpeg vira erro com a sugestão do icacls', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const ffmpeg_fake: FuncaoFfmpeg = async () => {
      throw new Error('video_final.tmp.mp4: Permission denied')
    }
    const job = await exportar(ffmpeg_fake, 2)
    expect(job.status).toBe('erro')
    expect(job.mensagem).toMatch(/integridade baixa/)
    expect(job.sugestao).toContain('/setintegritylevel "(OI)(CI)M"')
  })
})

// voz-e-montagem-na-tela · 3.4a/3.4b/3.4c · D8, D9 e D10.
// permissao-na-origem D1: o ffmpeg grava `video_final.tmp.mp4` na pasta do projeto e o Node renomeia.
describe('voz-e-montagem-na-tela 3.4a — gravação atômica do final', () => {
  it('grava_tmp_e_renomeia: o ffmpeg grava fora do destino e só depois existe video_final.mp4', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const final = path.join(pasta_projeto(), 'video_final.mp4')
    rmSync(final, { force: true })
    let existia_durante = true
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
      const saida = args[args.length - 1]
      if (path.basename(saida) === 'video_final.tmp.mp4') existia_durante = existsSync(final)
      writeFileSync(saida, Buffer.from('NOVO'))
    }
    const job = await exportar(ffmpeg_fake, 2)
    expect(job.status).toBe('concluido')
    expect(existia_durante).toBe(false)
    expect(readFileSync(final, 'utf8')).toBe('NOVO')
    expect(readdirSync(pasta_projeto()).filter((n) => n.includes('.tmp'))).toEqual([])
  })

  it('falha_preserva_final_anterior: erro do ffmpeg mantém o "antigo" e não sobra temporário', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const final = path.join(pasta_projeto(), 'video_final.mp4')
    writeFileSync(final, 'antigo')
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
      const saida = args[args.length - 1]
      writeFileSync(saida, 'parcial')
      if (path.basename(saida) === 'video_final.tmp.mp4') throw new ErroOperacional('ffmpeg falhou', 'tente de novo')
    }
    const job = await exportar(ffmpeg_fake, 2)
    expect(job.status).toBe('erro')
    expect(readFileSync(final, 'utf8')).toBe('antigo')
    expect(readdirSync(pasta_projeto()).filter((n) => n.includes('.tmp'))).toEqual([])
  })
})

describe('voz-e-montagem-na-tela 3.4b — video_final.json', () => {
  function exportar_com_sonda(sondar: FuncaoSondar, num_cenas = 2) {
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
      writeFileSync(args[args.length - 1], Buffer.from('MP4_FINAL_JSON'))
    }
    return rodar_job(
      banco,
      'exportar',
      criar_manipulador_exportar({ ffmpeg: ffmpeg_fake, sondar }),
      { alias: 'meu-video', num_cenas, workspace },
    )
  }

  it('grava_video_final_json: duração da sonda, tamanho real e criado_em ISO', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const job = await exportar_com_sonda(async () => 7.5)
    expect(job.status).toBe('concluido')
    const meta = JSON.parse(readFileSync(path.join(pasta_projeto(), 'video_final.json'), 'utf8'))
    expect(meta.duracao_s).toBe(7.5)
    expect(meta.tamanho_bytes).toBe(statSync(path.join(pasta_projeto(), 'video_final.mp4')).size)
    expect(typeof meta.criado_em).toBe('string')
    expect(new Date(meta.criado_em).toISOString()).toBe(meta.criado_em)
  })

  it('sem_ffprobe_duracao_null: sonda que lança ENOENT não derruba o export', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const job = await exportar_com_sonda(async () => {
      throw new Error('spawn ffprobe ENOENT')
    })
    expect(job.status).toBe('concluido')
    const meta = JSON.parse(readFileSync(path.join(pasta_projeto(), 'video_final.json'), 'utf8'))
    expect(meta.duracao_s).toBeNull()
  })
})

describe('voz-e-montagem-na-tela 3.4c — progresso e cancelamento', () => {
  it('progresso_cresce_ate_100: 3 cenas → relatos estritamente crescentes, o último 100 após o rename', async () => {
    for (const ordem of [1, 2, 3]) preparar_cena(ordem)
    const final = path.join(pasta_projeto(), 'video_final.mp4')
    rmSync(final, { force: true })
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args) => {
      writeFileSync(args[args.length - 1], Buffer.from('X'))
    }
    const manipulador = criar_manipulador_exportar({ ffmpeg: ffmpeg_fake, sondar: async () => 1 })
    const job = criar_job(banco, { nome: 'exportar', parametros: { alias: 'meu-video', num_cenas: 3, workspace } })
    const relatos: number[] = []
    let final_existia_no_100 = false
    await executar_como_job(
      { banco, relogio: relogio_real },
      { job_id: job.id, signal: new AbortController().signal },
      (apoio: ApoioJob) =>
        manipulador({
          ...apoio,
          reportar: (progresso, etapa) => {
            relatos.push(progresso)
            if (progresso === 100) final_existia_no_100 = existsSync(final)
            apoio.reportar(progresso, etapa)
          },
        }),
    )
    expect(relatos.length).toBeGreaterThanOrEqual(4)
    for (let i = 1; i < relatos.length; i++) expect(relatos[i]).toBeGreaterThan(relatos[i - 1])
    expect(relatos.at(-1)).toBe(100)
    expect(final_existia_no_100).toBe(true)
  })

  it('cancelar_repassa_signal: ffmpeg e sonda recebem o mesmo AbortSignal do job', async () => {
    for (const ordem of [1, 2]) preparar_cena(ordem)
    const signals: Array<AbortSignal | undefined> = []
    const ffmpeg_fake: FuncaoFfmpeg = async (_b, args, _d, signal) => {
      signals.push(signal)
      writeFileSync(args[args.length - 1], Buffer.from('X'))
    }
    let signal_sonda: AbortSignal | undefined
    const sondar: FuncaoSondar = async (_arq, signal) => {
      signal_sonda = signal
      return 2
    }
    const ctl = new AbortController()
    const manipulador = criar_manipulador_exportar({ ffmpeg: ffmpeg_fake, sondar })
    const job = criar_job(banco, { nome: 'exportar', parametros: { alias: 'meu-video', num_cenas: 2, workspace } })
    await executar_como_job({ banco, relogio: relogio_real }, { job_id: job.id, signal: ctl.signal }, manipulador)
    expect(signals).toHaveLength(4)
    for (const s of signals) expect(s).toBe(ctl.signal)
    expect(signal_sonda).toBe(ctl.signal)
  })
})
