// apagar-serie · 1.2 e 1.3 (D1, D2) · `apagar_serie`: jobs cancelados antes, vozes ficam, áudios saem.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_executor } from '../../../backend/fila/executor_jobs'
import { relogio_real } from '../../../backend/nucleo/relogio'
import { obter_job } from '../../../backend/fila/fila_jobs'
import { apagar_serie } from '../../../backend/projetos/apagar_serie'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { projeto_de_teste } from '../../apoio/auxiliar_enredo'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'
import type { ManipuladorJob } from '../../../backend/fila/ciclo_job'

let dir: string
let workspace: string
let banco: ReturnType<typeof abrir_banco>
const GPUS = [{ vram_livre_gb: 10 }]
const proximo_ciclo = (): Promise<void> => new Promise((r) => setImmediate(r))

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-apagar-serie-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace)
  banco = abrir_banco(path.join(dir, 'teste.sqlite'), { log: () => {} })
})
afterEach(() => {
  try { banco.close() } catch { /* já fechado */ }
  rmSync(dir, { recursive: true, force: true })
})

describe('apagar_serie: jobs', () => {
  it('cancela o pendente e o em execução antes de apagar a série', async () => {
    const ctl = criar_manipulador_controlado()
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: ctl.manipulador }, gpus: GPUS })
    const projeto = projeto_de_teste(banco)
    const a = executor.enfileirar({ nome: 'render_imagem', projeto_id: projeto })
    const b = executor.enfileirar({ nome: 'render_imagem', projeto_id: projeto })
    await proximo_ciclo()
    expect(ctl.iniciados).toEqual([a.id])

    const r = await apagar_serie({ banco, executor, workspace }, projeto)
    expect(r.jobs_cancelados).toBe(2)
    expect(ctl.signals.get(a.id)?.aborted).toBe(true)
    expect(ctl.iniciados).toEqual([a.id])
    expect(obter_projeto(banco, projeto)).toBeNull()
    // os dois jobs terminaram `interrompido` antes de a série sair (a linha cai em cascata depois)
    expect(obter_job(banco, a.id)).toBeNull()
    expect(obter_job(banco, b.id)).toBeNull()
  })

  it('job que obedece ao cancelamento: o manipulador já tinha terminado quando a série sai', async () => {
    const ctl = criar_manipulador_controlado()
    let terminou = false
    const manipulador: ManipuladorJob = async (ctx) => {
      try { await ctl.manipulador(ctx) } finally { await proximo_ciclo(); terminou = true }
    }
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: manipulador }, gpus: GPUS })
    const projeto = projeto_de_teste(banco)
    executor.enfileirar({ nome: 'render_imagem', projeto_id: projeto })
    await proximo_ciclo()
    await apagar_serie({ banco, executor, workspace }, projeto)
    expect(terminou).toBe(true)
  })

  it('job que não para: 409, e a série e a pasta continuam', async () => {
    // ignora o abort: só termina quando o teste o liberar
    let liberar!: () => void
    const preso = new Promise<void>((r) => { liberar = r })
    const manipulador: ManipuladorJob = async () => { await preso }
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: { render_imagem: manipulador }, gpus: GPUS })
    const projeto = projeto_de_teste(banco)
    const alias = obter_projeto(banco, projeto)!.alias!
    mkdirSync(path.join(workspace, 'projetos', alias), { recursive: true })
    const job = executor.enfileirar({ nome: 'render_imagem', projeto_id: projeto })
    await proximo_ciclo()

    const erro = await apagar_serie({ banco, executor, workspace, espera_max_ms: 50 }, projeto).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).status).toBe(409)
    expect(obter_projeto(banco, projeto)).not.toBeNull()
    expect(existsSync(path.join(workspace, 'projetos', alias))).toBe(true)
    expect(obter_job(banco, job.id)).not.toBeNull()
    liberar()
    await executor.aguardar(job.id)
    await proximo_ciclo()
  })

  it('série sem jobs: apaga e devolve zero', async () => {
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: {}, gpus: GPUS })
    const projeto = projeto_de_teste(banco)
    const r = await apagar_serie({ banco, executor, workspace }, projeto)
    expect(r).toEqual({ ok: true, jobs_cancelados: 0, vozes_sem_dono: [] })
    expect(obter_projeto(banco, projeto)).toBeNull()
  })
})

describe('apagar_serie: vozes ficam, áudios saem', () => {
  const inserir_voz = (id: string, nome: string, projeto_id: string | null, extra = ''): void => {
    banco.prepare(`INSERT INTO vozes_locais (id, nome, tipo, descricao, semente, criada_em, projeto_id${extra ? ', medidas' : ''}) VALUES (?, ?, 'desenhada', 'voz', 1, 1, ?${extra ? ', ?' : ''})`).run(...[id, nome, projeto_id, ...(extra ? [extra] : [])])
  }

  it('voz da série usada pelo narrador fica sem dono, os áudios saem com a pasta e o nome volta na resposta', async () => {
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: {}, gpus: GPUS })
    const projeto = projeto_de_teste(banco)
    const alias = obter_projeto(banco, projeto)!.alias!
    inserir_voz('v-serie', 'Narradora do Conto', projeto, '{"f0":1}')
    banco.prepare('UPDATE projetos SET voz_narrador = ? WHERE id = ?').run('voxcpm/v-serie', projeto)
    const pasta = path.join(workspace, 'projetos', alias, 'cena_1')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'voz.wav'), 'x')
    banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, voz_audio) VALUES ('c1', ?, 1, 'd', 's', 1, 'cena_1/voz.wav')").run(projeto)

    const r = await apagar_serie({ banco, executor, workspace }, projeto)
    expect(r.vozes_sem_dono).toEqual(['Narradora do Conto'])
    expect(banco.prepare("SELECT projeto_id, medidas FROM vozes_locais WHERE id = 'v-serie'").get()).toEqual({ projeto_id: null, medidas: '{"f0":1}' })
    expect(existsSync(path.join(workspace, 'projetos', alias))).toBe(false)
    expect(banco.prepare('SELECT COUNT(*) AS n FROM cenas WHERE projeto_id = ?').get(projeto)).toEqual({ n: 0 })
  })

  it('voz padrão e voz do usuário seguem iguais', async () => {
    const executor = criar_executor({ banco, relogio: relogio_real, manipuladores: {}, gpus: GPUS })
    const projeto = projeto_de_teste(banco)
    inserir_voz('padrao-x', 'Padrão X', null)
    inserir_voz('u1', 'Minha', null)
    const antes = banco.prepare('SELECT * FROM vozes_locais ORDER BY id').all()
    const r = await apagar_serie({ banco, executor, workspace }, projeto)
    expect(r.vozes_sem_dono).toEqual([])
    expect(banco.prepare('SELECT * FROM vozes_locais ORDER BY id').all()).toEqual(antes)
  })
})
