// projeto-visual · 1.2 · O visual do projeto aplica o modo de vídeo e o motor de movimento;
// editar um desses no Avançado vira `personalizado`; trocar o visual marca imagens como desatualizadas.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { atualizar_projeto, criar_projeto, obter_projeto, type ProjetoEntrada } from '../../../backend/projetos/projetos'
import { assinatura_imagem_atual } from '../../../backend/midia/assinatura_cena'
import { estado_render_cenas } from '../../../backend/projetos/servico_estado_projeto'
import { canal_semente } from '../../apoio/canal_semente'

let pasta: string
let banco: DatabaseSync
let workspace: string

beforeAll(() => {
  pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-visual-'))
  banco = abrir_banco(path.join(pasta, 'teste.sqlite'))
  workspace = path.join(pasta, 'ws')
})
afterAll(() => {
  banco.close()
  rmSync(pasta, { recursive: true, force: true })
})

function dados(extra: Partial<ProjetoEntrada> = {}): ProjetoEntrada {
  return {
    titulo: `Projeto ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste',
    modelo: 'm',
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 1,
    modo_voz: 'narrado',
    voz_narrador: 'pf_dora',
    canal_id: canal_semente(banco),
    ...extra,
  }
}


describe('visual do projeto', () => {
  it('projeto existente (sem visual) fica com visual null', () => {
    const p = criar_projeto(banco, dados())
    expect(p.visual).toBeNull()
  })

  it('POST com visual aplica os campos do visual', () => {
    const p = criar_projeto(banco, dados({ visual: 'realista' }))
    expect(p.visual).toBe('realista')
    expect(p.modo_video).toBe('movimento')
    expect(p.modelo_movimento).toBe('wan')
    const d = criar_projeto(banco, dados({ visual: 'desenho_2d' }))
    expect(d.modo_video).toBe('ken_burns')
    expect(d.modelo_movimento).toBe('wan')
  })

  it('Escolher Animação 3D: salvar com visual animacao_3d grava o visual, o modo de vídeo e o motor', () => {
    const p = criar_projeto(banco, dados())
    const a = atualizar_projeto(banco, p.id, { ...dados(), titulo: p.titulo, visual: 'animacao_3d' })!
    expect(a.visual).toBe('animacao_3d')
    expect(a.modo_video).toBe('movimento')
    expect(a.modelo_movimento).toBe('wan')
  })

  it('Ajuste no Avançado: outro modo de vídeo num projeto livro_ilustrado vira personalizado', () => {
    const p = criar_projeto(banco, dados({ visual: 'livro_ilustrado' }))
    expect(p.modo_video).toBe('ken_burns')
    const a = atualizar_projeto(banco, p.id, { ...dados(), titulo: p.titulo, modo_video: 'movimento' })!
    expect(a.visual).toBe('personalizado')
  })

  it('Troca marca para refazer: mudar o visual desatualiza a imagem e não cria jobs', () => {
    const p = criar_projeto(banco, dados({ visual: 'livro_ilustrado' }))
    banco
      .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, presentes, seed, criado_em) VALUES (?, ?, 1, ?, ?, ?, ?, ?)')
      .run(`c-${p.id}`, p.id, 'Cena 1', 'Olá!', '[]', 'a'.repeat(16), Date.now())
    const dir = pasta_cena(workspace, p.alias, 1)
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'imagem.png'), 'x')
    banco.prepare('UPDATE cenas SET assinatura_imagem = ? WHERE projeto_id = ?').run(assinatura_imagem_atual(banco, p, 1), p.id)
    expect(estado_render_cenas(p, workspace, banco)[0].imagem_desatualizada).toBe(false)

    const a = atualizar_projeto(banco, p.id, { ...dados(), titulo: p.titulo, visual: 'desenho_2d' })!
    expect(a.visual).toBe('desenho_2d')
    expect(estado_render_cenas(a, workspace, banco)[0].imagem_desatualizada).toBe(true)
    expect((banco.prepare('SELECT COUNT(*) AS n FROM jobs').get() as { n: number }).n).toBe(0)
    expect(obter_projeto(banco, p.id)!.visual).toBe('desenho_2d')
  })
})
