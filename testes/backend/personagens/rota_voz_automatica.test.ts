// vozes-automaticas · 4.1 (D10) · POST /api/personagens/:id/voz-automatica (spec "Gerar voz pelo cartão do personagem").
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'
import { esquema_job } from '../../../compartilhado/contratos/job'

const ctl = criar_manipulador_controlado()
const motor_falso = { async sintetizar() { throw new Error('não usado') }, encerrar() {} }
let dirs: string[] = []
let com_motor: InstanciaServidor
let sem_motor: InstanciaServidor

async function servidor(pronto: boolean): Promise<InstanciaServidor> {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rota-vozauto-'))
  dirs.push(dir)
  const inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    deps_voz_local: { motor: motor_falso, pronto: () => pronto, ffprobe: async () => 10, ffmpeg: async () => {} },
    manipuladores: { criar_voz_personagem: ctl.manipulador },
  })
  await inst.iniciar()
  return inst
}

function ficha(inst: InstanciaServidor, nome = 'Tonho'): string {
  const projeto = criar_projeto(inst.banco, {
    titulo: `P ${nome}`, descricao: 'd', resolucao: '720p', duracao_cena_s: 5, num_cenas: 1,
    modo_voz: 'personagens', voz_narrador: 'pf_dora', canal_id: canal_semente(inst.banco),
  }).id
  return criar_personagem(inst.banco, projeto, { nome, descricao_visual: nome, genero: 'masculino', faixa_etaria: 'adulto', voz: 'voxcpm/padrao-adulto_m1' }).id
}

const pedir = (inst: InstanciaServidor, id: string) => fetch(`http://127.0.0.1:${inst.porta}/api/personagens/${id}/voz-automatica`, { method: 'POST' })

beforeAll(async () => {
  com_motor = await servidor(true)
  sem_motor = await servidor(false)
})
afterAll(async () => {
  await com_motor?.parar()
  await sem_motor?.parar()
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

describe('POST /api/personagens/:id/voz-automatica', () => {
  it('pedido pela API: 202 com o job interativo; o segundo pedido com o job ativo recebe 409', async () => {
    const id = ficha(com_motor)
    const r = await pedir(com_motor, id)
    expect(r.status).toBe(202)
    const { job } = (await r.json()) as { job: unknown }
    const parsed = esquema_job.parse(job)
    expect(parsed).toMatchObject({ nome: 'criar_voz_personagem', prioridade: 'interativo', referencia: `voz_auto:${id}` })
    const { parametros } = com_motor.banco.prepare('SELECT parametros FROM jobs WHERE id = ?').get(parsed.id) as { parametros: string }
    expect(JSON.parse(parametros)).toMatchObject({ personagem_id: id, voz_anterior: 'voxcpm/padrao-adulto_m1', origem: 'usuario' })

    const r2 = await pedir(com_motor, id)
    expect(r2.status).toBe(409)
    expect(((await r2.json()) as { erro: string }).erro).toMatch(/voz/i)
  })

  it('personagem inexistente: 404 em pt-BR', async () => {
    expect((await pedir(com_motor, 'nao-existe')).status).toBe(404)
  })

  it('VoxCPM2 ausente: 503 em pt-BR e nenhum job criado', async () => {
    const id = ficha(sem_motor)
    const r = await pedir(sem_motor, id)
    expect(r.status).toBe(503)
    expect(((await r.json()) as { erro: string }).erro).toMatch(/VoxCPM2/)
    expect(sem_motor.banco.prepare("SELECT count(*) AS n FROM jobs WHERE nome = 'criar_voz_personagem'").get()).toEqual({ n: 0 })
  })
})
