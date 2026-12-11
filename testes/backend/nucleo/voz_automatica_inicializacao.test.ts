// vozes-automaticas · 3.6 · Inicialização: com o VoxCPM2 pronto, o servidor enfileira a voz automática dos
// personagens repetidos de todas as séries; sem ele, não enfileira nada.
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { criar_personagem } from '../../../backend/personagens/personagens'
import { criar_projeto } from '../../../backend/projetos/projetos'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_manipulador_controlado } from '../../apoio/manipulador_controlado'

const ctl = criar_manipulador_controlado()
const motor_falso = { async sintetizar() { throw new Error('não usado') }, encerrar() {} }
const dirs: string[] = []
const abertos: InstanciaServidor[] = []

// Cria o servidor, semeia a série com cinco homens (o quinto repete a voz do primeiro) e só então inicia.
async function iniciar(pronto: boolean): Promise<{ inst: InstanciaServidor; quinto: string }> {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-boot-vozauto-'))
  dirs.push(dir)
  const inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    deps_voz_local: { motor: motor_falso, pronto: () => pronto, ffprobe: async () => 10, ffmpeg: async () => {} },
    manipuladores: { criar_voz_personagem: ctl.manipulador },
  })
  abertos.push(inst)
  const projeto = criar_projeto(inst.banco, {
    titulo: 'Série', descricao: 'd', resolucao: '720p', duracao_cena_s: 5, num_cenas: 1,
    modo_voz: 'personagens', voz_narrador: 'pf_dora', canal_id: canal_semente(inst.banco),
  }).id
  let quinto = ''
  for (let n = 1; n <= 5; n++) {
    const p = criar_personagem(inst.banco, projeto, { nome: `H${n}`, descricao_visual: `H${n}`, genero: 'masculino', faixa_etaria: 'adulto', voz: null })
    inst.banco.prepare('UPDATE personagens SET voz = ?, criado_em = ? WHERE id = ?').run(`voxcpm/padrao-adulto_m${n === 5 ? 1 : n}`, n, p.id)
    if (n === 5) quinto = p.id
  }
  await inst.iniciar()
  return { inst, quinto }
}

const jobs_de_voz = (inst: InstanciaServidor) =>
  inst.banco.prepare("SELECT referencia FROM jobs WHERE nome = 'criar_voz_personagem'").all() as { referencia: string }[]

afterEach(async () => {
  for (const i of abertos.splice(0)) await i.parar()
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

describe('inicialização do servidor e a voz automática', () => {
  it('VoxCPM2 pronto: enfileira o job só para o quinto homem', async () => {
    const { inst, quinto } = await iniciar(true)
    await vi_esperar(() => jobs_de_voz(inst).length > 0)
    expect(jobs_de_voz(inst).map((j) => j.referencia)).toEqual([`voz_auto:${quinto}`])
  })

  it('VoxCPM2 não pronto: não enfileira nada', async () => {
    const { inst } = await iniciar(false)
    await new Promise((r) => setTimeout(r, 150))
    expect(jobs_de_voz(inst)).toHaveLength(0)
  })
})

async function vi_esperar(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 20))
}
