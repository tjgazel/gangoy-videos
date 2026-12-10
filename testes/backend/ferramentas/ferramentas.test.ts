// F0 · T-11 · Painel de ferramentas (C-5, lado [T]) + T-2 · instalar-ferramentas:
//  - verificador_detecta_ffmpeg: probe presente → estado `ok` com o local;
//    ausente → `ausente` com orientação em pt-BR
//  - acao_instalar_idempotente: instalar duas vezes (ferramenta presente nas
//    duas) → mesmo resultado, estado `ok` (ação em nada)
//  - falha_registra_mensagem: download falhando → `falha` com mensagem em pt-BR
//  - ollama detectado pelo serviço local respondendo; sem serviço → `ausente`
//  - T-2: o "instalar" de ffmpeg/Python/ComfyUI baixa de verdade em
//    ferramentas/ (fake de DepsInstalarFerramentas num tempdir, decisões
//    D-10 a D-14); repetir com a ferramenta presente → no-op `ok` sem novo
//    download; o Ollama é no-op de verificação (mensagem D-6, sem baixar nada)
//  - T-2 · D-17: progresso ao vivo no SSE — emissor fake recebe
//    `ferramenta_progresso` com `baixando` (bytes/total) e a função só
//    resolve no fim da instalação (evento de progresso no SSE)
// Probes e instalador são injetados (fakes): nada de tocar binário real nem
// rede local — só o layout de extração roda sobre um diretório temporário.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  instalar_ferramenta,
  verificar_ferramenta,
  type ProbesFerramentas,
} from '../../../backend/ferramentas/ferramentas'
import {
  URL_COMFYUI,
  URL_FFMPEG,
  URL_PYTHON_EMBED,
  type DepsInstalarFerramentas,
} from '../../../backend/ferramentas/instalar_ferramentas'

function probes_fixas(
  ffmpeg: string | null,
  ollama: string | null,
  python: string | null,
  comfyui = false, // F2 · T-4 · probe de saúde do ComfyUI (presente/ausente)
  comfyui_repo = false, // T-2 · repo extraído em ferramentas/comfyui/ (idempotência)
  comfyui_deps = false, // T-2 · dependências importáveis no Python embutido
  comfyui_torch_cuda = false, // ativar-cuda-gpu · T-3.1 · torch com CUDA disponível
): ProbesFerramentas {
  return {
    ffmpeg_binario: () => ffmpeg,
    ollama_version: async () => ollama,
    python_binario: () => python,
    comfyui_saude: async () => comfyui,
    comfyui_repo_presente: async () => comfyui_repo,
    comfyui_deps_ok: async () => comfyui_deps,
    comfyui_torch_cuda: async () => comfyui_torch_cuda, // ativar-cuda-gpu · T-3.1
  }
}

describe('F0 T-11 — ferramentas (C-5)', () => {
  it('verificador_detecta_ffmpeg: presente → ok com o local; ausente → orientado em pt-BR', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas('C:\\ferramentas\\ffmpeg\\ffmpeg.exe', null, null),
      'ffmpeg',
    )
    expect(presente).not.toBeNull()
    expect(presente?.estado).toBe('ok')
    expect(presente?.mensagem).toContain('ffmpeg.exe')

    const ausente = await verificar_ferramenta(probes_fixas(null, null, null), 'ffmpeg')
    expect(ausente?.estado).toBe('ausente')
    // Falha precisa dar mensagem útil em pt-BR (nunca string vazia).
    expect(ausente?.mensagem.length).toBeGreaterThan(15)
  })

  it('acao_instalar_idempotente: rodar duas vezes → mesmo resultado, estado ok', async () => {
    const probes = probes_fixas('C:\\ferramentas\\ffmpeg\\ffmpeg.exe', 'v0.6.0', null)
    const primeira = await instalar_ferramenta(probes, 'ffmpeg')
    const segunda = await instalar_ferramenta(probes, 'ffmpeg')
    expect(primeira?.estado).toBe('ok')
    expect(segunda).toEqual(primeira)
  })

  it('falha_registra_mensagem: download falhando → falha com a mensagem em pt-BR', async () => {
    const { deps } = fakes_instalacao('ffmpeg')
    deps.baixar = async () => {
      throw new Error('rede fora do ar: URL indisponível no gyan.dev')
    }
    const ffmpeg_falha = await instalar_ferramenta(
      probes_fixas(null, 'v0.6.0', null),
      'ffmpeg', deps,
    )
    expect(ffmpeg_falha?.estado).toBe('falha')
    expect(ffmpeg_falha?.mensagem).toContain('ffmpeg')
    expect(ffmpeg_falha?.mensagem).toContain('rede fora do ar')
  })

  it('ollama: serviço local respondendo → ok com versão; mudo → ausente com orientação', async () => {
    const responde = await verificar_ferramenta(probes_fixas(null, 'v0.6.0', null), 'ollama')
    expect(responde?.estado).toBe('ok')
    expect(responde?.versao).toBe('v0.6.0')

    const mudo = await verificar_ferramenta(probes_fixas(null, null, null), 'ollama')
    expect(mudo?.estado).toBe('ausente')
    expect(mudo?.mensagem).toContain('Ollama')
  })

  it('python embutido: presente em ferramentas/python/ → ok; ausente → orienta o botão "Instalar" (D-4)', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas(null, null, 'C:\\ferramentas\\python\\python.exe'),
      'python',
    )
    expect(presente?.estado).toBe('ok')
    expect(presente?.mensagem).toContain('python.exe')

    const ausente = await verificar_ferramenta(probes_fixas(null, null, null), 'python')
    expect(ausente?.estado).toBe('ausente')
    expect(ausente?.mensagem).toContain('ferramentas/python')
  })

  it('nome desconhecido → null (a rota devolve 404)', async () => {
    const probes = probes_fixas(null, null, null)
    await expect(verificar_ferramenta(probes, 'gpt' as never)).resolves.toBeNull()
    await expect(instalar_ferramenta(probes, 'gpt' as never)).resolves.toBeNull()
  })
})

// F2 T-4 · auto-abrir-comfyui (D-1/D-7): o chip do painel passa a verificar a
// INSTALAÇÃO (repo + dependências), não a execução; a execução é reportada à
// parte na mensagem. Sem GPU utilizável, o app não inicia o ComfyUI (D-7) —
// isso é explicado no texto estático, sem probe novo de GPU.
describe('F2 T-4 — ComfyUI no painel (auto-abrir-comfyui: chip = instalação, não execução)', () => {
  it('instalado (repo + deps ok), porta sem responder → ok com mensagem sobre o boot (D-1)', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas(null, null, null, false, true, true),
      'comfyui',
    )
    expect(presente, 'ComfyUI deve aparecer no painel').not.toBeNull()
    expect(presente?.estado).toBe('ok')
    expect(presente?.mensagem).toContain('carregamento') // boot ao carregar o app (D-1)
  })

  it('instalado e respondendo em :8188 → ok com mensagem informando a porta', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas(null, null, null, true, true, true),
      'comfyui',
    )
    expect(presente?.estado).toBe('ok')
    expect(presente?.mensagem).toContain('127.0.0.1:8188')
  })

  it('repo ausente (mesmo com porta respondendo) → ausente; a porta não manda mais no chip', async () => {
    const ausente = await verificar_ferramenta(
      probes_fixas(null, null, null, true, false, false),
      'comfyui',
    )
    expect(ausente?.estado).toBe('ausente')
    expect(ausente?.mensagem).toContain('Instalar')
    expect(ausente?.mensagem).toContain('carregar') // boot automático ao carregar o app (D-1)
  })

  it('repo ok, dependências faltando → ausente orientando o botão "Instalar"', async () => {
    const ausente = await verificar_ferramenta(
      probes_fixas(null, null, null, false, true, false),
      'comfyui',
    )
    expect(ausente?.estado).toBe('ausente')
    expect(ausente?.mensagem).toContain('Instalar')
  })
})

// ativar-cuda-gpu · T-3.1: o painel passa a indicar, à parte do chip de
// instalação, se o torch ativo do ComfyUI usa CUDA. O chip CUDA só aparece
// quando `torch_cuda !== null` — para ComfyUI não instalado (ou qualquer outra
// ferramenta) o campo é null.
describe('ativar-cuda-gpu · T-3.1 — chip de CUDA do torch do ComfyUI no painel', () => {
  it('instalado (repo + deps), torch com CUDA disponível → ok com torch_cuda === true', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas(null, null, null, false, true, true, true),
      'comfyui',
    )
    expect(presente, 'ComfyUI deve aparecer no painel').not.toBeNull()
    expect(presente?.estado).toBe('ok')
    expect(presente?.torch_cuda).toBe(true)
  })

  it('instalado e respondendo em :8188, torch com CUDA → ok com torch_cuda === true', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas(null, null, null, true, true, true, true),
      'comfyui',
    )
    expect(presente?.estado).toBe('ok')
    expect(presente?.mensagem).toContain('127.0.0.1:8188')
    expect(presente?.torch_cuda).toBe(true)
  })

  it('instalado, torch sem CUDA → ok com torch_cuda === false (chip "desativado")', async () => {
    const presente = await verificar_ferramenta(
      probes_fixas(null, null, null, false, true, true, false),
      'comfyui',
    )
    expect(presente?.estado).toBe('ok')
    expect(presente?.torch_cuda).toBe(false)
  })

  it('repo ausente → ausente com torch_cuda === null (chip CUDA não exibido)', async () => {
    const ausente = await verificar_ferramenta(
      probes_fixas(null, null, null, false, false, false),
      'comfyui',
    )
    expect(ausente?.estado).toBe('ausente')
    expect(ausente?.torch_cuda).toBeNull()
  })

  it('outras ferramentas (ffmpeg ok) → torch_cuda === null (sem indicação de CUDA)', async () => {
    const ffmpeg = await verificar_ferramenta(
      probes_fixas('C:\\ferramentas\\ffmpeg\\ffmpeg.exe', null, null),
      'ffmpeg',
    )
    expect(ffmpeg?.estado).toBe('ok')
    expect(ffmpeg?.torch_cuda).toBeNull()
  })
})

// T-2 · instalar-ferramentas: fake de DepsInstalarFerramentas (mesma técnica
// de testes/instalar_ferramentas.test.ts): registra cada chamada e simula o
// layout que cada zip real produziria no tempdir. Sem rede, sem tar, sem pip.
interface RegistroInstalacao {
  baixados: string[]
  extraidos: string[]
  habilitacoes: string[]
  requisitos: { arquivo: string; python: string }[]
}

function fakes_instalacao(ferramenta: 'ffmpeg' | 'python' | 'comfyui'): {
  deps: DepsInstalarFerramentas
  registro: RegistroInstalacao
} {
  const registro: RegistroInstalacao = { baixados: [], extraidos: [], habilitacoes: [], requisitos: [] }
  const deps: DepsInstalarFerramentas = {
    baixar: async (url, destino, aoBaixar) => {
      registro.baixados.push(url)
      await mkdir(path.dirname(destino), { recursive: true })
      await writeFile(destino, Buffer.alloc(0))
      // T-2 · D-16/D-17 · o download reporta progresso ao callback (fake).
      aoBaixar?.(50, 100)
    },
    extrair: async (arquivo, destino) => {
      registro.extraidos.push(arquivo)
      if (ferramenta === 'ffmpeg') {
        // gyan.dev: zip extrai em pasta versionada com bin/ dentro.
        await mkdir(path.join(destino, 'ffmpeg-release-essentials', 'bin'), { recursive: true })
        await writeFile(path.join(destino, 'ffmpeg-release-essentials', 'bin', 'ffmpeg.exe'), Buffer.alloc(0))
      } else if (ferramenta === 'python') {
        // python.org: zip extrai flat (python.exe direto no destino).
        await writeFile(path.join(destino, 'python.exe'), Buffer.alloc(0))
      } else {
        // GitHub: zip do repo extrai em ComfyUI-master/.
        await mkdir(path.join(destino, 'ComfyUI-master'), { recursive: true })
        await writeFile(path.join(destino, 'ComfyUI-master', 'requirements.txt'), 'torch\n')
      }
    },
    habilitar_pip: async (diretorio) => {
      registro.habilitacoes.push(diretorio)
    },
    // ativar-cuda-gpu · T-2.1 (D-1): novo método da interface. Aqui é no-op —
    // os probes checam o layout do ComfyUI, não o build do torch.
    pip_instalar_pacotes: async () => {},
    // comfyui-boot-pth · T-2.1 (D-4): novo método da interface. Aqui é no-op —
    // os probes checam o layout do ComfyUI, não o _pth do Python.
    garantir_path_comfyui: async () => {},
    pip_instalar_requisitos: async (arquivo, python) => {
      registro.requisitos.push({ arquivo, python })
    },
  }
  return { deps, registro }
}

// Probes que leem o layout do tempdir: após o "instalar", o probe vê a
// ferramenta presente (idempotência da segunda ação).
function probes_layout(raiz: string, ollama: string | null = null): ProbesFerramentas {
  const ffmpeg = path.join(raiz, 'ferramentas', 'ffmpeg', 'bin', 'ffmpeg.exe')
  const python = path.join(raiz, 'ferramentas', 'python', 'python.exe')
  const comfyui = path.join(raiz, 'ferramentas', 'comfyui')
  return {
    ffmpeg_binario: () => (existsSync(ffmpeg) ? ffmpeg : null),
    ollama_version: async () => ollama,
    python_binario: () => (existsSync(python) ? python : null),
    // O repositório instalado não abre a porta 8188 (o app não inicia o ComfyUI).
    comfyui_saude: async () => false,
    // D-13: presença p/ idempotência = repo extraído, não a porta.
    comfyui_repo_presente: async () =>
      existsSync(path.join(comfyui, 'requirements.txt')) || existsSync(path.join(comfyui, 'main.py')),
    // A instalação fake deixa o repo no disco; as dependências acompanham o repo
    // (checar deps de verdade exigiria o Python embutido, fora do escopo do fake).
    comfyui_deps_ok: async () =>
      existsSync(path.join(comfyui, 'requirements.txt')) || existsSync(path.join(comfyui, 'main.py')),
    // ativar-cuda-gpu · T-3.1: o fake de layout não checa o torch real.
    comfyui_torch_cuda: async () => false,
  }
}

describe('T-2 — instalar-ferramentas: ações instalar de verdade no painel', () => {
  let raiz: string
  const cwd_anterior = process.cwd()
  beforeEach(async () => {
    raiz = await mkdtemp(path.join(os.tmpdir(), 'gangoy-painel-'))
    // O instalador da T-1 escreve em process.cwd() por padrão — aponto a raiz
    // do app para o tempdir (o vitest isola testes por arquivo).
    process.chdir(raiz)
  })
  afterEach(async () => {
    process.chdir(cwd_anterior)
    await rm(raiz, { recursive: true, force: true })
  })

  it('ffmpeg ausente → instala de verdade: ok com o caminho relativo em ferramentas/', async () => {
    const { deps, registro } = fakes_instalacao('ffmpeg')
    const instalado = await instalar_ferramenta(probes_layout(raiz), 'ffmpeg', deps)
    expect(instalado?.estado).toBe('ok')
    // D-10: a URL vem da fonte única do módulo T-1.
    expect(registro.baixados).toEqual([URL_FFMPEG])
    // D-11: o bin/ normalizado (aceito pelo probe) aparece como caminho relativo.
    const mensagem = (instalado?.mensagem ?? '').replace(/\\/g, '/')
    expect(mensagem).toContain('ferramentas/ffmpeg/bin/ffmpeg.exe')
  })

  it('python ausente → instala de verdade: ok com o caminho relativo e pip habilitado', async () => {
    const { deps, registro } = fakes_instalacao('python')
    const instalado = await instalar_ferramenta(probes_layout(raiz), 'python', deps)
    expect(instalado?.estado).toBe('ok')
    expect(registro.baixados).toEqual([URL_PYTHON_EMBED])
    // D-12: o pip é habilitado no diretório do Python embutido.
    expect(registro.habilitacoes).toEqual([path.join(raiz, 'ferramentas', 'python')])
    const mensagem = (instalado?.mensagem ?? '').replace(/\\/g, '/')
    expect(mensagem).toContain('ferramentas/python/python.exe')
  })

  it('comfyui ausente → instala de verdade: ok com repo + dependências no fake', async () => {
    const { deps, registro } = fakes_instalacao('comfyui')
    const instalado = await instalar_ferramenta(probes_layout(raiz), 'comfyui', deps)
    expect(instalado?.estado).toBe('ok')
    expect(instalado?.mensagem).toContain('ComfyUI')
    // D-13: repo baixado + `pip install -r requirements.txt` no Python embutido.
    expect(registro.baixados).toEqual([URL_COMFYUI])
    expect(registro.requisitos).toHaveLength(1)
  })

  it('repetir com a ferramenta presente → mesmo ok (idempotente), sem novo download', async () => {
    const { deps, registro } = fakes_instalacao('ffmpeg')
    const probes = probes_layout(raiz)
    const primeira = await instalar_ferramenta(probes, 'ffmpeg', deps)
    expect(primeira?.estado).toBe('ok')
    const segunda = await instalar_ferramenta(probes, 'ffmpeg', deps)
    expect(segunda?.estado).toBe('ok')
    // O download e a extração acontecem só na primeira vez.
    expect(registro.baixados).toHaveLength(1)
    expect(registro.extraidos).toHaveLength(1)
  })

  it('comfyui presente (repo extraído) → no-op ok, sem baixar de novo nem repetir o pip', async () => {
    const { deps, registro } = fakes_instalacao('comfyui')
    const probes = probes_layout(raiz)
    await instalar_ferramenta(probes, 'comfyui', deps)
    const segunda = await instalar_ferramenta(probes, 'comfyui', deps)
    expect(segunda?.estado).toBe('ok')
    expect(registro.baixados).toHaveLength(1)
    // Presença = repo no disco (requirements.txt), não a porta 8188.
    expect(registro.requisitos).toHaveLength(1)
  })

  it('comfyui: repo presente mas dependências ausentes (instalação interrompida) → reinstala de verdade', async () => {
    const { deps, registro } = fakes_instalacao('comfyui')
    // O repo está no disco, mas as dependências não são importáveis no Python
    // embutido (o pip/uv falhou no meio): o no-op não pode valer.
    const probes = probes_fixas(null, null, null, false, true, false)
    const resultado = await instalar_ferramenta(probes, 'comfyui', deps)
    expect(resultado?.estado).toBe('ok')
    expect(registro.baixados).toEqual([URL_COMFYUI])
    expect(registro.requisitos).toHaveLength(1)
  })

  it('comfyui: repo + dependências presentes → no-op ok, sem download nem pip', async () => {
    const { deps, registro } = fakes_instalacao('comfyui')
    const probes = probes_fixas(null, null, null, false, true, true)
    const resultado = await instalar_ferramenta(probes, 'comfyui', deps)
    expect(resultado?.estado).toBe('ok')
    expect(registro.baixados).toHaveLength(0)
    expect(registro.requisitos).toHaveLength(0)
  })

  it('ollama → no-op de verificação (mensagem D-6), sem download nem extração', async () => {
    const { deps, registro } = fakes_instalacao('ffmpeg') // não pode ser chamado
    // Respondendo: o estado de verificação é "ok", mas nada é instalado (D-6/D-14).
    const responde = await instalar_ferramenta(probes_layout(raiz, 'v0.6.0'), 'ollama', deps)
    expect(responde?.estado).toBe('ok')
    expect(responde?.versao).toBe('v0.6.0')
    expect(responde?.mensagem).toContain('Ollama')
    expect(responde?.mensagem).toContain('D-6')
    // Mudo: o no-op relê o estado "ausente" com a mesma orientação D-6.
    const mudo = await instalar_ferramenta(probes_layout(raiz), 'ollama', deps)
    expect(mudo?.estado).toBe('ausente')
    expect(mudo?.mensagem).toContain('D-6')
    expect(registro.baixados).toHaveLength(0)
    expect(registro.extraidos).toHaveLength(0)
  })

  it('falha de download → estado falha com a mensagem em pt-BR (sem quebrar o app)', async () => {
    const { deps } = fakes_instalacao('ffmpeg')
    deps.baixar = async () => {
      throw new Error('rede fora do ar: URL indisponível no gyan.dev')
    }
    const falhou = await instalar_ferramenta(probes_layout(raiz), 'ffmpeg', deps)
    expect(falhou?.estado).toBe('falha')
    expect(falhou?.mensagem).toContain('rede fora do ar')
    expect(falhou?.mensagem.length).toBeGreaterThan(15)
  })

  it('evento de progresso no SSE: baixar reporta → emissor recebe ferramenta_progresso e só resolve no fim (D-17)', async () => {
    const { deps } = fakes_instalacao('ffmpeg')
    // Emissor fake: grava os eventos exatamente como o servidor emitiria (evento D-17).
    const eventos: Array<{ tipo: string; dados: Record<string, unknown> }> = []
    const aoProgresso = (fase: string, detalhe: { bytes?: number; total?: number }): void => {
      eventos.push({
        tipo: 'ferramenta_progresso',
        dados: { nome: 'ffmpeg', fase, bytes: detalhe.bytes, total: detalhe.total },
      })
    }
    // ffmpeg ausente no probe → força o caminho de instalar; a função só resolve no fim.
    const instalado = await instalar_ferramenta(probes_layout(raiz), 'ffmpeg', deps, aoProgresso)
    // A instalação termina em `ok` (comportamento existente não muda).
    expect(instalado?.estado).toBe('ok')
    // O download reportou 50 de 100 bytes na fase `baixando`.
    const baixando = eventos.find((e) => e.dados.fase === 'baixando')
    expect(baixando?.dados.bytes).toBe(50)
    expect(baixando?.dados.total).toBe(100)
    // A fase `extraindo` (indeterminística) vem depois: o POST só responde ao fim, não após o download.
    expect(eventos.find((e) => e.dados.fase === 'extraindo')).toBeDefined()
  })
})

// kits-e-motores · 3.3 · O chip do ComfyUI detalha a detecção por placa.
describe('kits-e-motores 3.3 — ComfyUI no painel por placa', () => {
  it('placa 0 respondendo e 1 parada → ok, mensagem "Ativo na placa 0; parado na placa 1"', async () => {
    const probes = {
      ...probes_fixas(null, null, null, false, true, true),
      comfyui_saude_placas: async () => ({
        geral: 'presente' as const,
        placas: [
          { placa: '0', porta: 1, status: 'presente' as const },
          { placa: '1', porta: 2, status: 'ausente' as const },
        ],
      }),
    }
    const r = await verificar_ferramenta(probes, 'comfyui')
    expect(r?.estado).toBe('ok')
    expect(r?.mensagem).toContain('respondendo')
    expect(r?.mensagem).toContain('Ativo na placa 0; parado na placa 1')
  })

  it('nenhuma placa respondendo → mensagem de pronto para iniciar, com o detalhe "parado nas placas 0, 1"', async () => {
    const probes = {
      ...probes_fixas(null, null, null, true, true, true), // o booleano antigo é ignorado quando há detalhe
      comfyui_saude_placas: async () => ({
        geral: 'ausente' as const,
        placas: [
          { placa: '0', porta: 1, status: 'ausente' as const },
          { placa: '1', porta: 2, status: 'ausente' as const },
        ],
      }),
    }
    const r = await verificar_ferramenta(probes, 'comfyui')
    expect(r?.mensagem).toContain('carregamento')
    expect(r?.mensagem).toContain('Parado nas placas 0, 1')
  })
})
