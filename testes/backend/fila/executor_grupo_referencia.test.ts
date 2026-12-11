// referencias-visuais · 3.3 · instancias-comfyui "Job de candidata no grupo do ComfyUI": `render_referencia` entra no
// grupo `comfyui`, sem placa fixa; com duas placas, dois jobs por vez e cada um na URL da sua placa.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { escolher_gpu, NOMES_GRUPO_COMFYUI, url_da_placa } from '../../../backend/fila/agendador_gpu'
import { listar_jobs, obter_job } from '../../../backend/fila/fila_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

let dir: string
let banco: ReturnType<typeof abrir_banco>
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-grupo-ref-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
})
afterEach(() => {
  banco.close()
  rmSync(dir, { recursive: true, force: true })
})

const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))
const DUAS = [
  { nome: 'NVIDIA', vram_total_gb: 24, vram_livre_gb: 20 },
  { nome: 'NVIDIA', vram_total_gb: 16, vram_livre_gb: 14 },
]

describe('render_referencia no grupo do ComfyUI', () => {
  it('está no grupo e é roteado como os outros jobs de imagem', () => {
    expect(NOMES_GRUPO_COMFYUI.has('render_referencia')).toBe(true)
    expect(escolher_gpu('render_referencia', DUAS)).toBe('comfyui')
  })

  it('os 4 jobs de uma ficha: duas placas ao mesmo tempo, dois por vez, cada um na URL da sua placa', async () => {
    const ctl = criar_manipulador_controlado()
    const urls = new Map<string, string | null>()
    const ex = criar_executor({
      banco, relogio: relogio_real, gpus: DUAS, placas_comfyui: ['0', '1'],
      manipuladores: { render_referencia: (apoio) => { urls.set(apoio.job.id, apoio.url_comfyui); return ctl.manipulador(apoio) } },
    })
    const jobs = [1, 2, 3, 4].map((i) => ex.enfileirar({ nome: 'render_referencia', prioridade: 'interativo', referencia: `ref_visual:f1:${i}` }))
    for (const j of jobs) expect(j.gpu).toBe('comfyui')
    await proximo_ciclo()

    const executando = listar_jobs(banco).filter((j) => j.status === 'executando')
    expect(executando).toHaveLength(2)
    expect(executando.map((j) => j.gpu).sort()).toEqual(['0', '1'])
    for (const j of executando) expect(urls.get(j.id)).toBe(url_da_placa(j.gpu!, ['0', '1']))
    expect(new Set(executando.map((j) => urls.get(j.id))).size).toBe(2)
    expect(listar_jobs(banco).filter((j) => j.status === 'pendente')).toHaveLength(2)

    for (const j of jobs) {
      ctl.resolver(j.id)
      await ex.aguardar(j.id)
    }
    expect(jobs.every((j) => obter_job(banco, j.id)!.status === 'concluido')).toBe(true)
  })
})
