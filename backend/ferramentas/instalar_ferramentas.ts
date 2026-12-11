// T-1 · instalar-ferramentas · Instalação real de ffmpeg, Python embutido e
// ComfyUI (decisões D-10 a D-13 do design): download, extração e pip entram
// injetados — os testes usam fakes, o servidor usa `deps_reais`.
// - Convenção de caminhos: raiz do app = cwd.
// - D-10: fontes de download num único lugar no topo (ajustável).
// - D-11: extração pelo `tar -xf` nativo do Windows; a subpasta versionada
//   (gyan/GitHub) é normalizada movendo o conteúdo para o topo.
// - D-12: pip no Python embutido via get-pip.py + `import site` no _pth.
// - D-13: ComfyUI = repo + instalação dos requisitos no Python embutido (D-4);
//   pesos ficam para a primeira renderização (F2/F4). O instalador é o `uv`
//   (download paralelo + cache, 10–100× mais rápido que pip) quando está no
//   PATH; sem ele, cai no pip embutido (comportamento antigo).
import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import http, { type IncomingMessage } from 'node:http'
import https from 'node:https'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { caminho_workspace_padrao, pasta_tmp } from '../nucleo/caminhos'
import { config_padrao, NOME_PYTHON_EXE } from '../nucleo/config'
import { perfil_recursos, type PerfilRecursos } from '../sistema/perfil_recursos'

// Opções do download: modelos grandes precisam de timeout maior que os 30 min padrão.
export interface OpcoesBaixar {
  timeout_ms?: number
}

export interface DepsInstalarFerramentas {
  baixar(
    url: string,
    destino: string,
    aoBaixar?: (bytes: number, total?: number) => void,
    opcoes?: OpcoesBaixar,
  ): Promise<void>
  extrair(arquivo: string, destino: string): Promise<void>
  habilitar_pip(diretorio_python: string): Promise<void>
  pip_instalar_requisitos(arquivo_requisitos: string, python: string): Promise<void>
  // ativar-cuda-gpu · T-2.1 (D-1): instala pacotes com opções extras (ex.:
  // --index-url) para o wheel CUDA do torch.
  pip_instalar_pacotes(pacotes: string[], opcoes: readonly string[], python: string): Promise<void>
  // comfyui-boot-pth · T-2.1 (D-4): acrescenta o caminho relativo do destino
  // ao pythonXX._pth da pasta irmã do Python embutido; sem Python, omite.
  garantir_path_comfyui(destino_comfyui: string): Promise<void>
}

export type ResultadoInstalacao = { ok: true } | { ok: false; erro: string }

// D-16: o progresso é reportado por um callback INJETADO — as funções puras só
// o chamam, não emitem evento SSE (isso é o T-2). Fases:
//  - baixando: bytes baixados + total quando houver Content-Length;
//  - extraindo / pip: indeterminadas (sem bytes nem total).
export type Fase = 'baixando' | 'extraindo' | 'pip'
export interface DetalheFase {
  bytes?: number
  total?: number
}
export type AoProgresso = (fase: Fase, detalhe: DetalheFase) => void

// D-10: fonte ÚNICA das URLs de download — ajuste só aqui (drift de versão
// apontado nos riscos do design). URLs validadas em 10/11/2026.
export const URL_FFMPEG = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'
export const URL_PYTHON_EMBED = 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip'
export const URL_COMFYUI = 'https://github.com/comfyanonymous/ComfyUI/archive/refs/heads/master.zip'
// narracao-primeiro 6.1 · Chrome Headless Shell usado pelo render do Remotion. A versão acompanha
// o `TESTED_VERSION` do @remotion/renderer instalado (node_modules/@remotion/renderer/dist/browser/
// get-chrome-download-url.js): ao atualizar o Remotion, atualize aqui também.
export const VERSAO_NAVEGADOR_RENDER = '158.0.8127.2'
export const URL_NAVEGADOR_RENDER = `https://storage.googleapis.com/chrome-for-testing-public/${VERSAO_NAVEGADOR_RENDER}/win64/chrome-headless-shell-win64.zip`
// get-pip.py, usado pelo habilitar_pip real (D-12).
const URL_GET_PIP = 'https://bootstrap.pypa.io/get-pip.py'

function pasta_ferramenta(raiz: string, nome: 'ffmpeg' | 'python' | 'comfyui' | 'chrome-headless-shell'): string {
  return path.join(raiz, 'ferramentas', nome)
}

// Qualquer exceção vira { ok:false, erro } em pt-BR nunca vazia; a decisão de
// estado no painel fica em ferramentas.ts.
function mensagem_erro(erro: unknown, ferramenta: string): string {
  if (erro instanceof Error && erro.message.trim()) return erro.message
  return `Falha desconhecida durante a instalação do ${ferramenta}.`
}

// D-11: os zips de gyan.dev/GitHub extraem numa subpasta versionada (ex.:
// ffmpeg-release-essentials/, ComfyUI-master/). O probe aceita o arquivo
// direto em ferramentas/<ferramenta>/ — move-se o conteúdo da subpasta para
// o topo e ela é removida. Sem subpasta e sem o marcador → erro pt-BR.
export async function desaninhar(destino: string, marcador: string, ferramenta: string): Promise<void> {
  if (existsSync(path.join(destino, marcador))) return
  const entradas = await readdir(destino, { withFileTypes: true })
  const candidatas = await Promise.all(
    entradas
      .filter((e) => e.isDirectory())
      .map(async (e) => {
        const sub = path.join(destino, e.name)
        return existsSync(path.join(sub, marcador)) ? sub : null
      }),
  )
  const encontradas = candidatas.filter((s): s is string => s !== null)
  if (encontradas.length === 0) {
    throw new Error(
      `Extração do ${ferramenta} não produziu ${path.basename(marcador)} em ferramentas/ — confira o arquivo baixado.`,
    )
  }
  if (encontradas.length > 1) {
    throw new Error(
      `Extração do ${ferramenta} ambígua: ${encontradas.length} subpastas contêm ${path.basename(marcador)}.`,
    )
  }
  const sub = encontradas[0]
  for (const item of await readdir(sub)) {
    await rename(path.join(sub, item), path.join(destino, item))
  }
  await rm(sub, { recursive: true, force: true })
}

// ffmpeg (D-8/D-10/D-11): baixar zip → extrair → bin/ dentro de
// ferramentas/ffmpeg/ (candidato já aceito pelo probe).
export async function instalar_ffmpeg(
  deps: DepsInstalarFerramentas,
  raiz: string = config_padrao().raiz_app,
  aoProgresso?: AoProgresso,
): Promise<ResultadoInstalacao> {
  const destino = pasta_ferramenta(raiz, 'ffmpeg')
  // Baixa e extrai numa pasta temporária: se falhar, o ffmpeg instalado fica intacto; se der
  // certo, o conteúdo novo substitui tudo (inclusive o bin/ antigo e sobras de tentativas).
  const tmp = path.join(destino, PASTA_ATUALIZACAO)
  try {
    await mkdir(destino, { recursive: true })
    await rm(tmp, { recursive: true, force: true })
    await mkdir(tmp, { recursive: true })
    const zip = path.join(tmp, 'ffmpeg-release-essentials.zip')
    await deps.baixar(URL_FFMPEG, zip, (bytes, total) => aoProgresso?.('baixando', { bytes, total }))
    aoProgresso?.('extraindo', {})
    await deps.extrair(zip, tmp)
    await rm(zip, { force: true })
    await desaninhar(tmp, path.join('bin', 'ffmpeg.exe'), 'ffmpeg')
    for (const item of await readdir(destino)) {
      if (item !== PASTA_ATUALIZACAO) await rm(path.join(destino, item), { recursive: true, force: true })
    }
    for (const item of await readdir(tmp)) await rename(path.join(tmp, item), path.join(destino, item))
    return { ok: true }
  } catch (erro: unknown) {
    return { ok: false, erro: mensagem_erro(erro, 'ffmpeg') }
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

// Navegador do render (narracao-primeiro 6.1): zip do Chrome Headless Shell → extração numa pasta
// temporária → subpasta `chrome-headless-shell-win64/` normalizada para o topo de
// ferramentas/chrome-headless-shell/. Só troca o conteúdo se tudo deu certo (como o ffmpeg).
export async function instalar_navegador_render(
  deps: DepsInstalarFerramentas,
  raiz: string = config_padrao().raiz_app,
  aoProgresso?: AoProgresso,
): Promise<ResultadoInstalacao> {
  const destino = pasta_ferramenta(raiz, 'chrome-headless-shell')
  const tmp = path.join(destino, PASTA_ATUALIZACAO)
  try {
    await mkdir(destino, { recursive: true })
    await rm(tmp, { recursive: true, force: true })
    await mkdir(tmp, { recursive: true })
    const zip = path.join(tmp, 'chrome-headless-shell-win64.zip')
    await deps.baixar(URL_NAVEGADOR_RENDER, zip, (bytes, total) => aoProgresso?.('baixando', { bytes, total }), { timeout_ms: 60 * 60_000 })
    aoProgresso?.('extraindo', {})
    await deps.extrair(zip, tmp)
    await rm(zip, { force: true })
    await desaninhar(tmp, 'chrome-headless-shell.exe', 'navegador do render')
    for (const item of await readdir(destino)) {
      if (item !== PASTA_ATUALIZACAO) await rm(path.join(destino, item), { recursive: true, force: true })
    }
    for (const item of await readdir(tmp)) await rename(path.join(tmp, item), path.join(destino, item))
    return { ok: true }
  } catch (erro: unknown) {
    return { ok: false, erro: mensagem_erro(erro, 'navegador do render') }
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

// Python embutido (D-4/D-10/D-12): zip embeddable → extração flat em
// ferramentas/python/ → pip habilitado (get-pip.py + import site no _pth).
export async function instalar_python(
  deps: DepsInstalarFerramentas,
  raiz: string = config_padrao().raiz_app,
  aoProgresso?: AoProgresso,
): Promise<ResultadoInstalacao> {
  try {
    const destino = pasta_ferramenta(raiz, 'python')
    await mkdir(destino, { recursive: true })
    const zip = path.join(destino, 'python-embed-amd64.zip')
    await deps.baixar(URL_PYTHON_EMBED, zip, (bytes, total) => aoProgresso?.('baixando', { bytes, total }))
    aoProgresso?.('extraindo', {})
    await deps.extrair(zip, destino)
    await rm(zip, { force: true })
    if (!existsSync(path.join(destino, NOME_PYTHON_EXE))) {
      throw new Error(`Extração do Python embutido não produziu ${NOME_PYTHON_EXE} — confira o arquivo baixado.`)
    }
    aoProgresso?.('pip', {})
    await deps.habilitar_pip(destino)
    return { ok: true }
  } catch (erro: unknown) {
    return { ok: false, erro: mensagem_erro(erro, 'Python embutido') }
  }
}

// permissoes-ferramentas · D10: itens do topo de ferramentas/comfyui/ que a atualização nunca toca
// (modelos, nós, entradas e saídas do usuário; `user` guarda configurações e workflows).
const PRESERVADOS_COMFYUI: readonly string[] = [
  'models', 'custom_nodes', 'input', 'output', 'user', 'extra_model_paths.yaml',
]
const PASTA_ATUALIZACAO = '_atualizacao'

// Baixa e extrai o zip numa pasta temporária (se falhar, o ComfyUI instalado fica intacto) e só
// então troca o código: apaga o que não é preservado e move o conteúdo novo para o topo.
async function baixar_e_mesclar_comfyui(
  deps: DepsInstalarFerramentas,
  destino: string,
  aoProgresso?: AoProgresso,
): Promise<void> {
  const tmp = path.join(destino, PASTA_ATUALIZACAO)
  try {
    await rm(tmp, { recursive: true, force: true })
    await mkdir(tmp, { recursive: true })
    const zip = path.join(tmp, 'comfyui-master.zip')
    await deps.baixar(URL_COMFYUI, zip, (bytes, total) => aoProgresso?.('baixando', { bytes, total }))
    aoProgresso?.('extraindo', {})
    await deps.extrair(zip, tmp)
    await rm(zip, { force: true })
    await desaninhar(tmp, 'requirements.txt', 'ComfyUI')
    for (const item of await readdir(destino)) {
      if (item === PASTA_ATUALIZACAO || PRESERVADOS_COMFYUI.includes(item)) continue
      await rm(path.join(destino, item), { recursive: true, force: true })
    }
    for (const item of await readdir(tmp)) {
      if (PRESERVADOS_COMFYUI.includes(item)) continue
      await rename(path.join(tmp, item), path.join(destino, item))
    }
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

// ComfyUI (D-13): zip do repo → extração → normalização → `pip install -r
// requirements.txt` no MESMO Python embutido (D-4).
export async function instalar_comfyui(
  deps: DepsInstalarFerramentas,
  raiz: string = config_padrao().raiz_app,
  aoProgresso?: AoProgresso,
  // ativar-cuda-gpu · T-2.1 (D-1): perfil opcional; default = detecção real
  // (perfil_recursos), usada em produção pelo servidor (ferramentas.ts).
  perfil: PerfilRecursos = perfil_recursos(),
  // permissoes-ferramentas · D10: atualizar = baixar de novo preservando os dados do usuário.
  opcoes: { atualizar?: boolean } = {},
): Promise<ResultadoInstalacao> {
  try {
    const destino = pasta_ferramenta(raiz, 'comfyui')
    await mkdir(destino, { recursive: true })
    if (opcoes.atualizar) {
      await baixar_e_mesclar_comfyui(deps, destino, aoProgresso)
    } else {
      const zip = path.join(destino, 'comfyui-master.zip')
      await deps.baixar(URL_COMFYUI, zip, (bytes, total) => aoProgresso?.('baixando', { bytes, total }))
      aoProgresso?.('extraindo', {})
      await deps.extrair(zip, destino)
      await rm(zip, { force: true })
      await desaninhar(destino, 'requirements.txt', 'ComfyUI')
    }
    // comfyui-boot-pth · T-2.1 (D-4): logo após o desaninhar e antes do pip,
    // o caminho do destino vai para o _pth do Python embutido (omiti sem ele).
    await deps.garantir_path_comfyui(destino)
    const python = path.join(pasta_ferramenta(raiz, 'python'), NOME_PYTHON_EXE)
    aoProgresso?.('pip', {})
    // ativar-cuda-gpu · T-2.1 (D-1): se o perfil tem GPU + driver com índice
    // CUDA compatível, instala o wheel CUDA do torch/torchvision ANTES dos
    // requirements. O requirements.txt lista torch/torchvision sem índice;
    // instalá-los primeiro (do índice CUDA) deixa os pacotes satisfeitos e o
    // requirements não os re-resolve do PyPI (que daria o build CPU).
    const build = escolher_build_torch(perfil)
    if (build === 'cuda') {
      const indice = indice_wheels_cuda(perfil.driver?.cuda_umd ?? null)
      if (indice !== null) {
        await deps.pip_instalar_pacotes(
          ['torch', 'torchvision'],
          ['--index-url', `https://download.pytorch.org/whl/${indice}`],
          python,
        )
      }
    }
    // build === 'cpu' (ou indice null): comportamento atual, só o requirements.
    await deps.pip_instalar_requisitos(path.join(destino, 'requirements.txt'), python)
    return { ok: true }
  } catch (erro: unknown) {
    return { ok: false, erro: mensagem_erro(erro, 'ComfyUI') }
  }
}

// --- Deps reais para o servidor (sem dependência npm nova) ---

// Download em STREAM (D-15) com o http/https nativo: lê os chunks da resposta e grava num
// fs.createWriteStream — nunca carrega o arquivo inteiro em RAM. kits-e-motores · 5.1: o fetch
// (undici) do Node 26 baixava ~1 MB/s nesta máquina Windows, contra ~40 MB/s do https nativo.
// Segue até 10 redirecionamentos. Progresso via aoBaixar a cada chunk: bytes baixados /
// Content-Length (sem Content-Length, total fica undefined). O timeout vale para o download inteiro.
const MAX_REDIRECIONAMENTOS = 10

function abrir_resposta(url: string, sinal: AbortSignal, restantes = MAX_REDIRECIONAMENTOS): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const cliente = url.startsWith('https:') ? https : http
    const pedido = cliente.get(url, { signal: sinal }, (resposta) => {
      const status = resposta.statusCode ?? 0
      const destino = resposta.headers.location
      if (status >= 300 && status < 400 && destino) {
        resposta.resume()
        if (restantes <= 0) {
          reject(new Error(`Falha ao baixar ${url}: redirecionamentos demais. Verifique a rede e tente de novo.`))
          return
        }
        resolve(abrir_resposta(new URL(destino, url).href, sinal, restantes - 1))
        return
      }
      if (status < 200 || status >= 300) {
        resposta.resume()
        reject(new Error(`Falha ao baixar ${url} (HTTP ${status}). Verifique a rede e tente de novo.`))
        return
      }
      resolve(resposta)
    })
    pedido.on('error', reject)
  })
}

async function baixar_real(
  url: string,
  destino: string,
  aoBaixar?: (bytes: number, total?: number) => void,
  opcoes?: OpcoesBaixar,
): Promise<void> {
  const sinal = AbortSignal.timeout(opcoes?.timeout_ms ?? 30 * 60_000)
  const resposta = await abrir_resposta(url, sinal)
  await mkdir(path.dirname(destino), { recursive: true })
  const totalHeader = resposta.headers['content-length']
  const total = totalHeader !== undefined ? Number(totalHeader) : undefined
  let baixados = 0
  const contador = new Transform({
    transform(pedaco: Buffer, _codificacao, pronto) {
      baixados += pedaco.length
      aoBaixar?.(baixados, total)
      pronto(null, pedaco)
    },
  })
  await pipeline(resposta, contador, createWriteStream(destino, { highWaterMark: 1 << 20 }), { signal: sinal })
}

// D-11: o tar nativo do Windows (bsdtar, Win10+) extrai zip sem dependência. Pelo caminho
// completo: o `tar` do PATH pode ser o GNU tar do Git Bash, que lê "D:\..." como host remoto
// ("Cannot connect to D: resolve failed") e não abre zip.
export function binario_tar(
  plataforma: string = process.platform,
  system_root: string | undefined = process.env.SystemRoot,
  existe: (caminho: string) => boolean = existsSync,
): string {
  if (plataforma !== 'win32') return 'tar'
  const nativo = path.win32.join(system_root || 'C:\\Windows', 'System32', 'tar.exe')
  return existe(nativo) ? nativo : 'tar'
}

function extrair_real(arquivo: string, destino: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let falha = ''
    const filho = spawn(binario_tar(), ['-xf', arquivo, '-C', destino], { stdio: ['ignore', 'ignore', 'pipe'] })
    filho.stderr.on('data', (d: unknown) => { falha += String(d) })
    filho.on('error', (erro: Error) =>
      reject(new Error(`Não foi possível executar o tar para extrair ${path.basename(arquivo)}: ${erro.message}`)),
    )
    filho.on('close', (codigo: number | null) => {
      if (codigo === 0) { resolve(); return }
      const fim = falha.trim().split(/\r?\n/).slice(-3).join(' ').slice(-300)
      reject(new Error(`Extração de ${path.basename(arquivo)} falhou (código ${codigo}). ${fim}`))
    })
  })
}

// Causa raiz da bagunça de `pip-*` na raiz do projeto: o subprocesso do
// Python embutido herda o cwd do backend, e o build embeddable IGNORA
// TEMP/TMP/TMPDIR — o `tempfile` do pip cai no cwd e solta pip-unpack-*,
// pip-metadata-* e afins na raiz. A correção é FIXAR O CWD do subprocesso no
// diretório do próprio Python embutido (ferramentas/python, já ignorado no
// git): é para lá que vão todos os work dirs do pip, nunca para a raiz. O env
// TEMP/TMP/TMPDIR aponta para `<workspace>/tmp` (defesa extra), nunca para a
// pasta temporária do Windows.
let resolvedor_workspace: (() => string) | null = null

// O servidor injeta o workspace atual (ele muda pelo PUT /api/workspace); sem
// injeção (testes, uso avulso) vale o workspace padrão.
export function definir_resolvedor_workspace(resolvedor: (() => string) | null): void {
  resolvedor_workspace = resolvedor
}

// `<workspace>/tmp`, criada se faltar.
export function garantir_pasta_tmp(workspace?: string): string {
  const pasta = pasta_tmp(workspace ?? (resolvedor_workspace ?? caminho_workspace_padrao)())
  mkdirSync(pasta, { recursive: true })
  return pasta
}

export function opcoes_python(python: string, workspace?: string): { cwd: string; env: NodeJS.ProcessEnv } {
  const cwd = path.dirname(python)
  const tmp = garantir_pasta_tmp(workspace)
  return { cwd, env: { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp } }
}

// uv no PATH (instalador rápido: download paralelo + cache próprio). Retorna
// o caminho do executável ou null se ausente — o chamante cai no pip embutido.
// Aceita um PATH sintético (parâmetro opcional) para os testes, sem mutar o
// ambiente global.
export function localizar_uv(paths: string = process.env.PATH ?? ''): string | null {
  for (const pasta of paths.split(';').map((p) => p.trim()).filter(Boolean)) {
    const candidato = path.join(pasta, 'uv.exe')
    if (existsSync(candidato)) return candidato
  }
  return null
}

// corrigir-regex-pth · T-1.1: busca o nome do pythonXX._pth entre as entradas
// do diretório do Python embutido. Casa o nome real do build embeddable
// (`python311._pth` — ponto ANTES do sublinhado) e rejeita a forma errada
// (`python311_.pth`), que a regex antiga de `habilitar_pip_real` casava.
// Pura: lê só a lista de nomes, sem tocar no filesystem.
export function nome_do_pth(entradas: readonly string[]): string | null {
  return entradas.find((n) => /^python\d+\._pth$/.test(n)) ?? null
}

// comfyui-boot-pth · T-1.1: acrescenta o caminho relativo (ex.: `..\comfyui`)
// ao pythonXX._pth do Python embutido, exigido para o boot do ComfyUI fora do
// repo (o build embeddable não lê PYTHONPATH). Idempotente: a linha já
// presente — comparando sem os espaços das pontas — não reescreve o arquivo.
// Sem nenhum _pth no diretório → Error em pt-BR. O terminador de linha do
// arquivo (CRLF no embeddable do Windows) é preservado.
export async function editar_pth(diretorio_python: string, caminho_relativo: string): Promise<void> {
  const entradas = await readdir(diretorio_python)
  const pth = nome_do_pth(entradas)
  if (!pth) {
    throw new Error(
      `Nenhum pythonXX._pth em ${diretorio_python} — não foi possível adicionar o caminho ${caminho_relativo}.`,
    )
  }
  const alvo = path.join(diretorio_python, pth)
  const conteudo = await readFile(alvo, 'utf8')
  const ja_presente = conteudo
    .split(/\r\n|\n|\r/)
    .map((l) => l.trim())
    .includes(caminho_relativo.trim())
  if (ja_presente) return
  const terminador = conteudo.includes('\r\n') ? '\r\n' : '\n'
  const novo = conteudo.replace(/\s+$/, '') + terminador + caminho_relativo.trim() + terminador
  await writeFile(alvo, novo)
}

// corrigir-lora-shutdown · T-4.1 (D-4): reconhece exatamente o erro do
// `editar_pth` quando não há pythonXX._pth no diretório (prefixo "Nenhum
// pythonXX._pth" na mensagem). É a ÚNICA condição em que o spec manda omitir
// a edição do _pth (comfyui-boot-pth · T-2.1): os demais erros (EACCES, disco
// cheio, bug) precisam PROPAGAR para a instalação falhar de forma visível —
// um catch vazio deixava o ComfyUI instalado sem o caminho no _pth e ele não
// arranjava depois. Pura: só inspeciona o valor, sem efeitos.
export function eh_erro_sem_pth(erro: unknown): boolean {
  return (
    erro instanceof Error && erro.message.startsWith('Nenhum pythonXX._pth')
  )
}

// comfyui-boot-pth · T-2.1 (D-4): acrescenta o caminho relativo do destino
// do ComfyUI ao pythonXX._pth da pasta IRMÃ do Python embutido (se o destino
// é ferramentas/comfyui, o Python é ferramentas/python — o mesmo padrão de
// derivação de `instalar_comfyui`). Sem a pasta do Python (sem python.exe)
// ou sem nenhum _pth → OMITE a edição (resolve sem erro): a instalação do
// ComfyUI não falha pela falta do Python.
async function garantir_path_comfyui_real(destino_comfyui: string): Promise<void> {
  const dir_python = path.join(path.dirname(destino_comfyui), 'python')
  if (!existsSync(path.join(dir_python, NOME_PYTHON_EXE))) return
  const relativo = path.relative(dir_python, destino_comfyui)
  try {
    await editar_pth(dir_python, relativo)
  } catch (erro) {
    // Sem pythonXX._pth → omite a edição (spec). Demais erros (EACCES, disco
    // cheio, bug) propagam: a instalação precisa falhar de forma visível.
    if (!eh_erro_sem_pth(erro)) throw erro
  }
}

// Escolhe o comando de instalação: uv (com `--python` apontando para o
// embutido) quando disponível, senão o pip embutido. Puro e testável — não
// toca em PATH nem spawn. `args_comuns` são os argumentos que os dois
// instaladores compartilham (ex.: `-r requisitos` ou a lista de pacotes).
export function comando_instalador(
  uv: string | null,
  python: string,
  args_comuns: readonly string[],
): [string, string[]] {
  if (uv) {
    return [uv, ['pip', 'install', '--python', python, ...args_comuns]]
  }
  return [python, ['-m', 'pip', 'install', '--disable-pip-version-check', ...args_comuns]]
}

// ativar-cuda-gpu · T-1.1 (D-5): índices CUDA suportados pelo torch (conforme
// download.pytorch.org/whl/), em ordem crescente. `nome` é o índice do whl;
// `versao` é a versão mínima de CUDA que esse índice exige. Uso interno.
const INDICES_CUDA: { nome: string; versao: number }[] = [
  { nome: 'cu128', versao: 12.8 },
  { nome: 'cu129', versao: 12.9 },
  { nome: 'cu130', versao: 13.0 },
  { nome: 'cu132', versao: 13.2 },
  { nome: 'cu134', versao: 13.4 },
]

// ativar-cuda-gpu · T-1.1 (D-5): devolve o MAIOR índice cujo CUDA é <= ao UMD
// do driver (ex.: "13.5" → "cu134", "13.3" → "cu132" porque 13.2 ≤ 13.3 < 13.4).
// UMD abaixo do menor índice ("12.0"), null ou string que não parseia → null.
export function indice_wheels_cuda(cuda_umd: string | null): string | null {
  if (cuda_umd === null) return null
  const umd = Number(cuda_umd)
  if (!Number.isFinite(umd)) return null
  let melhor: string | null = null
  for (const { nome, versao } of INDICES_CUDA) {
    if (versao <= umd) melhor = nome
    else break // lista crescente: parou de caber no UMD
  }
  return melhor
}

// ativar-cuda-gpu · T-1.1 (D-1, D-5): decide o build do torch pelo perfil,
// função pura que só lê o perfil. Sem GPU, sem driver, ou driver com UMD
// abaixo do menor índice suportado → 'cpu' (fallback D-2, nunca falha);
// GPU + driver com índice compatível → 'cuda'.
export function escolher_build_torch(perfil: PerfilRecursos): 'cpu' | 'cuda' {
  if (perfil.gpus.length === 0) return 'cpu'
  if (perfil.driver === null) return 'cpu'
  return indice_wheels_cuda(perfil.driver.cuda_umd) === null ? 'cpu' : 'cuda'
}

// Roda um processo (python embutido ou uv) com cwd fixo no diretório do
// Python (opcoes_python): work dirs e cache caem em ferramentas/python, nunca
// na raiz. Resolve só com exit 0; senão Error com o fim do stderr.
export function rodar_processo(exe: string, args: string[], python: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let falha = ''
    const filho = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'], ...opcoes_python(python) })
    filho.stderr.on('data', (d: unknown) => { falha += String(d) })
    filho.on('error', (erro: Error) =>
      reject(new Error(`Não foi possível executar ${path.basename(exe)}: ${erro.message}`)),
    )
    filho.on('close', (codigo: number | null) => {
      if (codigo === 0) { resolve(); return }
      const fim = falha.trim().split(/\r?\n/).slice(-3).join(' ').slice(-300)
      // A saída inteira segue no erro: o reparo do pip precisa ler o meio dela.
      reject(Object.assign(new Error(`${path.basename(exe)} ${args.join(' ')} falhou (código ${codigo}). ${fim}`), { saida: falha }))
    })
  })
}

// Correção do "Atualizar" do ComfyUI (08/12/2026): um pacote antigo sem RECORD
// (`uninstall-no-record-file` no pip; "missing `RECORD` file" no uv) para o
// `pip install -r` no meio e deixa o código novo sem os pacotes novos. Devolve o nome
// desse pacote, lido da saída do pip ou do uv.
export function pacote_sem_record(saida: string): string | null {
  const pip = saida.match(/no RECORD file was found for ([A-Za-z0-9._-]+?)\.?\s*$/m)
  if (pip) return pip[1]
  for (const linha of saida.split(/\r?\n/)) {
    if (!/RECORD/.test(linha)) continue
    const uv = linha.match(/([A-Za-z0-9_.]+?)-\d[^\/\s`'"]*\.dist-info/)
    if (uv) return uv[1]
  }
  return null
}

// Roda `-r requisitos`; se falhar por pacote sem RECORD, apaga o registro
// (`.dist-info`) quebrado desse pacote e repete: sem registro, o pip e o uv instalam
// por cima. Nunca usa --ignore-installed no requirements inteiro (trocaria o torch
// CUDA pelo do PyPI). Repara até 3 pacotes.
export async function instalar_requisitos_com_reparo(
  executar: (args: string[]) => Promise<void>,
  arquivo_requisitos: string,
  remover_registro: (pacote: string) => Promise<boolean>,
): Promise<void> {
  for (let reparos = 0; ; reparos++) {
    try {
      await executar(['-r', arquivo_requisitos])
      return
    } catch (erro) {
      const saida = String((erro as { saida?: unknown }).saida ?? (erro as Error).message ?? '')
      const pacote = pacote_sem_record(saida)
      if (!pacote || reparos >= 3 || !(await remover_registro(pacote))) throw erro
    }
  }
}

// Apaga os `<pacote>-*.dist-info` sem RECORD do site-packages do Python embutido.
// Devolve true se apagou algum.
export async function remover_registro_sem_record(site_packages: string, pacote: string): Promise<boolean> {
  const alvo = pacote.toLowerCase().replace(/[-.]+/g, '_')
  let removeu = false
  for (const nome of await readdir(site_packages).catch(() => [] as string[])) {
    const m = nome.match(/^(.+?)-\d[^-]*\.dist-info$/)
    if (!m || m[1].toLowerCase().replace(/[-.]+/g, '_') !== alvo) continue
    const pasta = path.join(site_packages, nome)
    if (existsSync(path.join(pasta, 'RECORD'))) continue
    await rm(pasta, { recursive: true, force: true })
    removeu = true
  }
  return removeu
}

// D-12: o build embeddable não traz pip/ensurepip — baixa get-pip.py, roda
// e habilita `import site` no pythonXX._pth para os pacotes caírem em
// site-packages (idempotente: se já habilitado, não reescreve).
async function habilitar_pip_real(diretorio: string): Promise<void> {
  const python = path.join(diretorio, NOME_PYTHON_EXE)
  const get_pip = path.join(diretorio, 'get-pip.py')
  await baixar_real(URL_GET_PIP, get_pip)
  await rodar_processo(python, [get_pip], python)
  const entradas = await readdir(diretorio)
  const pth = nome_do_pth(entradas)
  if (!pth) {
    throw new Error('Arquivo pythonXX._pth não encontrado no Python embutido — não foi possível habilitar o pip.')
  }
  const conteudo = await readFile(path.join(diretorio, pth), 'utf8')
  if (!/^import site\r?$/m.test(conteudo)) {
    const novo = conteudo.includes('#import site')
      ? conteudo.replace('#import site', 'import site')
      : conteudo.replace(/\s+$/, '') + '\nimport site\n'
    await writeFile(path.join(diretorio, pth), novo)
  }
}

// D-13: dependências do ComfyUI no Python embutido (prefixo único, D-4). Usa o
// uv quando disponível (instala só o que falta; pacotes já presentes são
// pulados) e cai no pip embutido caso contrário.
async function pip_instalar_requisitos_real(arquivo_requisitos: string, python: string): Promise<void> {
  if (!existsSync(python)) {
    throw new Error('Python embutido não encontrado em ferramentas/python/ — instale o Python antes do ComfyUI.')
  }
  const uv = localizar_uv()
  const site_packages = path.join(path.dirname(python), 'Lib', 'site-packages')
  await instalar_requisitos_com_reparo(
    (extra) => {
      const [exe, args] = comando_instalador(uv, python, extra)
      return rodar_processo(exe, args, python)
    },
    arquivo_requisitos,
    (pacote) => remover_registro_sem_record(site_packages, pacote),
  )
}

// ativar-cuda-gpu · T-2.1 (D-1): instala pacotes com opções extras (ex.:
// --index-url) para o wheel CUDA do torch. Mesma convenção do
// pip_instalar_requisitos_real: checa o Python embutido, usa o uv quando
// disponível (senão o pip embutido) e roda com o cwd fixo no Python.
async function pip_instalar_pacotes_real(pacotes: string[], opcoes: readonly string[], python: string): Promise<void> {
  if (!existsSync(python)) {
    throw new Error('Python embutido não encontrado em ferramentas/python/ — instale o Python antes do ComfyUI.')
  }
  const [exe, args] = comando_instalador(localizar_uv(), python, [...pacotes, ...opcoes])
  await rodar_processo(exe, args, python)
}

// Deps reais para o servidor: fetch + spawn de tar/python + edição do _pth.
export function deps_reais(): DepsInstalarFerramentas {
  return {
    baixar: baixar_real,
    extrair: extrair_real,
    habilitar_pip: habilitar_pip_real,
    pip_instalar_requisitos: pip_instalar_requisitos_real,
    // ativar-cuda-gpu · T-2.1 (D-1): wheel CUDA do torch (instalar_comfyui).
    pip_instalar_pacotes: pip_instalar_pacotes_real,
    // comfyui-boot-pth · T-2.1 (D-4): caminho do destino no _pth (instalar_comfyui).
    garantir_path_comfyui: garantir_path_comfyui_real,
  }
}
