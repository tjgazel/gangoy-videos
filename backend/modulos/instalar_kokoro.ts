// F3 · T-4 · Instalação do Kokoro-TTS: pacote no Python embutido (D-4) +
// pesos (D-2). É a ÚNICA ferramenta instalada pelo app (spec
// ferramentas-ollama — "Kokoro-TTS no painel"); a ação é idempotente.
// - `instalar_kokoro` é pura em relação ao mundo: pip e download entram
//   injetados — os testes usam fakes, o servidor usa `deps_reais`.
// - Mesma convenção de caminhos de servico_tts.ts: raiz do app = cwd.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { config_padrao } from '../config'
import {
  comando_instalador,
  localizar_uv,
  rodar_processo,
} from './instalar_ferramentas'

export interface DepsInstalarKokoro {
  pip_instalar(pacotes: readonly string[], python: string): Promise<void>
  baixar_pesos(destino: string): Promise<void>
}

export type ResultadoInstalacaoKokoro = { ok: true } | { ok: false; erro: string }

// Pacotes instalados no Python embutido (o sintetizar.py importa ambos).
export const PACOTES_KOKORO: readonly string[] = ['kokoro-onnx', 'espeakng-loader']

// Modelo de pesos no Hugging Face (motor onnx-community).
const MODELO = 'onnx-community/Kokoro-82M-v1.0-ONNX'
const LISTA_PESOS = `https://huggingface.co/api/models/${MODELO}/tree/main?recursive=true`

// Instalação: pip → pesos, nesta ordem. Qualquer exceção vira
// { ok:false, erro } com mensagem em pt-BR nunca vazia; a decisão de estado
// ("ausente") fica em ferramentas.ts, conforme a spec F3.
export async function instalar_kokoro(deps: DepsInstalarKokoro): Promise<ResultadoInstalacaoKokoro> {
  try {
    const python = config_padrao().caminho_python
    await deps.pip_instalar(PACOTES_KOKORO, python)
    const destino = path.join(config_padrao().dir_ferramentas, 'kokoro', 'pesos')
    await deps.baixar_pesos(destino)
    return { ok: true }
  } catch (erro: unknown) {
    const mensagem =
      erro instanceof Error && erro.message.trim()
        ? erro.message
        : 'Falha desconhecida durante a instalação do Kokoro-TTS.'
    return { ok: false, erro: mensagem }
  }
}

interface EntradaArquivoHf {
  type?: string
  path?: string
}

// Só os arquivos que o motor precisa: onnx/model.onnx e as vozes voices/*.bin.
function selecionar(arquivos: readonly EntradaArquivoHf[]): string[] {
  const caminhos = arquivos
    .filter((a) => a.type === 'file' && typeof a.path === 'string')
    .map((a) => a.path as string)
  return caminhos.filter(
    (c) => c === 'onnx/model.onnx' || (c.startsWith('voices/') && c.endsWith('.bin')),
  )
}

// Instala os pacotes no Python embutido (padrão compartilhado com o
// instalador de ferramentas): uv quando disponível, senão pip embutido,
// sempre com cwd no diretório do Python (work dirs fora da raiz). Resolve só
// com exit 0; senão Error com o fim do stderr para a mensagem em pt-BR.
function pip_instalar(pacotes: readonly string[], python: string): Promise<void> {
  const [exe, args] = comando_instalador(localizar_uv(), python, pacotes)
  return rodar_processo(exe, args, python)
}

// Pesos: lista a árvore do modelo e baixa somente onnx/model.onnx +
// voices/*.bin para destino/<caminho relativo>, criando as pastas.
async function baixar_pesos(destino: string): Promise<void> {
  const resposta = await fetch(LISTA_PESOS, { signal: AbortSignal.timeout(60_000) })
  if (!resposta.ok) {
    throw new Error(`Não foi possível listar os pesos do Kokoro no Hugging Face (HTTP ${resposta.status}).`)
  }
  const corpo = (await resposta.json()) as readonly EntradaArquivoHf[]
  const caminhos = selecionar(corpo)
  if (caminhos.length === 0) {
    throw new Error('Nenhum peso encontrado na listagem do modelo — verifique o modelo no Hugging Face.')
  }
  for (const caminho of caminhos) {
    const url = `https://huggingface.co/${MODELO}/resolve/main/${caminho}`
    const resposta_arquivo = await fetch(url, { signal: AbortSignal.timeout(10 * 60_000) })
    if (!resposta_arquivo.ok) {
      throw new Error(`Falha ao baixar ${caminho} (HTTP ${resposta_arquivo.status}). Verifique a rede e tente de novo.`)
    }
    const alvo = path.join(destino, ...caminho.split('/'))
    await mkdir(path.dirname(alvo), { recursive: true })
    await writeFile(alvo, Buffer.from(await resposta_arquivo.arrayBuffer()))
  }
}

// Deps reais para o servidor: pip do Python embutido + download dos pesos.
export function deps_reais(): DepsInstalarKokoro {
  const python = config_padrao().caminho_python
  return {
    pip_instalar: (pacotes) => pip_instalar(pacotes, python),
    baixar_pesos: (destino) => baixar_pesos(destino),
  }
}
