// endurecer-app · 1.1 (D8) · Configuração única do backend: portas, URLs e caminhos.
// `carregar_config` é pura (ambiente e diretório injetados); `config_padrao` memoriza a leitura do processo.
import path from 'node:path'

export interface Config {
  porta_api: number
  url_ollama: string
  url_comfyui: string
  // movimento-real-comfyui · D9 · GPU do ComfyUI (GANGOY_GPU_COMFYUI, padrão "0"); `gpu_comfyui_fixa` é true quando vem da variável.
  gpu_comfyui: string
  gpu_comfyui_fixa: boolean
  raiz_app: string
  dir_ferramentas: string
  // migrar-workspace · 1.1 (D1) · Pasta de dados do app (ponteiro do workspace); sobrevive à atualização.
  dir_dados: string
  caminho_python: string
  dir_comfyui: string
  script_tts: string
  dir_migrations: string
  workspace_padrao: string
  token: string | null
  // voz-provedores · 1.3 (D8) · Chave do ElevenLabs lida só do ambiente injetado; nunca
  // vai para resposta, log ou frontend.
  elevenlabs_api_key: string | null
  // voz-provedores · 1.8 (D6) · Cota mensal (créditos), preço do crédito em USD e câmbio
  // BRL: o cartão de custo lê daqui, nunca de valores fixos no código.
  elevenlabs_cota_creditos_mensal: number
  elevenlabs_preco_credito_usd: number
  elevenlabs_cambio_brl: number
  origens_permitidas: string[]
}

// Nome do executável do Python embutido (única definição; use em vez de repetir o literal).
export const NOME_PYTHON_EXE = 'python.exe'

export const ORIGENS_DEV = ['http://localhost:5173', 'http://127.0.0.1:5173', 'app://gangoy']

type Ambiente = Record<string, string | undefined>

function valor(env: Ambiente, chave: string): string | undefined {
  const v = env[chave]
  return v !== undefined && v.trim() !== '' ? v.trim() : undefined
}

// voz-provedores · 1.8 · Número do ambiente; valor ausente, não numérico ou fora da
// faixa aceita cai no padrão (o app nunca quebra por configuração de custo inválida).
function numero(env: Ambiente, chave: string, padrao: number, aceitar: (n: number) => boolean = (n) => n >= 0): number {
  const bruto = valor(env, chave)
  if (bruto === undefined) return padrao
  const n = Number(bruto)
  return Number.isFinite(n) && aceitar(n) ? n : padrao
}

export function carregar_config(env: Ambiente, cwd: string): Config {
  const raiz_app = path.resolve(valor(env, 'GANGOY_RAIZ_APP') ?? cwd)
  const dir_ferramentas = path.join(raiz_app, 'ferramentas')
  const origens = valor(env, 'GANGOY_ORIGENS')
  return {
    porta_api: 8787,
    url_ollama: 'http://127.0.0.1:11434',
    url_comfyui: 'http://127.0.0.1:8188',
    gpu_comfyui: valor(env, 'GANGOY_GPU_COMFYUI') ?? '0',
    gpu_comfyui_fixa: valor(env, 'GANGOY_GPU_COMFYUI') !== undefined,
    raiz_app,
    dir_ferramentas,
    dir_dados: valor(env, 'GANGOY_DIR_DADOS') ?? path.join(raiz_app, 'dados'),
    caminho_python: path.join(dir_ferramentas, 'python', NOME_PYTHON_EXE),
    dir_comfyui: path.join(dir_ferramentas, 'comfyui'),
    script_tts: path.join(dir_ferramentas, 'tts', 'sintetizar.py'),
    dir_migrations: valor(env, 'GANGOY_DIR_MIGRATIONS') ?? path.join(raiz_app, 'banco', 'migrations'),
    workspace_padrao: valor(env, 'GANGOY_WORKSPACE_PADRAO') ?? path.join(raiz_app, 'GangoyVideosWorkspace'),
    token: valor(env, 'GANGOY_TOKEN') ?? null,
    elevenlabs_api_key: valor(env, 'ELEVENLABS_API_KEY') ?? null,
    elevenlabs_cota_creditos_mensal: numero(env, 'ELEVENLABS_COTA_CREDITOS', 10000),
    elevenlabs_preco_credito_usd: numero(env, 'ELEVENLABS_PRECO_CREDITO_USD', 0),
    elevenlabs_cambio_brl: numero(env, 'ELEVENLABS_CAMBIO_BRL', 1, (n) => n > 0),
    origens_permitidas: origens
      ? origens.split(',').map((o) => o.trim()).filter((o) => o !== '')
      : [...ORIGENS_DEV],
  }
}

// Memoriza a leitura do ambiente; refaz só se o diretório atual mudar (testes usam `chdir`).
let memorizada: { cwd: string; config: Config } | null = null

export function config_padrao(): Config {
  const cwd = process.cwd()
  if (!memorizada || memorizada.cwd !== cwd) memorizada = { cwd, config: carregar_config(process.env, cwd) }
  return memorizada.config
}

// Só para testes que mudam o ambiente do processo.
export function limpar_config_padrao(): void {
  memorizada = null
}
