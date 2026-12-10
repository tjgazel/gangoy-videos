// voz-e-montagem-na-tela · 3.2 · Regras puras da montagem (D5, D6, D12), sem ffmpeg.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { audio_exigido, estado_final, validar_arquivos_linha } from '../../../backend/montagem/montagem'
import { linha_exemplo } from '../../apoio/exportar_fakes'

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

  it('validar_arquivos_linha: lista cena_N com o arquivo citado que falta, sem repetir', () => {
    criar(1, 'imagem.png')
    criar(1, 'audio.wav')
    criar(2, 'audio.wav')
    rmSync(path.join(pasta(), 'cena_2', 'imagem.png'), { force: true })
    expect(validar_arquivos_linha(pasta(), linha_exemplo())).toEqual([{ campo: 'cena_2', mensagem: 'sem imagem.png' }])
  })

  it('validar_arquivos_linha: tudo presente devolve lista vazia', () => {
    criar(2, 'imagem.png')
    expect(validar_arquivos_linha(pasta(), linha_exemplo())).toEqual([])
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

  it('estado_final com a linha do tempo, final sem marca (antigo): desatualizado só se a linha foi gravada depois do final', () => {
    const final = path.join(pasta(), 'video_final.mp4')
    utimesSync(final, 4000, 4000)
    const cenas = [{ ordem: 1 }, { ordem: 2 }]
    const linha = (atualizada_ms: number, desatualizada = false) => ({ marca: 'm1', atualizada_ms, desatualizada })
    expect(estado_final(pasta(), cenas, 'video_final.mp4', linha(3_000_000))).toMatchObject({ desatualizado: false }) // linha mais velha
    expect(estado_final(pasta(), cenas, 'video_final.mp4', linha(5_000_000))).toMatchObject({ desatualizado: true }) // linha mais nova
    expect(estado_final(pasta(), cenas, 'video_final.mp4', linha(3_000_000, true))).toMatchObject({ desatualizado: true }) // linha desatualizada
    expect(estado_final(pasta(), cenas, 'video_final.mp4', null)).toMatchObject({ desatualizado: false }) // sem linha
  })

  it('estado_final com a marca no json: compara a marca, não o tempo', () => {
    const final = path.join(pasta(), 'video_final.mp4')
    utimesSync(final, 4000, 4000)
    writeFileSync(path.join(pasta(), 'video_final.json'), JSON.stringify({ linha_marca: 'm1' }))
    const cenas = [{ ordem: 1 }]
    expect(estado_final(pasta(), cenas, 'video_final.mp4', { marca: 'm1', atualizada_ms: 9_000_000, desatualizada: false })).toMatchObject({ desatualizado: false })
    expect(estado_final(pasta(), cenas, 'video_final.mp4', { marca: 'm2', atualizada_ms: 1, desatualizada: false })).toMatchObject({ desatualizado: true })
  })
})
