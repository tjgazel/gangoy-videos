// vozes-das-referencias · 4.3 · Manipulador `criar_voz_narrador` (design D5, D6, D8; spec "Voz desenhada, nunca
// clonada", "Busca da variação do narrador", "Voz salva e troca do narrador").
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { canal_semente } from '../../apoio/canal_semente'
import { criar_referencias, type Referencias } from '../../../backend/referencias/referencias'
import { criar_vozes_locais, type VozesLocais } from '../../../backend/voz/vozes_locais'
import { criar_manipulador_criar_voz_narrador, type DepsJobCriarVozNarrador } from '../../../backend/voz/job_criar_voz_narrador'
import { assinatura_voz_atual } from '../../../backend/midia/assinatura_cena'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { NOMES_VOZ } from '../../../backend/fila/agendador_gpu'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { PedidoChecagem } from '../../../backend/voz/checagem_voz'
import type { ChecagemVoz, ItemChecagem } from '../../../compartilhado/contratos/checagem_voz'
import type { FichaVideo } from '../../../compartilhado/contratos/referencias'
import type { PerfilNarrador } from '../../../compartilhado/contratos/narrador'

const ok: ItemChecagem = { estado: 'ok', valor: null, motivo: null }
const aprovada = (): ChecagemVoz => ({ estado: 'aprovada', itens: { idioma: ok, clareza: ok, altura: ok, semelhanca: { ...ok, parecida_com: null } } })
const alerta = (): ChecagemVoz => ({ estado: 'alerta', itens: { idioma: ok, clareza: { estado: 'alerta', valor: 0.5, motivo: 'Clareza baixa.' }, altura: ok, semelhanca: { ...ok, parecida_com: null } } })
const timbre = Array.from({ length: 38 }, (_, i) => i)
const perfil: PerfilNarrador = { genero: 'masculino', faixa_etaria: 'adulto', altura_hz: 120, variacao_st: 3, ppm_fala: 130, tom: 'sério', sotaque: 'brasileiro', timbre, trechos: 4 }
const ficha = (narrador: PerfilNarrador | null): FichaVideo => ({
  medidos: { duracao_s: 300, planos: 10, duracao_media_plano_s: 3, cortes_por_minuto: 10, palavras_por_minuto: 150, idioma: 'pt', lufs: null, silencio_percentual: null, trilha_percentual: 30 },
  descritos: { estilo_visual: '', personagem_fixo: null, texto_na_tela: '', paleta: '', estrutura: '', gancho: null, primeira_virada: null, tom: '', transicoes: '' },
  fala_medida: true, licoes: [], como_reproduzir: '', quadros: [], narrador,
})

let tmp: BancoTemporario
let workspace: string
let vozes: VozesLocais
let serie: string
let ref_id: string
let sinteses: Record<string, unknown>[]
let pedidos_checagem: PedidoChecagem[]
let checagens: (() => ChecagemVoz)[]
let tentativa: number
let deps: DepsJobCriarVozNarrador

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-voz-narrador-'))
  let n = 0
  vozes = criar_vozes_locais({ banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, gerar_id: () => `vn${++n}` })
  const canal = canal_semente(tmp.banco)
  serie = projeto_de_teste(tmp.banco, 1, canal)
  const refs: Referencias = criar_referencias({ banco: tmp.banco })
  ref_id = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@a', nome: 'Canal A' }).id
  refs.gravar_videos(ref_id, [{ id: 'v1', titulo: 'Vídeo 1', duracao_s: 60, views: 1, publicado_em: null }])
  refs.definir_idioma_se_nulo(ref_id, 'pt')
  refs.gravar_ficha_video(ref_id, 'v1', ficha(perfil))
  tmp.banco.prepare('INSERT INTO canal_referencias (canal_id, referencia_id) VALUES (?, ?)').run(canal, ref_id)
  sinteses = []
  pedidos_checagem = []
  checagens = []
  tentativa = 0
  deps = {
    banco: tmp.banco,
    vozes: () => vozes,
    motor: { sintetizar: async (p) => { sinteses.push({ ...p }); writeFileSync(p.saida, 'bruto'); return { saida: p.saida, duracao_s: 3 } } },
    gpu_voz: () => '1',
    ffmpeg: async (args) => { writeFileSync(args[args.length - 1]!, 'wav') },
    checar_audio: async (pedido) => { pedidos_checagem.push(pedido); return (checagens[tentativa++] ?? alerta)() },
    chat: async () => ({ message: { content: JSON.stringify({ tracos: 'mysterious, serious' }) } }),
    modelo: () => 'modelo-fake',
  }
})
afterEach(() => { tmp.fechar(); rmSync(workspace, { recursive: true, force: true }) })

function rodar(extra: Record<string, unknown> = {}, signal: AbortSignal = new AbortController().signal) {
  const etapas: (string | null | undefined)[] = []
  const apoio = {
    job: { id: 'j1', gpu: null }, signal, url_comfyui: null,
    parametros: { projeto_id: serie, referencia_id: ref_id, workspace, ...extra },
    reportar: (_p: number, etapa?: string | null) => { etapas.push(etapa) },
  } as unknown as ApoioJob
  return { fim: criar_manipulador_criar_voz_narrador(deps)(apoio), etapas }
}
const voz_da_serie = () => vozes.listar().filter((v) => v.projeto_id === serie)

describe('criar_voz_narrador', () => {
  it('entra em NOMES_VOZ (placa da voz)', () => {
    expect(NOMES_VOZ.has('criar_voz_narrador')).toBe(true)
  })

  it('Só texto e semente chegam ao motor; a voz salva é desenhada', async () => {
    checagens = [aprovada]
    await rodar().fim
    expect(sinteses).toHaveLength(1)
    for (const s of sinteses) {
      expect(typeof s.descricao).toBe('string')
      expect(typeof s.semente).toBe('number')
      expect(Object.keys(s).sort()).toEqual(['descricao', 'saida', 'semente', 'texto'])
    }
    expect(voz_da_serie()).toHaveLength(1)
    expect(voz_da_serie()[0]).toMatchObject({ tipo: 'desenhada', arquivo_referencia: null, transcricao_referencia: null })
  })

  it('Narrador trocado: "Narrador · <título>", idioma pt, descrição e semente da aprovada, e vira o narrador da série', async () => {
    checagens = [alerta, aprovada]
    await rodar().fim
    const titulo = (tmp.banco.prepare('SELECT titulo FROM projetos WHERE id = ?').get(serie) as { titulo: string }).titulo
    const v = voz_da_serie()[0]!
    expect(v).toMatchObject({ nome: `Narrador · ${titulo}`, idioma: 'pt', genero: 'masculino', faixa_etaria: 'adulto', semente: sinteses[1]!.semente, descricao: sinteses[1]!.descricao })
    expect(obter_projeto(tmp.banco, serie)!.voz_narrador).toBe(v.voz_id)
    expect(sinteses[0]!.descricao).toMatch(/Brazilian man.*narrator/)
  })

  it('Variação parecida com a referência é reprovada (alerta de semelhança): a 1ª cai por semelhança e a voz salva é a 2ª', async () => {
    const parecida = (): ChecagemVoz => ({
      estado: 'alerta',
      itens: { idioma: ok, clareza: ok, altura: ok, semelhanca: { estado: 'alerta', valor: 0.82, motivo: 'Parecida com a referência.', parecida_com: 'Canal A' } },
    })
    checagens = [parecida, aprovada]
    await rodar().fim
    expect(sinteses).toHaveLength(2)
    expect(sinteses[0]!.semente).not.toBe(sinteses[1]!.semente)
    expect(voz_da_serie()).toHaveLength(1)
    expect(voz_da_serie()[0]).toMatchObject({ semente: sinteses[1]!.semente, descricao: sinteses[1]!.descricao })
  })

  it('Checa com a altura alvo do perfil e com os timbres das referências a evitar', async () => {
    checagens = [aprovada]
    await rodar().fim
    expect(pedidos_checagem[0]!.faixa_f0).toEqual({ min: 101, max: 143 })
    expect(pedidos_checagem[0]!.evitar).toHaveLength(1)
    expect(pedidos_checagem[0]!.evitar![0]!.mfcc).toEqual(timbre)
    expect(pedidos_checagem[0]!.projeto_id).toBe(serie)
  })

  it('Gênero corrigido no pedido vale; perfil sem gênero e sem correção falha sem criar voz', async () => {
    checagens = [aprovada]
    await rodar({ genero: 'feminino' }).fim
    expect(voz_da_serie()[0]!.genero).toBe('feminino')
    expect(sinteses[0]!.descricao).toMatch(/woman/)
    const refs = criar_referencias({ banco: tmp.banco })
    refs.gravar_ficha_video(ref_id, 'v1', ficha({ ...perfil, genero: null }))
    await expect(rodar().fim).rejects.toThrow(/gênero/i)
  })

  it('Sotaque escolhido entra na descrição', async () => {
    checagens = [aprovada]
    await rodar({ sotaque: 'europeu' }).fim
    expect(sinteses[0]!.descricao).toMatch(/European Portuguese/)
  })

  it('Nome único: sufixo numérico; uma segunda voz usa outra semente (chave com a contagem)', async () => {
    checagens = [aprovada, aprovada]
    await rodar().fim
    tentativa = 0
    await rodar().fim
    const nomes = voz_da_serie().map((v) => v.nome)
    expect(new Set(nomes).size).toBe(2)
    expect(nomes.some((n) => / 2$/.test(n))).toBe(true)
    expect(sinteses[0]!.semente).not.toBe(sinteses[1]!.semente)
  })

  it('Cenas narradas ficam desatualizadas com a troca', async () => {
    tmp.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, texto_fala, voz_audio) VALUES ('c1', ?, 1, 'd', 's', 1, 'Olá mundo', 'a.wav')").run(serie)
    const antes = assinatura_voz_atual(tmp.banco, obter_projeto(tmp.banco, serie)!, 1)
    tmp.banco.prepare('UPDATE cenas SET assinatura_voz = ? WHERE id = ?').run(antes, 'c1')
    checagens = [aprovada]
    await rodar().fim
    const depois = assinatura_voz_atual(tmp.banco, obter_projeto(tmp.banco, serie)!, 1)
    expect(depois).not.toBe(antes)
  })

  it('Nenhuma aprovada: nada salvo, narrador igual, job termina com os motivos no resumo', async () => {
    const antes = obter_projeto(tmp.banco, serie)!.voz_narrador
    const { fim, etapas } = rodar()
    await fim
    expect(sinteses).toHaveLength(8)
    expect(voz_da_serie()).toHaveLength(0)
    expect(obter_projeto(tmp.banco, serie)!.voz_narrador).toBe(antes)
    expect(String(etapas.at(-1))).toMatch(/Nenhuma variação.*Clareza baixa/)
  })

  it('Cancelamento na segunda tentativa: nada salvo e o narrador não muda', async () => {
    const c = new AbortController()
    const antes = obter_projeto(tmp.banco, serie)!.voz_narrador
    const original = deps.motor.sintetizar
    deps.motor = { sintetizar: async (p, gpu, sinal) => { const r = await original(p, gpu, sinal); if (sinteses.length === 2) c.abort(); return r } }
    await expect(rodar({}, c.signal).fim).rejects.toThrow()
    expect(voz_da_serie()).toHaveLength(0)
    expect(obter_projeto(tmp.banco, serie)!.voz_narrador).toBe(antes)
  })

  it('Referência fora da série: erro em pt-BR', async () => {
    await expect(rodar({ referencia_id: 'outra' }).fim).rejects.toThrow(/referência/i)
  })
})
