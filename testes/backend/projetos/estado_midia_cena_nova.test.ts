// Cena recriada ("Gerar de novo este episódio"): mídia mais antiga que a cena conta como desatualizada
// mesmo com assinatura null; mídia gerada depois da cena com assinatura null continua aceita.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { criar_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { estado_render_cenas, estado_voz_cenas } from '../../../backend/projetos/servico_estado_projeto'
import { canal_semente } from '../../apoio/canal_semente'

let pasta: string
let banco: DatabaseSync
let workspace: string

beforeAll(() => {
  pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-cena-nova-'))
  banco = abrir_banco(path.join(pasta, 'teste.sqlite'))
  workspace = path.join(pasta, 'ws')
})
afterAll(() => {
  banco.close()
  rmSync(pasta, { recursive: true, force: true })
})

function montar(): Projeto {
  const projeto = criar_projeto(banco, {
    canal_id: canal_semente(banco),
    titulo: `Projeto ${Math.random().toString(36).slice(2, 8)}`,
    descricao: 'teste',
    modelo: 'm',
    estilo: null,
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas: 1,
    modo_voz: 'personagens',
    voz_narrador: 'pf_dora',
    checkpoint: 'ckpt.safetensors',
  })
  banco
    .prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, presentes, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(`c-${projeto.id}-1`, projeto.id, 1, 'Cena 1', 'Olá!', 'Ana', '[]', 'a'.repeat(16), Date.now())
  return projeto
}

function midias(projeto: Projeto, deslocamento_ms: number): void {
  const dir = pasta_cena(workspace, projeto.alias, 1)
  mkdirSync(dir, { recursive: true })
  const quando = new Date(Date.now() + deslocamento_ms)
  for (const nome of ['imagem.png', 'video.mp4', 'audio.wav']) {
    const arq = path.join(dir, nome)
    writeFileSync(arq, 'x')
    utimesSync(arq, quando, quando)
  }
}

describe('mídia de cena recriada', () => {
  it('arquivos anteriores à cena com assinaturas null ficam desatualizados', () => {
    const projeto = montar()
    midias(projeto, -3_600_000)
    const r = estado_render_cenas(projeto, workspace, banco)[0]
    expect(r.imagem_desatualizada).toBe(true)
    expect(r.video_desatualizado).toBe(true)
    expect(estado_voz_cenas(banco, projeto, workspace)[0].desatualizada).toBe(true)
  })

  it('arquivos gerados depois da cena com assinaturas null continuam aceitos', () => {
    const projeto = montar()
    midias(projeto, 1000)
    const r = estado_render_cenas(projeto, workspace, banco)[0]
    expect(r.imagem_desatualizada).toBe(false)
    expect(r.video_desatualizado).toBe(false)
    expect(estado_voz_cenas(banco, projeto, workspace)[0].desatualizada).toBe(false)
  })
})
