// vozes-automaticas · 3.6 · `sintetizar_neutra` real: frase neutra do idioma com a voz, WAV temporário em `.tmp`.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { FRASE_NEUTRA } from '../../../compartilhado/contratos'
import { criar_sintetizar_neutra } from '../../../backend/voz/sintese_neutra'
import { criar_provedor_voxcpm } from '../../../backend/voz/provedor_voxcpm'
import { criar_vozes_locais } from '../../../backend/voz/vozes_locais'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'

let tmp: BancoTemporario
let workspace: string
let textos: string[]
let gpus: string[]
let falhar: boolean

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-neutra-'))
  textos = []
  gpus = []
  falhar = false
})
afterEach(() => { tmp.fechar(); rmSync(workspace, { recursive: true, force: true }) })

function montar() {
  const vozes = criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, gerar_id: () => 'v1' })
  const voz = vozes.criar_desenhada({ nome: 'Tonho', descricao: 'voz grave', semente: 3 })
  const provedor = criar_provedor_voxcpm({
    vozes,
    motor: { sintetizar: async (p, gpu) => { textos.push(p.texto); gpus.push(gpu); if (falhar) throw new Error('motor fora'); writeFileSync(p.saida, 'bruto'); return { saida: p.saida, duracao_s: 3 } } },
    pronto: () => true,
    ffmpeg: async (args) => { writeFileSync(args[args.length - 1]!, 'wav') },
  })
  return { voz, sintetizar: criar_sintetizar_neutra({ provedor, workspace: () => workspace, gpu_voz: () => '1' }) }
}

describe('criar_sintetizar_neutra', () => {
  it('sintetiza a frase neutra do idioma na GPU da voz, em .tmp, e `limpar` apaga o WAV', async () => {
    const { voz, sintetizar } = montar()
    const r = await sintetizar(voz.id, 'en', FRASE_NEUTRA.en)
    expect(r).not.toBeNull()
    expect(textos).toEqual([FRASE_NEUTRA.en])
    expect(gpus).toEqual(['1'])
    expect(path.relative(path.join(workspace, '.tmp'), r!.wav).startsWith('..')).toBe(false)
    expect(existsSync(r!.wav)).toBe(true)
    r!.limpar?.()
    expect(existsSync(r!.wav)).toBe(false)
  })

  it('falha do motor: devolve null e não deixa arquivo', async () => {
    const { voz, sintetizar } = montar()
    falhar = true
    expect(await sintetizar(voz.id, 'pt', FRASE_NEUTRA.pt)).toBeNull()
  })

  it('voz inexistente: devolve null', async () => {
    const { sintetizar } = montar()
    expect(await sintetizar('nao-existe', 'pt', FRASE_NEUTRA.pt)).toBeNull()
  })
})
