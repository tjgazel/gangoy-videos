// descobrir-canais · 5.1 e 5.3 · Servidor de teste do radar: API do YouTube, yt-dlp, sonda da ferramenta e
// jobs simulados (os jobs ficam executando até o servidor parar). Nada sai para a rede.
import { expect } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { ApoioJob } from '../../backend/fila/ciclo_job'
import type { SondaDownload } from '../../backend/ferramentas/instalar_download'
import { criar_servidor, type InstanciaServidor } from '../../backend/nucleo/servidor'
import { cifra_falsa } from '../../backend/provedores/segredos'
import { criar_radar } from '../../backend/radar/radar'
import type { ItemVideo } from '../../backend/referencias/youtube_download'
import type { Tema } from '../../compartilhado/contratos/radar'
import type { RelogioFalso } from './relogio_falso'

export const AGORA = Date.parse('2026-12-10T12:00:00.000Z')

export const TEMA = {
  nome: 'Mistérios históricos',
  palavras_chave: ['mistério', 'história', 'enigma'],
  exclusoes: ['gameplay', 'react'],
  idiomas: ['pt', 'en'],
}

export const TERMOS = { pt: ['mistérios sombrios', 'enigmas da história', 'casos sem solução', 'lendas antigas'], en: ['dark history', 'unsolved mysteries', 'ancient enigmas'] }

export interface OpcoesServidorRadar {
  chave?: boolean
  ferramenta?: boolean
  relogio?: RelogioFalso
}

const instancias: InstanciaServidor[] = []
const pastas: string[] = []

// Chamar no `afterEach`.
export async function encerrar_servidor_radar(): Promise<void> {
  for (const i of instancias.splice(0)) await i.parar()
  for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true })
}

const ficar_executando = ({ signal }: ApoioJob) => new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }))

const itens_do_canal: ItemVideo[] = Array.from({ length: 6 }, (_, i) => ({
  id: `vid${i}xxxxxxx`.slice(0, 11), titulo: `Vídeo ${i}`, duracao_s: 600, views: 1000 * (i + 1), publicado_em: new Date(AGORA - (i + 1) * 86_400_000).toISOString(),
}))

export async function subir_servidor_radar(opcoes: OpcoesServidorRadar = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'gangoy-radar-rotas-'))
  const ws = mkdtempSync(path.join(tmpdir(), 'gangoy-radar-ws-'))
  pastas.push(dir, ws)
  const chamadas_api: string[] = []
  const fetch_youtube = (async (url: unknown) => {
    chamadas_api.push(String(url))
    return new Response(JSON.stringify({ items: [] }), { status: 200 })
  }) as typeof fetch
  const inst = criar_servidor({
    caminho_banco: path.join(dir, 'teste.sqlite'),
    porta: 0,
    cifra_segredos: cifra_falsa(),
    env_provedores: opcoes.chave ? { YOUTUBE_API_KEY: 'AIzaChave_1234567890' } : {},
    deps_youtube_api: { fetch: fetch_youtube, agora: () => AGORA },
    deps_referencias: {
      sondar_download: async (): Promise<SondaDownload> => (opcoes.ferramenta === false ? { estado: 'nao_instalado', motivo: 'sem yt-dlp' } : { estado: 'pronto', motivo: 'ok' }),
      youtube: () => ({
        listar_canal: async (_url: string, ao_nome?: (nome: string) => void) => { ao_nome?.('Canal do radar'); return itens_do_canal.map((i) => ({ ...i })) },
        obter_video: async () => itens_do_canal[0],
      }),
    },
    manipuladores: {
      gerar_termos: ficar_executando, descobrir_canais: ficar_executando, triar_canal: ficar_executando, avaliar_nicho: ficar_executando,
      estudar_video: ficar_executando, resumir_canal: async () => {},
    },
    relogio: opcoes.relogio,
  })
  instancias.push(inst)
  await inst.iniciar()
  const base = `http://127.0.0.1:${inst.porta}`
  const r = await fetch(`${base}/api/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ caminho: ws }) })
  expect(r.status).toBe(200)

  const enviar = (metodo: string, rota: string, corpo?: unknown) =>
    fetch(`${base}${rota}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })
  const criar_tema = async (extra: Record<string, unknown> = {}): Promise<Tema> => {
    const res = await enviar('POST', '/api/radar/temas', { ...TEMA, ...extra })
    expect(res.status).toBe(201)
    return ((await res.json()) as { tema: Tema }).tema
  }
  const radar = () => criar_radar({ banco: inst.banco, resolver_workspace: () => ws })
  return { inst, base, ws, enviar, criar_tema, radar, chamadas_api }
}
