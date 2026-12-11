// estudio-shell-ui · 5.2/5.3 · Estado por cena (render e voz) e pipeline do projeto.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { assinaturas_atuais } from '../../../backend/linha_do_tempo/linhas_do_tempo'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { criar_projeto, type Projeto } from '../../../backend/projetos/projetos'
import { criar_job, concluir_job, falhar_job, marcar_executando } from '../../../backend/fila/fila_jobs'
import { esquema_pipeline, ORDEM_ETAPAS } from '../../../compartilhado/contratos/pipeline'
import { criar_personagem } from '../../../backend/personagens/personagens'
import {
  calcular_pipeline,
  estado_render_cenas,
  estado_render_final,
  estado_voz_cenas,
} from '../../../backend/projetos/servico_estado_projeto'
import { canal_semente } from '../../apoio/canal_semente'
import { enfileirar_imagem_cena } from '../../../backend/midia/enfileirar_midia'
import type { ExecutorJobs } from '../../../backend/fila/executor_jobs'
import { esquema_estado_render } from '../../../compartilhado/contratos/estado_render'

let pasta: string
let banco: DatabaseSync
let workspace: string
let contador = 0

function novo_projeto(num_cenas = 3): Projeto {
  contador += 1
  return criar_projeto(banco, {
    titulo: `Projeto Estado ${contador}`,
    descricao: 'descrição',
    estilo: null,
    resolucao: '720p',
    duracao_cena_s: 5,
    num_cenas,
    modo_voz: 'narrado',
    voz_narrador: 'pf_dora',
    canal_id: canal_semente(banco),
  } as never)
}

function arquivo(projeto: Projeto, ...partes: string[]): string {
  const destino = path.join(workspace, 'projetos', projeto.alias, ...partes)
  mkdirSync(path.dirname(destino), { recursive: true })
  writeFileSync(destino, 'x')
  return destino
}

// Define o mtime (em segundos desde a época) de um arquivo já criado.
function com_mtime(caminho: string, segundos: number): void {
  utimesSync(caminho, segundos, segundos)
}

// Critério do final desatualizado (montagem.ts): linha do tempo do episódio gravada depois do final.
// As assinaturas gravadas são as do estado de agora (linha em dia com as cenas).
function linha_gravada(projeto: Projeto, episodio: number, atualizada_em: number): void {
  const ordens = Array.from({ length: projeto.num_cenas }, (_, i) => i + 1)
  const assinaturas = JSON.stringify(assinaturas_atuais(banco, workspace, projeto, ordens).assinaturas)
  banco.prepare(`INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em) VALUES (?, ?, 1, '{}', '{}', ?, ?, ?) ON CONFLICT (projeto_id, episodio) DO UPDATE SET atualizada_em = excluded.atualizada_em, assinaturas = excluded.assinaturas`).run(projeto.id, episodio, assinaturas, atualizada_em, atualizada_em)
}

beforeAll(() => {
  pasta = mkdtempSync(path.join(tmpdir(), 'estado-projeto-'))
  banco = abrir_banco(path.join(pasta, 'app.db'))
  workspace = path.join(pasta, 'ws')
  mkdirSync(workspace, { recursive: true })
})

afterAll(() => {
  banco.close()
  rmSync(pasta, { recursive: true, force: true })
})

describe('estado_render_cenas', () => {
  it('lê arquivos do workspace', () => {
    const p = novo_projeto(2)
    arquivo(p, 'cena_1', 'video.mp4')
    const cenas = estado_render_cenas(p, workspace)
    expect(cenas.map(({ video_url: _v, ...resto }) => resto)).toEqual([
      { ordem: 1, imagem: false, imagem_atualizada_em: null, video: true, imagem_desatualizada: false, video_desatualizado: false, referencias: [], sem_referencia: [] },
      { ordem: 2, imagem: false, imagem_atualizada_em: null, video: false, imagem_desatualizada: false, video_desatualizado: false, referencias: [], sem_referencia: [] },
    ])
  })

  it('video_url usa /api/midia com ?v= quando há vídeo e null sem vídeo', () => {
    const p = novo_projeto(2)
    arquivo(p, 'cena_1', 'video.mp4')
    const [c1, c2] = estado_render_cenas(p, workspace)
    expect(c1.video_url).toMatch(new RegExp(String.raw`^/api/midia/${p.id}/cena_1/video\.mp4\?v=\d+`))
    expect(c2.video_url).toBeNull()
  })

  it('estado_render_final informa o MP4 final', () => {
    const p = novo_projeto(1)
    expect(estado_render_final(p, workspace)).toEqual({ presente: false, caminho: null, tamanho_bytes: null })
    arquivo(p, 'video_final.mp4')
    const final = estado_render_final(p, workspace)
    expect(final.presente).toBe(true)
    expect(final.tamanho_bytes).toBe(1)
    expect(final.caminho).toBe(path.join(workspace, 'projetos', p.alias, 'video_final.mp4'))
  })
})

describe('estado_voz_cenas', () => {
  it('devolve o status do último job sintetizar_voz pela referência e o audio', () => {
    const p = novo_projeto(2)
    arquivo(p, 'cena_2', 'audio.wav')
    const antigo = criar_job(banco, { nome: 'sintetizar_voz', referencia: `voz:${p.id}:cena_1` })
    falhar_job(banco, antigo.id, 'falhou', 'tente', Date.now())
    const t0 = Date.now()
    while (Date.now() === t0) { /* garante criado_em maior no job seguinte */ }
    const novo = criar_job(banco, { nome: 'sintetizar_voz', referencia: `voz:${p.id}:cena_1` })
    marcar_executando(banco, novo.id)
    concluir_job(banco, novo.id, Date.now())
    expect(estado_voz_cenas(banco, p, workspace)).toEqual([
      { ordem: 1, status: 'concluido', audio: false, atualizado_em: null, desatualizada: false },
      { ordem: 2, status: null, audio: true, atualizado_em: expect.any(String), desatualizada: false },
    ])
  })
})

// ───────────────────────── 5.3 · calcular_pipeline ─────────────────────────
// Grava o roteiro (enredo + cenas no banco) sem passar pelo Ollama.
function com_roteiro(p: Projeto): void {
  banco.prepare('UPDATE projetos SET enredo = ? WHERE id = ?').run('Era uma vez.', p.id)
  const insere = banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (let ordem = 1; ordem <= p.num_cenas; ordem++) {
    insere.run(`cena-${p.id}-${ordem}`, p.id, ordem, 'desc', 'fala', 'narrador', '1', Date.now())
  }
}

function por_id(etapas: Array<{ id: string }>, id: string) {
  return etapas.find((e) => e.id === id) as {
    id: string
    estado: string
    feitas: number
    total: number
    motivo?: string
  }
}

describe('calcular_pipeline', () => {
  it('projeto sem enredo: roteiro pendente e demais bloqueadas', () => {
    const p = novo_projeto(3)
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(etapas.map((e) => e.id)).toEqual([...ORDEM_ETAPAS])
    expect(por_id(etapas, 'roteiro').estado).toBe('pendente')
    for (const e of etapas.slice(1)) {
      expect(e.estado).toBe('bloqueada')
      expect(e.motivo).toBe('Gere o roteiro primeiro.')
    }
    expect(esquema_pipeline.parse({ etapas })).toBeTruthy()
  })

  it('roteiro só com narrador e sem personagens: etapa personagens pronta (não é destino do redirect)', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(por_id(etapas, 'personagens')).toMatchObject({
      estado: 'pronta',
      feitas: 0,
      total: 0,
      motivo: 'Roteiro narrado, sem personagens.',
    })
  })

  it('objeto e cenário não contam como personagem: etapa personagens pronta 0/0', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    criar_personagem(banco, p.id, { nome: 'Ovo', descricao_visual: 'ovo verde', tipo: 'objeto' })
    criar_personagem(banco, p.id, { nome: 'Cabana', descricao_visual: 'cabana', tipo: 'cenario' })
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(por_id(etapas, 'personagens')).toMatchObject({ estado: 'pronta', feitas: 0, total: 0 })
  })

  it('cena com falante e nenhum personagem: etapa personagens pendente', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    banco.prepare("UPDATE cenas SET falante = 'Lia' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(por_id(etapas, 'personagens')).toMatchObject({ estado: 'pendente', feitas: 0, total: 0 })
  })

  it('3 cenas, 2 áudios e 3 vídeos: voz pendente 2/3, render pronta 3/3, montagem bloqueada pela voz', () => {
    const p = novo_projeto(3)
    com_roteiro(p)
    criar_personagem(banco, p.id, { nome: 'Ana', descricao_visual: 'v', voz: 'pf_ana' } as never)
    arquivo(p, 'cena_1', 'audio.wav')
    arquivo(p, 'cena_2', 'audio.wav')
    for (const n of [1, 2, 3]) arquivo(p, `cena_${n}`, 'video.mp4')
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(por_id(etapas, 'roteiro').estado).toBe('pronta')
    expect(por_id(etapas, 'personagens')).toMatchObject({ estado: 'pronta', feitas: 1, total: 1 })
    expect(por_id(etapas, 'cenas')).toMatchObject({ estado: 'pronta', feitas: 3, total: 3 })
    expect(por_id(etapas, 'voz')).toMatchObject({ estado: 'pendente', feitas: 2, total: 3 })
    expect(por_id(etapas, 'render')).toMatchObject({ estado: 'pronta', feitas: 3, total: 3 })
    const montagem = por_id(etapas, 'montagem')
    expect(montagem.estado).toBe('bloqueada')
    expect(montagem.motivo).toContain('voz')
    expect(esquema_pipeline.parse({ etapas })).toBeTruthy()
  })

  it('cena sem fala: voz conta só cenas com fala e a montagem não exige o áudio dela', () => {
    const p = novo_projeto(3)
    com_roteiro(p)
    banco.prepare("UPDATE cenas SET texto_fala = '' WHERE projeto_id = ? AND ordem = 2").run(p.id)
    for (const n of [1, 2, 3]) arquivo(p, `cena_${n}`, 'video.mp4')
    arquivo(p, 'cena_1', 'audio.wav')
    let etapas = calcular_pipeline(banco, p.id, workspace).etapas
    expect(por_id(etapas, 'voz')).toMatchObject({ estado: 'pendente', feitas: 1, total: 2 })
    arquivo(p, 'cena_3', 'audio.wav')
    etapas = calcular_pipeline(banco, p.id, workspace).etapas
    expect(por_id(etapas, 'voz')).toMatchObject({ estado: 'pronta', feitas: 2, total: 2 })
    expect(por_id(etapas, 'montagem').estado).toBe('pendente')
  })

  it('nenhuma cena com fala: voz pronta 0/0 com motivo "Roteiro sem falas."', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    banco.prepare("UPDATE cenas SET texto_fala = '' WHERE projeto_id = ?").run(p.id)
    for (const n of [1, 2]) arquivo(p, `cena_${n}`, 'video.mp4')
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(por_id(etapas, 'voz')).toMatchObject({ estado: 'pronta', feitas: 0, total: 0, motivo: 'Roteiro sem falas.' })
    expect(por_id(etapas, 'montagem').estado).toBe('pendente')
    expect(esquema_pipeline.parse({ etapas })).toBeTruthy()
  })

  it('3 cenas só com imagem: render 0/3, não pronta', () => {
    const p = novo_projeto(3)
    com_roteiro(p)
    for (const n of [1, 2, 3]) arquivo(p, `cena_${n}`, 'imagem.png')
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    const render = por_id(etapas, 'render') as { estado: string }
    expect(render).toMatchObject({ feitas: 0, total: 3 })
    expect(render.estado).not.toBe('pronta')
  })

  it('render liberado sem voz', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    const { etapas } = calcular_pipeline(banco, p.id, workspace)
    expect(por_id(etapas, 'render').estado).toBe('pendente')
    expect(por_id(etapas, 'voz').estado).toBe('pendente')
    expect(por_id(etapas, 'montagem').estado).toBe('bloqueada')
  })

  it('último job de voz em erro: voz erro', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    const job = criar_job(banco, { nome: 'sintetizar_voz', referencia: `voz:${p.id}:cena_1` })
    falhar_job(banco, job.id, 'falhou', 'tente de novo', Date.now())
    expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'voz').estado).toBe('erro')
  })

  it('job de voz executando: voz andamento', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    const job = criar_job(banco, { nome: 'sintetizar_voz', referencia: `voz:${p.id}:cena_2` })
    marcar_executando(banco, job.id)
    expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'voz').estado).toBe('andamento')
  })

  it('montagem_pronta_com_final_novo: final mais novo que vídeos e áudios → pronta', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    for (const n of [1, 2]) {
      com_mtime(arquivo(p, `cena_${n}`, 'audio.wav'), 1000)
      com_mtime(arquivo(p, `cena_${n}`, 'video.mp4'), 1000)
    }
    let etapas = calcular_pipeline(banco, p.id, workspace).etapas
    expect(por_id(etapas, 'montagem')).toMatchObject({ estado: 'pendente', feitas: 0, total: 1 })
    com_mtime(arquivo(p, 'video_final.mp4'), 2000)
    etapas = calcular_pipeline(banco, p.id, workspace).etapas
    expect(por_id(etapas, 'voz').estado).toBe('pronta')
    expect(por_id(etapas, 'montagem')).toMatchObject({ estado: 'pronta', feitas: 1, total: 1 })
    expect(esquema_pipeline.parse({ etapas })).toBeTruthy()
  })

  it('montagem_desatualizada: a linha do tempo remontada depois do final → pendente com motivo', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    for (const n of [1, 2]) {
      com_mtime(arquivo(p, `cena_${n}`, 'audio.wav'), 1000)
      com_mtime(arquivo(p, `cena_${n}`, 'video.mp4'), 1000)
    }
    com_mtime(arquivo(p, 'video_final.mp4'), 2000)
    linha_gravada(p, 1, 3_000_000) // linha do tempo remontada depois do final
    const montagem = por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')
    expect(montagem).toMatchObject({
      estado: 'pendente',
      feitas: 0,
      total: 1,
      motivo: 'desatualizado — exporte de novo',
    })
  })

  it('montagem_voz_regerada: final exportado com a linha atual; a voz de uma cena regerada sem remontar → desatualizado', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    for (const n of [1, 2]) {
      com_mtime(arquivo(p, `cena_${n}`, 'audio.wav'), 1000)
      com_mtime(arquivo(p, `cena_${n}`, 'video.mp4'), 1000)
    }
    com_mtime(arquivo(p, 'video_final.mp4'), 2000)
    linha_gravada(p, 1, 1_500_000) // linha em dia, gravada antes do final
    expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')).toMatchObject({ estado: 'pronta' })
    com_mtime(arquivo(p, 'cena_1', 'audio.wav'), 1500) // voz regerada, sem remontar
    expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')).toMatchObject({ estado: 'pendente', motivo: 'desatualizado — exporte de novo' })
  })

  it('montagem_marca_da_linha: final com a marca de outra linha fica desatualizado mesmo com a linha mais velha que o MP4', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    for (const n of [1, 2]) {
      com_mtime(arquivo(p, `cena_${n}`, 'audio.wav'), 1000)
      com_mtime(arquivo(p, `cena_${n}`, 'video.mp4'), 1000)
    }
    com_mtime(arquivo(p, 'video_final.mp4'), 2000)
    linha_gravada(p, 1, 1_500_000) // remontada antes do MP4 terminar (export enfileirado com a linha anterior)
    writeFileSync(path.join(workspace, 'projetos', p.alias, 'video_final.json'), JSON.stringify({ linha_marca: 'marca-da-linha-anterior' }))
    expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')).toMatchObject({ estado: 'pendente', motivo: 'desatualizado — exporte de novo' })
  })

  describe('Contagem por episódio', () => {
    function projeto_3_episodios(): Projeto {
      const p = novo_projeto(3)
      com_roteiro(p)
      for (const n of [1, 2, 3]) {
        banco.prepare('UPDATE cenas SET episodio = ? WHERE projeto_id = ? AND ordem = ?').run(n, p.id, n)
        com_mtime(arquivo(p, `cena_${n}`, 'audio.wav'), 1000)
        com_mtime(arquivo(p, `cena_${n}`, 'video.mp4'), 1000)
      }
      return p
    }

    it('só ep1 e ep3 com finais atualizados → pendente 2/3', () => {
      const p = projeto_3_episodios()
      com_mtime(arquivo(p, 'video_final_ep1.mp4'), 2000)
      com_mtime(arquivo(p, 'video_final_ep3.mp4'), 2000)
      const montagem = por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')
      expect(montagem).toMatchObject({ estado: 'pendente', feitas: 2, total: 3 })
      expect(montagem.motivo).toBeUndefined()
    })

    it('os 3 finais atualizados → pronta 3/3', () => {
      const p = projeto_3_episodios()
      for (const n of [1, 2, 3]) com_mtime(arquivo(p, `video_final_ep${n}.mp4`), 2000)
      const montagem = por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')
      expect(montagem).toMatchObject({ estado: 'pronta', feitas: 3, total: 3 })
    })

    it('final de um episódio desatualizado → pendente com motivo', () => {
      const p = projeto_3_episodios()
      for (const n of [1, 2, 3]) com_mtime(arquivo(p, `video_final_ep${n}.mp4`), 2000)
      linha_gravada(p, 2, 3_000_000)
      const montagem = por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')
      expect(montagem).toMatchObject({ estado: 'pendente', feitas: 2, total: 3, motivo: 'desatualizado — exporte de novo' })
    })
  })

  it('montagem_bloqueada_sem_render: final presente sem vídeos continua bloqueada', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    for (const n of [1, 2]) arquivo(p, `cena_${n}`, 'audio.wav')
    arquivo(p, 'video_final.mp4')
    const montagem = por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'montagem')
    expect(montagem.estado).toBe('bloqueada')
    expect(montagem.motivo).toContain('Renderize')
  })

  describe('Aprovação do plano (resumo-geral-aprovado)', () => {
    function com_plano(p: Projeto, aprovado: boolean): void {
      banco.prepare('INSERT INTO episodios (projeto_id, numero, titulo, resumo) VALUES (?, 1, ?, ?)').run(p.id, 'Ep 1', 'r')
      if (aprovado) banco.prepare('UPDATE projetos SET plano_aprovado_em = ? WHERE id = ?').run(Date.now(), p.id)
    }

    it('plano gravado sem aprovação e sem job: roteiro pendente com o motivo de aprovar', () => {
      const p = novo_projeto(2)
      com_roteiro(p)
      com_plano(p, false)
      expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'roteiro')).toMatchObject({
        estado: 'pendente',
        feitas: 1,
        total: 1,
        motivo: 'Revise e aprove o plano para gerar o episódio 1.',
      })
    })

    it('plano aprovado sem cenas: roteiro pendente sem motivo', () => {
      const p = novo_projeto(2)
      banco.prepare('UPDATE projetos SET enredo = ? WHERE id = ?').run('Era uma vez.', p.id)
      com_plano(p, true)
      const roteiro = por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'roteiro')
      expect(roteiro.estado).toBe('pendente')
      expect(roteiro.motivo).toBeUndefined()
    })

    it('job de enredo executando: roteiro andamento, mesmo sem aprovação', () => {
      const p = novo_projeto(2)
      com_roteiro(p)
      com_plano(p, false)
      const job = criar_job(banco, { nome: 'gerar_enredo', referencia: `enredo:${p.id}:final` })
      marcar_executando(banco, job.id)
      expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'roteiro').estado).toBe('andamento')
    })

    it('último job de enredo em erro: roteiro erro', () => {
      const p = novo_projeto(2)
      com_roteiro(p)
      com_plano(p, false)
      const job = criar_job(banco, { nome: 'gerar_enredo', referencia: `enredo:${p.id}:final` })
      falhar_job(banco, job.id, 'falhou', 'tente de novo', Date.now())
      expect(por_id(calcular_pipeline(banco, p.id, workspace).etapas, 'roteiro').estado).toBe('erro')
    })
  })
})

// voz-exclusiva-personagem · 3.1 · `personagens_sem_voz` e o motivo na montagem.
describe('voz-exclusiva-personagem 3.1 — personagens sem voz no estado', () => {
  it('modo personagens com Rui sem voz: lista Rui e a montagem bloqueia citando Rui', () => {
    const p = novo_projeto(2)
    com_roteiro(p)
    for (const n of [1, 2]) {
      arquivo(p, `cena_${n}`, 'audio.wav')
      arquivo(p, `cena_${n}`, 'video.mp4')
    }
    banco.prepare("UPDATE projetos SET modo_voz = 'personagens' WHERE id = ?").run(p.id)
    criar_personagem(banco, p.id, { nome: 'Rui', descricao_visual: 'menino' })
    criar_personagem(banco, p.id, { nome: 'Ovo', descricao_visual: 'ovo', tipo: 'objeto' })
    const pipeline = calcular_pipeline(banco, p.id, workspace)
    expect(pipeline.personagens_sem_voz).toEqual(['Rui'])
    const montagem = por_id(pipeline.etapas, 'montagem')
    expect(montagem.estado).toBe('bloqueada')
    expect(montagem.motivo).toContain('Falta voz para: Rui')
    expect(esquema_pipeline.parse(pipeline)).toBeTruthy()

    banco.prepare("UPDATE personagens SET voz = 'voz_rui' WHERE projeto_id = ? AND nome = 'Rui'").run(p.id)
    const depois = calcular_pipeline(banco, p.id, workspace)
    expect(depois.personagens_sem_voz).toEqual([])
    expect(por_id(depois.etapas, 'montagem').estado).not.toBe('bloqueada')
  })

  it('modo narrado: lista vazia mesmo com personagem sem voz', () => {
    const p = novo_projeto(2)
    criar_personagem(banco, p.id, { nome: 'Rui', descricao_visual: 'menino' })
    expect(calcular_pipeline(banco, p.id, workspace).personagens_sem_voz).toEqual([])
  })
})

// referencias-visuais · 4.4 · O estado de render traz as referências que a cena consulta e as fichas sem referência.
describe('estado_render_cenas: referências da cena', () => {
  function com_fichas() {
    const p = novo_projeto(2)
    const ana = criar_personagem(banco, p.id, { nome: 'Ana', descricao_visual: 'ruiva', voz: 'pf_ana' })
    const leo = criar_personagem(banco, p.id, { nome: 'Léo', descricao_visual: 'alto', voz: 'pm_alex' })
    const cabana = criar_personagem(banco, p.id, { nome: 'Cabana', descricao_visual: 'cabana', tipo: 'cenario' })
    banco.prepare('UPDATE personagens SET referencia_indice = 1, referencia_assinatura = ?, referencia_aprovada_em = ? WHERE id = ?').run('cand1', 500, ana.id)
    const ins = banco.prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, presentes, cenario, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    ins.run(`c1-${p.id}`, p.id, 1, 'Cena 1', 'Oi', 'Ana', JSON.stringify(['Ana', 'Léo']), 'Cabana', 'a'.repeat(16), Date.now())
    ins.run(`c2-${p.id}`, p.id, 2, 'Cena 2', 'Olá', 'Léo', JSON.stringify(['Léo']), null, 'b'.repeat(16), Date.now())
    return { p, ana, leo, cabana }
  }

  it('lista as referências usadas (ficha, nome, tipo, assinatura e data) e quem está sem referência', () => {
    const { p, ana } = com_fichas()
    const [c1, c2] = estado_render_cenas(p, workspace, banco)
    expect(c1.referencias).toEqual([{ ficha_id: ana.id, nome: 'Ana', tipo: 'personagem', assinatura: 'cand1', aprovada_em: 500, url: `/api/midia/${p.id}/fichas/${ana.id}/referencia.png?v=500` }])
    expect(c1.sem_referencia).toEqual(['Léo', 'Cabana'])
    expect(c2.referencias).toEqual([])
    expect(c2.sem_referencia).toEqual(['Léo'])
    expect(esquema_estado_render.safeParse({ alias: p.alias, cenas: [c1, c2], final: estado_render_final(p, workspace) }).success).toBe(true)
  })

  it('sem o banco os dois campos vêm vazios', () => {
    const { p } = com_fichas()
    const [c1] = estado_render_cenas(p, workspace)
    expect(c1.referencias).toEqual([])
    expect(c1.sem_referencia).toEqual([])
  })

  it('gerar o pendente sem nenhuma referência não é recusado e enfileira sem referências', () => {
    const p = novo_projeto(1)
    const ana = criar_personagem(banco, p.id, { nome: 'Ana', descricao_visual: 'ruiva', voz: 'pf_ana' })
    banco.prepare('UPDATE personagens SET descricao_visual_en = ? WHERE id = ?').run('red hair', ana.id)
    banco.prepare('INSERT INTO cenas (id, projeto_id, ordem, descricao, falante, presentes, seed, criado_em) VALUES (?, ?, 1, ?, ?, ?, ?, ?)').run(`c-${p.id}`, p.id, 'Cena', 'Ana', JSON.stringify(['Ana']), 'a'.repeat(16), Date.now())
    let pedido: { parametros: Record<string, unknown> } | undefined
    const executor = { enfileirar: (j: { parametros: Record<string, unknown> }) => ((pedido = j), { id: 'j1' }) } as unknown as ExecutorJobs
    expect(() => enfileirar_imagem_cena(banco, executor, p, 1, 'batch', workspace)).not.toThrow()
    expect(pedido!.parametros.referencias).toBeUndefined()
    expect(pedido!.parametros.prompt).not.toContain('Reference images')
    expect(estado_render_cenas(p, workspace, banco)[0].sem_referencia).toEqual(['Ana'])
  })
})
