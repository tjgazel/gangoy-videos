// movimento-real-comfyui · 4.3/4.4 · ComfyUI HTTP fake para o job `render_movimento`: responde
// /object_info/<nó>, /upload/image, /prompt, /history, /view e /interrupt, e registra o que recebeu.
// Servidor real em porta efêmera (sem mock de fetch), como em job_render_imagem.test.ts.
import http from 'node:http'
import type { AddressInfo } from 'node:net'

export interface OpcoesComfyMovimentoFake {
  // Nós que o /object_info não conhece.
  nos_ausentes?: string[]
  // Poll (1-based) a partir do qual o /history traz a saída; Infinity = nunca conclui.
  conclui_no?: number
  // Mensagem de `execution_error` devolvida no primeiro poll (status_str "error").
  erro_historico?: string
}

export interface ComfyMovimentoFake {
  url: string
  requisicoes: string[]                 // "MÉTODO /caminho" de cada requisição, na ordem
  uploads: string[]                     // corpos (texto) dos POST /upload/image
  prompts: Array<Record<string, unknown>> // workflows recebidos em POST /prompt
  interrupcoes: () => number
  fechar: () => Promise<void>
}

const PROMPT_ID = 'mov-id'
export const BYTES_CLIPE = Buffer.from('webm-falso')

export function criar_comfyui_movimento_fake(opcoes: OpcoesComfyMovimentoFake = {}): Promise<ComfyMovimentoFake> {
  const ausentes = new Set(opcoes.nos_ausentes ?? [])
  const conclui_no = opcoes.conclui_no ?? 1
  const requisicoes: string[] = []
  const uploads: string[] = []
  const prompts: Array<Record<string, unknown>> = []
  let polls = 0
  let interrupcoes = 0

  const json = (res: http.ServerResponse, corpo: unknown): void => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(corpo))
  }

  const server = http.createServer((req, res) => {
    const pedacos: Buffer[] = []
    req.on('data', (p: Buffer) => pedacos.push(p))
    req.on('end', () => {
      const url = req.url ?? ''
      const corpo = Buffer.concat(pedacos).toString('utf8')
      requisicoes.push(`${req.method} ${url.split('?')[0]}`)
      if (req.method === 'GET' && url.startsWith('/object_info/')) {
        const no = decodeURIComponent(url.slice('/object_info/'.length))
        json(res, ausentes.has(no) ? {} : { [no]: { input: {} } })
        return
      }
      if (req.method === 'POST' && url === '/upload/image') {
        uploads.push(corpo)
        json(res, { name: 'x.png', subfolder: 'gangoy', type: 'input' })
        return
      }
      if (req.method === 'POST' && url === '/prompt') {
        prompts.push((JSON.parse(corpo) as { prompt: Record<string, unknown> }).prompt)
        json(res, { prompt_id: PROMPT_ID })
        return
      }
      if (req.method === 'POST' && url === '/interrupt') {
        interrupcoes++
        res.writeHead(200).end()
        return
      }
      if (url === `/history/${PROMPT_ID}`) {
        polls++
        if (opcoes.erro_historico !== undefined) {
          json(res, {
            [PROMPT_ID]: {
              status: {
                completed: false,
                status_str: 'error',
                messages: [['execution_error', { exception_message: opcoes.erro_historico }]],
              },
            },
          })
          return
        }
        if (polls < conclui_no) {
          json(res, {})
          return
        }
        json(res, {
          [PROMPT_ID]: {
            status: { completed: true, status_str: 'success' },
            outputs: { '9': { images: [{ filename: 'movimento_00001_.webm', subfolder: 'gangoy', type: 'output' }] } },
          },
        })
        return
      }
      if (url.startsWith('/view?') && url.includes('movimento_00001_.webm')) {
        res.writeHead(200, { 'Content-Type': 'video/webm' })
        res.end(BYTES_CLIPE)
        return
      }
      res.writeHead(404).end()
    })
  })

  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({
        url: `http://127.0.0.1:${port}`,
        requisicoes,
        uploads,
        prompts,
        interrupcoes: () => interrupcoes,
        fechar: () => new Promise<void>((r) => {
          server.close(() => r())
          server.closeAllConnections()
        }),
      })
    })
  })
}
