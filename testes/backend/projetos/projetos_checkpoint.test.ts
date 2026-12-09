// imagem-real-por-cena · 3.2 · Checkpoint do projeto: padrão na criação, validação no PUT e
// `resolver_pesos_render` (checkpoint e LoRA instalados antes de enviar ao ComfyUI).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import {
  pasta_loras,
  pasta_modelo,
  resolver_pesos_render,
  type ModeloCatalogo,
} from '../../../backend/modelos/catalogo_modelos'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { canal_padrao } from '../../apoio/canal_padrao'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

const TAMANHO = 64
const modelo: ModeloCatalogo = {
  id: 'ckpt_teste',
  nome: 'Checkpoint de teste',
  tipo: 'checkpoint',
  arquivo: 'ckpt_teste.safetensors',
  url: 'http://127.0.0.1:1/x',
  tamanho_bytes: TAMANHO,
  sha256: 'x',
}

let dir: string
let raiz: string
let inst: InstanciaServidor | null = null
let base: string

function instalar_checkpoint(): void {
  const pasta = pasta_modelo(modelo, raiz)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, modelo.arquivo), Buffer.alloc(TAMANHO, 1))
}

async function subir(): Promise<void> {
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo: [modelo] },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
}

const corpo = { titulo: 'Projeto CK', modelo: 'm', num_cenas: 2 }

async function enviar(metodo: 'POST' | 'PUT', url: string, dados: unknown): Promise<Response> {
  if (metodo === 'POST' && url === '/api/projetos') dados = { ...(dados as object), canal_id: await canal_padrao(base) }
  return fetch(`${base}${url}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
  })
}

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
  it('criar sem checkpoint com o modelo instalado grava o arquivo dele', async () => {
    instalar_checkpoint()
    await subir()
    const res = await enviar('POST', '/api/projetos', corpo)
    expect(res.status).toBe(201)
    const { projeto } = (await res.json()) as { projeto: { checkpoint: string | null } }
    expect(projeto.checkpoint).toBe(modelo.arquivo)
  })

  it('criar sem nenhum checkpoint instalado deixa null', async () => {
    await subir()
    const res = await enviar('POST', '/api/projetos', corpo)
    expect(res.status).toBe(201)
    const { projeto } = (await res.json()) as { projeto: { checkpoint: string | null } }
    expect(projeto.checkpoint).toBeNull()
  })

  it('PUT com arquivo fora do catálogo responde 400 citando checkpoint', async () => {
    await subir()
    const criado = (await (await enviar('POST', '/api/projetos', corpo)).json()) as { projeto: { id: string } }
    const res = await enviar('PUT', `/api/projetos/${criado.projeto.id}`, { ...corpo, checkpoint: 'qualquer.safetensors' })
    expect(res.status).toBe(400)
    const erro = (await res.json()) as { erro: string; problemas?: { campo: string }[] }
    expect(erro.erro).toContain('checkpoint')
    expect(erro.problemas?.[0]?.campo).toBe('checkpoint')
  })

  it('PUT aceita o arquivo do catálogo e null', async () => {
    await subir()
    const criado = (await (await enviar('POST', '/api/projetos', corpo)).json()) as { projeto: { id: string } }
    const url = `/api/projetos/${criado.projeto.id}`
    const ok = await enviar('PUT', url, { ...corpo, checkpoint: modelo.arquivo })
    expect(ok.status).toBe(200)
    expect(((await ok.json()) as { projeto: { checkpoint: string | null } }).projeto.checkpoint).toBe(modelo.arquivo)
    const limpo = await enviar('PUT', url, { ...corpo, checkpoint: null })
    expect(limpo.status).toBe(200)
    expect(((await limpo.json()) as { projeto: { checkpoint: string | null } }).projeto.checkpoint).toBeNull()
  })
})

describe('resolver_pesos_render', () => {
  const deps = (): { raiz: string; catalogo: ModeloCatalogo[] } => ({ raiz, catalogo: [modelo] })

  it('checkpoint do projeto instalado → devolve checkpoint e lora null', () => {
    instalar_checkpoint()
    expect(resolver_pesos_render({ checkpoint: modelo.arquivo, estilo: null }, deps())).toEqual({
      checkpoint: modelo.arquivo,
      lora: null,
    })
  })

  it('checkpoint nulo usa o primeiro instalado', () => {
    instalar_checkpoint()
    expect(resolver_pesos_render({ checkpoint: null, estilo: null }, deps()).checkpoint).toBe(modelo.arquivo)
  })

  it('checkpoint ausente lança ErroOperacional com a sugestão de Sistema › Modelos', () => {
    let erro: unknown
    try {
      resolver_pesos_render({ checkpoint: modelo.arquivo, estilo: null }, deps())
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).sugestao).toContain('instale em Sistema › Modelos')
    expect((erro as ErroOperacional).status).toBe(422)
  })

  it('checkpoint nulo e nada instalado também lança ErroOperacional', () => {
    expect(() => resolver_pesos_render({ checkpoint: null, estilo: null }, deps())).toThrow(ErroOperacional)
  })

  it('LoRA ausente em models/loras lança ErroOperacional; presente passa', () => {
    instalar_checkpoint()
    let erro: unknown
    try {
      resolver_pesos_render({ checkpoint: modelo.arquivo, estilo: 'anime.safetensors' }, deps())
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroOperacional)
    expect((erro as ErroOperacional).mensagem).toContain('anime.safetensors')
    expect((erro as ErroOperacional).sugestao).toContain('models')

    mkdirSync(pasta_loras(raiz), { recursive: true })
    writeFileSync(path.join(pasta_loras(raiz), 'anime.safetensors'), 'x')
    expect(resolver_pesos_render({ checkpoint: modelo.arquivo, estilo: 'anime.safetensors' }, deps()).lora).toBe(
      'anime.safetensors',
    )
  })
})
