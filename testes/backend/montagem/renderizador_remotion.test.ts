// narracao-primeiro · 6.3 · Servidor de mídia efêmero e renderizador Remotion (renderMedia injetado).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { LinhaDoTempo } from '../../../compartilhado/contratos/linha_do_tempo'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { iniciar_servidor_midia } from '../../../backend/montagem/servidor_midia_efemero'
import { criar_resolvedor_serve_url, renderizar_episodio, type DepsRenderizador } from '../../../backend/montagem/renderizador_remotion'

let pasta = ''
beforeEach(() => {
  pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-render-'))
  mkdirSync(path.join(pasta, 'cenas'))
  writeFileSync(path.join(pasta, 'cenas', '1.png'), 'PNGDADOS')
  writeFileSync(path.join(pasta, 'cenas', 'ç ã.png'), 'ACENTO')
  writeFileSync(path.join(pasta, 'fala.wav'), '0123456789')
  writeFileSync(path.join(path.dirname(pasta), 'fora_do_projeto.txt'), 'SEGREDO')
})
afterEach(() => rmSync(pasta, { recursive: true, force: true }))

describe('servidor de mídia efêmero', () => {
  it('serve_so_a_pasta_do_projeto_sob_prefixo_aleatorio_e_fecha', async () => {
    const s = await iniciar_servidor_midia(pasta)
    expect(s.base).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{16,}$/)
    expect(await (await fetch(`${s.base}/cenas/1.png`)).text()).toBe('PNGDADOS')
    expect(await (await fetch(s.url_de('cenas/ç ã.png'))).text()).toBe('ACENTO')
    expect((await fetch(`${s.base}/cenas/nao_existe.png`)).status).toBe(404)
    expect((await fetch(`${s.base}/%2e%2e/fora_do_projeto.txt`)).status).toBe(404)
    expect((await fetch(`${s.base}/..%5Cfora_do_projeto.txt`)).status).toBe(404)
    const porta = new URL(s.base).origin
    expect((await fetch(`${porta}/cenas/1.png`)).status).toBe(404) // sem o prefixo
    const faixa = await fetch(`${s.base}/fala.wav`, { headers: { Range: 'bytes=2-4' } })
    expect(faixa.status).toBe(206)
    expect(await faixa.text()).toBe('234')
    await s.fechar()
    await expect(fetch(`${s.base}/cenas/1.png`)).rejects.toThrow()
  })
})

function linha(): LinhaDoTempo {
  return {
    versao: 1, fps: 30, largura: 1080, altura: 1920, duracao_s: 3,
    estilo_legenda: { fonte: 'Inter', cor_texto: '#FFFFFF', cor_destaque: '#F5B700', posicao: 'baixo', max_palavras: 4 },
    trilhas: [
      { id: 'c', tipo: 'cenas', itens: [{ id: 'i1', cena_id: 'c1', inicio_s: 0, fim_s: 3, visual: { tipo: 'imagem', arquivo: 'cenas/1.png', movimento: 'zoom_in' } }] },
      { id: 'n', tipo: 'narracao', itens: [{ id: 'n1', cena_id: 'c1', inicio_s: 0, fim_s: 3, arquivo: 'fala.wav', volume: 1 }] },
      { id: 'l', tipo: 'legenda', itens: [] },
    ],
  }
}

function deps(extra: Partial<DepsRenderizador> = {}): DepsRenderizador & { render_media: ReturnType<typeof vi.fn>; selecionar: ReturnType<typeof vi.fn> } {
  const render_media = vi.fn(async (o: { outputLocation: string; onProgress: (p: { renderedFrames: number }) => void }) => {
    o.onProgress({ renderedFrames: 45 })
    o.onProgress({ renderedFrames: 90 })
    writeFileSync(o.outputLocation, 'MP4')
  })
  const selecionar = vi.fn(async () => ({ durationInFrames: 90, fps: 30, width: 1080, height: 1920 }))
  return {
    navegador: () => 'C:/ferramentas/chrome-headless-shell/chrome-headless-shell.exe',
    serve_url: async () => 'C:/bundle',
    binarios: () => 'C:/compositor',
    nucleos: () => 8,
    render_media,
    selecionar,
    ...extra,
  } as never
}

describe('renderizar_episodio', () => {
  it('renderiza_com_urls_do_servidor_progresso_por_quadro_e_opcoes_do_design', async () => {
    const d = deps()
    const saida = path.join(pasta, 'final.render.tmp.mp4')
    const progresso: Array<[number, number]> = []
    let base_no_render = ''
    d.render_media.mockImplementationOnce(async (o: any) => {
      base_no_render = Object.values(o.inputProps.urls as Record<string, string>)[0]
      expect((await fetch(base_no_render)).status).toBe(200) // o servidor está de pé durante o render
      o.onProgress({ renderedFrames: 45 })
      o.onProgress({ renderedFrames: 90 })
      writeFileSync(o.outputLocation, 'MP4')
    })
    const r = await renderizar_episodio(
      { linha_do_tempo: linha(), pasta_projeto: pasta, saida, aoProgresso: (feitos, total) => progresso.push([feitos, total]) },
      d,
    )
    expect(r).toEqual({ quadros: 90 })
    expect(existsSync(saida)).toBe(true)
    expect(progresso).toEqual([[45, 90], [90, 90]])
    const o = d.render_media.mock.calls[0][0]
    expect(o).toMatchObject({
      codec: 'h264',
      serveUrl: 'C:/bundle',
      outputLocation: saida,
      browserExecutable: 'C:/ferramentas/chrome-headless-shell/chrome-headless-shell.exe',
      binariesDirectory: 'C:/compositor',
      concurrency: 4,
      chromiumOptions: { gl: null },
    })
    expect(Object.keys(o.inputProps.urls).sort()).toEqual(['cenas/1.png', 'fala.wav'])
    expect(base_no_render).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//)
    await expect(fetch(base_no_render)).rejects.toThrow() // fechado ao fim
  })

  it('cancelamento_apaga_o_tmp_fecha_o_servidor_e_lanca', async () => {
    const saida = path.join(pasta, 'final.render.tmp.mp4')
    const ctl = new AbortController()
    let url = ''
    const d = deps()
    d.render_media.mockImplementationOnce(async (o: any) => {
      url = Object.values(o.inputProps.urls as Record<string, string>)[0]
      writeFileSync(o.outputLocation, 'PARCIAL')
      await new Promise<void>((_, rejeitar) => {
        o.cancelSignal((() => rejeitar(new Error('renderMedia() got cancelled'))) as never)
        ctl.abort()
      })
    })
    await expect(renderizar_episodio({ linha_do_tempo: linha(), pasta_projeto: pasta, saida, signal: ctl.signal }, d)).rejects.toThrow()
    expect(existsSync(saida)).toBe(false)
    await expect(fetch(url)).rejects.toThrow()
  })

  it('navegador_ausente_falha_em_pt_br_citando_o_painel_ferramentas_sem_renderizar', async () => {
    const d = deps({ navegador: () => null })
    const erro = await renderizar_episodio({ linha_do_tempo: linha(), pasta_projeto: pasta, saida: path.join(pasta, 'x.tmp.mp4') }, d).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect(erro.mensagem).toMatch(/navegador do render/i)
    expect(erro.sugestao).toMatch(/painel Ferramentas/)
    expect(d.render_media).not.toHaveBeenCalled()
  })

  it('erro_do_render_apaga_o_tmp_e_propaga', async () => {
    const saida = path.join(pasta, 'final.render.tmp.mp4')
    const d = deps()
    d.render_media.mockImplementationOnce(async (o: any) => {
      writeFileSync(o.outputLocation, 'PARCIAL')
      throw new Error('Chrome caiu')
    })
    await expect(renderizar_episodio({ linha_do_tempo: linha(), pasta_projeto: pasta, saida }, d)).rejects.toThrow('Chrome caiu')
    expect(existsSync(saida)).toBe(false)
  })
})

describe('criar_resolvedor_serve_url', () => {
  const base = { dir_video_bundle: 'C:/inexistente/video-bundle', raiz_app: 'C:/app', empacotado: false }

  it('em dev ignora o out/video-bundle e faz o bundle na hora, uma vez só', async () => {
    mkdirSync(path.join(pasta, 'video-bundle'), { recursive: true })
    writeFileSync(path.join(pasta, 'video-bundle', 'index.html'), 'velho')
    const fazer_bundle = vi.fn(async () => 'C:/bundle-novo')
    const resolver = criar_resolvedor_serve_url(() => ({ ...base, dir_video_bundle: path.join(pasta, 'video-bundle'), fazer_bundle }))
    expect(await resolver()).toBe('C:/bundle-novo')
    expect(await resolver()).toBe('C:/bundle-novo')
    expect(fazer_bundle).toHaveBeenCalledTimes(1)
  })

  it('empacotado usa o bundle pronto de dir_video_bundle', async () => {
    mkdirSync(path.join(pasta, 'video-bundle'), { recursive: true })
    writeFileSync(path.join(pasta, 'video-bundle', 'index.html'), 'pronto')
    const fazer_bundle = vi.fn(async () => 'C:/nao-deveria')
    const resolver = criar_resolvedor_serve_url(() => ({ ...base, empacotado: true, dir_video_bundle: path.join(pasta, 'video-bundle'), fazer_bundle }))
    expect(await resolver()).toBe(path.join(pasta, 'video-bundle'))
    expect(fazer_bundle).not.toHaveBeenCalled()
  })

  it('bundle que falhou não fica guardado: a próxima exportação tenta de novo', async () => {
    const fazer_bundle = vi.fn().mockRejectedValueOnce(new Error('bundle caiu')).mockResolvedValueOnce('C:/bundle-ok')
    const resolver = criar_resolvedor_serve_url(() => ({ ...base, fazer_bundle }))
    await expect(resolver()).rejects.toThrow('bundle caiu')
    expect(await resolver()).toBe('C:/bundle-ok')
    expect(fazer_bundle).toHaveBeenCalledTimes(2)
  })
})
