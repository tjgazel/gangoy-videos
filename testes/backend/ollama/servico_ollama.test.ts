// F0 · T-12 · Serviço Ollama (C-12):
//  - lista_modelos_instalados: dado um servidor fake (/api/tags), o serviço lista os modelos
//  - obter_versao: dado o servidor respondendo /api/version, devolve a versão;
//    servidor mudo → null sem exceção
//  - construi_request_com_keep_alive_zero: contexto de conflito na mesma GPU → keep_alive 0
//  - sem_conflito_nao_forca_zero: GPUs diferentes (ou sem contexto) → padrão de 300 s
// O servidor fake é um http.createServer real em porta efêmera: nada de mock de fetch.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { type AddressInfo } from 'node:net'
import {
  construir_pedido_chat,
  chat_ollama,
  TEMPO_LIMITE_CHAT_MS,
  keep_alive_para,
  listar_modelos,
  capacidades_modelo,
  escolher_modelo_visao,
  obter_versao,
  type PedidoChatOllama,
} from '../../../backend/ollama/servico_ollama'

const pedidos_chat: Array<Record<string, unknown>> = []
let servidor: Server | null = null
let base: string

beforeAll(async () => {
  const s = createServer((req, res) => {
    if (req.url === '/api/tags') {
      res.setHeader('Content-Type', 'application/json')
      res.end(
        JSON.stringify({
          models: [
            { name: 'llama3.2:3b', size: 2000000000 },
            { name: 'qwen3.8:27b' },
            { sem_nome: true },
          ],
        }),
      )
      return
    }
    if (req.url === '/api/chat') {
      let corpo = ''
      req.on('data', (d) => (corpo += d))
      req.on('end', () => {
        const pedido = JSON.parse(corpo)
        pedidos_chat.push(pedido)
        res.setHeader('Content-Type', 'application/json')
        if (pedido.model === 'sem-think' && 'think' in pedido) {
          res.statusCode = 400
          res.end(JSON.stringify({ error: '"sem-think" does not support thinking' }))
          return
        }
        res.end(JSON.stringify({ message: { role: 'assistant', content: 'ok' } }))
      })
      return
    }
    if (req.url === '/api/show') {
      let corpo = ''
      req.on('data', (d) => (corpo += d))
      req.on('end', () => {
        const { model } = JSON.parse(corpo) as { model: string }
        res.setHeader('Content-Type', 'application/json')
        const caps: Record<string, string[]> = {
          'llama3.2:3b': ['completion', 'tools'],
          'qwen3.8:27b': ['completion', 'vision'],
        }
        if (!caps[model]) {
          res.statusCode = 404
          res.end(JSON.stringify({ error: 'model not found' }))
          return
        }
        res.end(JSON.stringify({ capabilities: caps[model] }))
      })
      return
    }
    if (req.url === '/api/version') {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ version: '0.6.0' }))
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

describe('F0 T-12 — serviço Ollama (C-12)', () => {
  it('lista_modelos_instalados: o serviço lista os modelos do /api/tags (e ignora entradas inválidas)', async () => {
    const modelos = await listar_modelos(base)
    expect(modelos.map((m) => m.nome)).toEqual(['llama3.2:3b', 'qwen3.8:27b'])
    expect(modelos[0].tamanho_bytes).toBe(2000000000)
    expect(modelos[1].tamanho_bytes).toBeNull()
  })

  it('obter_versao: respondendo → versão; sem serviço → null sem exceção', async () => {
    await expect(obter_versao(base)).resolves.toBe('0.6.0')
    // Porta 1 em loopback: conexão recusada → comportamento limpo.
    await expect(listar_modelos('http://127.0.0.1:1')).resolves.toHaveLength(0)
    await expect(obter_versao('http://127.0.0.1:1')).resolves.toBeNull()
  })

  it('construi_request_com_keep_alive_zero: conflito na mesma GPU → keep_alive 0', () => {
    const pedido: PedidoChatOllama = construir_pedido_chat('llama3.2:3b', [{ role: 'user', content: 'oi' }], {
      job_gpu: 'gpu0',
      contexto_gpu: 'gpu0',
    })
    expect(pedido.model).toBe('llama3.2:3b')
    expect(pedido.stream).toBe(false)
    expect(pedido.keep_alive).toBe(0)
  })

  it('sem_conflito_nao_forca_zero: GPUs diferentes ou sem contexto → 300 s (padrão ~5 min)', () => {
    expect(
      construir_pedido_chat('m', [], { job_gpu: 'gpu0', contexto_gpu: 'gpu1' }).keep_alive,
    ).toBe(300)
    expect(construir_pedido_chat('m', [], { job_gpu: null, contexto_gpu: 'gpu0' }).keep_alive).toBe(300)
    expect(construir_pedido_chat('m', [], {}).keep_alive).toBe(300)
    // keep_alive_para direto (política pura, D-6): mesma GPU → 0; vazio → padrão.
    expect(keep_alive_para('gpu0', 'gpu0')).toBe(0)
    expect(keep_alive_para('', 'gpu0')).toBe(300)
  })
})

describe('projetos-e-cast · verificação na tela — enredo sem raciocínio longo', () => {
  it('pedido do chat desliga o thinking (think: false)', () => {
    expect(construir_pedido_chat('qwen3.5:9b', [{ role: 'user', content: 'oi' }]).think).toBe(false)
  })

  it('chat_ollama envia think:false e repete sem think quando o modelo não suporta', async () => {
    pedidos_chat.length = 0
    await expect(chat_ollama(construir_pedido_chat('qwen3.5:9b', []), base)).resolves.toMatchObject({ message: { content: 'ok' } })
    expect(pedidos_chat[0].think).toBe(false)

    pedidos_chat.length = 0
    await expect(chat_ollama(construir_pedido_chat('sem-think', []), base)).resolves.toMatchObject({ message: { content: 'ok' } })
    expect(pedidos_chat).toHaveLength(2)
    expect('think' in pedidos_chat[1]).toBe(false)
  })

  it('tempo limite do chat é de 5 minutos (o job do enredo pode ser cancelado)', () => {
    expect(TEMPO_LIMITE_CHAT_MS).toBe(5 * 60 * 1000)
  })
})


describe('estudar-referencias · D5 — modelo de visão', () => {
  it('MensagemChat aceita images e o pedido as repassa ao /api/chat', async () => {
    const pedido = construir_pedido_chat('m', [{ role: 'user', content: 'veja', images: ['QUJD'] }])
    expect(pedido.messages[0].images).toEqual(['QUJD'])
    pedidos_chat.length = 0
    await chat_ollama(pedido, base)
    expect((pedidos_chat[0].messages as Array<{ images?: string[] }>)[0].images).toEqual(['QUJD'])
  })

  it('capacidades_modelo: lê capabilities do /api/show; falha → []', async () => {
    expect(await capacidades_modelo('qwen3.8:27b', base)).toEqual(['completion', 'vision'])
    expect(await capacidades_modelo('inexistente', base)).toEqual([])
    expect(await capacidades_modelo('qwen3.8:27b', 'http://127.0.0.1:1')).toEqual([])
  })

  it('escolher_modelo_visao: configurado com vision; senão o primeiro instalado com vision; nenhum → null', async () => {
    expect(await escolher_modelo_visao('qwen3.8:27b', base)).toBe('qwen3.8:27b')
    expect(await escolher_modelo_visao('llama3.2:3b', base)).toBe('qwen3.8:27b')
    expect(await escolher_modelo_visao(null, base)).toBe('qwen3.8:27b')
    expect(await escolher_modelo_visao(null, 'http://127.0.0.1:1')).toBeNull()
  })
})
