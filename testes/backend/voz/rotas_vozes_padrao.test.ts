// vozes-padrao · 1.3 · Rotas e boot das vozes padrão (spec voz-local-voxcpm "Vozes padrão":
// Primeira inicialização e Aviso único; telas-projeto "Aviso e restauração das vozes padrão").
// Motor e ffmpeg falsos: nada de VoxCPM2 real.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { VOZES_PADRAO } from '../../../compartilhado/contratos/vozes_padrao'
import type { RespostaListaVozesLocais } from '../../../compartilhado/contratos/vozes_locais'

const motor_falso = { async sintetizar() { return { saida: '', duracao_s: 1 } }, encerrar() {} }

let dir = ''
let ws = ''
let inst: InstanciaServidor | null = null
let base = ''

const json = async (caminho: string, init?: RequestInit) => {
  const r = await fetch(`${base}${caminho}`, init)
  return { status: r.status, corpo: r.status === 204 ? null : await r.json() }
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-padrao-app-'))
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-padrao-ws-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    deps_voz_local: { motor: motor_falso, pronto: () => true, ffprobe: async () => 10, ffmpeg: async () => {}, semear_padrao: true },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
})
afterAll(async () => {
  await inst?.parar()
  for (const d of [dir, ws]) if (d) rmSync(d, { recursive: true, force: true })
})

describe('rotas das vozes padrão', () => {
  it('o boot cadastra todas as padrão da lista e o catálogo as marca como padrão', async () => {
    const lista = (await json('/api/vozes-locais')).corpo as RespostaListaVozesLocais
    expect(lista.vozes).toHaveLength(VOZES_PADRAO.length)
    expect(lista.vozes.every((v) => v.padrao)).toBe(true)
    const cat = (await json('/api/vozes')).corpo as { vozes: { id: string; padrao: boolean; genero: string | null; faixa_etaria: string }[] }
    const narradora = cat.vozes.find((v) => v.id === 'voxcpm/padrao-narrador_f')
    expect(narradora).toMatchObject({ padrao: true, genero: 'feminino', faixa_etaria: 'adulto' })
  })

  it('informa o aviso pendente e marca como visto', async () => {
    expect((await json('/api/vozes-locais/padrao')).corpo).toEqual({ faltam: 0, aviso: 'pendente' })
    const r = await json('/api/vozes-locais/padrao/aviso', { method: 'PUT' })
    expect(r.status).toBe(204)
    expect((await json('/api/vozes-locais/padrao')).corpo).toEqual({ faltam: 0, aviso: 'visto' })
  })

  it('restaura só as que faltam', async () => {
    expect((await fetch(`${base}/api/vozes-locais/padrao-idoso_f2`, { method: 'DELETE' })).status).toBe(204)
    expect((await json('/api/vozes-locais/padrao')).corpo).toMatchObject({ faltam: 1 })
    const r = await json('/api/vozes-locais/padrao/restaurar', { method: 'POST' })
    expect(r.status).toBe(200)
    expect((r.corpo as RespostaListaVozesLocais).vozes.map((v) => v.id)).toEqual(['padrao-idoso_f2'])
    expect((await json('/api/vozes-locais/padrao')).corpo).toMatchObject({ faltam: 0 })
  })
})
