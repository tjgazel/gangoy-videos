// pacote-publicacao · 4.2 · D7 · Render da capa (renderStill injetado): JPEG 90 em 1280×720.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { MarcaCanal } from '../../../compartilhado/contratos/canal'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { renderizar_capa, type DepsCapa } from '../../../backend/montagem/renderizador_capa'

const marca: MarcaCanal = { cor_principal: '#112233', cor_destaque: '#F5B700', fonte_titulos: 'Bebas Neue', logo: null }
let pasta = ''
beforeEach(() => {
  pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-capa-'))
  writeFileSync(path.join(pasta, 'capa_fundo.png'), 'PNG')
  writeFileSync(path.join(pasta, 'logo.png'), 'LOGO')
})
afterEach(() => rmSync(pasta, { recursive: true, force: true }))

function deps(extra: Partial<DepsCapa> = {}): DepsCapa & { render_still: ReturnType<typeof vi.fn>; selecionar: ReturnType<typeof vi.fn> } {
  const render_still = vi.fn(async (o: { output: string }) => {
    writeFileSync(o.output, 'JPEG')
    return { buffer: null }
  })
  const selecionar = vi.fn(async () => ({ id: 'Capa', durationInFrames: 1, fps: 30, width: 1280, height: 720 }))
  return {
    navegador: () => 'C:/chrome-headless-shell.exe',
    serve_url: async () => 'C:/bundle',
    binarios: () => 'C:/compositor',
    render_still,
    selecionar,
    ...extra,
  } as never
}

describe('renderizar_capa', () => {
  it('renderiza_a_composicao_capa_em_jpeg_90_com_urls_do_servidor', async () => {
    const d = deps()
    const saida = path.join(pasta, 'capa.tmp.jpg')
    let fundo_url = ''
    d.render_still.mockImplementationOnce(async (o: any) => {
      fundo_url = o.inputProps.fundo_url
      expect((await fetch(fundo_url)).status).toBe(200) // o servidor está de pé durante o render
      writeFileSync(o.output, 'JPEG')
    })
    await renderizar_capa({ texto: 'o segredo do farol', marca, pasta_midia: pasta, fundo: 'capa_fundo.png', logo: 'logo.png', saida }, d)
    expect(existsSync(saida)).toBe(true)
    expect(d.selecionar.mock.calls[0][0]).toMatchObject({ id: 'Capa', serveUrl: 'C:/bundle' })
    const o = d.render_still.mock.calls[0][0]
    expect(o).toMatchObject({
      serveUrl: 'C:/bundle',
      output: saida,
      imageFormat: 'jpeg',
      jpegQuality: 90,
      overwrite: true,
      browserExecutable: 'C:/chrome-headless-shell.exe',
      binariesDirectory: 'C:/compositor',
      chromiumOptions: { gl: null },
    })
    expect(o.composition).toMatchObject({ width: 1280, height: 720 })
    expect(o.inputProps).toMatchObject({ texto: 'o segredo do farol', marca })
    expect(fundo_url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/.+capa_fundo\.png$/)
    expect(o.inputProps.logo_url).toMatch(/logo\.png$/)
    await expect(fetch(fundo_url)).rejects.toThrow() // fechado ao fim
  })

  it('sem_logo_nem_fundo_manda_nulos', async () => {
    const d = deps()
    await renderizar_capa({ texto: 'x', marca, pasta_midia: pasta, fundo: null, logo: null, saida: path.join(pasta, 'c.jpg') }, d)
    expect(d.render_still.mock.calls[0][0].inputProps).toMatchObject({ fundo_url: null, logo_url: null })
  })

  it('em_erro_apaga_o_arquivo_e_fecha_o_servidor', async () => {
    const saida = path.join(pasta, 'capa.tmp.jpg')
    const d = deps()
    d.render_still.mockImplementationOnce(async (o: any) => {
      writeFileSync(o.output, 'PARCIAL')
      throw new Error('Chrome caiu')
    })
    await expect(renderizar_capa({ texto: 'x', marca, pasta_midia: pasta, fundo: null, logo: null, saida }, d)).rejects.toThrow('Chrome caiu')
    expect(existsSync(saida)).toBe(false)
  })

  it('sem_navegador_da_erro_que_aponta_o_painel_ferramentas', async () => {
    const d = deps({ navegador: () => null })
    const erro = await renderizar_capa({ texto: 'x', marca, pasta_midia: pasta, fundo: null, logo: null, saida: path.join(pasta, 'c.jpg') }, d).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect(erro.mensagem).toMatch(/navegador do render/i)
    expect(erro.sugestao).toMatch(/painel Ferramentas/)
    expect(d.render_still).not.toHaveBeenCalled()
  })
})
