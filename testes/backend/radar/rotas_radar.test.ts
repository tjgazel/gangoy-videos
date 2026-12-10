// descobrir-canais · 5.1 · Rotas de tema e busca (spec radar-nichos: "Temas cadastrados", "Termos de
// busca sugeridos e revisados", "Custo de cota antes de buscar", "Busca de canais sob demanda" e
// "Busca sem API pelo yt-dlp"). A API, o yt-dlp e os jobs são simulados; nada sai para a rede.
import { afterEach, describe, expect, it } from 'vitest'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { definir_config } from '../../../backend/nucleo/banco'
import { dia_do_pacifico } from '../../../backend/radar/cota'
import { criar_radar } from '../../../backend/radar/radar'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_relogio_falso } from '../../apoio/relogio_falso'
import { AGORA, encerrar_servidor_radar, subir_servidor_radar, TEMA, TERMOS, type OpcoesServidorRadar } from '../../apoio/servidor_radar'
import type { Busca, Tema } from '../../../compartilhado/contratos/radar'

const MSG_FERRAMENTA = 'Instale a ferramenta de download de vídeos em Sistema.'

afterEach(encerrar_servidor_radar)

async function subir(opcoes: OpcoesServidorRadar = {}) {
  const { inst: servidor, ...resto } = await subir_servidor_radar(opcoes)
  inst = servidor
  return resto
}
let inst!: Awaited<ReturnType<typeof subir_servidor_radar>>['inst']

describe('temas', () => {
  it('cria, lista, obtém, edita e apaga o tema', async () => {
    const { enviar } = await subir()
    const criado = await enviar('POST', '/api/radar/temas', TEMA)
    expect(criado.status).toBe(201)
    const { tema } = (await criado.json()) as { tema: Tema }
    expect(tema).toMatchObject({ nome: 'Mistérios históricos', palavras_chave: ['mistério', 'história', 'enigma'], exclusoes: ['gameplay', 'react'], idiomas: ['pt', 'en'], termos: {}, canal_id: null })

    const lista = (await (await enviar('GET', '/api/radar/temas')).json()) as { temas: (Tema & { ultima_busca: unknown })[] }
    expect(lista.temas).toHaveLength(1)
    expect(lista.temas[0]).toMatchObject({ id: tema.id, ultima_busca: null })

    const editado = await enviar('PUT', `/api/radar/temas/${tema.id}`, { ...TEMA, nome: 'Mistérios', idiomas: ['pt'], termos: { pt: ['a'] } })
    expect(editado.status).toBe(200)
    expect(((await editado.json()) as { tema: Tema }).tema).toMatchObject({ nome: 'Mistérios', idiomas: ['pt'], termos: { pt: ['a'] } })

    expect((await enviar('DELETE', `/api/radar/temas/${tema.id}`)).status).toBe(204)
    expect((await enviar('GET', '/api/radar/temas')).status).toBe(200)
    expect((await enviar('PUT', `/api/radar/temas/${tema.id}`, TEMA)).status).toBe(404)
    expect((await enviar('DELETE', `/api/radar/temas/${tema.id}`)).status).toBe(404)
  })

  it('a lista traz a última busca concluída com a oportunidade do parecer', async () => {
    const { enviar, criar_tema, radar } = await subir()
    const tema = await criar_tema()
    const busca = radar().criar_busca(tema.id, { termos: {}, fonte: 'api', custo_estimado: null })
    radar().concluir_busca(busca.id, { estado: 'concluida', custo_real: null, painel: {} })
    radar().gravar_parecer(busca.id, { oportunidade: 'alta', saturacao: 'baixa', riscos: [], angulos: ['a', 'b', 'c'], resumo: 'ok' })
    const lista = (await (await enviar('GET', '/api/radar/temas')).json()) as { temas: { ultima_busca: { id: string; oportunidade: string } | null }[] }
    expect(lista.temas[0].ultima_busca).toMatchObject({ id: busca.id, oportunidade: 'alta' })
  })

  it('dados inválidos: 400 e nada gravado (sem palavra-chave, sem idioma, canal inexistente, termos demais)', async () => {
    const { enviar, base } = await subir()
    for (const corpo of [
      { ...TEMA, palavras_chave: [] },
      { ...TEMA, idiomas: [] },
      { ...TEMA, canal_id: 'fantasma' },
      { ...TEMA, termos: { pt: Array.from({ length: 11 }, (_, i) => `termo ${i}`) } },
    ]) {
      const res = await enviar('POST', '/api/radar/temas', corpo)
      expect(res.status).toBe(400)
      expect(((await res.json()) as { erro: string }).erro).toMatch(/inválid|canal/i)
    }
    expect(((await (await fetch(`${base}/api/radar/temas`)).json()) as { temas: unknown[] }).temas).toHaveLength(0)
  })

  it('termos revisados com 11 termos em pt: 400 e os anteriores ficam', async () => {
    const { enviar, criar_tema } = await subir()
    const tema = await criar_tema({ termos: { pt: ['a', 'b'] } })
    const res = await enviar('PUT', `/api/radar/temas/${tema.id}`, { ...TEMA, termos: { pt: Array.from({ length: 11 }, (_, i) => `t${i}`) } })
    expect(res.status).toBe(400)
    const depois = (await (await enviar('GET', '/api/radar/temas')).json()) as { temas: Tema[] }
    expect(depois.temas[0].termos).toEqual({ pt: ['a', 'b'] })
  })

  it('nome repetido (sem diferenciar maiúsculas e acentos): 409; canal do app existente é aceito', async () => {
    const { enviar, criar_tema } = await subir()
    const canal_id = canal_semente(inst.banco)
    await criar_tema({ canal_id })
    const res = await enviar('POST', '/api/radar/temas', { ...TEMA, nome: 'MISTERIOS HISTORICOS' })
    expect(res.status).toBe(409)
    expect(((await res.json()) as { erro: string }).erro).toMatch(/Já existe/)
  })
})

describe('POST /api/radar/temas/:id/termos', () => {
  it('enfileira o job gerar_termos (sem criar busca) e não duplica enquanto há um na fila', async () => {
    const { enviar, criar_tema, radar } = await subir()
    const tema = await criar_tema()
    const r1 = await enviar('POST', `/api/radar/temas/${tema.id}/termos`)
    expect(r1.status).toBe(202)
    const { job } = (await r1.json()) as { job: { id: string; referencia: string } }
    expect(job.referencia).toBe(`radar:${tema.id}`)
    const r2 = await enviar('POST', `/api/radar/temas/${tema.id}/termos`)
    expect(((await r2.json()) as { job: { id: string } }).job.id).toBe(job.id)
    const jobs = listar_jobs(inst.banco).filter((j) => j.nome === 'gerar_termos')
    expect(jobs).toHaveLength(1)
    expect(JSON.parse(jobs[0].parametros!)).toEqual({ tema_id: tema.id })
    expect(radar().listar_buscas(tema.id)).toHaveLength(0)
  })

  it('tema inexistente: 404', async () => {
    const { enviar } = await subir()
    expect((await enviar('POST', '/api/radar/temas/fantasma/termos')).status).toBe(404)
  })
})

describe('GET /api/radar/temas/:id/custo', () => {
  it('4 termos em pt e 3 em en, nada consumido: 7 buscas, teto de unidades e saldos cheios', async () => {
    const { enviar, criar_tema } = await subir({ chave: true })
    const tema = await criar_tema({ termos: TERMOS })
    const res = await enviar('GET', `/api/radar/temas/${tema.id}/custo`)
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { custo: { buscas: number; unidades: number }; cota: { buscas: { usado: number; limite: number; saldo: number }; unidades: { saldo: number }; esgotada: boolean; zera_em: string } }
    expect(corpo.custo.buscas).toBe(7)
    expect(corpo.custo.unidades).toBe(7 * 41)
    expect(corpo.cota.buscas).toEqual({ usado: 0, limite: 100, saldo: 100 })
    expect(corpo.cota.unidades.saldo).toBe(10_000)
    expect(corpo.cota.esgotada).toBe(false)
    expect(corpo.cota.zera_em).toBe('2026-12-11T08:00:00.000Z')
  })

  it('tema inexistente: 404', async () => {
    const { enviar } = await subir()
    expect((await enviar('GET', '/api/radar/temas/fantasma/custo')).status).toBe(404)
  })
})

describe('POST /api/radar/temas/:id/buscar', () => {
  const buscas = (tema_id: string): Busca[] => criar_radar({ banco: inst.banco, resolver_workspace: () => '' }).listar_buscas(tema_id)

  it('com chave e saldo: 202, busca pendente pela API com a cópia dos termos e o custo estimado, e o job enfileirado', async () => {
    const { enviar, criar_tema, chamadas_api } = await subir({ chave: true })
    const tema = await criar_tema({ termos: TERMOS })
    const res = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)
    expect(res.status).toBe(202)
    const { busca, job } = (await res.json()) as { busca: Busca; job: { id: string; referencia: string } }
    expect(busca).toMatchObject({ tema_id: tema.id, fonte: 'api', estado: 'pendente', termos: TERMOS, custo_estimado: { buscas: 7, unidades: 7 * 41 } })
    const salvo = listar_jobs(inst.banco).find((j) => j.id === job.id)!
    expect(salvo).toMatchObject({ nome: 'descobrir_canais', referencia: `radar:${tema.id}`, prioridade: 'batch', projeto_id: null })
    expect(JSON.parse(salvo.parametros!)).toEqual({ busca_id: busca.id })
    expect(chamadas_api).toHaveLength(0) // a rota só enfileira; quem chama a API é o job
  })

  it('só os termos dos idiomas do tema entram na busca', async () => {
    const { enviar, criar_tema } = await subir({ chave: true })
    const tema = await criar_tema({ idiomas: ['pt'], termos: TERMOS })
    const { busca } = (await (await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)).json()) as { busca: Busca }
    expect(busca.termos).toEqual({ pt: TERMOS.pt })
    expect(busca.custo_estimado).toEqual({ buscas: 4, unidades: 4 * 41 })
  })

  it('sem termos: 400; com busca em andamento: 409; nenhuma busca nova nos dois casos', async () => {
    const { enviar, criar_tema } = await subir({ chave: true })
    const vazio = await criar_tema()
    const r400 = await enviar('POST', `/api/radar/temas/${vazio.id}/buscar`)
    expect(r400.status).toBe(400)
    expect(buscas(vazio.id)).toHaveLength(0)

    const tema = await criar_tema({ nome: 'Outro', termos: TERMOS })
    expect((await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)).status).toBe(202)
    const r409 = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)
    expect(r409.status).toBe(409)
    expect(((await r409.json()) as { erro: string }).erro).toMatch(/em andamento/)
    expect(buscas(tema.id)).toHaveLength(1)
  })

  it('saldo insuficiente: 409 com saldo, hora da virada e o fallback, sem criar busca nem chamar a API', async () => {
    const { enviar, criar_tema, chamadas_api } = await subir({ chave: true })
    definir_config(inst.banco, 'youtube_cota', JSON.stringify({ dia: dia_do_pacifico(AGORA), buscas: 95, unidades: 0, esgotada: false }))
    const tema = await criar_tema({ termos: TERMOS })
    const res = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string; cota: { buscas: { saldo: number }; zera_em: string }; custo: { buscas: number } }
    expect(corpo.erro).toMatch(/cota/i)
    expect(corpo.sugestao).toMatch(/sem a API/)
    expect(corpo.cota.buscas.saldo).toBe(5)
    expect(corpo.custo.buscas).toBe(7)
    expect(corpo.cota.zera_em).toBe('2026-12-11T08:00:00.000Z')
    expect(buscas(tema.id)).toHaveLength(0)
    expect(chamadas_api).toHaveLength(0)
  })

  it('cota marcada como esgotada pelo Google também recusa a busca pela API', async () => {
    const { enviar, criar_tema } = await subir({ chave: true })
    definir_config(inst.banco, 'youtube_cota', JSON.stringify({ dia: dia_do_pacifico(AGORA), buscas: 0, unidades: 0, esgotada: true }))
    const tema = await criar_tema({ termos: TERMOS })
    expect((await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)).status).toBe(409)
  })

  it('com saldo insuficiente, "sem a API" (fonte ytdlp) é aceito e não calcula custo', async () => {
    const { enviar, criar_tema } = await subir({ chave: true })
    definir_config(inst.banco, 'youtube_cota', JSON.stringify({ dia: dia_do_pacifico(AGORA), buscas: 95, unidades: 0, esgotada: false }))
    const tema = await criar_tema({ termos: TERMOS })
    const res = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`, { fonte: 'ytdlp' })
    expect(res.status).toBe(202)
    expect(((await res.json()) as { busca: Busca }).busca).toMatchObject({ fonte: 'ytdlp', custo_estimado: null })
  })

  it('sem chave e com a ferramenta: o fallback entra sozinho (fonte ytdlp)', async () => {
    const { enviar, criar_tema } = await subir()
    const tema = await criar_tema({ termos: TERMOS })
    const res = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)
    expect(res.status).toBe(202)
    expect(((await res.json()) as { busca: Busca }).busca).toMatchObject({ fonte: 'ytdlp', estado: 'pendente', custo_estimado: null })
  })

  it('sem chave e sem ferramenta: 409 com as duas saídas e nenhuma busca criada', async () => {
    const { enviar, criar_tema } = await subir({ ferramenta: false })
    const tema = await criar_tema({ termos: TERMOS })
    const res = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`)
    expect(res.status).toBe(409)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.sugestao).toMatch(/API key/)
    expect(corpo.sugestao).toMatch(/Sistema/)
    expect(buscas(tema.id)).toHaveLength(0)
  })

  it('pedindo a API sem chave: 409 pedindo a chave; pedindo o yt-dlp sem a ferramenta: 409 da ferramenta', async () => {
    const { enviar, criar_tema } = await subir({ ferramenta: false })
    const tema = await criar_tema({ termos: TERMOS })
    const api = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`, { fonte: 'api' })
    expect(api.status).toBe(409)
    expect(((await api.json()) as { erro: string }).erro).toBe('Cadastre a API key do YouTube em Configurações.')
    const ytdlp = await enviar('POST', `/api/radar/temas/${tema.id}/buscar`, { fonte: 'ytdlp' })
    expect(ytdlp.status).toBe(409)
    expect(((await ytdlp.json()) as { erro: string }).erro).toBe(MSG_FERRAMENTA)
    expect(buscas(tema.id)).toHaveLength(0)
  })

  it('fonte desconhecida: 400; tema inexistente: 404', async () => {
    const { enviar, criar_tema } = await subir({ chave: true })
    const tema = await criar_tema({ termos: TERMOS })
    expect((await enviar('POST', `/api/radar/temas/${tema.id}/buscar`, { fonte: 'rss' })).status).toBe(400)
    expect((await enviar('POST', '/api/radar/temas/fantasma/buscar')).status).toBe(404)
  })

  it('nada periódico: com temas cadastrados e o relógio 48 h adiante, nenhuma busca nem chamada à API', async () => {
    const relogio = criar_relogio_falso(AGORA)
    const { criar_tema, chamadas_api } = await subir({ chave: true, relogio })
    const tema = await criar_tema({ termos: TERMOS })
    await relogio.avancar(48 * 3_600_000)
    expect(buscas(tema.id)).toHaveLength(0)
    expect(chamadas_api).toHaveLength(0)
    expect(listar_jobs(inst.banco).filter((j) => j.nome === 'descobrir_canais')).toHaveLength(0)
  })
})

