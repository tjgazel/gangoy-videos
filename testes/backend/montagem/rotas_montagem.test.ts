// voz-e-montagem-na-tela · 4.1 · GET /api/projetos/:id/montagem (D13), com sonda fake.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { fonte_sistema } from '../../../backend/sistema/perfil_recursos'
import { pasta_cena, pasta_projeto } from '../../../backend/nucleo/caminhos'
import { esquema_montagem } from '../../../compartilhado/contratos/montagem'
import { marca_linha } from '../../../backend/montagem/montagem'
import { canal_padrao } from '../../apoio/canal_padrao'
import { linha_exemplo } from '../../apoio/exportar_fakes'
import { createHash } from 'node:crypto'

let dir: string
let workspace: string
let inst: InstanciaServidor
let base: string
let chamadas_sonda: string[]

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rmont-'))
  workspace = path.join(dir, 'ws')
  mkdirSync(workspace, { recursive: true })
  chamadas_sonda = []
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sistema,
    url_ollama: 'http://127.0.0.1:1',
    url_comfyui: 'http://127.0.0.1:1',
    sondar: async (arquivo) => {
      chamadas_sonda.push(arquivo)
      return 4.2
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const res = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: workspace }),
  })
  expect(res.status).toBe(200)
})

afterEach(async () => {
  await inst?.parar()
  rmSync(dir, { recursive: true, force: true })
})

async function criar_projeto_com_cenas(num_cenas: number, textos?: string[]): Promise<{ id: string; alias: string }> {
  const res = await fetch(`${base}/api/projetos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titulo: 'Projeto Montagem', num_cenas, duracao_cena_s: 5, canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }),
  })
  expect(res.status).toBe(201)
  const { projeto } = (await res.json()) as { projeto: { id: string; alias: string } }
  const insere = inst.banco.prepare(
    'INSERT INTO cenas (id, projeto_id, ordem, descricao, texto_fala, falante, seed, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (let ordem = 1; ordem <= num_cenas; ordem++) {
    const fala = textos ? textos[ordem - 1] : `fala ${ordem}`
    insere.run(`cena-${projeto.id}-${ordem}`, projeto.id, ordem, `desc ${ordem}`, fala, 'narrador', '1', Date.now())
  }
  return projeto
}

function gravar(alias: string, ordem: number, arquivo: string, mtime_s?: number): void {
  const pasta = pasta_cena(workspace, alias, ordem)
  mkdirSync(pasta, { recursive: true })
  const caminho = path.join(pasta, arquivo)
  writeFileSync(caminho, 'x')
  if (mtime_s !== undefined) utimesSync(caminho, mtime_s, mtime_s)
}

function gravar_final(alias: string, mtime_s: number, meta?: object): void {
  const pasta = pasta_projeto(workspace, alias)
  mkdirSync(pasta, { recursive: true })
  const final = path.join(pasta, 'video_final.mp4')
  writeFileSync(final, 'mp4-falso')
  utimesSync(final, mtime_s, mtime_s)
  if (meta) writeFileSync(path.join(pasta, 'video_final.json'), JSON.stringify(meta))
}

// Assinaturas que a linha do tempo guardaria para um projeto de 1 cena só com fala (sem arquivos nem voz).
function assinaturas_cena_unica(projeto_id: string, fala: string): string {
  const id = `cena-${projeto_id}-1`
  return JSON.stringify({ cenas: [id], por_cena: { [id]: { voz: 'sem-voz', palavras: '', texto: createHash('sha256').update(fala).digest('hex').slice(0, 16), audio: '', imagem: '|', video: '|' } } })
}

function gravar_linha(projeto_id: string, linha: object, assinaturas: string, ms: number): void {
  inst.banco
    .prepare(
      `INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em)
       VALUES (?, 1, 1, ?, '{}', ?, ?, ?) ON CONFLICT (projeto_id, episodio) DO UPDATE SET conteudo = excluded.conteudo, assinaturas = excluded.assinaturas, atualizada_em = excluded.atualizada_em`,
    )
    .run(projeto_id, JSON.stringify(linha), assinaturas, ms, ms)
}

async function obter(id: string): Promise<{ status: number; corpo: any }> {
  const res = await fetch(`${base}/api/projetos/${id}/montagem`)
  return { status: res.status, corpo: await res.json() }
}

describe('voz-e-montagem-na-tela 4.1 — GET /montagem', () => {
  it('montagem_lista_cenas: ordem, vídeo, duração da sonda, áudio, exigência e miniatura', async () => {
    const p = await criar_projeto_com_cenas(3, ['fala 1', 'fala 2', ''])
    for (const n of [1, 2, 3]) gravar(p.alias, n, 'imagem.png')
    gravar(p.alias, 1, 'video.mp4')
    gravar(p.alias, 1, 'audio.wav')
    gravar(p.alias, 2, 'video.mp4')
    const { status, corpo } = await obter(p.id)
    expect(status).toBe(200)
    expect(esquema_montagem.parse(corpo)).toBeTruthy()
    expect(corpo.cenas).toEqual([
      { ordem: 1, video: true, duracao_s: 4.2, audio: true, audio_exigido: true, miniatura: `/api/midia/${p.id}/cena_1/imagem.png` },
      { ordem: 2, video: true, duracao_s: 4.2, audio: false, audio_exigido: true, miniatura: `/api/midia/${p.id}/cena_2/imagem.png` },
      { ordem: 3, video: false, duracao_s: null, audio: false, audio_exigido: false, miniatura: `/api/midia/${p.id}/cena_3/imagem.png` },
    ])
    expect(corpo.final.presente).toBe(false)
  })

  it('duracao_cache: a sonda roda uma vez por arquivo+mtime', async () => {
    const p = await criar_projeto_com_cenas(1)
    gravar(p.alias, 1, 'video.mp4', 1000)
    await obter(p.id)
    await obter(p.id)
    expect(chamadas_sonda).toHaveLength(1)
    gravar(p.alias, 1, 'video.mp4', 2000)
    await obter(p.id)
    expect(chamadas_sonda).toHaveLength(2)
  })

  it('sem_sonda_usa_duracao_cena: servidor sem sonda devolve a duração do projeto', async () => {
    const outro = criar_servidor({
      caminho_banco: path.join(dir, 'outro.sqlite'),
      porta: 0,
      fonte_recursos: fonte_sistema,
      url_ollama: 'http://127.0.0.1:1',
      url_comfyui: 'http://127.0.0.1:1',
    })
    await outro.iniciar()
    try {
      const b = `http://127.0.0.1:${outro.porta}`
      await fetch(`${b}/api/workspace`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caminho: workspace }),
      })
      const r = await fetch(`${b}/api/projetos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ titulo: 'Sem Sonda', num_cenas: 1, duracao_cena_s: 5, canal_id: await canal_padrao(b), formato_id: 'pronto:ficcao' }),
      })
      const { projeto } = (await r.json()) as { projeto: { id: string; alias: string } }
      gravar(projeto.alias, 1, 'video.mp4')
      const res = await fetch(`${b}/api/projetos/${projeto.id}/montagem`)
      const corpo = (await res.json()) as { cenas: Array<{ duracao_s: number | null }> }
      expect(corpo.cenas[0].duracao_s).toBe(5)
    } finally {
      await outro.parar()
    }
  })

  it('final_com_metadados: lê video_final.json e monta url e caminho', async () => {
    const p = await criar_projeto_com_cenas(1)
    gravar(p.alias, 1, 'video.mp4', 1000)
    gravar(p.alias, 1, 'audio.wav', 1000)
    gravar_final(p.alias, 2000, { duracao_s: 4.1, tamanho_bytes: 999, criado_em: '2026-01-02T03:04:05.000Z' })
    const { corpo } = await obter(p.id)
    expect(esquema_montagem.parse(corpo)).toBeTruthy()
    expect(corpo.final).toEqual({
      presente: true,
      caminho: path.join(pasta_projeto(workspace, p.alias), 'video_final.mp4'),
      url: `/api/midia/${p.id}/video_final.mp4`,
      duracao_s: 4.1,
      tamanho_bytes: 'mp4-falso'.length,
      criado_em: '2026-01-02T03:04:05.000Z',
      lufs: null,
      desatualizado: false,
      arquivos: { legenda_srt: null, legenda_vtt: null, audio: null },
    })
    const midia = await fetch(`${base}${corpo.final.url}`)
    expect(midia.status).toBe(200)
  })

  it('final_desatualizado: a linha do tempo gravada depois do final desatualiza (final e episódio)', async () => {
    const p = await criar_projeto_com_cenas(1)
    gravar_final(p.alias, 2, { duracao_s: 4, tamanho_bytes: 9, criado_em: '2026-01-02T03:04:05.000Z' })
    const grava = (ms: number) =>
      inst.banco
        .prepare(
          `INSERT INTO linhas_do_tempo (projeto_id, episodio, versao, conteudo, ajustes, assinaturas, criada_em, atualizada_em)
           VALUES (?, 1, 1, '{}', '{}', ?, ?, ?) ON CONFLICT (projeto_id, episodio) DO UPDATE SET atualizada_em = excluded.atualizada_em`,
        )
        .run(p.id, assinaturas_cena_unica(p.id, 'fala 1'), ms, ms)
    grava(1000) // linha mais velha que o final (mtime 2 s)
    expect((await obter(p.id)).corpo.final.desatualizado).toBe(false)
    grava(Date.now()) // ajustada depois
    const { corpo } = await obter(p.id)
    expect(corpo.final.presente).toBe(true)
    expect(corpo.final.desatualizado).toBe(true)
    expect(corpo.episodios[0].final.desatualizado).toBe(true)
  })

  it('final com a marca da linha usada: só desatualiza se a linha atual tiver outra marca (export enfileirado e linha remontada depois)', async () => {
    const p = await criar_projeto_com_cenas(1)
    const assinaturas = assinaturas_cena_unica(p.id, 'fala 1')
    const velha = linha_exemplo()
    const nova = { ...linha_exemplo(), duracao_s: 12 }
    // O final foi gerado com a linha `velha`; a linha gravada (mais velha que o MP4 em mtime) é a mesma.
    gravar_final(p.alias, 5_000_000, { duracao_s: 10, tamanho_bytes: 9, criado_em: '2026-01-02T03:04:05.000Z', linha_marca: marca_linha(velha) })
    gravar_linha(p.id, velha, assinaturas, 1000)
    expect((await obter(p.id)).corpo.final.desatualizado).toBe(false)
    // PATCH/remontagem durante o export: a linha gravada muda (mesmo com atualizada_em anterior ao mtime do MP4).
    gravar_linha(p.id, nova, assinaturas, 2000)
    const { corpo } = await obter(p.id)
    expect(corpo.final.desatualizado).toBe(true)
    expect(corpo.episodios[0].final.desatualizado).toBe(true)
  })

  it('linha desatualizada (voz ressintetizada sem remontar) também desatualiza o final', async () => {
    const p = await criar_projeto_com_cenas(1)
    const linha = linha_exemplo()
    gravar_final(p.alias, 5_000_000, { duracao_s: 10, tamanho_bytes: 9, criado_em: '2026-01-02T03:04:05.000Z', linha_marca: marca_linha(linha) })
    gravar_linha(p.id, linha, assinaturas_cena_unica(p.id, 'fala 1'), 1000)
    expect((await obter(p.id)).corpo.final.desatualizado).toBe(false)
    inst.banco.prepare('UPDATE cenas SET assinatura_voz = ? WHERE projeto_id = ?').run('voz-nova', p.id) // a voz mudou; a linha não foi remontada
    const { corpo } = await obter(p.id)
    expect(corpo.final.desatualizado).toBe(true)
    expect(corpo.episodios[0].final.desatualizado).toBe(true)
  })

  it('episodios[].duracao_s é a duração da linha do tempo, não a soma dos vídeos das cenas', async () => {
    const p = await criar_projeto_com_cenas(2)
    gravar(p.alias, 1, 'video.mp4')
    gravar(p.alias, 2, 'video.mp4') // a sonda fake dá 4,2 s a cada vídeo (soma 8,4)
    expect((await obter(p.id)).corpo.episodios[0].duracao_s).toBeCloseTo(8.4, 5)
    gravar_linha(p.id, linha_exemplo(), '{}', 1000) // duracao_s da linha: 10
    expect((await obter(p.id)).corpo.episodios[0].duracao_s).toBe(10)
  })

  it('lufs: vem de video_final.json; sem o campo, null', async () => {
    const p = await criar_projeto_com_cenas(1)
    gravar_final(p.alias, 2000, { duracao_s: 4, tamanho_bytes: 9, criado_em: '2026-01-02T03:04:05.000Z', lufs: -14.1 })
    expect(esquema_montagem.parse((await obter(p.id)).corpo).final.lufs).toBe(-14.1)
    gravar_final(p.alias, 2000, { duracao_s: 4 })
    expect((await obter(p.id)).corpo.final.lufs).toBeNull()
  })

  it('final_sem_json: presente com duração e criado_em nulos', async () => {
    const p = await criar_projeto_com_cenas(1)
    gravar_final(p.alias, 2000)
    const { corpo } = await obter(p.id)
    expect(esquema_montagem.parse(corpo)).toBeTruthy()
    expect(corpo.final).toMatchObject({ presente: true, duracao_s: null, criado_em: null })
  })

  it('arquivos_ao_lado: com .srt/.vtt/.m4a a resposta traz as URLs; sem eles, null (final e episódio)', async () => {
    const p = await criar_projeto_com_cenas(1)
    gravar(p.alias, 1, 'video.mp4', 1000)
    gravar_final(p.alias, 2000)
    let { corpo } = await obter(p.id)
    expect(corpo.final.arquivos).toEqual({ legenda_srt: null, legenda_vtt: null, audio: null })
    expect(corpo.episodios[0].final.arquivos).toEqual({ legenda_srt: null, legenda_vtt: null, audio: null })
    const pasta = pasta_projeto(workspace, p.alias)
    for (const ext of ['srt', 'vtt', 'm4a']) writeFileSync(path.join(pasta, `video_final.${ext}`), 'x')
    corpo = (await obter(p.id)).corpo
    expect(esquema_montagem.parse(corpo)).toBeTruthy()
    const esperado = {
      legenda_srt: `/api/midia/${p.id}/video_final.srt`,
      legenda_vtt: `/api/midia/${p.id}/video_final.vtt`,
      audio: `/api/midia/${p.id}/video_final.m4a`,
    }
    expect(corpo.final.arquivos).toEqual(esperado)
    expect(corpo.episodios[0].final.arquivos).toEqual(esperado)
  })

  it('projeto_inexistente_404', async () => {
    const { status, corpo } = await obter('nao-existe')
    expect(status).toBe(404)
    expect(corpo.erro).toBeTruthy()
  })
})
