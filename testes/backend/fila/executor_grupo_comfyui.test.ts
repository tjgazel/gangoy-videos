// kits-e-motores · 3.5 · D7: grupo `comfyui` puxado pela placa livre. `render_imagem` e
// `render_movimento` entram com `gpu = 'comfyui'`; o worker de cada placa da lista pega os jobs
// fixos nela e os do grupo, salvo quando outra placa ocupada terminaria o job antes (regra de
// espera); ao pegar, grava a placa no mesmo UPDATE que marca 'executando'.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_barramento } from '../../../backend/nucleo/barramento_eventos'
import { criar_executor, type DepsExecutor } from '../../../backend/fila/executor_jobs'
import { placa_deve_esperar } from '../../../backend/fila/agendador_gpu'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { criar_relogio_falso } from '../../apoio/relogio_falso'
import { criar_job, listar_jobs, obter_job, vincular_barramento } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-grupo-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
})

afterEach(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))
const DUAS = [
  { nome: 'NVIDIA', vram_total_gb: 24, vram_livre_gb: 20 },
  { nome: 'NVIDIA', vram_total_gb: 16, vram_livre_gb: 14 },
]
const gpu_de = (id: string): string | null => obter_job(banco, id)?.gpu ?? null
const status_de = (id: string): string | undefined => obter_job(banco, id)?.status

// Histórico concluído: `duracao_ms` em `gpu`, terminado bem antes do teste.
function historico(nome: string, gpu: string, duracao_ms: number, vezes = 3): void {
  for (let i = 0; i < vezes; i++) {
    banco
      .prepare(
        'INSERT INTO jobs (id, nome, gpu, prioridade, status, criado_em, iniciado_em, finalizado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(randomUUID(), nome, gpu, 'batch', 'concluido', 1, 1000 + i * 1_000_000, 1000 + i * 1_000_000 + duracao_ms)
  }
}

// Maior número de jobs 'executando' ao mesmo tempo na placa `gpu` (observado a cada anúncio).
function observar_pico(gpu: string): () => number {
  const barramento = criar_barramento()
  vincular_barramento(banco, barramento)
  let pico = 0
  barramento.assinar((tipo) => {
    if (tipo !== 'job_atualizado') return
    pico = Math.max(pico, listar_jobs(banco).filter((j) => j.status === 'executando' && j.gpu === gpu).length)
  })
  return () => pico
}

function executor(extra: Partial<DepsExecutor> & Pick<DepsExecutor, 'manipuladores'>) {
  return criar_executor({ banco, relogio: relogio_real, gpus: DUAS, placas_comfyui: ['0', '1'], ...extra })
}

describe('placa_deve_esperar (regra pura)', () => {
  const medias: Record<string, Record<string, number | null>> = {
    '0': { render_movimento: 75_000 },
    '1': { render_movimento: 139_000 },
  }
  const media = (nome: string, placa: string): number | null => medias[placa]?.[nome] ?? null

  it('placa lenta espera quando a ocupada terminaria antes', () => {
    const ocupadas = [{ placa: '0', nome: 'render_movimento', iniciado_em: 0 }]
    expect(placa_deve_esperar({ placa: '1', agora: 65_000, nome: 'render_movimento', ocupadas, media })).toBe(true)
  })

  it('placa rápida livre não espera a lenta', () => {
    const ocupadas = [{ placa: '1', nome: 'render_movimento', iniciado_em: 0 }]
    expect(placa_deve_esperar({ placa: '0', agora: 10_000, nome: 'render_movimento', ocupadas, media })).toBe(false)
  })

  it('sem histórico (null) vale como empate: a placa livre pega', () => {
    const ocupadas = [{ placa: '0', nome: 'render_imagem', iniciado_em: 0 }]
    expect(placa_deve_esperar({ placa: '1', agora: 1, nome: 'render_imagem', ocupadas, media: () => null })).toBe(false)
  })

  it('empate exato não faz esperar; nenhuma ocupada também não', () => {
    const iguais = (): number => 10_000
    const ocupadas = [{ placa: '0', nome: 'x', iniciado_em: 0 }]
    // fim em 1 = 10 s + 10 s = 20 s; fim em 0 = 0 + 10 + 10 = 20 s → empate.
    expect(placa_deve_esperar({ placa: '1', agora: 10_000, nome: 'x', ocupadas, media: iguais })).toBe(false)
    expect(placa_deve_esperar({ placa: '1', agora: 0, nome: 'x', ocupadas: [], media: iguais })).toBe(false)
  })

  it('job atual que já passou da média conta como terminando agora', () => {
    const ocupadas = [{ placa: '0', nome: 'render_movimento', iniciado_em: 0 }]
    // Em 0: max(500 s, 75 s) + 75 s = 575 s; em 1: 500 s + 139 s = 639 s → espera.
    expect(placa_deve_esperar({ placa: '1', agora: 500_000, nome: 'render_movimento', ocupadas, media })).toBe(true)
  })
})

describe('executor com o grupo do ComfyUI', () => {
  it('Duas placas em paralelo: cada render_imagem numa placa, gravando a sua', async () => {
    const ctl = criar_manipulador_controlado()
    const ex = executor({ manipuladores: { render_imagem: ctl.manipulador } })
    const a = ex.enfileirar({ nome: 'render_imagem' })
    const b = ex.enfileirar({ nome: 'render_imagem' })
    expect(a.gpu).toBe('comfyui')
    expect(b.gpu).toBe('comfyui')
    await proximo_ciclo()
    expect(status_de(a.id)).toBe('executando')
    expect(status_de(b.id)).toBe('executando')
    expect([gpu_de(a.id), gpu_de(b.id)].sort()).toEqual(['0', '1'])
    ctl.resolver(a.id)
    ctl.resolver(b.id)
    const finais = await Promise.all([ex.aguardar(a.id), ex.aguardar(b.id)])
    expect(finais.map((j) => j.gpu).sort()).toEqual(['0', '1'])
  })

  it('Placa lenta espera: a 1 não pega; a 0 executa ao terminar o atual', async () => {
    historico('render_movimento', '0', 75_000)
    historico('render_movimento', '1', 139_000)
    const T = 1_700_000_000_000
    const relogio = criar_relogio_falso(T)
    const ctl = criar_manipulador_controlado()
    const ex = executor({ relogio, manipuladores: { render_movimento: ctl.manipulador } })
    const m1 = ex.enfileirar({ nome: 'render_movimento' })
    await proximo_ciclo()
    expect(gpu_de(m1.id)).toBe('0')
    await relogio.avancar(65_000)
    const m2 = ex.enfileirar({ nome: 'render_movimento' })
    await proximo_ciclo()
    expect(status_de(m2.id)).toBe('pendente')
    expect(ctl.iniciados).toEqual([m1.id])
    ctl.resolver(m1.id)
    await ex.aguardar(m1.id)
    await proximo_ciclo()
    expect(status_de(m2.id)).toBe('executando')
    expect(gpu_de(m2.id)).toBe('0')
    ctl.resolver(m2.id)
    expect((await ex.aguardar(m2.id)).gpu).toBe('0')
  })

  it('Uma placa só / imagem e movimento no mesmo worker: em série na placa 1', async () => {
    const pico = observar_pico('1')
    const ctl = criar_manipulador_controlado()
    const ex = executor({ placas_comfyui: ['1'], manipuladores: { render_imagem: ctl.manipulador, render_movimento: ctl.manipulador } })
    const img = ex.enfileirar({ nome: 'render_imagem' })
    const mov = ex.enfileirar({ nome: 'render_movimento' })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([img.id])
    expect(gpu_de(img.id)).toBe('1')
    expect(status_de(mov.id)).toBe('pendente')
    ctl.resolver(img.id)
    await ex.aguardar(img.id)
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([img.id, mov.id])
    expect(gpu_de(mov.id)).toBe('1')
    ctl.resolver(mov.id)
    expect((await ex.aguardar(mov.id)).gpu).toBe('1')
    expect(pico()).toBe(1)
  })

  it('Voz e imagem na mesma placa: a 1 nunca roda as duas; a 0 roda imagem em paralelo à voz', async () => {
    const pico = observar_pico('1')
    const ctl = criar_manipulador_controlado()
    const ex = executor({ gpu_voz: '1', manipuladores: { render_imagem: ctl.manipulador, sintetizar_voz: ctl.manipulador } })
    const voz = ex.enfileirar({ nome: 'sintetizar_voz' })
    const i1 = ex.enfileirar({ nome: 'render_imagem' })
    const i2 = ex.enfileirar({ nome: 'render_imagem' })
    expect(voz.gpu).toBe('1')
    await proximo_ciclo()
    expect(status_de(voz.id)).toBe('executando')
    expect(status_de(i1.id)).toBe('executando')
    expect(gpu_de(i1.id)).toBe('0')
    expect(status_de(i2.id)).toBe('pendente')
    ctl.resolver(voz.id)
    await ex.aguardar(voz.id)
    await proximo_ciclo()
    expect(status_de(i2.id)).toBe('executando')
    expect(gpu_de(i2.id)).toBe('1')
    ctl.resolver(i1.id)
    ctl.resolver(i2.id)
    await Promise.all([ex.aguardar(i1.id), ex.aguardar(i2.id)])
    expect(pico()).toBe(1)
  })

  it('retomar um job do grupo já gravado numa placa devolve-o ao grupo', async () => {
    const ctl = criar_manipulador_controlado()
    const ex = executor({ manipuladores: { render_imagem: ctl.manipulador } })
    const antigo = criar_job(banco, { nome: 'render_imagem', gpu: '1' })
    banco.prepare("UPDATE jobs SET status = 'interrompido', finalizado_em = 1 WHERE id = ?").run(antigo.id)
    const retomado = ex.retomar(antigo.id)
    expect(retomado?.gpu).toBe('comfyui')
    await proximo_ciclo()
    expect(status_de(antigo.id)).toBe('executando')
    expect(gpu_de(antigo.id)).toBe('0')
    ctl.resolver(antigo.id)
    await ex.aguardar(antigo.id)
  })

  it('job antigo pendente com gpu "0" continua pego pela placa 0', async () => {
    const ctl = criar_manipulador_controlado()
    const ex = executor({ manipuladores: { render_imagem: ctl.manipulador } })
    const antigo = criar_job(banco, { nome: 'render_imagem', gpu: '0' })
    ex.iniciar()
    await proximo_ciclo()
    expect(status_de(antigo.id)).toBe('executando')
    expect(gpu_de(antigo.id)).toBe('0')
    ctl.resolver(antigo.id)
    await ex.aguardar(antigo.id)
  })
})
