// executor-jobs · 3.2a · `servico_comfyui.aguardar` com { signal, relogio, ao_poll } (D-9):
//  - ao_poll recebe o tempo decorrido a cada poll (0, d, 2d com relógio falso);
//  - abort durante o polling chama POST /interrupt uma vez só e rejeita.
// ComfyUI fake: http.createServer real em porta efêmera (sem mock de fetch).
import { afterEach, describe, expect, it, vi } from 'vitest'
import http from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { aguardar, INTERVALO_POLL_MS } from '../../../backend/comfyui/servico_comfyui'
import { criar_relogio_falso } from '../../apoio/relogio_falso'

interface ComfyFake {
  server: Server
  url: string
  polls: () => number
  interrupcoes: () => number
}

// `/history/<id>` vem vazio até o poll `conclui_no` (1-based), que traz a saída.
function criar_comfyui_fake(conclui_no: number): Promise<ComfyFake> {
  let polls = 0
  let interrupcoes = 0
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/interrupt') {
        interrupcoes++
        res.writeHead(200).end()
        return
      }
      if (req.url === '/history/p1') {
        polls++
        res.writeHead(200, { 'Content-Type': 'application/json' })
        const corpo =
          polls >= conclui_no
            ? { p1: { status: { completed: true, status_str: 'success' }, outputs: { '9': { images: [] } } } }
            : {}
        res.end(JSON.stringify(corpo))
        return
      }
      res.writeHead(404).end()
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port
      resolve({ server, url: `http://127.0.0.1:${port}`, polls: () => polls, interrupcoes: () => interrupcoes })
    })
  })
}

let fake: ComfyFake | null = null

afterEach(() => {
  fake?.server.close()
  fake = null
})

describe('servico_comfyui.aguardar com signal, relogio e ao_poll', () => {
  it('ao_poll recebe o tempo decorrido', async () => {
    fake = await criar_comfyui_fake(3)
    const relogio = criar_relogio_falso(1000)
    const decorridos: number[] = []
    const promessa = aguardar('p1', fake.url, {
      relogio,
      signal: new AbortController().signal,
      ao_poll: (ms) => decorridos.push(ms),
    })

    // ao_poll roda logo antes da espera: depois dele, avançar o relógio libera o próximo poll.
    await vi.waitFor(() => expect(decorridos.length).toBe(1))
    await relogio.avancar(INTERVALO_POLL_MS)
    await vi.waitFor(() => expect(decorridos.length).toBe(2))
    await relogio.avancar(INTERVALO_POLL_MS)

    const resultado = await promessa
    expect(resultado.concluido).toBe(true)
    expect(decorridos).toEqual([0, INTERVALO_POLL_MS, 2 * INTERVALO_POLL_MS])
    expect(fake.interrupcoes()).toBe(0)
  })

  it('abort interrompe o ComfyUI', async () => {
    fake = await criar_comfyui_fake(99)
    const relogio = criar_relogio_falso()
    const ctl = new AbortController()
    let polls_vistos = 0
    const promessa = aguardar('p1', fake.url, { relogio, signal: ctl.signal, ao_poll: () => { polls_vistos++ } })

    await vi.waitFor(() => expect(polls_vistos).toBe(1))
    ctl.abort()

    await expect(promessa).rejects.toThrow()
    expect(fake.interrupcoes()).toBe(1)
    expect(fake.polls()).toBe(1)
  })

  // movimento-real-comfyui · 5.3: o Wan passa de 5 min na RTX 5060 Ti; o limite vem do chamador e,
  // ao estourar, o ComfyUI é interrompido (antes ele seguia ocupando a GPU com o resultado descartado).
  it('tempo_limite_ms define o limite e o timeout interrompe o ComfyUI', async () => {
    fake = await criar_comfyui_fake(99)
    const relogio = criar_relogio_falso()
    let polls_vistos = 0
    const promessa = aguardar('p1', fake.url, {
      relogio,
      tempo_limite_ms: 2 * INTERVALO_POLL_MS,
      ao_poll: () => { polls_vistos++ },
    })

    await vi.waitFor(() => expect(polls_vistos).toBe(1))
    await relogio.avancar(INTERVALO_POLL_MS)
    await vi.waitFor(() => expect(polls_vistos).toBe(2))
    await relogio.avancar(INTERVALO_POLL_MS)

    const resultado = await promessa
    expect(resultado).toMatchObject({ concluido: false, status_str: 'timeout' })
    expect(fake.polls()).toBe(2)
    expect(fake.interrupcoes()).toBe(1)
  })

  it('sem opções continua funcionando (chamada antiga)', async () => {
    fake = await criar_comfyui_fake(1)
    const resultado = await aguardar('p1', fake.url)
    expect(resultado.concluido).toBe(true)
  })
})
