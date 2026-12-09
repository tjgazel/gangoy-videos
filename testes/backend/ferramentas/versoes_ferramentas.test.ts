// permissoes-ferramentas · 6.1: versão instalada x mais recente (D10)
import { describe, expect, it } from 'vitest'
import { comparar_versoes, criar_checador_versoes } from '../../../backend/ferramentas/versoes_ferramentas'

const SEIS_HORAS = 6 * 60 * 60 * 1000

function montar(opcoes: {
  instalada?: Record<string, string | undefined>
  respostas?: Record<string, string>
  falha?: boolean
}) {
  let agora = 1_000_000
  const urls: string[] = []
  const checador = criar_checador_versoes({
    buscar_texto: async (url) => {
      urls.push(url)
      if (opcoes.falha) throw new Error('sem rede')
      for (const [trecho, corpo] of Object.entries(opcoes.respostas ?? {})) {
        if (url.includes(trecho)) return corpo
      }
      throw new Error('url inesperada')
    },
    ler_instalada: async (nome) => opcoes.instalada?.[nome],
    agora: () => agora,
  })
  return { checador, urls, avancar: (ms: number) => (agora += ms) }
}

describe('comparar_versoes', () => {
  it('compara semanticamente', () => {
    expect(comparar_versoes('9.0.2', '9.1.0')).toBeLessThan(0)
    expect(comparar_versoes('9.10.0', '9.9.0')).toBeGreaterThan(0)
    expect(comparar_versoes('9.1', '9.1.0')).toBe(0)
  })
  it('tolera prefixo v e sufixos', () => {
    expect(comparar_versoes('v0.45.0', '0.45.0')).toBe(0)
    expect(comparar_versoes('9.0.2-essentials_build-www.gyan.dev', '9.0.2')).toBe(0)
  })
})

describe('versao_disponivel', () => {
  it('ffmpeg: fonte com versão nova devolve a versão', async () => {
    const { checador } = montar({ instalada: { ffmpeg: '9.0.2' }, respostas: { 'release-version': '9.1\n' } })
    expect(await checador.versao_disponivel('ffmpeg')).toBe('9.1')
  })
  it('comfyui: tag_name do GitHub sem o prefixo v', async () => {
    const { checador } = montar({
      instalada: { comfyui: '0.45.0' },
      respostas: { 'releases/latest': JSON.stringify({ tag_name: 'v0.46.0' }) },
    })
    expect(await checador.versao_disponivel('comfyui')).toBe('0.46.0')
  })
  // vozes-padrao · 3.5 · O Kokoro saiu: nenhuma versão é consultada para ele.
  it('kokoro: sem versão disponível', async () => {
    const { checador } = montar({
      instalada: { kokoro: '0.9.3' },
      respostas: { 'pypi.org': JSON.stringify({ info: { version: '0.9.4' } }) },
    })
    expect(await checador.versao_disponivel('kokoro')).toBeUndefined()
  })
  it('já na versão mais recente (ou acima): undefined', async () => {
    const { checador } = montar({ instalada: { ffmpeg: '9.1.0' }, respostas: { 'release-version': '9.1' } })
    expect(await checador.versao_disponivel('ffmpeg')).toBeUndefined()
  })
  it('fetch rejeitado: undefined, sem lançar', async () => {
    const { checador } = montar({ instalada: { ffmpeg: '9.0.2' }, falha: true })
    expect(await checador.versao_disponivel('ffmpeg')).toBeUndefined()
  })
  it('resposta inválida: undefined', async () => {
    const { checador } = montar({ instalada: { comfyui: '0.45.0' }, respostas: { 'releases/latest': 'não é json' } })
    expect(await checador.versao_disponivel('comfyui')).toBeUndefined()
  })
  it('instalada desconhecida, python e ollama: undefined sem rede', async () => {
    const { checador, urls } = montar({ instalada: {}, respostas: { 'release-version': '9.1' } })
    expect(await checador.versao_disponivel('ffmpeg')).toBeUndefined()
    expect(await checador.versao_disponivel('python')).toBeUndefined()
    expect(await checador.versao_disponivel('ollama')).toBeUndefined()
    expect(urls).toEqual([])
  })
  it('cache de 6 h: não busca de novo dentro da janela e busca depois', async () => {
    const { checador, urls, avancar } = montar({
      instalada: { ffmpeg: '9.0.2' },
      respostas: { 'release-version': '9.1' },
    })
    await checador.versao_disponivel('ffmpeg')
    avancar(SEIS_HORAS - 1000)
    await checador.versao_disponivel('ffmpeg')
    expect(urls).toHaveLength(1)
    avancar(2000)
    await checador.versao_disponivel('ffmpeg')
    expect(urls).toHaveLength(2)
  })
  it('falha não fica em cache: a próxima chamada tenta de novo', async () => {
    let falhar = true
    let agora = 0
    const checador = criar_checador_versoes({
      buscar_texto: async () => {
        if (falhar) throw new Error('x')
        return '9.1'
      },
      ler_instalada: async () => '9.0.2',
      agora: () => agora,
    })
    expect(await checador.versao_disponivel('ffmpeg')).toBeUndefined()
    falhar = false
    agora += 1000
    expect(await checador.versao_disponivel('ffmpeg')).toBe('9.1')
  })
})

describe('versao_instalada', () => {
  it('devolve a versão lida, sem rede', async () => {
    const { checador, urls } = montar({ instalada: { ffmpeg: '9.0.2', python: '3.12.10' } })
    expect(await checador.versao_instalada?.('ffmpeg')).toBe('9.0.2')
    expect(await checador.versao_instalada?.('python')).toBe('3.12.10')
    expect(await checador.versao_instalada?.('comfyui')).toBeUndefined()
    expect(urls).toEqual([])
  })

  it('leitura que falha vira undefined, sem lançar', async () => {
    const checador = criar_checador_versoes({
      buscar_texto: async () => '',
      ler_instalada: async () => {
        throw new Error('ilegível')
      },
      agora: () => 0,
    })
    expect(await checador.versao_instalada?.('ffmpeg')).toBeUndefined()
  })
})

describe('6.2: leitores e fetch reais (sem rede externa)', () => {
  it('extrai a versão do ffmpeg e do comfyui_version.py', async () => {
    const { extrair_versao_ffmpeg, extrair_versao_comfyui } = await import('../../../backend/ferramentas/versoes_ferramentas')
    expect(extrair_versao_ffmpeg('ffmpeg version 9.0.2-essentials_build-www.gyan.dev Copyright (c)\nmais')).toBe('9.0.2')
    expect(extrair_versao_ffmpeg('lixo')).toBeUndefined()
    expect(extrair_versao_comfyui('__version__ = "0.45.0"\n')).toBe('0.45.0')
  })

  it('extrai a versão do Python', async () => {
    const { extrair_versao_python } = await import('../../../backend/ferramentas/versoes_ferramentas')
    expect(extrair_versao_python('Python 3.12.10\r\n')).toBe('3.12.10')
    expect(extrair_versao_python('lixo')).toBeUndefined()
  })

  it('buscar_texto_real segue 301 e manda User-Agent GangoyVideos', async () => {
    const { buscar_texto_real } = await import('../../../backend/ferramentas/versoes_ferramentas')
    const { createServer } = await import('node:http')
    let agente: string | undefined
    const srv = createServer((req, res) => {
      if (req.url === '/velho') {
        res.writeHead(301, { Location: '/novo' }).end()
        return
      }
      agente = req.headers['user-agent']
      res.end('{"tag_name":"v0.46.0"}')
    })
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
    try {
      const porta = (srv.address() as { port: number }).port
      expect(await buscar_texto_real(`http://127.0.0.1:${porta}/velho`)).toBe('{"tag_name":"v0.46.0"}')
      expect(agente).toBe('GangoyVideos')
    } finally {
      srv.close()
    }
  })
})
