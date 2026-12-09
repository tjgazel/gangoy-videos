// voz-provedores · 1.2 · GET /api/vozes pelo servidor. vozes-padrao · 3.4 · Só o VoxCPM2 (spec
// voz-tts — "Catálogo de vozes do VoxCPM2" e "Sem GPU compatível"; design D10). Motor e sonda
// falsos: nada abre o Python.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { VOZES_PADRAO, id_voz_padrao } from '../../../compartilhado/contratos/vozes_padrao'

let inst: InstanciaServidor | null = null
let dir = ''

afterEach(async () => {
  await inst?.parar()
  inst = null
  if (dir) rmSync(dir, { recursive: true, force: true })
})

async function subir(pronto: boolean, motivo?: string): Promise<string> {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-vozes-catalogo-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    ffmpeg: async () => { throw new Error('ffmpeg não deve ser chamado') },
    deps_voz_local: {
      semear_padrao: true,
      pronto: () => pronto,
      ...(motivo ? { motivo: () => motivo } : {}),
      motor: { sintetizar: async () => { throw new Error('o motor não deve ser chamado') }, encerrar: () => {} },
    },
  })
  await inst.iniciar()
  return `http://127.0.0.1:${inst.porta}`
}

type Corpo = { vozes: Array<Record<string, unknown>>; avisos: string[] }

describe('GET /api/vozes só com o VoxCPM2', () => {
  it('motor pronto: as 14 vozes padrão, na ordem da lista, qualificadas e marcadas como padrão', async () => {
    const base = await subir(true)
    const res = await fetch(`${base}/api/vozes`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as Corpo
    expect(corpo.avisos).toEqual([])
    expect(corpo.vozes.map((v) => v.id)).toEqual(VOZES_PADRAO.map((v) => `voxcpm/${id_voz_padrao(v.chave)}`))
    expect(corpo.vozes[0]).toMatchObject({
      provedor: 'voxcpm', voice_id: 'padrao-crianca_m1', idioma: 'pt-BR', genero: 'masculino',
      faixa_etaria: 'crianca', origem: 'design', padrao: true, disponivel: true,
    })
  })

  it('sem GPU compatível: 200 com vozes [] e o motivo da sonda, que cita os 8 GB', async () => {
    const motivo = 'Nenhuma GPU NVIDIA encontrada; o VoxCPM2 precisa de uma com pelo menos 8 GB de VRAM.'
    const base = await subir(false, motivo)
    const res = await fetch(`${base}/api/vozes`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ vozes: [], avisos: [motivo] })
  })

  it('motor não pronto sem motivo: aviso padrão em pt-BR com a exigência de 8 GB', async () => {
    const base = await subir(false)
    const corpo = (await (await fetch(`${base}/api/vozes`)).json()) as Corpo
    expect(corpo.vozes).toEqual([])
    expect(corpo.avisos).toHaveLength(1)
    expect(corpo.avisos[0]).toMatch(/NVIDIA com 8 GB/)
  })
})
