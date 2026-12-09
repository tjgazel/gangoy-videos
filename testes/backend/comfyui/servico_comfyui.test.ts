// F2 · T-2 · Serviço ComfyUI (C-11): deteção, enviar prompt, aguardar resultado,
// listar LoRAs disponíveis. O servidor fake é um http.createServer real em
// porta efêmera — sem mock de fetch (padrão F0 T-12, Ollama).
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { type AddressInfo } from 'node:net'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import {
  verificar_saude,
  enviar_prompt,
  aguardar,
  listar_loras,
  extrair_arquivo,
  textos_do_workflow,
  workflow_em_portugues,
} from '../../../backend/comfyui/servico_comfyui'

let servidor: Server | null = null
let base: string
let posts = 0

beforeAll(async () => {
  const s = createServer((req, res) => {
    if (req.url === '/system_stats') {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ system: {} }))
      return
    }
    if (req.url === '/prompt' && req.method === 'POST') {
      posts++
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ prompt_id: 'test-prompt-id' }))
      return
    }
    if (req.url?.startsWith('/history/')) {
      const id = req.url.replace('/history/', '')
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({
        [id]: { status: { completed: true, status_str: 'success' }, outputs: {} },
      }))
      return
    }
    // O nó do ComfyUI que carrega LoRA é `LoraLoader` (`LoadLoRA` não existe e devolve {}).
    if (req.url === '/api/object_info/LoraLoader') {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({
        LoraLoader: {
          input: { required: { lora_name: [['anime.safetensors', 'realista.safetensors', 'cartoon.safetensors']] } },
        },
      }))
      return
    }
    res.statusCode = 404
    res.end('{}')
  })
  await new Promise<void>((resolve) => s.listen(0, '127.0.0.1', resolve))
  servidor = s
  const info = s.address() as AddressInfo
  base = `http://127.0.0.1:${info.port}`
})

afterAll(() => {
  if (servidor) servidor.close(() => undefined)
})

describe('F2 T-2 — serviço ComfyUI (C-11)', () => {
  it('verificar_saude: ComfyUI presente responde /system_stats → true', async () => {
    await expect(verificar_saude(base)).resolves.toBe(true)
  })

  it('verificar_saude: porta sem servidor → false (sem exceção)', async () => {
    await expect(verificar_saude('http://127.0.0.1:1')).resolves.toBe(false)
  })

  it('enviar_prompt: devolve o prompt_id (fake: "test-prompt-id")', async () => {
    const id = await enviar_prompt({ KSampler: { inputs: { seed: 42 } } }, base)
    expect(id).toBe('test-prompt-id')
  })

  it('enviar_prompt: positivo em português → ErroOperacional, nenhum POST', async () => {
    const antes = posts
    const wf = { '6': { class_type: 'CLIPTextEncode', inputs: { text: 'menina com cabelo ruivo' } } }
    await expect(enviar_prompt(wf, base)).rejects.toBeInstanceOf(ErroOperacional)
    expect(posts).toBe(antes)
  })

  it('enviar_prompt: nome próprio com acento + inglês passa e é enviado', async () => {
    const antes = posts
    const wf = { '6': { class_type: 'CLIPTextEncode', inputs: { text: 'Conceição, girl with red hair' } } }
    await expect(enviar_prompt(wf, base)).resolves.toBe('test-prompt-id')
    expect(posts).toBe(antes + 1)
    expect(textos_do_workflow(wf)).toEqual(['Conceição, girl with red hair'])
    expect(workflow_em_portugues(wf)).toBe(false)
  })

  it('enviar_prompt: servidor ausente → null (sem exceção)', async () => {
    await expect(enviar_prompt({}, 'http://127.0.0.1:1')).resolves.toBeNull()
  })

  it('aguardar: prompt já concluído → concluido=true', async () => {
    const resultado = await aguardar('test-prompt-id', base)
    expect(resultado.concluido).toBe(true)
    expect(resultado.status_str).toBe('success')
  })

  it('listar_loras: devolve os nomes dos LoRAs do object_info', async () => {
    const loras = await listar_loras(base)
    expect(loras).toEqual(['anime.safetensors', 'realista.safetensors', 'cartoon.safetensors'])
  })
})

describe('estabilizar-base 3.2 — extrair_arquivo', () => {
  it('extrair_arquivo acha imagem e vídeo', () => {
    expect(
      extrair_arquivo({ '9': { images: [{ filename: 'a.png', subfolder: 'x', type: 'output' }] } }),
    ).toEqual({ filename: 'a.png', subfolder: 'x' })
    expect(
      extrair_arquivo({ '12': { videos: [{ filename: 'v.mp4', type: 'output' }] } }),
    ).toEqual({ filename: 'v.mp4', subfolder: '' })
    expect(
      extrair_arquivo({ '9': { images: [{ filename: 't.png', subfolder: '', type: 'temp' }] } }),
    ).toBeNull()
    expect(extrair_arquivo(null)).toBeNull()
  })
})
