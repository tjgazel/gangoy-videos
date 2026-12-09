// permissao-na-origem · 1.1 e 1.3 · Checagem única de gravação e erro de permissão (executor falso).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import {
  criar_verificador_permissoes,
  eh_falha_de_permissao,
  erro_de_permissao,
  verificar_gravacao,
  type DepsPermissoes,
  type SaidaExecucao,
} from '../../../backend/nucleo/permissoes'

let ws: string
beforeEach(() => {
  ws = mkdtempSync(path.join(tmpdir(), 'gangoy-perm-'))
})
afterEach(() => {
  rmSync(ws, { recursive: true, force: true })
})

const PASTA_APP = path.join('C:', 'app')

type Resposta = (binario: string, args: string[]) => SaidaExecucao | Promise<SaidaExecucao>

function criar_deps(resposta: Resposta, extra: Partial<DepsPermissoes> = {}) {
  const chamadas: { binario: string; args: string[] }[] = []
  const deps: DepsPermissoes = {
    plataforma: 'win32',
    pasta_app: PASTA_APP,
    binarios: () => ({ ffmpeg: 'ffmpeg.exe', python: 'python.exe' }),
    executar: async (binario, args) => {
      chamadas.push({ binario, args })
      return resposta(binario, args)
    },
    ...extra,
  }
  return { deps, chamadas }
}

// Fake que "grava" o arquivo de teste (último arg do ffmpeg; no Python o caminho está no código).
function gravar(binario: string, args: string[]): SaidaExecucao {
  const alvo = binario === 'ffmpeg.exe' ? args[args.length - 1] : /open\(r'([^']+)'/.exec(args[1])![1]
  writeFileSync(alvo, 'x')
  return { codigo: 0, saida: '' }
}

describe('eh_falha_de_permissao', () => {
  it('reconhece os textos e o código -13', () => {
    expect(eh_falha_de_permissao(1, 'x: Permission denied')).toBe(true)
    expect(eh_falha_de_permissao(1, 'Access is denied.')).toBe(true)
    expect(eh_falha_de_permissao(1, 'Acesso negado.')).toBe(true)
    expect(eh_falha_de_permissao(1, 'PermissionError: [Errno 13]')).toBe(true)
    expect(eh_falha_de_permissao(4294967283, '')).toBe(true)
    expect(eh_falha_de_permissao(1, 'Invalid argument')).toBe(false)
  })
})

// permissao-na-origem · 1.1 · Erro de permissão com a sugestão única.
describe('erro_de_permissao', () => {
  it('reconhece_permission_denied', () => {
    const ffmpeg = erro_de_permissao('video.mp4: Permission denied', PASTA_APP)
    const python = erro_de_permissao("PermissionError: [Errno 13] Permission denied: 'a.wav'", PASTA_APP)
    for (const e of [ffmpeg, python]) {
      expect(e).toBeInstanceOf(ErroOperacional)
      expect(e!.mensagem).toMatch(/integridade baixa/)
      expect(e!.sugestao).toContain(`icacls "${PASTA_APP}" /setintegritylevel "(OI)(CI)M"`)
    }
  })

  it('ignora_outros_erros', () => {
    expect(erro_de_permissao('Invalid argument', PASTA_APP)).toBeNull()
    expect(erro_de_permissao('', PASTA_APP)).toBeNull()
  })
})

// permissao-na-origem · 1.3 · Checagem única (sem icacls, sem pasta de contorno).
describe('verificar_gravacao', () => {
  it('ok: a ferramenta grava e o arquivo de teste é apagado', async () => {
    const { deps, chamadas } = criar_deps(gravar)
    const r = await verificar_gravacao(deps, ws)
    expect(r.estado).toBe('ok')
    expect(chamadas).toHaveLength(1) // só o ffmpeg
    expect(chamadas[0].binario).toBe('ffmpeg.exe')
    expect(existsSync(path.join(ws, '.gangoy_sonda_ffmpeg.png'))).toBe(false)
  })

  it('sem ffmpeg usa o Python', async () => {
    const { deps, chamadas } = criar_deps(gravar, { binarios: () => ({ ffmpeg: null, python: 'python.exe' }) })
    const r = await verificar_gravacao(deps, ws)
    expect(r.estado).toBe('ok')
    expect(chamadas.map((c) => c.binario)).toEqual(['python.exe'])
    expect(existsSync(path.join(ws, '.gangoy_sonda_python.txt'))).toBe(false)
  })

  it('ausente: nenhuma ferramenta instalada é nao_aplicavel, sem executar nada', async () => {
    const { deps, chamadas } = criar_deps(gravar, { binarios: () => ({ ffmpeg: null, python: null }) })
    const r = await verificar_gravacao(deps, ws)
    expect(r.estado).toBe('nao_aplicavel')
    expect(chamadas).toHaveLength(0)
  })

  it('sem permissão: falhou com o comando icacls da pasta do app, sem executar icacls', async () => {
    const { deps, chamadas } = criar_deps(() => ({ codigo: 1, saida: 'Permission denied' }))
    const r = await verificar_gravacao(deps, ws)
    expect(r.estado).toBe('falhou')
    expect(r.sugestao).toContain(`icacls "${PASTA_APP}" /setintegritylevel "(OI)(CI)M"`)
    expect(r.sugestao).toContain('PowerShell como administrador')
    expect(chamadas.some((c) => c.binario === 'icacls')).toBe(false)
  })

  it('falha que não é de permissão vira falhou com o detalhe', async () => {
    const { deps } = criar_deps(() => ({ codigo: 1, saida: 'Invalid argument' }))
    const r = await verificar_gravacao(deps, ws)
    expect(r.estado).toBe('falhou')
    expect(r.mensagem).toContain('Invalid argument')
  })

  it('fora do Windows a sugestão não cita icacls', async () => {
    const { deps } = criar_deps(() => ({ codigo: 1, saida: 'Permission denied' }), { plataforma: 'linux' })
    const r = await verificar_gravacao(deps, ws)
    expect(r.estado).toBe('falhou')
    expect(r.sugestao).not.toContain('icacls')
  })

  it('o verificador guarda o resultado por 60 s e ignora o cache quando pedido', async () => {
    const { deps, chamadas } = criar_deps(gravar)
    let agora = 0
    const v = criar_verificador_permissoes(deps, () => agora)
    await v.verificar(ws)
    await v.verificar(ws)
    expect(chamadas).toHaveLength(1)
    await v.verificar(ws, { ignorar_cache: true })
    expect(chamadas).toHaveLength(2)
    agora = 61_000
    await v.verificar(ws)
    expect(chamadas).toHaveLength(3)
  })
})
