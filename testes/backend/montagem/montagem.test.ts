// voz-e-montagem-na-tela · 3.2 · Regras puras da montagem (D5, D6, D12), sem ffmpeg.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { audio_exigido, estado_final, validar_montagem } from '../../../backend/montagem/montagem'

let workspace: string
const alias = 'meu-video'

function pasta(): string {
  return path.join(workspace, 'projetos', alias)
}

function criar(ordem: number, arquivo: string, mtime_s?: number): string {
  const dir = path.join(pasta(), `cena_${ordem}`)
  mkdirSync(dir, { recursive: true })
  const caminho = path.join(dir, arquivo)
  writeFileSync(caminho, 'x')
  if (mtime_s !== undefined) utimesSync(caminho, mtime_s, mtime_s)
  return caminho
}

beforeAll(() => {
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-montagem-'))
})

afterAll(() => {
  try { rmSync(workspace, { recursive: true, force: true }) } catch { /* já removido */ }
})

describe('montagem — regras puras', () => {
  it('audio_exigido: texto vazio ou só espaços não exige; texto_fala null cai na descricao', () => {
    expect(audio_exigido({ texto_fala: '', descricao: 'cena muda' })).toBe(false)
    expect(audio_exigido({ texto_fala: '   \n ', descricao: 'cena muda' })).toBe(false)
    expect(audio_exigido({ texto_fala: null, descricao: '  ' })).toBe(false)
    expect(audio_exigido({ texto_fala: null, descricao: 'Narração da cena' })).toBe(true)
    expect(audio_exigido({ texto_fala: 'Olá', descricao: '' })).toBe(true)
  })

  it('validar_montagem_lista_faltas: lista cena_N com sem video.mp4 / sem audio.wav', () => {
    // cena 1 completa, cena 2 sem vídeo (sem fala), cena 3 com vídeo e fala sem áudio, cena 4 muda e ok.
    criar(1, 'video.mp4')
    criar(1, 'audio.wav')
    criar(3, 'video.mp4')
    criar(4, 'video.mp4')
    const cenas = [
      { ordem: 1, texto_fala: 'a', descricao: 'd' },
      { ordem: 2, texto_fala: '', descricao: 'd' },
      { ordem: 3, texto_fala: null, descricao: 'fala da cena 3' },
      { ordem: 4, texto_fala: ' ', descricao: 'd' },
    ]
    expect(validar_montagem(workspace, alias, cenas)).toEqual([
      { campo: 'cena_2', mensagem: 'sem video.mp4' },
      { campo: 'cena_3', mensagem: 'sem audio.wav' },
    ])
  })

  it('validar_montagem_lista_faltas: tudo presente devolve lista vazia', () => {
    expect(validar_montagem(workspace, alias, [{ ordem: 1, texto_fala: 'a', descricao: 'd' }])).toEqual([])
  })

  it('estado_final_desatualizado: compara o mtime do final com video.mp4 e audio.wav das cenas', () => {
    const cenas = [{ ordem: 1 }, { ordem: 2 }]
    expect(estado_final(pasta(), cenas)).toMatchObject({ presente: false, desatualizado: false })

    criar(1, 'video.mp4', 1000)
    criar(1, 'audio.wav', 1000) // o arquivo do teste anterior tem mtime de agora
    criar(2, 'video.mp4', 1000)
    criar(2, 'audio.wav', 3000)
    const final = path.join(pasta(), 'video_final.mp4')
    writeFileSync(final, 'final')

    utimesSync(final, 2000, 2000) // mais velho que o audio.wav
    expect(estado_final(pasta(), cenas)).toMatchObject({ presente: true, desatualizado: true })

    utimesSync(final, 4000, 4000) // mais novo que todos
    expect(estado_final(pasta(), cenas)).toMatchObject({ presente: true, desatualizado: false, tamanho_bytes: 5 })
  })
})
