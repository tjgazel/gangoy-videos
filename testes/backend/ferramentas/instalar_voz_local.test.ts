// vozes-gratis 2.6 · Instalação do VoxCPM2 e do transcritor (design D1 e prova
// de conceito 1.1). Executor de comandos falso: nada de pip real, Python real
// nem rede. Cobre a receita (--target, --no-deps, extra-index-url, -r do
// arquivo fixado), "nenhum pip sem --target" e a idempotência por etapa.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  caminhos_voz_local,
  instalar_voz_local,
  INDICE_TORCH_CU134,
  type DepsVozLocal,
} from '../../../backend/ferramentas/instalar_voz_local'

const RAIZ = path.join('C:', 'app', 'ferramentas')
const PYTHON = path.join(RAIZ, 'python', 'python.exe')
const C = caminhos_voz_local(RAIZ, PYTHON)

interface Comando { exe: string; args: readonly string[] }

// Executor falso: registra os comandos e "instala" (os marcadores passam a
// existir), para a segunda chamada ser no-op.
function deps_falsas(inicial: { pacotes?: boolean; modelo?: boolean; whisper?: boolean } = {}) {
  const estado = { pacotes: false, modelo: false, whisper: false, ...inicial }
  const comandos: Comando[] = []
  const deps: DepsVozLocal = {
    executar: async (exe, args) => {
      comandos.push({ exe, args })
      const texto = args.join(' ')
      if (args.includes('pip')) estado.pacotes = true
      else if (texto.includes('openbmb/VoxCPM2')) estado.modelo = true
      else if (texto.includes('Systran/faster-whisper-small')) estado.whisper = true
    },
    checar_python: async (codigo) => {
      if (codigo.includes('voxcpm')) return estado.pacotes ? 0 : 1
      if (codigo.includes('faster_whisper')) return estado.pacotes ? 0 : 1
      return 1
    },
    existe: (caminho) =>
      (caminho === C.marcador_modelo && estado.modelo) || (caminho === C.marcador_whisper && estado.whisper),
    listar_gpus: () => [{ nome: 'RTX', vram_total_gb: 16, vram_livre_gb: 15 }],
  }
  return { deps, comandos }
}

function pips(comandos: readonly Comando[]): Comando[] {
  return comandos.filter((c) => c.args.includes('pip') || c.exe.toLowerCase().includes('pip'))
}

describe('vozes-gratis 2.6 — instalar_voz_local', () => {
  it('segue a receita da 1.1: pip --no-deps --target <site> --extra-index-url cu134 -r requisitos', async () => {
    const { deps, comandos } = deps_falsas()
    const r = await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: true })
    expect(r).toEqual({ ok: true })
    const [pip] = pips(comandos)
    expect(pip.exe).toBe(PYTHON)
    expect(pip.args.slice(0, 3)).toEqual(['-m', 'pip', 'install'])
    expect(pip.args).toContain('--no-deps')
    expect(pip.args[pip.args.indexOf('--target') + 1]).toBe(C.site)
    expect(pip.args[pip.args.indexOf('--extra-index-url') + 1]).toBe(INDICE_TORCH_CU134)
    expect(INDICE_TORCH_CU134).toBe('https://download.pytorch.org/whl/cu134')
    expect(pip.args[pip.args.indexOf('-r') + 1]).toBe(path.join(RAIZ, 'tts', 'voz_local_requisitos.txt'))
    expect(C.site).toBe(path.join(RAIZ, 'voz_local', 'site'))
  })

  it('nenhum pip roda sem --target e nenhum comando cita o torch', async () => {
    const { deps, comandos } = deps_falsas()
    await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: true })
    expect(pips(comandos).length).toBe(1)
    for (const c of pips(comandos)) expect(c.args).toContain('--target')
    for (const c of comandos) expect(c.args.join(' ')).not.toMatch(/\btorch(==|\s|$)/)
  })

  it('o arquivo de requisitos fixa tudo com == e não traz o torch', () => {
    const linhas = readFileSync(path.join('ferramentas', 'tts', 'voz_local_requisitos.txt'), 'utf8')
      .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    expect(linhas.length).toBeGreaterThan(10)
    for (const l of linhas) expect(l).toMatch(/^[A-Za-z0-9_.\-[\]]+==\S+$/)
    expect(linhas.some((l) => /^torch==/i.test(l))).toBe(false)
    expect(linhas).toContain('voxcpm==2.0.3')
    expect(linhas).toContain('faster-whisper==1.2.1')
  })

  it('baixa o modelo VoxCPM2 e o whisper small com snapshot_download, pondo o site no sys.path', async () => {
    const { deps, comandos } = deps_falsas()
    await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: true })
    const downloads = comandos.filter((c) => c.args[0] === '-c')
    expect(downloads).toHaveLength(2)
    const [modelo, whisper] = downloads.map((c) => c.args[1])
    for (const codigo of [modelo, whisper]) {
      expect(codigo.indexOf('sys.path.insert(0,')).toBeGreaterThanOrEqual(0)
      expect(codigo.indexOf('sys.path.insert(0,')).toBeLessThan(codigo.indexOf('snapshot_download'))
      expect(codigo).toContain(JSON.stringify(C.site))
    }
    expect(modelo).toContain("'openbmb/VoxCPM2'")
    expect(modelo).toContain(JSON.stringify(C.modelo))
    expect(whisper).toContain("'Systran/faster-whisper-small'")
    expect(whisper).toContain(JSON.stringify(C.whisper))
    for (const c of downloads) expect(c.exe).toBe(PYTHON)
  })

  it('só o transcritor: pip + whisper, sem o modelo VoxCPM2', async () => {
    const { deps, comandos } = deps_falsas()
    await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: false })
    const texto = comandos.map((c) => c.args.join(' ')).join('\n')
    expect(texto).not.toContain('openbmb/VoxCPM2')
    expect(texto).toContain('Systran/faster-whisper-small')
  })

  it('idempotente: a segunda chamada não roda comando nenhum', async () => {
    const { deps, comandos } = deps_falsas()
    await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: true })
    const antes = comandos.length
    expect(await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: true })).toEqual({ ok: true })
    expect(comandos.length).toBe(antes)
  })

  it('falha vira { ok:false, erro } em pt-BR, sem seguir para as etapas seguintes', async () => {
    const { deps, comandos } = deps_falsas()
    deps.executar = async (exe, args) => {
      comandos.push({ exe, args })
      throw new Error('pip falhou (código 1).')
    }
    const r = await instalar_voz_local(deps, { caminhos: C, modelo_voxcpm: true })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erro).toContain('pip falhou')
    expect(comandos).toHaveLength(1)
  })
})
