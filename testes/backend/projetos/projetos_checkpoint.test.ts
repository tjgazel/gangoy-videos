// kits-e-motores · Pesos da imagem pelo kit `imagem` (Z-Image Turbo): o projeto não guarda `checkpoint`
// nem `estilo` (o corpo não os aceita, nem `modelo_movimento: 'ltx'`: 400); `garantir_kit_imagem` confere os
// arquivos do kit (422 se faltar) e não devolve pesos: o grafo lê o Z-Image do catálogo (4.8).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { garantir_kit_imagem } from '../../../backend/modelos/catalogo_modelos'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'
import { CATALOGO_IMAGEM_FAKE, instalar_kit_imagem } from '../../apoio/kit_imagem_fake'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

let dir: string
let raiz: string
let inst: InstanciaServidor | null = null
let base: string

async function subir(): Promise<void> {
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo: CATALOGO_IMAGEM_FAKE },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
}

const corpo = { titulo: 'Projeto CK', num_cenas: 2 }

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base), formato_id: 'pronto:ficcao' }
  return fetch(`${base}${url}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
}

type ProjetoResp = { projeto: Record<string, unknown> & { id: string } }

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-ck-'))
  raiz = path.join(dir, 'raiz')
})

afterEach(async () => {
  await inst?.parar()
  inst = null
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

describe('checkpoint do projeto (rotas)', () => {
  it('criar, mesmo sem nada instalado, devolve o projeto sem `checkpoint` nem `estilo`', async () => {
    await subir()
    const res = await enviar('POST', '/api/projetos', corpo)
    expect(res.status).toBe(201)
    const { projeto } = (await res.json()) as ProjetoResp
    expect(projeto).not.toHaveProperty('checkpoint')
    expect(projeto).not.toHaveProperty('estilo')
    expect(projeto.modelo_movimento).toBe('wan')
  })

  it('criar com `checkpoint`, `estilo` ou `modelo_movimento: ltx` dá 400 (campos que a tela não manda mais)', async () => {
    await subir()
    for (const extra of [{ checkpoint: 'sd_xl_base_1.0.safetensors' }, { checkpoint: null }, { estilo: 'anime' }, { estilo: null }, { modelo_movimento: 'ltx' }]) {
      const res = await enviar('POST', '/api/projetos', { ...corpo, ...extra })
      expect(res.status, JSON.stringify(extra)).toBe(400)
    }
  })

  it('PUT com `checkpoint` ou `estilo` dá 400; sem eles grava', async () => {
    await subir()
    const criado = (await (await enviar('POST', '/api/projetos', corpo)).json()) as ProjetoResp
    const url = `/api/projetos/${criado.projeto.id}`
    expect((await enviar('PUT', url, { ...corpo, checkpoint: 'qualquer.safetensors' })).status).toBe(400)
    expect((await enviar('PUT', url, { ...corpo, estilo: 'anime' })).status).toBe(400)
    expect((await enviar('PUT', url, { ...corpo, modelo_movimento: 'ltx' })).status).toBe(400)
    const ok = await enviar('PUT', url, corpo)
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as ProjetoResp).projeto).not.toHaveProperty('checkpoint')
  })

  it('a rota de LoRAs do ComfyUI saiu (404)', async () => {
    await subir()
    expect((await fetch(`${base}/api/loras`)).status).toBe(404)
  })
})

describe('garantir_kit_imagem', () => {
  const deps = (): { raiz: string; catalogo: typeof CATALOGO_IMAGEM_FAKE } => ({ raiz, catalogo: CATALOGO_IMAGEM_FAKE })

  function erro_de(fn: () => unknown): ErroOperacional {
    try {
      fn()
    } catch (e) {
      expect(e).toBeInstanceOf(ErroOperacional)
      return e as ErroOperacional
    }
    throw new Error('não lançou')
  }

  it('kit imagem completo → não lança e não devolve pesos', () => {
    instalar_kit_imagem(raiz)
    expect(garantir_kit_imagem(deps())).toBeUndefined()
  })

  it('faltando um arquivo do kit → 422 citando o kit Imagem e a tela Modelos', () => {
    instalar_kit_imagem(raiz, CATALOGO_IMAGEM_FAKE, ['z_image_turbo_bf16', 'z_image_ae'])
    const erro = erro_de(() => garantir_kit_imagem(deps()))
    expect(erro.status).toBe(422)
    expect(erro.mensagem).toContain('Imagem')
    expect(erro.sugestao).toContain('tela Modelos')
    expect(erro.sugestao).not.toContain('Sistema')
  })

  it('arquivo com tamanho diferente do catálogo conta como ausente', () => {
    instalar_kit_imagem(raiz)
    const curto = [{ ...CATALOGO_IMAGEM_FAKE[0], tamanho_bytes: 99 }, ...CATALOGO_IMAGEM_FAKE.slice(1)]
    const erro = erro_de(() => garantir_kit_imagem({ raiz, catalogo: curto }))
    expect(erro.status).toBe(422)
  })
})
