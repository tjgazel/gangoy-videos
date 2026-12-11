// episodio-editavel · 1.4 · Estados `desatualizada` (voz), `imagem_desatualizada` e
// `video_desatualizado` (render): arquivo presente + assinatura gravada não nula + diferente da atual.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { criar_projeto, obter_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { criar_personagem } from '../../../backend/personagens/personagens'
import {
  assinatura_imagem_atual,
  assinatura_video_atual,
  assinatura_voz_atual,
} from '../../../backend/midia/assinatura_cena'
import { estado_render_cenas, estado_voz_cenas } from '../../../backend/projetos/servico_estado_projeto'
import { criar_manipulador_render_video } from '../../../backend/midia/job_video_ken_burns'
import { rodar_job } from '../../apoio/rodar_job'
import { canal_semente } from '../../apoio/canal_semente'

// kits-e-motores · 4.5 · pesos da imagem = FLUX.2 klein do kit `imagem`, sem LoRA.
let pasta: string
let banco: DatabaseSync
let workspace: string

beforeAll(() => {
  pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-desatualizado-'))
  banco = abrir_banco(path.join(pasta, 'teste.sqlite'))
  workspace = path.join(pasta, 'ws')
})
afterAll(() => {
  banco.close()
  rmSync(pasta, { recursive: true, force: true })
})

function montar() {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Projeto ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste',
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 2,
    modo_voz: 'personagens',
    voz_narrador: 'pf_dora',
  })
  const ana = criar_personagem(banco, projeto.id, { nome: 'Ana', descricao_visual: 'ruiva', voz: 'pf_ana' })
  const beto = criar_personagem(banco, projeto.id, { nome: 'Beto', descricao_visual: 'alto', voz: 'pm_alex' })
  banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('red hair', ana.id)
  banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('tall', beto.id)
  const ins = banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, presentes, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  ins.run(`c-${projeto.id}-1`, projeto.id, 1, 'Cena 1', 'Olá!', 'Ana', JSON.stringify(['Ana']), 'a'.repeat(16), Date.now())
  ins.run(`c-${projeto.id}-2`, projeto.id, 2, 'Cena 2', 'Oi!', 'Beto', JSON.stringify(['Beto']), 'b'.repeat(16), Date.now())
  return { projeto, ana, beto }
}

function fake(projeto: Projeto, ordem: number, nome: string): void {
  const dir = pasta_cena(workspace, projeto.alias, ordem)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, nome), 'x')
}

function gravar(projeto_id: string, ordem: number, coluna: 'assinatura_voz' | 'assinatura_imagem' | 'assinatura_video', valor: string | null) {
  banco.prepare(`UPDATE cenas SET ${coluna} = ? WHERE projeto_id = ? AND ordem = ?`).run(valor, projeto_id, ordem)
}

const voz = (p: Projeto) => estado_voz_cenas(banco, p, workspace).map((c) => c.desatualizada)
const render = (p: Projeto) => estado_render_cenas(p, workspace, banco)

describe('voz desatualizada', () => {
  it('fala editada desatualiza; sintetizar de novo (gravar a atual) volta a false', () => {
    const { projeto } = montar()
    fake(projeto, 1, 'audio.wav')
    gravar(projeto.id, 1, 'assinatura_voz', assinatura_voz_atual(banco, projeto, 1))
    expect(voz(projeto)).toEqual([false, false])

    banco.prepare('UPDATE cenas SET texto_fala = ? WHERE projeto_id = ? AND ordem = ?').run('Tchau!', projeto.id, 1)
    expect(voz(projeto)).toEqual([true, false])

    gravar(projeto.id, 1, 'assinatura_voz', assinatura_voz_atual(banco, projeto, 1))
    expect(voz(projeto)).toEqual([false, false])
  })

  it('assinatura nula (áudio antigo) e áudio ausente não desatualizam', () => {
    const { projeto } = montar()
    fake(projeto, 1, 'audio.wav')
    banco.prepare('UPDATE cenas SET texto_fala = ? WHERE projeto_id = ? AND ordem = ?').run('Mudou', projeto.id, 1)
    expect(voz(projeto)).toEqual([false, false])
    gravar(projeto.id, 2, 'assinatura_voz', 'antiga')
    expect(voz(projeto)).toEqual([false, false]) // cena 2 sem audio.wav
  })
})

describe('imagem desatualizada', () => {
  it('ficha do personagem presente desatualiza só as cenas onde ele está', () => {
    const { projeto, ana } = montar()
    for (const o of [1, 2]) {
      fake(projeto, o, 'imagem.png')
      gravar(projeto.id, o, 'assinatura_imagem', assinatura_imagem_atual(banco, projeto, o))
    }
    expect(render(projeto).map((c) => c.imagem_desatualizada)).toEqual([false, false])

    banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('blonde hair', ana.id)
    expect(render(projeto).map((c) => c.imagem_desatualizada)).toEqual([true, false])
  })

  it('mídia antiga com assinatura nula → false', () => {
    const { projeto, ana } = montar()
    fake(projeto, 1, 'imagem.png')
    fake(projeto, 1, 'video.mp4')
    banco.prepare('UPDATE personagens SET descricao_visual = ? WHERE id = ?').run('loira', ana.id)
    const [c1] = render(projeto)
    expect(c1.imagem_desatualizada).toBe(false)
    expect(c1.video_desatualizado).toBe(false)
  })

  // kits-e-motores · 2.2 · o estilo do visual entra no positivo, que entra na assinatura da imagem.
  it('Troca de visual invalida a imagem: desenho_2d → realista desatualiza as cenas', () => {
    const { projeto } = montar()
    banco.prepare('UPDATE projetos SET visual = ? WHERE id = ?').run('desenho_2d', projeto.id)
    const desenho = obter_projeto(banco, projeto.id)!
    for (const o of [1, 2]) {
      fake(desenho, o, 'imagem.png')
      gravar(projeto.id, o, 'assinatura_imagem', assinatura_imagem_atual(banco, desenho, o))
    }
    expect(render(desenho).map((c) => c.imagem_desatualizada)).toEqual([false, false])

    banco.prepare('UPDATE projetos SET visual = ? WHERE id = ?').run('realista', projeto.id)
    const realista = obter_projeto(banco, projeto.id)!
    expect(assinatura_imagem_atual(banco, realista, 1)).not.toBe(assinatura_imagem_atual(banco, desenho, 1))
    expect(render(realista).map((c) => c.imagem_desatualizada)).toEqual([true, true])
  })
})

describe('vídeo desatualizado', () => {
  it('desatualiza quando a assinatura_imagem gravada muda depois do vídeo', () => {
    const { projeto } = montar()
    fake(projeto, 1, 'imagem.png')
    fake(projeto, 1, 'video.mp4')
    gravar(projeto.id, 1, 'assinatura_imagem', 'img-v1')
    gravar(projeto.id, 1, 'assinatura_video', assinatura_video_atual(banco, projeto, 1, workspace))
    expect(render(projeto)[0].video_desatualizado).toBe(false)

    gravar(projeto.id, 1, 'assinatura_imagem', 'img-v2') // imagem regerada depois do vídeo
    expect(render(projeto)[0].video_desatualizado).toBe(true)

    gravar(projeto.id, 1, 'assinatura_video', assinatura_video_atual(banco, projeto, 1, workspace))
    expect(render(projeto)[0].video_desatualizado).toBe(false)
  })

  it('o job Ken Burns grava a assinatura_video igual à atual', async () => {
    const { projeto } = montar()
    fake(projeto, 1, 'imagem.png')
    gravar(projeto.id, 1, 'assinatura_imagem', 'img-v1')
    const manipulador = criar_manipulador_render_video({
      ffmpeg_binario: () => 'ffmpeg-falso',
      banco,
      executar_ffmpeg: async (args) => { writeFileSync(args[args.length - 1], 'mp4-falso') },
    })
    const job = await rodar_job(
      banco,
      'render_video',
      manipulador,
      { alias: projeto.alias, ordem: 1, workspace, seed: 'abc123', duracao_cena_s: 5, resolucao: '720p' },
      { projeto_id: projeto.id },
    )
    expect(job.status).toBe('concluido')
    const gravada = (banco.prepare('SELECT assinatura_video AS a FROM cenas WHERE projeto_id = ? AND ordem = 1').get(projeto.id) as { a: string | null }).a
    expect(gravada).toBe(assinatura_video_atual(banco, projeto, 1, workspace))
    expect(render(projeto)[0].video_desatualizado).toBe(false)
  })
})

// referencias-visuais · 4.2 · motor e referências na assinatura da imagem.
describe('imagem desatualizada pela referência da ficha', () => {
  function aprovar(ficha_id: string, assinatura: string | null, em: number | null) {
    banco.prepare('UPDATE personagens SET referencia_indice = ?, referencia_assinatura = ?, referencia_aprovada_em = ? WHERE id = ?').run(assinatura ? 1 : null, assinatura, em, ficha_id)
  }
  function em_dia(projeto: Projeto) {
    for (const o of [1, 2]) {
      fake(projeto, o, 'imagem.png')
      gravar(projeto.id, o, 'assinatura_imagem', assinatura_imagem_atual(banco, projeto, o))
    }
  }
  const jobs = () => (banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n
  const flags = (p: Projeto) => render(p).map((c) => c.imagem_desatualizada)

  it('aprovar, trocar e remover desatualizam só as cenas da ficha; gerar de novo volta a em dia, sem criar job', () => {
    const { projeto, ana } = montar()
    em_dia(projeto)
    const antes = jobs()

    aprovar(ana.id, 'cand1', 1000)
    expect(flags(projeto)).toEqual([true, false])
    gravar(projeto.id, 1, 'assinatura_imagem', assinatura_imagem_atual(banco, projeto, 1))
    expect(flags(projeto)).toEqual([false, false])

    aprovar(ana.id, 'cand3', 2000)
    expect(flags(projeto)).toEqual([true, false])
    gravar(projeto.id, 1, 'assinatura_imagem', assinatura_imagem_atual(banco, projeto, 1))

    aprovar(ana.id, null, null)
    expect(flags(projeto)).toEqual([true, false])
    expect(jobs()).toBe(antes)
  })

  it('assinatura gravada pela regra anterior (só prompt e seed, sem motor) vem desatualizada', () => {
    const { projeto } = montar()
    fake(projeto, 1, 'imagem.png')
    gravar(projeto.id, 1, 'assinatura_imagem', 'a'.repeat(64))
    expect(flags(projeto)).toEqual([true, false])
  })
})
