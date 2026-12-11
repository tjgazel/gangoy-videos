// T-1 · instalar-ferramentas · Instalação real de ffmpeg, Python embutido e
// ComfyUI (spec ferramentas-ollama, decisões D-10 a D-13):
//  - "Instalar ffmpeg e Python embutido": download + extração + layout
//    normalizado (bin/ dentro de ferramentas/ffmpeg/, como o probe aceita);
//    Python embutido extraído com pip habilitado;
//  - "Instalar o ComfyUI": zip do repo extraído em ferramentas/comfyui/ +
//    `pip install -r requirements.txt` no Python embutido;
//  - "Falha de download em pt-BR": falha no download/extração →
//    { ok:false, erro } em pt-BR, sem efeito colateral (sem extração, sem
//    pip, sem estado parcial).
// Tudo com fakes: sem rede, sem tar, sem pip reais — só o layout de
// normalização roda sobre um diretório temporário real.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  comando_instalador,
  definir_resolvedor_workspace,
  deps_reais,
  instalar_comfyui,
  instalar_ffmpeg,
  instalar_python,
  editar_pth,
  eh_erro_sem_pth,
  localizar_uv,
  nome_do_pth,
  opcoes_python,
  URL_COMFYUI,
  URL_FFMPEG,
  URL_PYTHON_EMBED,
  type AoProgresso,
  type DepsInstalarFerramentas,
} from '../../../backend/ferramentas/instalar_ferramentas'
import { pasta_tmp } from '../../../backend/nucleo/caminhos'
import type { PerfilRecursos } from '../../../backend/sistema/perfil_recursos'

// Registro das chamadas recebidas pelos fakes (o teste inspeciona o efeito).
interface Registro {
  baixados: string[]
  extraidos: string[]
  habilitacoes: string[]
  requisitos: { arquivo: string; python: string }[]
  // ativar-cuda-gpu · T-2.1 (D-1): chamadas de pip_instalar_pacotes (wheel CUDA
  // do torch) + a sequência de instalação para provar a ordem das chamadas.
  chamadas_pacotes: { pacotes: string[]; opcoes: string[] }[]
  sequencia: string[]
  // comfyui-boot-pth · T-2.1: destinos passados a garantir_path_comfyui.
  paths_comfyui: string[]
}

function registrar(): Registro {
  return { baixados: [], extraidos: [], habilitacoes: [], requisitos: [], chamadas_pacotes: [], sequencia: [], paths_comfyui: [] }
}

// Fakes: baixar cria um zip vazio no destino; extrair monta o layout que
// cada zip real produziria — subpasta versionada (ffmpeg/ComfyUI) ou flat
// (Python embutido). habilitar_pip e pip só registram a chamada.
function fakes(registro: Registro, ferramenta: 'ffmpeg' | 'python' | 'comfyui'): DepsInstalarFerramentas {
  return {
    baixar: async (url, destino) => {
      registro.baixados.push(url)
      await mkdir(path.dirname(destino), { recursive: true })
      await writeFile(destino, Buffer.alloc(0))
    },
    extrair: async (arquivo, destino) => {
      registro.extraidos.push(arquivo)
      if (ferramenta === 'ffmpeg') {
        // gyan.dev: zip extrai em pasta versionada com bin/ dentro.
        await mkdir(path.join(destino, 'ffmpeg-release-essentials', 'bin'), { recursive: true })
        await writeFile(path.join(destino, 'ffmpeg-release-essentials', 'bin', 'ffmpeg.exe'), Buffer.alloc(0))
      } else if (ferramenta === 'python') {
        // python.org: zip extrai flat (python.exe + python311._pth).
        await writeFile(path.join(destino, 'python.exe'), Buffer.alloc(0))
        await writeFile(path.join(destino, 'python311._pth'), '#import site\n')
      } else {
        // GitHub: zip do repo extrai em ComfyUI-master/.
        await mkdir(path.join(destino, 'ComfyUI-master'), { recursive: true })
        await writeFile(path.join(destino, 'ComfyUI-master', 'requirements.txt'), 'torch\n')
      }
    },
    habilitar_pip: async (diretorio) => {
      registro.habilitacoes.push(diretorio)
    },
    // ativar-cuda-gpu · T-2.1 (D-1): registra a chamada do wheel CUDA e marca a
    // ordem ('pacotes' antes de 'requisitos' quando há GPU + driver CUDA).
    pip_instalar_pacotes: async (pacotes, opcoes) => {
      registro.sequencia.push('pacotes')
      registro.chamadas_pacotes.push({ pacotes, opcoes: [...opcoes] })
    },
    pip_instalar_requisitos: async (arquivo, python) => {
      registro.sequencia.push('requisitos')
      registro.requisitos.push({ arquivo, python })
    },
    // comfyui-boot-pth · T-2.1: registra o destino recebido (o real edita o _pth).
    garantir_path_comfyui: async (destino_comfyui) => {
      registro.paths_comfyui.push(destino_comfyui)
    },
  }
}

// ativar-cuda-gpu · T-2.1 (D-1): perfil fake para os testes de instalar_comfyui.
// Só gpus/driver variam; cpu e ram são fixos. Passar o perfil explicitamente
// evita a detecção real (perfil_recursos) — sem nvidia-smi no teste.
function perfil_fake(gpus: PerfilRecursos['gpus'], driver: PerfilRecursos['driver']): PerfilRecursos {
  return { gpus, driver, cpu: { nome: 'CPU', nucleos: 4 }, ram: { total_gb: 16, livre_gb: 8 } }
}

describe('T-1 — instalar_ferramentas: download/extração/pip injetáveis', () => {
  let raiz: string
  // Um diretório temporário por teste: sem vazamento de estado entre
  // cenários (ex.: falha de download do ComfyUI após uma instalação ok).
  beforeEach(async () => {
    raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-ferramentas-'))
  })
  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true })
  })

  it('instalar_ffmpeg: download + extração + bin/ normalizado em ferramentas/ffmpeg/', async () => {
    const registro = registrar()
    const resultado = await instalar_ffmpeg(fakes(registro, 'ffmpeg'), raiz)
    expect(resultado).toEqual({ ok: true })
    // D-10: a URL vem da fonte única do módulo.
    expect(registro.baixados).toEqual([URL_FFMPEG])
    expect(registro.extraidos).toHaveLength(1)
    // D-11: o bin/ da subpasta versionada é movido para dentro de
    // ferramentas/ffmpeg/ (candidato aceito pelo probe).
    const binario = path.join(raiz, 'ferramentas', 'ffmpeg', 'bin', 'ffmpeg.exe')
    expect((await stat(binario)).isFile()).toBe(true)
    expect(existsSync(path.join(raiz, 'ferramentas', 'ffmpeg', 'ffmpeg-release-essentials'))).toBe(false)
  })

  it('instalar_ffmpeg falha no download → { ok:false, erro } em pt-BR, sem extração', async () => {
    const registro = registrar()
    const deps = fakes(registro, 'ffmpeg')
    deps.baixar = async () => {
      throw new Error('rede fora do ar: URL indisponível no gyan.dev')
    }
    const resultado = await instalar_ffmpeg(deps, raiz)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) {
      expect(resultado.erro).toContain('rede fora do ar')
      expect(resultado.erro.length).toBeGreaterThan(15)
    }
    expect(registro.extraidos).toHaveLength(0)
  })

  it('instalar_ffmpeg sobre um ffmpeg instalado: troca o bin/ pelo novo e não deixa sobras', async () => {
    const pasta = path.join(raiz, 'ferramentas', 'ffmpeg')
    await mkdir(path.join(pasta, 'bin'), { recursive: true })
    await writeFile(path.join(pasta, 'bin', 'ffmpeg.exe'), 'antigo')
    const registro = registrar()
    const deps = fakes(registro, 'ffmpeg')
    deps.extrair = async (arquivo, destino) => {
      registro.extraidos.push(arquivo)
      await mkdir(path.join(destino, 'ffmpeg-9.1-essentials_build', 'bin'), { recursive: true })
      await writeFile(path.join(destino, 'ffmpeg-9.1-essentials_build', 'bin', 'ffmpeg.exe'), 'novo')
    }
    expect(await instalar_ffmpeg(deps, raiz)).toEqual({ ok: true })
    expect(await readFile(path.join(pasta, 'bin', 'ffmpeg.exe'), 'utf8')).toBe('novo')
    expect((await readdir(pasta)).sort()).toEqual(['bin'])
  })

  it('instalar_ffmpeg com extração falhando mantém o ffmpeg instalado e sem sobras', async () => {
    const pasta = path.join(raiz, 'ferramentas', 'ffmpeg')
    await mkdir(path.join(pasta, 'bin'), { recursive: true })
    await writeFile(path.join(pasta, 'bin', 'ffmpeg.exe'), 'antigo')
    const deps = fakes(registrar(), 'ffmpeg')
    deps.extrair = async () => {
      throw new Error('tar: Cannot connect to D: resolve failed')
    }
    expect((await instalar_ffmpeg(deps, raiz)).ok).toBe(false)
    expect(await readFile(path.join(pasta, 'bin', 'ffmpeg.exe'), 'utf8')).toBe('antigo')
    expect((await readdir(pasta)).sort()).toEqual(['bin'])
  })

  it('instalar_ffmpeg falha na extração → { ok:false, erro } em pt-BR', async () => {
    const registro = registrar()
    const deps = fakes(registro, 'ffmpeg')
    deps.extrair = async () => {
      throw new Error('tar: o arquivo baixado está corrompido (código 2)')
    }
    const resultado = await instalar_ffmpeg(deps, raiz)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.erro).toContain('corrompido')
  })

  it('instalar_python: zip embeddable + extração + pip habilitado no diretório do Python', async () => {
    const registro = registrar()
    const resultado = await instalar_python(fakes(registro, 'python'), raiz)
    expect(resultado).toEqual({ ok: true })
    expect(registro.baixados).toEqual([URL_PYTHON_EMBED])
    // D-12: o habilitar_pip roda sobre o diretório do Python embutido
    // (get-pip.py + import site no python311._pth).
    expect(registro.habilitacoes).toEqual([path.join(raiz, 'ferramentas', 'python')])
    const python = path.join(raiz, 'ferramentas', 'python', 'python.exe')
    expect((await stat(python)).isFile()).toBe(true)
  })

  it('instalar_python falha no download → erro em pt-BR, sem habilitar o pip', async () => {
    const registro = registrar()
    const deps = fakes(registro, 'python')
    deps.baixar = async () => {
      throw new Error('o python.org não respondeu (timeout de rede)')
    }
    const resultado = await instalar_python(deps, raiz)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.erro).toContain('timeout de rede')
    expect(registro.habilitacoes).toHaveLength(0)
  })

  it('instalar_comfyui: repo extraído + pip install -r requirements.txt no Python embutido', async () => {
    const registro = registrar()
    // Perfil sem GPU → comportamento atual (só requirements, sem wheel CUDA).
    const resultado = await instalar_comfyui(fakes(registro, 'comfyui'), raiz, undefined, perfil_fake([], null))
    expect(resultado).toEqual({ ok: true })
    expect(registro.baixados).toEqual([URL_COMFYUI])
    // D-13: as dependências vão para o MESMO Python embutido (D-4), a partir
    // do requirements.txt normalizado no topo de ferramentas/comfyui/.
    expect(registro.requisitos).toEqual([
      {
        arquivo: path.join(raiz, 'ferramentas', 'comfyui', 'requirements.txt'),
        python: path.join(raiz, 'ferramentas', 'python', 'python.exe'),
      },
    ])
    const requisitos = path.join(raiz, 'ferramentas', 'comfyui', 'requirements.txt')
    expect((await stat(requisitos)).isFile()).toBe(true)
    expect(existsSync(path.join(raiz, 'ferramentas', 'comfyui', 'ComfyUI-master'))).toBe(false)
    // comfyui-boot-pth · T-2.1: logo após o desaninhar e antes do pip, o
    // destino do ComfyUI vai para o _pth do Python embutido (D-4).
    expect(registro.paths_comfyui).toEqual([path.join(raiz, 'ferramentas', 'comfyui')])
  })

  // ativar-cuda-gpu · T-2.1 (D-1): perfil com GPU + driver CUDA → instalar o
  // wheel CUDA do torch/torchvision ANTES dos requirements, do índice cu134
  // (UMD 13.5 → cu134). O requirements lista torch/torchvision sem índice;
  // instalá-los primeiro deixa os pacotes satisfeitos e o requirements não os
  // re-resolve do PyPI (build CPU).
  it('instalar_comfyui (T-2.1): GPU + driver CUDA → wheel CUDA do torch ANTES dos requirements', async () => {
    const registro = registrar()
    const perfil = perfil_fake(
      [{ nome: 'RTX', vram_total_gb: 16, vram_livre_gb: 8 }],
      { versao: '621.01', cuda_umd: '13.5' },
    )
    const resultado = await instalar_comfyui(fakes(registro, 'comfyui'), raiz, undefined, perfil)
    expect(resultado).toEqual({ ok: true })
    // torch/torchvision do índice cu134 via --index-url.
    expect(registro.chamadas_pacotes).toEqual([
      { pacotes: ['torch', 'torchvision'], opcoes: ['--index-url', 'https://download.pytorch.org/whl/cu134'] },
    ])
    // Ordem garantida: wheel CUDA primeiro, requirements depois.
    expect(registro.sequencia).toEqual(['pacotes', 'requisitos'])
    // Os requirements ainda rodam (só re-resolvem o que falta).
    expect(registro.requisitos).toHaveLength(1)
  })

  // ativar-cuda-gpu · T-2.1 (D-1): sem GPU → NENHUMA chamada de wheel CUDA;
  // só o requirements (comportamento atual).
  it('instalar_comfyui (T-2.1): sem GPU → nenhum wheel CUDA (só requirements)', async () => {
    const registro = registrar()
    const perfil = perfil_fake([], null)
    const resultado = await instalar_comfyui(fakes(registro, 'comfyui'), raiz, undefined, perfil)
    expect(resultado).toEqual({ ok: true })
    expect(registro.chamadas_pacotes).toEqual([])
    expect(registro.sequencia).toEqual(['requisitos'])
    expect(registro.requisitos).toHaveLength(1)
  })

  it('instalar_comfyui falha no download → erro em pt-BR, sem pip nem estado parcial', async () => {
    const registro = registrar()
    const deps = fakes(registro, 'comfyui')
    deps.baixar = async () => {
      throw new Error('GitHub indisponível: falha ao baixar o repo do ComfyUI')
    }
    const resultado = await instalar_comfyui(deps, raiz, undefined, perfil_fake([], null))
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.erro).toContain('GitHub indisponível')
    // Nada extraído, nenhum pip, nenhum requirements.txt solto.
    expect(registro.extraidos).toHaveLength(0)
    expect(registro.requisitos).toHaveLength(0)
    expect(existsSync(path.join(raiz, 'ferramentas', 'comfyui', 'requirements.txt'))).toBe(false)
  })

  it('erro não-Error → mensagem em pt-BR nunca vazia', async () => {
    const registro = registrar()
    const deps = fakes(registro, 'python')
    deps.baixar = async () => {
      throw 'a rede caiu sem motivo legível'
    }
    const resultado = await instalar_python(deps, raiz)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) expect(resultado.erro.length).toBeGreaterThan(10)
  })

  it('deps_reais: expõe baixar/extrair/habilitar_pip/pip (requisitos e pacotes) para o servidor', () => {
    const deps = deps_reais()
    // T-2.1 (D-1): pip_instalar_pacotes entra na interface (wheel CUDA do torch).
    // comfyui-boot-pth · T-2.1: garantir_path_comfyui entra na interface (_pth).
    for (const chave of ['baixar', 'extrair', 'habilitar_pip', 'pip_instalar_requisitos', 'pip_instalar_pacotes', 'garantir_path_comfyui'] as const) {
      expect(typeof deps[chave]).toBe('function')
    }
  })
})

// D-16: as funções só CHAMAM o callback de progresso; não emitem evento (T-2).
// Um coletor guarda as fases e detalhes para inspeção — sem rede, sem download
// real: o fake de `baixar` é quem dispara `aoBaixar` no módulo.
interface FaseColetada {
  fase: 'baixando' | 'extraindo' | 'pip'
  bytes?: number
  total?: number
}

function coletar_fases(): { fases: FaseColetada[]; callback: AoProgresso } {
  const fases: FaseColetada[] = []
  const callback: AoProgresso = (fase, detalhe) => {
    fases.push({ fase, bytes: detalhe.bytes, total: detalhe.total })
  }
  return { fases, callback }
}

describe('T-1 · D-16 — callback de progresso (baixando/extraindo/pip)', () => {
  let raiz: string
  beforeEach(async () => {
    raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-progresso-'))
  })
  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true })
  })

  it('instalar_ffmpeg: baixando com percentual (bytes/total) + extraindo sem percentual', async () => {
    const registro = registrar()
    const { fases, callback } = coletar_fases()
    const deps = fakes(registro, 'ffmpeg')
    // O fake reporta o download via aoBaixar (bytes=50, total=100).
    deps.baixar = async (_url, _destino, aoBaixar) => {
      aoBaixar?.(50, 100)
    }
    const resultado = await instalar_ffmpeg(deps, raiz, callback)
    expect(resultado).toEqual({ ok: true })
    expect(fases).toEqual([
      { fase: 'baixando', bytes: 50, total: 100 },
      // extraindo é indeterminada: sem bytes/total.
      { fase: 'extraindo' },
    ])
  })

  it('instalar_ffmpeg: download indeterminístico → baixando SEM total', async () => {
    const registro = registrar()
    const { fases, callback } = coletar_fases()
    const deps = fakes(registro, 'ffmpeg')
    // Sem total: chunked, o contador só reporta bytes.
    deps.baixar = async (_url, _destino, aoBaixar) => {
      aoBaixar?.(30)
    }
    await instalar_ffmpeg(deps, raiz, callback)
    expect(fases).toEqual([
      { fase: 'baixando', bytes: 30 }, // total ausente
      { fase: 'extraindo' },
    ])
  })

  it('instalar_comfyui: fases extraindo e pip em ordem, sem percentual', async () => {
    const registro = registrar()
    const { fases, callback } = coletar_fases()
    const deps = fakes(registro, 'comfyui')
    deps.baixar = async (_url, _destino, aoBaixar) => {
      aoBaixar?.(1, 1)
    }
    await instalar_comfyui(deps, raiz, callback, perfil_fake([], null))
    // Ordem garantida: baixando → extraindo → pip.
    expect(fases.map((f) => f.fase)).toEqual(['baixando', 'extraindo', 'pip'])
    const extraindo = fases.find((f) => f.fase === 'extraindo')
    const pip = fases.find((f) => f.fase === 'pip')
    // Ambas indeterminadas: nem bytes nem total.
    expect(extraindo?.bytes).toBeUndefined()
    expect(extraindo?.total).toBeUndefined()
    expect(pip?.bytes).toBeUndefined()
    expect(pip?.total).toBeUndefined()
  })
})

// Causa raiz da bagunça de `pip-*` na raiz do projeto: o subprocesso do
// Python embutido herda o cwd do backend, e o build embeddable IGNORA
// TEMP/TMP/TMPDIR — o `tempfile` do pip cai no cwd. `opcoes_python` fixa o cwd
// no diretório do próprio Python embutido (ferramentas/python, ignorado no
// git), para onde vão os work dirs do pip; o env TEMP/TMP/TMPDIR (defesa)
// aponta pro temp do sistema. O teste prova o cwd (a correção real).
describe('opcoes_python — cwd do subprocesso fora da raiz do projeto', () => {
  it('cwd = diretório do python.exe (ferramentas/python), nunca a raiz/cwd', () => {
    const python = path.join('alvo', 'ferramentas', 'python', 'python.exe')
    const { cwd } = opcoes_python(python)
    expect(cwd).toBe(path.join('alvo', 'ferramentas', 'python'))
    expect(cwd).not.toBe(process.cwd())
  })

  it('env aponta TEMP/TMP/TMPDIR para <workspace>/tmp (criada se faltar), nunca o temp do Windows', async () => {
    const ws = await mkdtemp(path.join(os.tmpdir(), 'gangoy-ws-tmp-'))
    try {
      const { env } = opcoes_python(path.join('alvo', 'ferramentas', 'python', 'python.exe'), ws)
      const tmp = pasta_tmp(ws)
      expect(env.TEMP).toBe(tmp)
      expect(env.TMP).toBe(tmp)
      expect(env.TMPDIR).toBe(tmp)
      expect(existsSync(tmp)).toBe(true)
    } finally {
      await rm(ws, { recursive: true, force: true })
    }
  })

  it('sem workspace explícito usa o resolvedor do servidor', async () => {
    const ws = await mkdtemp(path.join(os.tmpdir(), 'gangoy-ws-tmp-'))
    definir_resolvedor_workspace(() => ws)
    try {
      const { env } = opcoes_python(path.join('alvo', 'ferramentas', 'python', 'python.exe'))
      expect(env.TEMP).toBe(pasta_tmp(ws))
    } finally {
      definir_resolvedor_workspace(null)
      await rm(ws, { recursive: true, force: true })
    }
  })
})

// Alternativa de instalação: uv (download paralelo + cache) no lugar do pip
// embutido, que travou o torch por horas. `comando_instalador` é puro (escolhe
// uv vs pip) e `localizar_uv` procura o executável no PATH sem tocar no
// ambiente global (aceita um PATH sintético).
describe('instalador uv (com fallback para o pip embutido)', () => {
  it('comando_instalador: com uv → `uv pip install --python <py> …args`', () => {
    const [exe, args] = comando_instalador('C:\\uv\\uv.exe', 'py.exe', ['-r', 'req.txt'])
    expect(exe).toBe('C:\\uv\\uv.exe')
    expect(args).toEqual(['pip', 'install', '--python', 'py.exe', '-r', 'req.txt'])
  })

  it('comando_instalador: sem uv → pip embutido com --disable-pip-version-check', () => {
    const [exe, args] = comando_instalador(null, 'py.exe', ['-r', 'req.txt'])
    expect(exe).toBe('py.exe')
    expect(args).toEqual(['-m', 'pip', 'install', '--disable-pip-version-check', '-r', 'req.txt'])
  })

  it('comando_instalador: lista de pacotes segue o mesmo padrão', () => {
    const [exe, args] = comando_instalador(null, 'py.exe', ['pacote-a', 'pacote-b'])
    expect(args).toEqual(['-m', 'pip', 'install', '--disable-pip-version-check', 'pacote-a', 'pacote-b'])
    const [exeUv, argsUv] = comando_instalador('uv.exe', 'py.exe', ['pacote-a'])
    expect(argsUv).toEqual(['pip', 'install', '--python', 'py.exe', 'pacote-a'])
    expect(exeUv).toBe('uv.exe')
  })

  it('localizar_uv: encontra uv.exe no PATH sintético e retorna null quando ausente', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'gangoy-uv-'))
    try {
      // Pasta vazia → uv não encontrado.
      expect(localizar_uv(dir)).toBeNull()
      // Cria um uv.exe vazio: existe → retornado.
      await writeFile(path.join(dir, 'uv.exe'), '')
      expect(localizar_uv(dir)).toBe(path.join(dir, 'uv.exe'))
      // PATH com duas pastas: só a segunda tem uv.exe → ela é a retornada.
      const vazio = await mkdtemp(path.join(os.tmpdir(), 'gangoy-uv-vazio-'))
      expect(localizar_uv(`${vazio};${dir}`)).toBe(path.join(dir, 'uv.exe'))
      await rm(vazio, { recursive: true, force: true })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

// corrigir-regex-pth · T-1.1: a busca do pythonXX._pth sai do processo e vira
// função pura — a regex antiga de `habilitar_pip_real` (`python\d+_\.pth`,
// sublinhado antes do ponto) nunca casava o nome real do build embeddable.
// `nome_do_pth` casa apenas `python311._pth` (ponto ANTES do sublinhado) e
// rejeita a forma errada. Testes sobre listas literais, sem filesystem.
describe('nome_do_pth — nome do pythonXX._pth no diretório', () => {
  it('casa o nome real do build embeddable (python311._pth)', () => {
    expect(nome_do_pth(['python311._pth', 'python.exe'])).toBe('python311._pth')
  })

  it('lista sem nenhum _pth → null', () => {
    expect(nome_do_pth(['python.exe', 'Lib'])).toBe(null)
  })

  it('forma errada (python311_.pth, sublinhado antes do ponto) → null', () => {
    expect(nome_do_pth(['python311_.pth'])).toBe(null)
  })
})

// comfyui-boot-pth · T-1.1: o boot do ComfyUI fora do repo exige o caminho do
// código no pythonXX._pth do Python embutido (o build embeddable não lê o
// PYTHONPATH). `editar_pth` é a função pura: acrescenta o caminho relativo
// (ex.: `..\comfyui`) preservando o CRLF do arquivo, idempotente.
describe('editar_pth — caminho do ComfyUI no pythonXX._pth', () => {
  // _pth como o build embeddable no Windows o traz: CRLF + `#import site`.
  const PTH_INICIAL = 'python311.zip\r\n.\r\nLib\\site-packages\r\n#import site\r\n'

  it('acrescenta o caminho relativo ausente preservando o CRLF', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'gangoy-pth-'))
    try {
      const pth = path.join(dir, 'python311._pth')
      await writeFile(pth, PTH_INICIAL)
      await editar_pth(dir, '..\\comfyui')
      const final = await readFile(pth, 'utf8')
      // Linha nova no fim, terminador CRLF preservado em todo o arquivo.
      expect(final).toBe('python311.zip\r\n.\r\nLib\\site-packages\r\n#import site\r\n..\\comfyui\r\n')
      // Nenhuma linha duplicada e as linhas originais intactas.
      expect(final.split('\r\n')).toContain('python311.zip')
      expect(final.split('\r\n')).toContain('#import site')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('segunda chamada com o mesmo caminho não altera o arquivo (idempotente)', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'gangoy-pth-'))
    try {
      const pth = path.join(dir, 'python311._pth')
      await writeFile(pth, PTH_INICIAL)
      await editar_pth(dir, '..\\comfyui')
      const depois_primeira = await readFile(pth, 'utf8')
      await editar_pth(dir, '..\\comfyui')
      const depois_segunda = await readFile(pth, 'utf8')
      expect(depois_segunda).toBe(depois_primeira)
      // A linha não aparece duas vezes.
      const ocorrencias = depois_segunda.split(/\r\n/).filter((l) => l.trim() === '..\\comfyui')
      expect(ocorrencias).toHaveLength(1)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('diretório sem nenhum _pth → Error em pt-BR', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'gangoy-pth-'))
    try {
      await writeFile(path.join(dir, 'python.exe'), '')
      // Vitest 5 não aceita predicado de função no toThrowError — captura a
      // rejeição e asserciona a mensagem em pt-BR citando o arquivo que
      // falta (o nome real é python311._pth: ponto ANTES do sublinhado).
      let erro: unknown
      try {
        await editar_pth(dir, '..\\comfyui')
      } catch (e) {
        erro = e
      }
      expect(erro).toBeInstanceOf(Error)
      const mensagem = (erro as Error).message
      expect(/não foi possível/i.test(mensagem)).toBe(true)
      expect(/python\d+\._pth|pythonXX\._pth/.test(mensagem)).toBe(true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

// corrigir-lora-shutdown · T-4.1 (D-4): o catch vazio do garantir_path_comfyui_real
// engolia QUALQUER erro do editar_pth (EACCES, disco cheio) e a instalação
// seguía ok sem o caminho no _pth — o ComfyUI não arrancava depois. O spec
// manda omitir a edição SOMENTE quando não há pythonXX._pth: `eh_erro_sem_pth`
// é o helper puro que reconhece exatamente esse erro, para o catch propagar os demais.
describe('eh_erro_sem_pth — só o "Nenhum pythonXX._pth" omite a edição', () => {
  it('erro do editar_pth por ausência de _pth → true', () => {
    expect(
      eh_erro_sem_pth(
        new Error('Nenhum pythonXX._pth em C:\\ferramentas\\python — não foi possível adicionar o caminho ..\\comfyui.'),
      ),
    ).toBe(true)
  })

  it('erro de permissão (EACCES) → false (a instalação precisa falhar)', () => {
    expect(eh_erro_sem_pth(new Error('EACCES: permission denied, open C:\\x._pth'))).toBe(false)
  })

  it('null e valor não-Error → false', () => {
    expect(eh_erro_sem_pth(null)).toBe(false)
    expect(eh_erro_sem_pth('texto')).toBe(false)
  })
})

// comfyui-boot-pth · T-2.1: `deps_reais().garantir_path_comfyui` resolve o
// caminho relativo e edita o pythonXX._pth da pasta IRMÃ do destino. D-4:
// sem o Python embutido a edição é OMITIDA (resolve sem erro) — a instalação
// do ComfyUI não falha por falta do Python.
describe('garantir_path_comfyui (real) — caminho do destino no _pth da pasta irmã', () => {
  // _pth como o build embeddable no Windows o traz: CRLF + `#import site`.
  const PTH_INICIAL = 'python311.zip\r\n.\r\nLib\\site-packages\r\n#import site\r\n'

  it('pasta do Python ausente → resolve sem erro e sem alterar nada', async () => {
    const raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-pth-real-'))
    try {
      const destino = path.join(raiz, 'ferramentas', 'comfyui')
      await mkdir(destino, { recursive: true })
      // Não existe ferramentas/python — a chamada deve simplesmente omitir.
      await deps_reais().garantir_path_comfyui(destino)
      expect(existsSync(path.join(raiz, 'ferramentas', 'python'))).toBe(false)
    } finally {
      await rm(raiz, { recursive: true, force: true })
    }
  })

  it('Python presente com pythonXX._pth → acrescenta o caminho relativo (..\\comfyui)', async () => {
    const raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-pth-real-'))
    try {
      const destino = path.join(raiz, 'ferramentas', 'comfyui')
      const dir_python = path.join(raiz, 'ferramentas', 'python')
      await mkdir(destino, { recursive: true })
      await mkdir(dir_python, { recursive: true })
      await writeFile(path.join(dir_python, 'python.exe'), '')
      const pth = path.join(dir_python, 'python311._pth')
      await writeFile(pth, PTH_INICIAL)
      await deps_reais().garantir_path_comfyui(destino)
      const final = await readFile(pth, 'utf8')
      // path.relative(ferramentas/python, ferramentas/comfyui) → ..\\comfyui.
      expect(final).toBe('python311.zip\r\n.\r\nLib\\site-packages\r\n#import site\r\n..\\comfyui\r\n')
    } finally {
      await rm(raiz, { recursive: true, force: true })
    }
  })

  it('Python presente mas sem nenhum _pth → resolve (omiti), não derruba a instalação', async () => {
    const raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-pth-real-'))
    try {
      const destino = path.join(raiz, 'ferramentas', 'comfyui')
      const dir_python = path.join(raiz, 'ferramentas', 'python')
      await mkdir(destino, { recursive: true })
      await mkdir(dir_python, { recursive: true })
      await writeFile(path.join(dir_python, 'python.exe'), '')
      // Sem pythonXX._pth: editar_pth lançaria — a implementação real omite.
      await deps_reais().garantir_path_comfyui(destino)
      expect(existsSync(path.join(dir_python, 'python311._pth'))).toBe(false)
    } finally {
      await rm(raiz, { recursive: true, force: true })
    }
  })
})

describe('baixar_real: opções', () => {
  it('aceita { timeout_ms } opcional como 4º parâmetro', async () => {
    const http = await import('node:http')
    const servidor = http.createServer((_req, res) => { res.end('abc') })
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r))
    const porta = (servidor.address() as { port: number }).port
    const pasta = await mkdtemp(path.join(os.tmpdir(), 'baixar-'))
    try {
      const destino = path.join(pasta, 'a.bin')
      await deps_reais().baixar(`http://127.0.0.1:${porta}/a`, destino, undefined, { timeout_ms: 5000 })
      expect((await readFile(destino)).toString()).toBe('abc')
    } finally {
      servidor.close()
      await rm(pasta, { recursive: true, force: true })
    }
  })

  // kits-e-motores · 5.1: o fetch (undici) do Node 26 baixava ~1 MB/s no Windows; o https nativo, ~40 MB/s.
  async function com_servidor(trata: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, porta: number) => void, corpo: (base: string, pasta: string) => Promise<void>) {
    const http = await import('node:http')
    let porta = 0
    const servidor = http.createServer((req, res) => trata(req, res, porta))
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r))
    porta = (servidor.address() as { port: number }).port
    const pasta = await mkdtemp(path.join(os.tmpdir(), 'baixar-'))
    try {
      await corpo(`http://127.0.0.1:${porta}`, pasta)
    } finally {
      servidor.closeAllConnections()
      servidor.close()
      await rm(pasta, { recursive: true, force: true })
    }
  }

  it('segue redirecionamento e informa o progresso com o total', async () => {
    const dados = Buffer.alloc(300_000, 7)
    await com_servidor((req, res, porta) => {
      if (req.url === '/a') { res.writeHead(302, { location: `http://127.0.0.1:${porta}/b` }); res.end(); return }
      res.writeHead(200, { 'content-length': String(dados.length) }); res.end(dados)
    }, async (base, pasta) => {
      const destino = path.join(pasta, 'a.bin')
      const vistos: Array<[number, number | undefined]> = []
      await deps_reais().baixar(`${base}/a`, destino, (b, t) => vistos.push([b, t]))
      expect((await readFile(destino)).length).toBe(dados.length)
      expect(vistos.at(-1)).toEqual([dados.length, dados.length])
    })
  })

  it('HTTP de erro vira mensagem em pt-BR e não deixa o download pela metade', async () => {
    await com_servidor((_req, res) => { res.writeHead(404); res.end('não') }, async (base, pasta) => {
      await expect(deps_reais().baixar(`${base}/x`, path.join(pasta, 'x.bin'))).rejects.toThrow(/HTTP 404.*Verifique a rede/)
    })
  })

  it('estoura o timeout quando o servidor para de mandar dados', async () => {
    await com_servidor((_req, res) => { res.writeHead(200, { 'content-length': '10' }); res.write('ab') }, async (base, pasta) => {
      await expect(deps_reais().baixar(`${base}/t`, path.join(pasta, 't.bin'), undefined, { timeout_ms: 300 })).rejects.toThrow()
    })
  })
})

// permissoes-ferramentas · 6.2 (D10): atualizar o ComfyUI preserva os dados do usuário.
describe('permissoes-ferramentas 6.2 — atualizar o ComfyUI', () => {
  let raiz: string
  beforeEach(async () => {
    raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-atualizar-comfy-'))
  })
  afterEach(async () => {
    await rm(raiz, { recursive: true, force: true })
  })

  it('preserva models/, custom_nodes/, input/ e output/ e troca o resto do código', async () => {
    const destino = path.join(raiz, 'ferramentas', 'comfyui')
    for (const [sub, arq] of [['models', 'meu.safetensors'], ['custom_nodes', 'meu_no.py'], ['input', 'a.png'], ['output', 'b.mp4']]) {
      await mkdir(path.join(destino, sub), { recursive: true })
      await writeFile(path.join(destino, sub, arq), 'do-usuario')
    }
    await writeFile(path.join(destino, 'requirements.txt'), 'antigo\n')
    await writeFile(path.join(destino, 'velho.py'), 'removido')

    const registro = registrar()
    const base = fakes(registro, 'comfyui')
    const deps: DepsInstalarFerramentas = {
      ...base,
      extrair: async (arquivo, dest) => {
        await base.extrair(arquivo, dest)
        // o zip novo também traz models/ de exemplo, que NÃO deve sobrescrever o do usuário
        await mkdir(path.join(dest, 'ComfyUI-master', 'models'), { recursive: true })
        await writeFile(path.join(dest, 'ComfyUI-master', 'models', 'do_zip.txt'), 'zip')
        await writeFile(path.join(dest, 'ComfyUI-master', 'main.py'), 'novo')
      },
    }
    const r = await instalar_comfyui(deps, raiz, undefined, perfil_fake([], null), { atualizar: true })
    expect(r).toEqual({ ok: true })

    for (const [sub, arq] of [['models', 'meu.safetensors'], ['custom_nodes', 'meu_no.py'], ['input', 'a.png'], ['output', 'b.mp4']]) {
      expect(await readFile(path.join(destino, sub, arq), 'utf8')).toBe('do-usuario')
    }
    expect(existsSync(path.join(destino, 'models', 'do_zip.txt'))).toBe(false)
    expect(await readFile(path.join(destino, 'requirements.txt'), 'utf8')).toBe('torch\n')
    expect(await readFile(path.join(destino, 'main.py'), 'utf8')).toBe('novo')
    expect(existsSync(path.join(destino, 'velho.py'))).toBe(false)
    expect(existsSync(path.join(destino, 'ComfyUI-master'))).toBe(false)
    expect(existsSync(path.join(destino, '_atualizacao'))).toBe(false)
    expect(registro.requisitos).toHaveLength(1)
  })
})
