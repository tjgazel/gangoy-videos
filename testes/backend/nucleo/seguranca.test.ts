// endurecer-app · 3.1 · Middleware de token e origem (seguranca-local).
import express from 'express'
import type { Server } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criar_seguranca } from '../../../backend/nucleo/seguranca'

const TOKEN = 'a'.repeat(64)
const ORIGEM_DEV = 'http://localhost:5173'

let servidor: Server
let base = ''
let rotas_executadas: string[] = []

beforeEach(async () => {
  rotas_executadas = []
  const app = express()
  app.use(criar_seguranca({ token: TOKEN, origens_permitidas: [ORIGEM_DEV, 'app://gangoy'] }))
  app.all('/api/projetos', (req, res) => {
    rotas_executadas.push(`${req.method} /api/projetos`)
    res.json([])
  })
  app.delete('/api/projetos/:id', (req, res) => {
    rotas_executadas.push('DELETE')
    res.json({ ok: true })
  })
  app.get('/api/eventos', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream')
    res.write(': ok\n\n')
    res.end()
  })
  app.get('/api/midia/:id/*caminho', (_req, res) => {
    res.send('arquivo')
  })
  app.get('/api/referencias/:id/quadros/:video/:arquivo', (_req, res) => {
    res.send('quadro')
  })
  app.get('/api/referencias/:id', (_req, res) => {
    res.json({})
  })
  app.get('/api/radar/temas/:id/thumbs/:canal/:arquivo', (_req, res) => {
    res.send('thumb')
  })
  app.get('/api/radar/temas/:id', (_req, res) => {
    res.send('tema')
  })
  app.get('/api/canais/:id/logo', (_req, res) => {
    res.send('logo')
  })
  app.get('/api/canais/:id', (_req, res) => {
    res.json({})
  })
  app.post('/api/ferramentas/ffmpeg/instalar', (_req, res) => {
    rotas_executadas.push('instalar')
    res.json({ ok: true })
  })
  await new Promise<void>((ok) => {
    servidor = app.listen(0, '127.0.0.1', () => ok())
  })
  base = `http://127.0.0.1:${(servidor.address() as { port: number }).port}`
})

afterEach(async () => {
  await new Promise<void>((ok) => servidor.close(() => ok()))
})

describe('token de sessão obrigatório', () => {
  it('sem_token_401', async () => {
    const r = await fetch(`${base}/api/projetos`)
    expect(r.status).toBe(401)
    const corpo = (await r.json()) as { erro: string }
    expect(corpo.erro).toMatch(/sess/i)
    expect(rotas_executadas).toEqual([])
  })

  it('token_errado_401_e_rota_nao_executa', async () => {
    const r = await fetch(`${base}/api/projetos/p1`, { method: 'DELETE', headers: { 'X-Gangoy-Token': 'b'.repeat(64) } })
    expect(r.status).toBe(401)
    expect(rotas_executadas).toEqual([])
  })

  it('token_de_tamanho_diferente_401', async () => {
    const r = await fetch(`${base}/api/projetos`, { headers: { 'X-Gangoy-Token': 'curto' } })
    expect(r.status).toBe(401)
  })

  it('token_certo_200', async () => {
    const r = await fetch(`${base}/api/projetos`, { headers: { 'X-Gangoy-Token': TOKEN } })
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual([])
  })
})

describe('token na query só para eventos e mídia', () => {
  it('eventos_com_t_200_sse', async () => {
    const r = await fetch(`${base}/api/eventos?t=${TOKEN}`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-type')).toContain('text/event-stream')
    await r.text()
  })

  it('midia_com_t_servida', async () => {
    const r = await fetch(`${base}/api/midia/p1/cena_1/imagem.png?v=5&t=${TOKEN}`)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('arquivo')
  })

  it('quadro_de_referencia_com_t_servido', async () => {
    const r = await fetch(`${base}/api/referencias/r1/quadros/abc/quadro_001.jpg?t=${TOKEN}`)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('quadro')
  })

  it('thumbnail_do_radar_com_t_servida', async () => {
    const r = await fetch(`${base}/api/radar/temas/t1/thumbs/UC1/v1.jpg?t=${TOKEN}`)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('thumb')
  })

  it('detalhe_do_tema_com_t_recusado', async () => {
    const r = await fetch(`${base}/api/radar/temas/t1?t=${TOKEN}`)
    expect(r.status).toBe(401)
  })

  it('logo_do_canal_com_t_servido', async () => {
    const r = await fetch(`${base}/api/canais/c1/logo?v=2&t=${TOKEN}`)
    expect(r.status).toBe(200)
    expect(await r.text()).toBe('logo')
  })

  it('query_nao_vale_no_canal_fora_do_logo', async () => {
    const r = await fetch(`${base}/api/canais/c1?t=${TOKEN}`)
    expect(r.status).toBe(401)
  })

  it('query_nao_vale_na_referencia_fora_dos_quadros', async () => {
    const r = await fetch(`${base}/api/referencias/r1?t=${TOKEN}`)
    expect(r.status).toBe(401)
  })

  it('query_nao_vale_em_outra_rota', async () => {
    const r = await fetch(`${base}/api/ferramentas/ffmpeg/instalar?t=${TOKEN}`, { method: 'POST' })
    expect(r.status).toBe(401)
    expect(rotas_executadas).toEqual([])
  })

  it('query_nao_vale_em_metodo_diferente_de_get_na_midia', async () => {
    const r = await fetch(`${base}/api/midia/p1/x.png?t=${TOKEN}`, { method: 'POST' })
    expect(r.status).toBe(401)
  })
})

describe('origem restrita', () => {
  it('site_externo_403_sem_cors_mesmo_com_token', async () => {
    const r = await fetch(`${base}/api/projetos`, { headers: { Origin: 'https://exemplo.com', 'X-Gangoy-Token': TOKEN } })
    expect(r.status).toBe(403)
    expect(r.headers.get('access-control-allow-origin')).toBeNull()
    expect(rotas_executadas).toEqual([])
  })

  it('preflight_do_renderer_204', async () => {
    const r = await fetch(`${base}/api/projetos`, {
      method: 'OPTIONS',
      headers: { Origin: ORIGEM_DEV, 'Access-Control-Request-Method': 'GET' },
    })
    expect(r.status).toBe(204)
    expect(r.headers.get('access-control-allow-origin')).toBe(ORIGEM_DEV)
    expect(r.headers.get('access-control-allow-headers')).toContain('X-Gangoy-Token')
    expect(r.headers.get('vary')).toContain('Origin')
  })

  it('preflight_de_site_externo_403', async () => {
    const r = await fetch(`${base}/api/projetos`, { method: 'OPTIONS', headers: { Origin: 'https://exemplo.com' } })
    expect(r.status).toBe(403)
  })

  it('origem_permitida_com_token_devolve_origem_propria_e_nunca_asterisco', async () => {
    const r = await fetch(`${base}/api/projetos`, { headers: { Origin: 'app://gangoy', 'X-Gangoy-Token': TOKEN } })
    expect(r.status).toBe(200)
    expect(r.headers.get('access-control-allow-origin')).toBe('app://gangoy')
    expect(r.headers.get('vary')).toContain('Origin')
  })

  it('sem_origin_segue_para_o_token', async () => {
    const r = await fetch(`${base}/api/projetos`)
    expect(r.status).toBe(401)
  })
})
