// estudar-referencias · 1.3 · Repositório das referências (spec estudo-referencias: "Cadastro da
// referência" e "Seleção dos vídeos do canal"; design D2 e D8). Banco em tmpdir com as migrações
// reais; sem rede nem yt-dlp.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { banco_temporario, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { normalizar_url_youtube, type ItemVideo } from '../../../backend/referencias/youtube_download'
import { criar_referencias, preselecionar, type Referencias } from '../../../backend/referencias/referencias'
import type { FichaCanal, FichaVideo } from '../../../compartilhado/contratos/referencias'

const AGORA = Date.parse('2026-12-01T00:00:00Z')
const DIA = 86_400_000
let tmp: BancoTemporario
let refs: Referencias

beforeEach(() => {
  tmp = banco_temporario()
  let n = 0
  refs = criar_referencias({ banco: tmp.banco, agora: () => AGORA, gerar_id: () => `id-${++n}` })
})
afterEach(() => tmp.fechar())

const iso = (dias_atras: number): string => new Date(AGORA - dias_atras * DIA).toISOString()
const item = (id: string, views: number | null, dias_atras: number | null): ItemVideo => ({
  id, titulo: `Vídeo ${id}`, duracao_s: 600, views, publicado_em: dias_atras === null ? null : iso(dias_atras),
})

// 20 vídeos do último ano (do mais recente ao mais antigo), 1000 views cada, exceto 3 outliers;
// depois 3 vídeos antigos com muitas views, que não entram nos outliers.
function listagem(): ItemVideo[] {
  const itens: ItemVideo[] = []
  for (let i = 0; i < 20; i++) {
    const views = i === 5 ? 9000 : i === 9 ? 7000 : i === 14 ? 5000 : 1000
    itens.push(item(`v${i}`, views, 10 + i * 15))
  }
  itens.push(item('antigo1', 900_000, 500), item('antigo2', 800_000, 600), item('antigo3', 700_000, 700))
  return itens
}

const ficha_video = (licao: string): FichaVideo => ({
  medidos: {
    duracao_s: 600, planos: 120, duracao_media_plano_s: 5, cortes_por_minuto: 12, palavras_por_minuto: 150,
    idioma: 'en', lufs: -14, silencio_percentual: 3, trilha_percentual: 80,
  },
  descritos: {
    estilo_visual: 'anime', personagem_fixo: true, texto_na_tela: 'legendas', paleta: 'quente',
    estrutura: 'gancho, desenvolvimento, virada', gancho: { tempo_s: 0, texto: 'pergunta' },
    primeira_virada: null, tom: 'urgente', transicoes: 'cortes secos',
  },
  fala_medida: true,
  licoes: [licao],
  como_reproduzir: 'faça assim',
  quadros: ['01.jpg'],
})

describe('preselecionar', () => {
  it('escolhe os 3 outliers do último ano e os 2 mais recentes restantes', () => {
    const ids = preselecionar(listagem(), AGORA)
    expect(ids).toHaveLength(5)
    expect(ids.slice(0, 3)).toEqual(['v5', 'v9', 'v14'])
    expect(ids.slice(3)).toEqual(['v0', 'v1'])
  })

  it('sem data, usa a ordem da listagem para os recentes', () => {
    const itens = [item('a', 1000, null), item('b', 1000, null), ...listagem()]
    const ids = preselecionar(itens, AGORA)
    expect(ids.slice(3)).toEqual(['a', 'b'])
  })

  it('com menos de 5 vídeos, seleciona todos', () => {
    const itens = [item('a', 10, 5), item('b', null, null), item('c', 30, 900)]
    expect(preselecionar(itens, AGORA)).toEqual(['a', 'b', 'c'])
  })
})

describe('referencias', () => {
  it('canal repetido devolve a mesma referência sem duplicar', () => {
    const u1 = normalizar_url_youtube('https://www.youtube.com/@CanalX/videos')!
    const u2 = normalizar_url_youtube('https://youtube.com/@CanalX')!
    const a = refs.criar({ tipo: 'canal', url: u1.url, nome: 'CanalX' })
    const b = refs.criar({ tipo: 'canal', url: u2.url, nome: 'CanalX' })
    expect(b.id).toBe(a.id)
    expect(a.estado).toBe('listando')
    expect(refs.listar()).toHaveLength(1)
    expect(refs.obter_por_url(u1.url)?.id).toBe(a.id)
  })

  it('arquivos locais aceitam url nula sem conflito', () => {
    refs.criar({ tipo: 'arquivo', url: null, nome: 'a.mp4' })
    refs.criar({ tipo: 'arquivo', url: null, nome: 'b.mp4' })
    expect(refs.listar()).toHaveLength(2)
  })

  it('gravar_videos aplica a pré-seleção e o upsert não duplica', () => {
    const r = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@CanalX', nome: 'CanalX' })
    refs.gravar_videos(r.id, listagem())
    const r2 = refs.gravar_videos(r.id, listagem())
    expect(r2.videos).toHaveLength(23)
    expect(r2.videos.filter((v) => v.selecionado).map((v) => v.video_id).sort()).toEqual(['v0', 'v1', 'v14', 'v5', 'v9'])
    expect(r2.videos[0]!.estado).toBe('pendente')
  })

  it('seleção fora do limite ou com id estranho é recusada e a anterior fica', () => {
    const r = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@CanalX', nome: 'CanalX' })
    refs.gravar_videos(r.id, listagem())
    const antes = refs.obter(r.id)!.videos.filter((v) => v.selecionado).map((v) => v.video_id)
    const todos = listagem().map((i) => i.id)
    for (const ids of [[], todos.slice(0, 11), ['v0', 'estranho']]) {
      let erro: unknown
      try { refs.definir_selecao(r.id, ids) } catch (e) { erro = e }
      expect(erro).toBeInstanceOf(ErroOperacional)
      expect((erro as ErroOperacional).status).toBe(400)
    }
    expect(refs.obter(r.id)!.videos.filter((v) => v.selecionado).map((v) => v.video_id)).toEqual(antes)
    const nova = refs.definir_selecao(r.id, ['v19', 'antigo1'])
    expect(nova.videos.filter((v) => v.selecionado).map((v) => v.video_id).sort()).toEqual(['antigo1', 'v19'])
  })

  it('gravar a ficha duas vezes sobrescreve e não duplica', () => {
    const r = refs.criar({ tipo: 'video', url: 'https://www.youtube.com/watch?v=abcdefghijk', nome: 'Vídeo' })
    refs.gravar_videos(r.id, [item('abcdefghijk', 10, 3)])
    refs.gravar_ficha_video(r.id, 'abcdefghijk', ficha_video('primeira'))
    refs.gravar_ficha_video(r.id, 'abcdefghijk', ficha_video('segunda'))
    const v = refs.obter(r.id)!.videos
    expect(v).toHaveLength(1)
    expect(v[0]!.estado).toBe('estudado')
    expect(v[0]!.ficha?.licoes).toEqual(['segunda'])

    const canal: FichaCanal = { padrao: ['p'], variacoes: [], medias: { duracao_s: 600, cortes_por_minuto: 12, palavras_por_minuto: null, lufs: -14 }, licoes: ['l'] }
    const r2 = refs.gravar_ficha_canal(r.id, canal)
    expect(r2.ficha_canal).toEqual(canal)
    expect(refs.definir_estado(r.id, 'erro', 'falhou').erro).toBe('falhou')
  })

  it('excluir apaga a referência e os vídeos (cascade)', () => {
    const r = refs.criar({ tipo: 'canal', url: 'https://www.youtube.com/@CanalX', nome: 'CanalX' })
    refs.gravar_videos(r.id, listagem())
    refs.excluir(r.id)
    expect(refs.obter(r.id)).toBeNull()
    expect(tmp.banco.prepare('SELECT COUNT(*) AS n FROM referencias_videos').get()).toEqual({ n: 0 })
  })
})
