// estudar-referencias · 3.3 · Rotas das referências (spec estudo-referencias: "Cadastro da referência",
// "Seleção", "Estudo de um vídeo", "Ferramenta de download" e "Tela Referências"/DELETE).
// yt-dlp, sonda da ferramenta e ffprobe falsos; o `estudar_video` falso fica executando até o fim.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import type { ItemVideo } from '../../../backend/referencias/youtube_download'
import type { SondaDownload } from '../../../backend/ferramentas/instalar_download'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { FichaVideo, RespostaListaReferencias, RespostaReferencia } from '../../../compartilhado/contratos/referencias'
import { banco_temporario } from '../../apoio/auxiliar_enredo'
import { criar_cadastro_referencia } from '../../../backend/referencias/cadastro_referencia'
import { criar_referencias } from '../../../backend/referencias/referencias'
import { listar_jobs } from '../../../backend/fila/fila_jobs'

const MSG_FERRAMENTA = 'Instale a ferramenta de download de vídeos em Sistema.'
const DIA = 86_400_000

let download_pronto = true
let liberar_listagem: (() => void) | null = null
const listagens: string[] = []
const agora = Date.now()
const itens_canal: ItemVideo[] = Array.from({ length: 7 }, (_, i) => ({
  id: `vid${i}xxxxxx`.slice(0, 11),
  titulo: `Vídeo ${i}`,
  duracao_s: 300 + i,
  views: 1000 * (i + 1),
  publicado_em: new Date(agora - (i + 1) * 10 * DIA).toISOString(),
}))

const youtube_falso = {
  async listar_canal(url: string, ao_nome?: (nome: string) => void): Promise<ItemVideo[]> {
    listagens.push(url)
    await new Promise<void>((r) => { liberar_listagem = r })
    ao_nome?.('Canal X')
    return itens_canal.map((i) => ({ ...i }))
  },
  async obter_video(): Promise<ItemVideo> {
    return { id: 'abcdefghijk', titulo: 'Avulso', duracao_s: 60, views: 10, publicado_em: null }
  },
}

let dir = ''
let ws = ''
let inst: InstanciaServidor | null = null
let base = ''

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ref-rotas-app-'))
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-ref-rotas-ws-'))
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    deps_referencias: {
      sondar_download: async (): Promise<SondaDownload> => (download_pronto
        ? { estado: 'pronto', motivo: 'ok' }
        : { estado: 'nao_instalado', motivo: 'sem yt-dlp' }),
      youtube: () => youtube_falso,
      sondar_duracao: async () => 42,
      limite_arquivo: 1000,
    },
    manipuladores: {
      // Fica executando até o servidor parar (o pendente/executando bloqueia a duplicata).
      estudar_video: ({ signal }: ApoioJob) => new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true })),
      resumir_canal: async () => {},
    },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
  const r = await fetch(`${base}/api/workspace`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho: ws }),
  })
  expect(r.status).toBe(200)
})

afterAll(async () => {
  await inst?.parar()
  for (const d of [dir, ws]) if (d) rmSync(d, { recursive: true, force: true })
})

const post_url = (url: string) =>
  fetch(`${base}/api/referencias`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })

const obter = async (id: string) => (await (await fetch(`${base}/api/referencias/${id}`)).json() as RespostaReferencia).referencia

async function esperar_estado(id: string, estado: string) {
  for (let i = 0; i < 100; i++) {
    const ref = await obter(id)
    if (ref.estado === estado) return ref
    await new Promise((r) => setTimeout(r, 20))
  }
  throw new Error(`referência não chegou a ${estado}`)
}

const enviar_arquivo = (nome: string, corpo: Buffer) =>
  fetch(`${base}/api/referencias/arquivo?nome=${encodeURIComponent(nome)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: corpo,
  })

let id_canal = ''

describe('cadastro por link', () => {
  it('Canal novo: 201 em listando, depois pronta com 5 selecionados', async () => {
    const r = await post_url('https://www.youtube.com/@CanalX/videos')
    expect(r.status).toBe(201)
    const ref = (await r.json() as RespostaReferencia).referencia
    expect(ref.url).toBe('https://www.youtube.com/@CanalX')
    expect(ref.tipo).toBe('canal')
    expect(ref.estado).toBe('listando')
    id_canal = ref.id
    for (let i = 0; i < 50 && !liberar_listagem; i++) await new Promise((res) => setTimeout(res, 10))
    liberar_listagem!()
    const pronta = await esperar_estado(id_canal, 'pronta')
    expect(pronta.nome).toBe('Canal X')
    expect(pronta.videos).toHaveLength(7)
    expect(pronta.videos.filter((v) => v.selecionado)).toHaveLength(5)
  })

  it('Canal repetido: outra forma da URL devolve o mesmo, sem listar de novo', async () => {
    const r = await post_url('youtube.com/@CanalX')
    expect(r.status).toBe(200)
    expect((await r.json() as RespostaReferencia).referencia.id).toBe(id_canal)
    expect(listagens).toHaveLength(1)
    const lista = await (await fetch(`${base}/api/referencias`)).json() as RespostaListaReferencias
    expect(lista.referencias).toHaveLength(1)
  })

  it('Link inválido: 400 com a mensagem', async () => {
    const r = await post_url('https://vimeo.com/12345')
    expect(r.status).toBe(400)
    expect((await r.json() as { erro: string }).erro).toBe('Use o link de um canal ou de um vídeo do YouTube.')
  })

  it('Ferramenta ausente: 409 com a mensagem da ferramenta', async () => {
    download_pronto = false
    try {
      const r = await post_url('https://www.youtube.com/@OutroCanal')
      expect(r.status).toBe(409)
      expect((await r.json() as { erro: string }).erro).toBe(MSG_FERRAMENTA)
      const e = await fetch(`${base}/api/referencias/${id_canal}/estudar`, { method: 'POST' })
      expect(e.status).toBe(409)
      expect((await e.json() as { erro: string }).erro).toBe(MSG_FERRAMENTA)
    } finally {
      download_pronto = true
    }
  })

  it('Seleção fora do limite: 400', async () => {
    const r = await fetch(`${base}/api/referencias/${id_canal}/selecao`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ video_ids: [] }),
    })
    expect(r.status).toBe(400)
  })
})

describe('arquivo local', () => {
  let id_arquivo = ''

  it('grava o corpo em stream no disco e cria a referência pronta, sem a ferramenta', async () => {
    download_pronto = false
    try {
      const corpo = Buffer.from('conteudo-de-video-falso')
      const r = await enviar_arquivo('meu video.mp4', corpo)
      expect(r.status).toBe(201)
      const ref = (await r.json() as RespostaReferencia).referencia
      id_arquivo = ref.id
      expect(ref.tipo).toBe('arquivo')
      expect(ref.url).toBeNull()
      expect(ref.estado).toBe('pronta')
      expect(ref.videos).toHaveLength(1)
      const v = ref.videos[0]!
      expect(v.selecionado).toBe(true)
      expect(v.duracao_s).toBe(42)
      const no_disco = path.join(ws, 'referencias', ref.id, 'tmp', v.video_id, 'meu video.mp4')
      expect(readFileSync(no_disco)).toEqual(corpo)
      const e = await fetch(`${base}/api/referencias/${id_arquivo}/estudar`, { method: 'POST' })
      expect(e.status).toBe(200)
      expect(await e.json()).toEqual({ jobs: 1 })
    } finally {
      download_pronto = true
    }
  })

  it('extensão inválida: 400', async () => {
    const r = await enviar_arquivo('video.avi', Buffer.from('x'))
    expect(r.status).toBe(400)
  })

  it('acima do limite: 413 e o parcial some', async () => {
    const antes = (await (await fetch(`${base}/api/referencias`)).json() as RespostaListaReferencias).referencias.length
    const r = await enviar_arquivo('grande.mp4', Buffer.alloc(2000, 1))
    expect(r.status).toBe(413)
    const depois = (await (await fetch(`${base}/api/referencias`)).json() as RespostaListaReferencias).referencias.length
    expect(depois).toBe(antes)
  })
})

describe('estudo, quadros e exclusão', () => {
  it('estudar enfileira um job por selecionado e não duplica', async () => {
    const r = await fetch(`${base}/api/referencias/${id_canal}/estudar`, { method: 'POST' })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ jobs: 5 })
    expect((await obter(id_canal)).estado).toBe('estudando')
    const de_novo = await fetch(`${base}/api/referencias/${id_canal}/estudar`, { method: 'POST' })
    expect(await de_novo.json()).toEqual({ jobs: 0 })
  })

  it('quadros: envia o JPEG válido e recusa `..` com 404', async () => {
    const pasta = path.join(ws, 'referencias', id_canal, 'quadros', 'vid0xxxxxxx')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'quadro_001.jpg'), Buffer.from('jpeg'))
    const ok = await fetch(`${base}/api/referencias/${id_canal}/quadros/vid0xxxxxxx/quadro_001.jpg`)
    expect(ok.status).toBe(200)
    expect(Buffer.from(await ok.arrayBuffer()).toString()).toBe('jpeg')
    const ruim = await fetch(`${base}/api/referencias/${id_canal}/quadros/vid0xxxxxxx/..%2Fquadro_001.jpg`)
    expect(ruim.status).toBe(404)
    const ruim2 = await fetch(`${base}/api/referencias/${id_canal}/quadros/..%5C..%5Cx/quadro_001.jpg`)
    expect(ruim2.status).toBe(404)
    const ausente = await fetch(`${base}/api/referencias/${id_canal}/quadros/vid0xxxxxxx/quadro_002.jpg`)
    expect(ausente.status).toBe(404)
  })

  it('delete apaga a referência e a pasta', async () => {
    const pasta = path.join(ws, 'referencias', id_canal)
    expect(existsSync(pasta)).toBe(true)
    const r = await fetch(`${base}/api/referencias/${id_canal}`, { method: 'DELETE' })
    expect(r.status).toBe(204)
    expect(existsSync(pasta)).toBe(false)
    expect((await fetch(`${base}/api/referencias/${id_canal}`)).status).toBe(404)
  })
})

// vozes-das-referencias · 2.3 · "Estudar de novo": `refazer` enfileira todos os selecionados, com ou sem ficha (design D9).
describe('estudar de novo (refazer)', () => {
  it('3 vídeos selecionados e já estudados: refazer enfileira 3 jobs; sem refazer, nenhum', async () => {
    const tmp = banco_temporario()
    try {
      const refs = criar_referencias({ banco: tmp.banco })
      const ref = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@x', nome: 'X' })
      refs.gravar_videos(ref.id, ['a', 'b', 'c'].map((id) => ({ id, titulo: id, duracao_s: 60, views: 1, publicado_em: null })))
      refs.definir_selecao(ref.id, ['a', 'b', 'c'])
      for (const v of ['a', 'b', 'c']) refs.gravar_ficha_video(ref.id, v, { medidos: {}, descritos: {}, licoes: [] } as unknown as FichaVideo)
      const enfileirados: unknown[] = []
      const cadastro = criar_cadastro_referencia({
        banco: tmp.banco,
        executor: { enfileirar: (p) => { enfileirados.push(p); return {} as never } },
        sondar_download: async () => ({ estado: 'pronto', motivo: 'ok' }),
        youtube: () => youtube_falso,
      })
      expect(await cadastro.estudar(refs.obter(ref.id)!)).toBe(0)
      expect(await cadastro.estudar(refs.obter(ref.id)!, true)).toBe(3)
      expect(enfileirados).toHaveLength(3)
      expect(listar_jobs(tmp.banco)).toHaveLength(0)
    } finally {
      tmp.fechar()
    }
  })

  it('a rota aceita `refazer: true` no corpo', async () => {
    const r = await enviar_arquivo('outro.mp4', Buffer.from('conteudo'))
    const id = (await r.json() as RespostaReferencia).referencia.id
    const e = await fetch(`${base}/api/referencias/${id}/estudar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refazer: true }),
    })
    expect(e.status).toBe(200)
    expect(await e.json()).toEqual({ jobs: 1 })
  })
})
