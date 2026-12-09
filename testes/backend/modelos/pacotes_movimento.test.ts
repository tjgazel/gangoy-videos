// movimento-real-comfyui · 2.2 (D10/D11) · Estado dos pacotes de pesos e checagem antes do envio.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { PACOTES, estado_pacote, garantir_pesos_movimento } from '../../../backend/modelos/pacotes_movimento'

const GB = 1024 ** 3
function item(id: string, tipo: ModeloCatalogo['tipo'], pacote: 'ltx' | 'wan', tamanho: number): ModeloCatalogo {
  return { id, nome: id, tipo, pacote, arquivo: `${id}.safetensors`, url: 'http://127.0.0.1:1/x', tamanho_bytes: tamanho, sha256: 'x' }
}
// Mesmos ids do catálogo real, com tamanhos pequenos: o `wan` soma 600 bytes; o `ltx` soma 300.
const CATALOGO_TESTE = [
  item('wan_ti2v_5b', 'diffusion_model', 'wan', 100),
  item('wan_vae', 'vae', 'wan', 200),
  item('wan_umt5_xxl_fp8', 'text_encoder', 'wan', 300),
  item('ltx_distilled_0_9_6', 'checkpoint', 'ltx', 100),
  item('ltx_t5xxl_fp8', 'text_encoder', 'ltx', 200),
]

let raiz: string
function gravar(m: ModeloCatalogo, tamanho = m.tamanho_bytes): void {
  const pasta = pasta_modelo(m, raiz)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, m.arquivo), Buffer.alloc(tamanho))
}
const opcoes = () => ({ raiz, catalogo: CATALOGO_TESTE })

beforeEach(() => { raiz = mkdtempSync(path.join(tmpdir(), 'pacotes-')) })
afterEach(() => { rmSync(raiz, { recursive: true, force: true }) })

describe('PACOTES', () => {
  it('declara ltx e wan com VRAM mínima e nós exigidos', () => {
    expect(PACOTES.ltx.vram_min_gb).toBe(6)
    expect(PACOTES.wan.vram_min_gb).toBe(9)
    expect(PACOTES.ltx.nos_exigidos).toContain('LTXVImgToVideo')
    expect(PACOTES.wan.nos_exigidos).toContain('Wan22ImageToVideoLatent')
    expect(PACOTES.wan.arquivos).toHaveLength(3)
    expect(PACOTES.ltx.arquivos).toHaveLength(2)
  })
})

describe('estado_pacote', () => {
  it('ausente quando nenhum arquivo existe', async () => {
    const r = await estado_pacote('wan', opcoes())
    expect(r.estado).toBe('ausente')
    expect(r.tamanho_bytes).toBe(600)
    expect(r.faltam_bytes).toBe(600)
  })

  it('parcial com 1 dos 3 arquivos: faltam_bytes é a soma dos outros', async () => {
    gravar(CATALOGO_TESTE[1])
    const r = await estado_pacote('wan', opcoes())
    expect(r.estado).toBe('parcial')
    expect(r.faltam_bytes).toBe(400)
    expect(r.arquivos.find((a) => a.id === 'wan_vae')?.estado).toBe('instalado')
  })

  it('arquivo com tamanho errado conta como ausente', async () => {
    gravar(CATALOGO_TESTE[0], 50)
    expect((await estado_pacote('wan', opcoes())).estado).toBe('ausente')
  })

  it('instalado com todos os arquivos', async () => {
    CATALOGO_TESTE.slice(0, 3).forEach((m) => gravar(m))
    const r = await estado_pacote('wan', opcoes())
    expect(r.estado).toBe('instalado')
    expect(r.faltam_bytes).toBe(0)
  })
})

describe('garantir_pesos_movimento', () => {
  it('lança 422 com o tamanho que falta e a sugestão de instalar', async () => {
    const erro = await garantir_pesos_movimento('ltx', { raiz, catalogo: [
      { ...CATALOGO_TESTE[3], tamanho_bytes: 6 * GB },
      { ...CATALOGO_TESTE[4], tamanho_bytes: 5.5 * GB },
    ] }).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect(erro.status).toBe(422)
    expect(erro.mensagem).toMatch(/Faltam 11,5 GB de pesos do LTX-Video/)
    expect(erro.sugestao).toContain('Instalar pesos')
  })

  it('não lança com o pacote instalado', async () => {
    CATALOGO_TESTE.slice(3).forEach((m) => gravar(m))
    await expect(garantir_pesos_movimento('ltx', opcoes())).resolves.toBeUndefined()
  })
})
