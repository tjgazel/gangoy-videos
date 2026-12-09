// Seção "Vídeo final do episódio": timeline, exportar com progresso, recusa, player, arquivos.
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { criar_vuetify } from '../../frontend/src/vuetify'

const api = vi.hoisted(() => ({
  ErroApi: class extends Error {
    sugestao?: string
    problemas?: { campo: string; mensagem: string }[]
  },
  exportar_mp4: vi.fn(),
  obter_montagem: vi.fn(),
  url_api_midia: (c: string) => c,
  url_midia: (id: string, caminho: string, v?: number | string | null) =>
    `/api/midia/${id}/${caminho}${v == null ? '' : `?v=${v}`}`,
}))
vi.mock('../../frontend/src/api', () => api)

import FinalEpisodio from '../../frontend/src/componentes/projeto/final_episodio.vue'
import { useFilaStore } from '../../frontend/src/stores/fila'
import { useProjetoAtualStore } from '../../frontend/src/stores/projeto_atual'

const sem_arquivos = { legenda_srt: null, legenda_vtt: null, audio: null }
const cena = (ordem: number, video = true) => ({ ordem, video, duracao_s: 4, audio: true, audio_exigido: true, miniatura: null })
const montagem = {
  cenas: [cena(1), cena(2), cena(3), cena(4, false), cena(5)],
  final: { presente: false, caminho: 'C:/saida/video_final.mp4', url: null, duracao_s: null, tamanho_bytes: null, criado_em: null, desatualizado: false, arquivos: sem_arquivos },
  episodios: [
    { numero: 1, titulo: 'Começo', cenas: 3, duracao_s: 12, final: { url: null, existe: false, desatualizado: false, arquivos: sem_arquivos } },
    {
      numero: 2, titulo: 'Fim', cenas: 2, duracao_s: 8,
      final: {
        url: '/api/midia/p1/video_final_ep2.mp4', existe: true, desatualizado: true,
        arquivos: {
          legenda_srt: '/api/midia/p1/video_final_ep2.srt',
          legenda_vtt: '/api/midia/p1/video_final_ep2.vtt',
          audio: '/api/midia/p1/video_final_ep2.m4a',
        },
      },
    },
  ],
}
const episodio = {
  numero: 2, titulo: 'Fim', resumo: '', cenas: 2, duracao_s: 8, estado: 'pronto', momentos: [], concluido: false, memoria: null,
  final: { existe: true, desatualizado: true },
}

async function montar(dados: object = montagem, multi = true) {
  api.obter_montagem.mockResolvedValue(dados)
  const pinia = createPinia()
  setActivePinia(pinia)
  const w = mount(FinalEpisodio, {
    props: { projeto_id: 'p1', episodio: episodio as never, multi },
    global: { plugins: [criar_vuetify(), pinia] },
  })
  await flushPromises()
  return w
}

describe('Vídeo final do episódio', () => {
  it('Exportar com falta: lista a cena 4 e o que falta', async () => {
    const erro = new api.ErroApi('Há cenas sem vídeo')
    erro.problemas = [{ campo: 'cena_4', mensagem: 'sem video.mp4' }]
    api.exportar_mp4.mockRejectedValue(erro)
    const w = await montar()
    await w.find('[data-testid="btn-exportar-episodio"]').trigger('click')
    await flushPromises()
    expect(api.exportar_mp4).toHaveBeenCalledWith('p1', 2)
    expect(w.find('[data-testid="problemas-export"]').text()).toContain('Cena 4 — sem video.mp4')
    w.unmount()
  })

  it('mostra o progresso do job do episódio e emite exportado ao concluir', async () => {
    const w = await montar()
    const fila = useFilaStore()
    const job = {
      id: 'j2', nome: 'exportar', gpu: null, prioridade: 'batch', status: 'executando', mensagem: null, sugestao: null,
      referencia: 'export:p1:ep_2', progresso: 40, etapa: 'Juntando clipes', cancelado_em: null, criado_em: 1,
    }
    fila.jobs = [job as never]
    await flushPromises()
    expect(w.find('[data-testid="progresso-job"]').exists()).toBe(true)
    expect(w.find('[data-testid="btn-exportar-episodio"]').attributes('disabled')).toBeDefined()
    fila.jobs = [{ ...job, status: 'concluido', progresso: 100 } as never]
    await flushPromises()
    expect(w.emitted('exportado')).toHaveLength(1)
    w.unmount()
  })

  it('mostra o player com preload none e o aviso de desatualizado', async () => {
    const w = await montar()
    const v = w.find('video')
    expect(v.attributes('src')).toContain('video_final_ep2.mp4')
    expect(v.attributes('preload')).toBe('none')
    expect(w.find('[data-testid="aviso-desatualizado"]').exists()).toBe(true)
    w.unmount()
  })

  it('mostra os três arquivos ao lado', async () => {
    const w = await montar()
    expect(w.find('[data-testid="arquivo-srt"]').attributes('href')).toBe('/api/midia/p1/video_final_ep2.srt')
    expect(w.find('[data-testid="arquivo-vtt"]').attributes('href')).toBe('/api/midia/p1/video_final_ep2.vtt')
    expect(w.find('[data-testid="arquivo-audio"]').attributes('href')).toBe('/api/midia/p1/video_final_ep2.m4a')
    w.unmount()
  })

  it('linha do tempo só com as cenas do episódio, a sem clipe marcada', async () => {
    const w = await montar()
    expect(w.find('[data-testid="clipe-1"]').exists()).toBe(false)
    expect(w.find('[data-testid="clipe-4"] [data-testid="clipe-faltante"]').exists()).toBe(true)
    expect(w.find('[data-testid="clipe-5"] [data-testid="clipe-faltante"]').exists()).toBe(false)
    w.unmount()
  })

  it('Rui sem voz: Exportar episódio desativado com o motivo', async () => {
    const w = await montar()
    const store = useProjetoAtualStore()
    store.projeto = { id: 'p1', modo_voz: 'personagens' } as never
    store.personagens = [{ id: 'r', nome: 'Rui', voz: '' }] as never
    await flushPromises()
    expect(w.find('[data-testid="btn-exportar-episodio"]').attributes('disabled')).toBeDefined()
    expect(w.html()).toContain('title="Falta voz para: Rui"')
    w.unmount()
  })
})
