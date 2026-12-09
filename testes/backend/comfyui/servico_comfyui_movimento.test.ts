// movimento-real-comfyui · 3.3 (D6, D10) · enviar_imagem, nos_presentes e mensagem de erro do aguardar.
// ComfyUI fake: http.createServer real em porta efêmera (sem mock de fetch).
import { afterEach, describe, expect, it } from 'vitest'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { aguardar, enviar_imagem, erro_de_memoria, nos_presentes } from '../../../backend/comfyui/servico_comfyui'
import { criar_relogio_falso } from '../../apoio/relogio_falso'

let server: Server | null = null
let pasta: string | null = null

afterEach(() => {
  server?.close()
  server = null
  if (pasta) rmSync(pasta, { recursive: true, force: true })
  pasta = null
})

function subir(tratar: (req: http.IncomingMessage, res: http.ServerResponse, corpo: Buffer) => void): Promise<string> {
  return new Promise((resolve) => {
    server = http.createServer((req, res) => {
      const partes: Buffer[] = []
      req.on('data', (p: Buffer) => partes.push(p))
      req.on('end', () => tratar(req, res, Buffer.concat(partes)))
    })
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server!.address() as AddressInfo).port}`))
  })
}

describe('enviar_imagem', () => {
  it('envia o multipart com o nome certo e devolve gangoy/<nome>', async () => {
    pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-img-'))
    const arquivo = path.join(pasta, 'cena.png')
    writeFileSync(arquivo, Buffer.from([137, 80, 78, 71, 1, 2, 3]))
    let recebido = ''
    let metodo = ''
    let rota = ''
    const url = await subir((req, res, corpo) => {
      metodo = req.method ?? ''
      rota = req.url ?? ''
      recebido = corpo.toString('latin1')
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ name: 'alias_cena_1.png', subfolder: 'gangoy', type: 'input' }))
    })
    const nome = await enviar_imagem(arquivo, 'alias_cena_1.png', url)
    expect(nome).toBe('gangoy/alias_cena_1.png')
    expect(metodo).toBe('POST')
    expect(rota).toBe('/upload/image')
    expect(recebido).toContain('name="image"; filename="alias_cena_1.png"')
    expect(recebido).toMatch(/name="subfolder"\r\n\r\ngangoy/)
    expect(recebido).toMatch(/name="type"\r\n\r\ninput/)
    expect(recebido).toMatch(/name="overwrite"\r\n\r\ntrue/)
  })

  it('rejeita quando o ComfyUI recusa o envio', async () => {
    pasta = mkdtempSync(path.join(tmpdir(), 'gangoy-img-'))
    const arquivo = path.join(pasta, 'cena.png')
    writeFileSync(arquivo, Buffer.from([1]))
    const url = await subir((_req, res) => { res.writeHead(500).end() })
    await expect(enviar_imagem(arquivo, 'x.png', url)).rejects.toThrow()
  })
})

describe('nos_presentes', () => {
  it('devolve os nós ausentes', async () => {
    const url = await subir((req, res) => {
      const no = decodeURIComponent((req.url ?? '').replace('/object_info/', ''))
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(no === 'Wan22ImageToVideoLatent' ? {} : { [no]: { input: {} } }))
    })
    expect(await nos_presentes(['LoadImage', 'Wan22ImageToVideoLatent'], url)).toEqual(['Wan22ImageToVideoLatent'])
    expect(await nos_presentes(['LoadImage'], url)).toEqual([])
  })

  it('trata 404 e ComfyUI fora do ar como ausente', async () => {
    const url = await subir((_req, res) => { res.writeHead(404).end() })
    expect(await nos_presentes(['LoadImage'], url)).toEqual(['LoadImage'])
  })
})

describe('aguardar com erro de execução', () => {
  it('devolve a mensagem do execution_error e erro_de_memoria detecta falta de VRAM', async () => {
    const url = await subir((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        p1: {
          status: {
            completed: false,
            status_str: 'error',
            messages: [
              ['execution_start', {}],
              ['execution_error', { exception_message: 'CUDA out of memory. Tried to allocate 2 GiB' }],
            ],
          },
        },
      }))
    })
    const r = await aguardar('p1', url, { relogio: criar_relogio_falso(0) })
    expect(r.concluido).toBe(false)
    expect(r.status_str).toBe('error')
    expect(r.mensagem).toContain('CUDA out of memory')
    expect(erro_de_memoria(r.mensagem)).toBe(true)
  })

  it('erro_de_memoria reconhece OutOfMemory e ignora outros erros', () => {
    expect(erro_de_memoria('torch.cuda.OutOfMemoryError: x')).toBe(true)
    expect(erro_de_memoria('Out Of Memory')).toBe(true)
    expect(erro_de_memoria('Nó inválido')).toBe(false)
    expect(erro_de_memoria(undefined)).toBe(false)
  })
})
