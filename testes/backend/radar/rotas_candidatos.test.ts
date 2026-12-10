// descobrir-canais · 5.3 · Rotas de candidato e comparação (spec radar-nichos: "Ranking por idioma",
// "Triagem automática e avulsa", "Evolução entre buscas", "Comparação de temas", "Estado do candidato"
// e "Candidato vira referência estudada"). API, yt-dlp e jobs simulados; nada sai para a rede.
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { ler_canal, vincular_referencias } from '../../../backend/canais/canais'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { pasta_radar_tema } from '../../../backend/nucleo/caminhos'
import type { DadosCandidato } from '../../../backend/radar/radar'
import { criar_referencias } from '../../../backend/referencias/referencias'
import { canal_semente } from '../../apoio/canal_semente'
import { encerrar_servidor_radar, subir_servidor_radar, TEMA, type OpcoesServidorRadar } from '../../apoio/servidor_radar'
import type {
  Candidato, DetalheTema, PainelIdioma, Parecer, RespostaComparacao, RespostaEstudoCandidato, Triagem,
} from '../../../compartilhado/contratos/radar'
import type { Referencia, RespostaListaReferencias } from '../../../compartilhado/contratos/referencias'

afterEach(encerrar_servidor_radar)

const TRIAGEM: Triagem = { veredito: 'sim', tem_rosto: false, estilo: 'animação', motivo: 'Sem apresentador.' }
const PARECER: Parecer = { oportunidade: 'alta', saturacao: 'baixa', riscos: ['r'], angulos: ['a', 'b', 'c'], resumo: 'Nicho promissor.' }

function dados(canal_yt_id: string, idioma: 'pt' | 'en', extra: Partial<DadosCandidato> = {}): DadosCandidato {
  return {
    canal_yt_id, nome: `Canal ${canal_yt_id}`, url: `https://www.youtube.com/channel/${canal_yt_id}`, idioma, pais: null,
    inscritos: 1000, views_total: 50_000, num_videos: 12, criado_no_youtube: '2026-01-01T00:00:00Z', amostra: [],
    nota: 50, componentes: null, parcial: false, ...extra,
  }
}

const painel_pt = (canais: number): { pt: PainelIdioma } => ({ pt: { canais, novos: 1, pequenos_em_alta: 0, mediana_views: 100, concentracao: 0.5, fatia_dark: null } })

async function detalhe(base: string, tema_id: string, consulta = ''): Promise<DetalheTema> {
  const res = await fetch(`${base}/api/radar/temas/${tema_id}${consulta}`)
  expect(res.status).toBe(200)
  return (await res.json()) as DetalheTema
}

// Tema com busca concluída e candidatos prontos (3 em pt, 2 em en).
async function tema_com_ranking(opcoes: OpcoesServidorRadar = {}, extra: Record<string, unknown> = {}) {
  const s = await subir_servidor_radar(opcoes)
  const tema = await s.criar_tema(extra)
  const busca = s.radar().criar_busca(tema.id, { termos: tema.termos, fonte: 'api', custo_estimado: null })
  const por_canal: Record<string, Candidato> = {}
  for (const [canal, idioma, nota] of [['pt1', 'pt', 30], ['pt2', 'pt', 90], ['pt3', 'pt', 60], ['en1', 'en', 40], ['en2', 'en', 80]] as const) {
    por_canal[canal] = s.radar().gravar_candidato(tema.id, busca.id, dados(`UC${canal}`, idioma, { nota }))
  }
  s.radar().concluir_busca(busca.id, { estado: 'concluida', custo_real: null, painel: painel_pt(5) })
  return { ...s, tema, busca, por_canal }
}

describe('GET /api/radar/temas/:id (detalhe)', () => {
  it('traz o ranking separado por idioma, cada lista da maior nota para a menor', async () => {
    const { base, tema } = await tema_com_ranking()
    const d = await detalhe(base, tema.id)
    expect(d.tema.id).toBe(tema.id)
    expect(d.ranking.pt!.map((c) => c.canal_yt_id)).toEqual(['UCpt2', 'UCpt3', 'UCpt1'])
    expect(d.ranking.en!.map((c) => c.canal_yt_id)).toEqual(['UCen2', 'UCen1'])
    expect(d.ranking.pt![0]).toMatchObject({ variacao: { nota: null, inscritos: null }, thumbnails: [] })
  })

  it('tema só em pt não traz lista de en; tema inexistente é 404', async () => {
    const { base, tema, enviar } = await tema_com_ranking({}, { nome: 'Só pt', idiomas: ['pt'] })
    expect((await detalhe(base, tema.id)).ranking.en).toBeUndefined()
    expect((await enviar('GET', '/api/radar/temas/fantasma')).status).toBe(404)
  })

  it('histórico com as buscas concluídas e a variação do painel (+3 canais em pt); uma só busca vem com variações nulas', async () => {
    const { base, tema, busca, radar } = await tema_com_ranking()
    const unica = await detalhe(base, tema.id)
    expect(unica.buscas).toHaveLength(1)
    expect(Object.values(unica.buscas[0].variacao.pt!).every((v) => v === null)).toBe(true)

    const segunda = radar().criar_busca(tema.id, { termos: {}, fonte: 'ytdlp', custo_estimado: null })
    radar().concluir_busca(busca.id, { estado: 'concluida', custo_real: null, painel: painel_pt(9) })
    radar().concluir_busca(segunda.id, { estado: 'concluida', custo_real: null, painel: painel_pt(12) })
    const duas = await detalhe(base, tema.id)
    expect(duas.buscas.map((e) => e.busca.id)).toEqual([segunda.id, busca.id])
    expect(duas.buscas[0].variacao.pt!.canais).toBe(3)
    expect(duas.buscas[1].variacao.pt!.canais).toBeNull()
  })

  it('variação do candidato desde a busca anterior (nota e inscritos)', async () => {
    const { base, tema, radar } = await tema_com_ranking()
    const nova = radar().criar_busca(tema.id, { termos: {}, fonte: 'api', custo_estimado: null })
    radar().gravar_candidato(tema.id, nova.id, dados('UCpt2', 'pt', { nota: 95, inscritos: 1300 }))
    const d = await detalhe(base, tema.id)
    expect(d.ranking.pt!.find((c) => c.canal_yt_id === 'UCpt2')!.variacao).toEqual({ nota: 5, inscritos: 300 })
    expect(d.ranking.pt!.find((c) => c.canal_yt_id === 'UCpt3')!.variacao).toEqual({ nota: null, inscritos: null })
  })

  it('filtros por estado, triagem e faixa de inscritos; filtro inválido é 400', async () => {
    const { base, tema, radar, por_canal } = await tema_com_ranking()
    radar().definir_estado_candidato(por_canal.pt2.id, 'salvo')
    radar().gravar_triagem(por_canal.pt3.id, TRIAGEM)
    radar().gravar_triagem(por_canal.pt1.id, { ...TRIAGEM, veredito: 'nao' })
    radar().gravar_candidato(tema.id, radar().criar_busca(tema.id, { termos: {}, fonte: 'api', custo_estimado: null }).id, dados('UCpt3', 'pt', { nota: 60, inscritos: 50_000 }))
    const canais = async (consulta: string) => (await detalhe(base, tema.id, consulta)).ranking.pt!.map((c) => c.canal_yt_id)

    expect(await canais('?estado=salvo')).toEqual(['UCpt2'])
    expect(await canais('?estado=novo')).toEqual(['UCpt3', 'UCpt1'])
    expect(await canais('?triagem=sim')).toEqual(['UCpt3'])
    expect(await canais('?triagem=nao')).toEqual(['UCpt1'])
    expect(await canais('?triagem=nao_avaliado')).toEqual(['UCpt2'])
    expect(await canais('?inscritos_min=2000')).toEqual(['UCpt3'])
    expect(await canais('?inscritos_max=2000')).toEqual(['UCpt2', 'UCpt1'])
    expect(await canais('?estado=novo&triagem=sim&inscritos_min=100')).toEqual(['UCpt3'])
    for (const ruim of ['?estado=outro', '?triagem=talvez', '?inscritos_min=abc', '?inscritos_min=-1']) {
      expect((await fetch(`${base}/api/radar/temas/${tema.id}${ruim}`)).status).toBe(400)
    }
  })
})

describe('thumbnails do candidato', () => {
  it('lista as thumbnails baixadas na triagem e serve cada uma de dentro da pasta do tema', async () => {
    const { base, tema, ws } = await tema_com_ranking()
    const pasta = path.join(pasta_radar_tema(ws, tema.id), 'thumbs', 'UCpt2')
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'abc123.jpg'), Buffer.from('jpeg-falso'))
    const d = await detalhe(base, tema.id)
    expect(d.ranking.pt!.find((c) => c.canal_yt_id === 'UCpt2')!.thumbnails).toEqual([`/api/radar/temas/${tema.id}/thumbs/UCpt2/abc123.jpg`])
    const res = await fetch(`${base}/api/radar/temas/${tema.id}/thumbs/UCpt2/abc123.jpg`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/jpeg')
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe('jpeg-falso')
    expect((await fetch(`${base}/api/radar/temas/${tema.id}/thumbs/UCpt2/nao_existe.jpg`)).status).toBe(404)
  })

  it('path traversal: nada fora de thumbs/<canal> dentro da pasta do tema é servido', async () => {
    const { base, tema, ws } = await tema_com_ranking()
    const pasta_tema = pasta_radar_tema(ws, tema.id)
    mkdirSync(path.join(pasta_tema, 'thumbs', 'UCpt2'), { recursive: true })
    writeFileSync(path.join(pasta_tema, 'thumbs', 'UCpt2', 'dentro.jpg'), 'dentro')
    writeFileSync(path.join(pasta_tema, 'fora_do_canal.jpg'), 'segredo do tema')
    mkdirSync(path.join(ws, 'radar', 'outro_tema', 'thumbs', 'UCpt2'), { recursive: true })
    writeFileSync(path.join(ws, 'radar', 'outro_tema', 'thumbs', 'UCpt2', 'dentro.jpg'), 'segredo de outro tema')
    writeFileSync(path.join(ws, 'segredo.jpg'), 'segredo do workspace')
    expect(existsSync(path.join(pasta_tema, 'fora_do_canal.jpg'))).toBe(true)

    const pedir = async (rota: string) => {
      const res = await fetch(`${base}${rota}`)
      return { status: res.status, corpo: await res.text() }
    }
    const t = `/api/radar/temas/${tema.id}/thumbs`
    const tentativas = [
      `${t}/UCpt2/..%2Ffora_do_canal.jpg`,
      `${t}/UCpt2/%2e%2e%2f%2e%2e%2ffora_do_canal.jpg`,
      `${t}/UCpt2/..%2F..%2F..%2Fsegredo.jpg`,
      `${t}/..%2Fpt2/dentro.jpg`,
      `${t}/..%2F..%2Foutro_tema%2Fthumbs%2Fpt2/dentro.jpg`,
      `${t}/UCpt2/..%5C..%5Cfora_do_canal.jpg`,
      `${t}/UCpt2/dentro.jpg%00.png`,
      `/api/radar/temas/..%2F..%2Foutro_tema/thumbs/UCpt2/dentro.jpg`,
    ]
    for (const rota of tentativas) {
      const r = await pedir(rota)
      expect(r.status, rota).toBe(404)
      expect(r.corpo, rota).not.toMatch(/segredo/)
    }
    expect((await pedir(`${t}/UCpt2/dentro.jpg`)).status).toBe(200)
  })
})

describe('PUT /api/radar/candidatos/:id', () => {
  it('troca o estado entre novo, salvo e descartado', async () => {
    const { enviar, por_canal } = await tema_com_ranking()
    const id = por_canal.pt1.id
    for (const estado of ['salvo', 'descartado', 'novo']) {
      const res = await enviar('PUT', `/api/radar/candidatos/${id}`, { estado })
      expect(res.status).toBe(200)
      expect(((await res.json()) as { candidato: Candidato }).candidato).toMatchObject({ id, estado })
    }
  })

  it('estado "referencia" ou candidato já em "referencia": 400 e o estado não muda', async () => {
    const { enviar, por_canal, radar, inst } = await tema_com_ranking()
    const res = await enviar('PUT', `/api/radar/candidatos/${por_canal.pt1.id}`, { estado: 'referencia' })
    expect(res.status).toBe(400)
    expect(radar().obter_candidato(por_canal.pt1.id)!.estado).toBe('novo')

    const referencia = criar_referencias({ banco: inst.banco }).criar({ tipo: 'canal', url: 'https://www.youtube.com/channel/UCpt2', nome: 'UCpt2' })
    radar().vincular_referencia(por_canal.pt2.id, referencia.id)
    const preso = await enviar('PUT', `/api/radar/candidatos/${por_canal.pt2.id}`, { estado: 'salvo' })
    expect(preso.status).toBe(400)
    expect(radar().obter_candidato(por_canal.pt2.id)!.estado).toBe('referencia')
  })

  it('corpo inválido: 400; candidato inexistente: 404', async () => {
    const { enviar, por_canal } = await tema_com_ranking()
    expect((await enviar('PUT', `/api/radar/candidatos/${por_canal.pt1.id}`, { estado: 'x' })).status).toBe(400)
    expect((await enviar('PUT', `/api/radar/candidatos/${por_canal.pt1.id}`, {})).status).toBe(400)
    expect((await enviar('PUT', '/api/radar/candidatos/fantasma', { estado: 'salvo' })).status).toBe(404)
  })
})

describe('POST /api/radar/candidatos/:id/avaliar', () => {
  it('enfileira a triagem de um candidato qualquer (sem busca nos parâmetros) e não duplica', async () => {
    const { enviar, por_canal, tema, inst } = await tema_com_ranking()
    const r1 = await enviar('POST', `/api/radar/candidatos/${por_canal.pt1.id}/avaliar`)
    expect(r1.status).toBe(202)
    const { job } = (await r1.json()) as { job: { id: string; referencia: string } }
    expect(job.referencia).toBe(`radar:${tema.id}:UCpt1`)
    const salvo = listar_jobs(inst.banco).find((j) => j.id === job.id)!
    expect(salvo.nome).toBe('triar_canal')
    expect(JSON.parse(salvo.parametros!)).toEqual({ candidato_id: por_canal.pt1.id })
    const r2 = await enviar('POST', `/api/radar/candidatos/${por_canal.pt1.id}/avaliar`)
    expect(((await r2.json()) as { job: { id: string } }).job.id).toBe(job.id)
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'triar_canal')).toHaveLength(1)
  })

  it('candidato inexistente: 404', async () => {
    const { enviar } = await tema_com_ranking()
    expect((await enviar('POST', '/api/radar/candidatos/fantasma/avaliar')).status).toBe(404)
  })
})

describe('POST /api/radar/candidatos/:id/estudar', () => {
  const URL_PT2 = 'https://www.youtube.com/channel/UCpt2'

  async function esperar_estudo(base: string, id: string): Promise<Referencia> {
    for (let i = 0; i < 100; i++) {
      const { referencias } = (await (await fetch(`${base}/api/referencias`)).json()) as RespostaListaReferencias
      const ref = referencias.find((r) => r.id === id)
      if (ref && ref.estado === 'estudando') return ref
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    throw new Error('a referência não entrou em estudo')
  }

  it('cadastra o canal com estudo automático, grava a referência no candidato e soma ao vínculo do canal do app', async () => {
    const s = await subir_servidor_radar()
    const canal_id = canal_semente(s.inst.banco, 'Gangoy Mistérios')
    const outra = criar_referencias({ banco: s.inst.banco }).criar({ tipo: 'canal', url: 'https://www.youtube.com/@Antiga', nome: 'Antiga' })
    vincular_referencias(s.inst.banco, canal_id, [outra.id])
    const tema = await s.criar_tema({ canal_id })
    const busca = s.radar().criar_busca(tema.id, { termos: {}, fonte: 'api', custo_estimado: null })
    const c = s.radar().gravar_candidato(tema.id, busca.id, dados('UCpt2', 'pt', { url: 'https://www.youtube.com/@pt2handle' }))

    const res = await s.enviar('POST', `/api/radar/candidatos/${c.id}/estudar`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as RespostaEstudoCandidato
    expect(corpo.referencia).toMatchObject({ tipo: 'canal', url: URL_PT2 })
    expect(corpo.candidato).toMatchObject({ id: c.id, estado: 'referencia', referencia_id: corpo.referencia.id })
    expect(s.radar().obter_candidato(c.id)).toMatchObject({ estado: 'referencia', referencia_id: corpo.referencia.id })
    expect(ler_canal(s.inst.banco, canal_id)!.referencias.map((r) => r.id).sort()).toEqual([outra.id, corpo.referencia.id].sort())

    const em_estudo = await esperar_estudo(s.base, corpo.referencia.id)
    expect(em_estudo.videos.filter((v) => v.selecionado)).toHaveLength(5)
    expect(listar_jobs(s.inst.banco).filter((j) => j.nome === 'estudar_video')).toHaveLength(5)
  })

  it('canal que já é referência é reutilizado: nenhuma referência nova e o candidato aponta para a existente', async () => {
    const s = await subir_servidor_radar()
    const existente = criar_referencias({ banco: s.inst.banco }).criar({ tipo: 'canal', url: URL_PT2, nome: 'Já na biblioteca' })
    s.inst.banco.prepare("UPDATE referencias SET estado = 'pronta' WHERE id = ?").run(existente.id)
    const tema = await s.criar_tema()
    const busca = s.radar().criar_busca(tema.id, { termos: {}, fonte: 'api', custo_estimado: null })
    const c = s.radar().gravar_candidato(tema.id, busca.id, dados('UCpt2', 'pt'))
    const res = await s.enviar('POST', `/api/radar/candidatos/${c.id}/estudar`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as RespostaEstudoCandidato
    expect(corpo.referencia.id).toBe(existente.id)
    expect(corpo.candidato).toMatchObject({ estado: 'referencia', referencia_id: existente.id })
    expect(criar_referencias({ banco: s.inst.banco }).listar()).toHaveLength(1)
  })

  it('sem a ferramenta de download: 409 com a mensagem da ferramenta e o candidato continua novo', async () => {
    const { enviar, por_canal, radar } = await tema_com_ranking({ ferramenta: false })
    const res = await enviar('POST', `/api/radar/candidatos/${por_canal.pt2.id}/estudar`)
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toBe('Instale a ferramenta de download de vídeos em Sistema.')
    expect(radar().obter_candidato(por_canal.pt2.id)).toMatchObject({ estado: 'novo', referencia_id: null })
  })

  it('candidato inexistente: 404', async () => {
    const { enviar } = await tema_com_ranking()
    expect((await enviar('POST', '/api/radar/candidatos/fantasma/estudar')).status).toBe(404)
  })
})

describe('POST /api/radar/temas/:id/parecer', () => {
  it('sem busca concluída: 409; com busca: 202 com o job avaliar_nicho, sem duplicar', async () => {
    const s = await subir_servidor_radar()
    const vazio = await s.criar_tema()
    expect((await s.enviar('POST', `/api/radar/temas/${vazio.id}/parecer`)).status).toBe(409)
    expect(listar_jobs(s.inst.banco).filter((j) => j.nome === 'avaliar_nicho')).toHaveLength(0)

    const { enviar, tema, inst } = await tema_com_ranking()
    const r1 = await enviar('POST', `/api/radar/temas/${tema.id}/parecer`)
    expect(r1.status).toBe(202)
    const { job } = (await r1.json()) as { job: { id: string; referencia: string } }
    expect(job.referencia).toBe(`radar:${tema.id}`)
    const salvo = listar_jobs(inst.banco).find((j) => j.id === job.id)!
    expect(salvo.nome).toBe('avaliar_nicho')
    expect(JSON.parse(salvo.parametros!)).toEqual({ tema_id: tema.id })
    const r2 = await enviar('POST', `/api/radar/temas/${tema.id}/parecer`)
    expect(((await r2.json()) as { job: { id: string } }).job.id).toBe(job.id)
  })

  it('tema inexistente: 404', async () => {
    const { enviar } = await subir_servidor_radar()
    expect((await enviar('POST', '/api/radar/temas/fantasma/parecer')).status).toBe(404)
  })
})

describe('GET /api/radar/comparar', () => {
  it('2 temas: painel e parecer do que tem busca e "sem busca" para o outro, na ordem pedida', async () => {
    const { base, tema, busca, radar, criar_tema } = await tema_com_ranking()
    radar().gravar_parecer(busca.id, PARECER)
    const vazio = await criar_tema({ nome: 'Sem busca ainda' })
    const res = await fetch(`${base}/api/radar/comparar?temas=${tema.id},${vazio.id}`)
    expect(res.status).toBe(200)
    const { itens } = (await res.json()) as RespostaComparacao
    expect(itens).toEqual([
      { tema_id: tema.id, sem_busca: false, busca_id: busca.id, painel: painel_pt(5), parecer: PARECER },
      { tema_id: vazio.id, sem_busca: true },
    ])
    const repetido = await fetch(`${base}/api/radar/comparar?temas=${vazio.id}&temas=${tema.id}`)
    expect(((await repetido.json()) as RespostaComparacao).itens.map((i) => i.tema_id)).toEqual([vazio.id, tema.id])
  })

  it('1 tema, 5 temas ou nenhum: 400; tema inexistente: 404', async () => {
    const { base, tema, criar_tema } = await tema_com_ranking()
    const extras = [tema, ...(await Promise.all([1, 2, 3, 4].map((i) => criar_tema({ nome: `Tema ${i}` }))))]
    const comparar = (ids: string[]) => fetch(`${base}/api/radar/comparar?temas=${ids.join(',')}`)
    expect((await comparar([tema.id])).status).toBe(400)
    expect((await comparar(extras.map((t) => t.id))).status).toBe(400)
    expect((await comparar(extras.slice(0, 4).map((t) => t.id))).status).toBe(200)
    expect((await fetch(`${base}/api/radar/comparar`)).status).toBe(400)
    expect((await comparar([tema.id, 'fantasma'])).status).toBe(404)
  })
})
