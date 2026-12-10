// kits-e-motores · 1.4 · Rotas de kits: lista (contrato zod), instalar só o que falta (em série),
// disco cheio, 200/404 e remover preservando o que outro kit instalado ou parcial usa.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { criar_servidor, type InstanciaServidor } from '../../../backend/nucleo/servidor'
import { CATALOGO, pasta_modelo, type ModeloCatalogo } from '../../../backend/modelos/catalogo_modelos'
import { KITS, obter_kit, pasta_no, type Kit } from '../../../backend/modelos/kits'
import type { FonteRecursos } from '../../../backend/sistema/perfil_recursos'
import { esquema_kit, esquema_lista_kits, esquema_modelo_progresso, type ModeloProgresso } from '../../../compartilhado/contratos/modelos'
import type { ExecutorComandos } from '../../../backend/modelos/no_customizado'
import { limpar_registro_comfyui, pid_da_porta, registrar_pid_comfyui } from '../../../backend/comfyui/processo_comfyui'
import { aviso_apos_instalar_no, type ProbesAutoLigarComfyUI } from '../../../backend/comfyui/servico_comfyui'
import type { DepsKits } from '../../../backend/modelos/rotas_kits'

const fonte_sem_gpu: FonteRecursos = {
  listar_gpus: () => [],
  informar_cpu: () => ({ nome: 'CPU', nucleos: 4 }),
  informar_ram: () => ({ total_gb: 16, livre_gb: 8 }),
  informar_driver: () => null,
}

let dir: string
let raiz: string
let fake: http.Server
let porta_fake: number
let requisicoes: string[]
let ativas: number
let max_ativas: number
const conteudos = new Map<string, Buffer>()
let inst: InstanciaServidor | null
let base: string

function sha(b: Buffer): string {
  return createHash('sha256').update(b).digest('hex')
}

// Item de catálogo pequeno servido pelo download falso em /<id>.
function item_falso(m: Pick<ModeloCatalogo, 'id' | 'nome' | 'tipo' | 'arquivo'>, n: number): ModeloCatalogo {
  const conteudo = Buffer.alloc(1024 * n, n)
  conteudos.set(m.id, conteudo)
  return {
    ...m,
    url: `http://127.0.0.1:${porta_fake}/${m.id}`,
    tamanho_bytes: conteudo.length,
    sha256: sha(conteudo),
  }
}

function gravar(m: ModeloCatalogo): string {
  const pasta = pasta_modelo(m, raiz)
  mkdirSync(pasta, { recursive: true })
  const arquivo = path.join(pasta, m.arquivo)
  writeFileSync(arquivo, conteudos.get(m.id)!)
  return arquivo
}

async function subir(opcoes: { catalogo: readonly ModeloCatalogo[]; kits?: readonly Kit[]; livre?: number; deps_kits?: DepsKits }): Promise<void> {
  inst = criar_servidor({
    caminho_banco: path.join(dir, 'gangoy.sqlite'),
    porta: 0,
    fonte_recursos: fonte_sem_gpu,
    deps_modelos: { raiz, catalogo: opcoes.catalogo, espaco_livre: async () => opcoes.livre ?? 1e12, intervalo_ms: 0 },
    deps_kits: opcoes.deps_kits ?? { kits: opcoes.kits, executar: async () => { throw new Error('executor não deveria rodar') } },
  })
  await inst.iniciar()
  base = `http://127.0.0.1:${inst.porta}`
}

async function kits_api() {
  return esquema_lista_kits.parse(await (await fetch(`${base}/api/kits`)).json()).kits
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-rotas-kits-'))
  raiz = path.join(dir, 'raiz')
  requisicoes = []
  ativas = 0
  max_ativas = 0
  conteudos.clear()
  inst = null
  fake = http.createServer((req, res) => {
    const id = (req.url ?? '/').slice(1)
    requisicoes.push(id)
    ativas++
    max_ativas = Math.max(max_ativas, ativas)
    const conteudo = conteudos.get(id) ?? Buffer.alloc(0)
    setTimeout(() => {
      res.writeHead(200, { 'content-length': conteudo.length })
      res.end(conteudo, () => { ativas-- })
    }, 20)
  })
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', r))
  porta_fake = (fake.address() as { port: number }).port
})

afterEach(async () => {
  // PIDs falsos fora do registro antes do parar(), que encerra o que estiver registrado.
  limpar_registro_comfyui()
  if (inst) await inst.parar()
  fake.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

// Catálogo real com os arquivos do kit video_ia trocados por itens pequenos do download falso.
function catalogo_video(): ModeloCatalogo[] {
  const ids = obter_kit('video_ia').modelos
  return CATALOGO.map((m) => (ids.includes(m.id) ? item_falso(m, ids.indexOf(m.id) + 1) : m))
}

describe('rotas de kits', () => {
  it('GET /api/kits devolve os 4 kits no contrato', async () => {
    await subir({ catalogo: CATALOGO })
    const res = await fetch(`${base}/api/kits`)
    expect(res.status).toBe(200)
    const kits = esquema_lista_kits.parse(await res.json()).kits
    expect(kits.map((k) => k.id)).toEqual(KITS.map((k) => k.id))
    expect(kits.every((k) => k.estado === 'ausente')).toBe(true)
  })

  it('Baixa só o que falta, um arquivo por vez', async () => {
    const catalogo = catalogo_video()
    const ids = obter_kit('video_ia').modelos
    for (const id of ids.slice(0, 2)) gravar(catalogo.find((m) => m.id === id)!)
    await subir({ catalogo })
    const eventos: string[] = []
    inst!.barramento.assinar((tipo, dados) => {
      if (tipo === 'modelo_progresso') eventos.push(esquema_modelo_progresso.parse(dados).fase)
    })
    const res = await fetch(`${base}/api/kits/video_ia/instalar`, { method: 'POST' })
    expect(res.status).toBe(202)
    const limite = Date.now() + 10_000
    let estado = ''
    while (Date.now() < limite) {
      estado = (await kits_api()).find((k) => k.id === 'video_ia')!.estado
      if (estado === 'instalado') break
      await new Promise((r) => setTimeout(r, 30))
    }
    expect(estado).toBe('instalado')
    expect(requisicoes.sort()).toEqual(ids.slice(2).sort())
    expect(max_ativas).toBe(1)
    expect(eventos.filter((f) => f === 'concluido')).toHaveLength(4)
  })

  it('Disco cheio recusa citando quanto falta, sem baixar', async () => {
    await subir({ catalogo: catalogo_video(), livre: 0 })
    const res = await fetch(`${base}/api/kits/video_ia/instalar`, { method: 'POST' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    const corpo = (await res.json()) as { erro: string }
    expect(corpo.erro).toMatch(/espaço/i)
    expect(corpo.erro).toMatch(/faltam 1,0 GB/)
    await new Promise((r) => setTimeout(r, 50))
    expect(requisicoes).toHaveLength(0)
  })

  it('kit já instalado responde 200 sem baixar', async () => {
    const catalogo = catalogo_video()
    for (const id of obter_kit('video_ia').modelos) gravar(catalogo.find((m) => m.id === id)!)
    await subir({ catalogo })
    const res = await fetch(`${base}/api/kits/video_ia/instalar`, { method: 'POST' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'video_ia', estado: 'instalado' })
    expect(requisicoes).toHaveLength(0)
  })

  it('id desconhecido responde 404 em pt-BR', async () => {
    await subir({ catalogo: CATALOGO })
    for (const acao of ['instalar', 'remover']) {
      const res = await fetch(`${base}/api/kits/nao_existe/${acao}`, { method: 'POST' })
      expect(res.status).toBe(404)
      expect(((await res.json()) as { erro: string }).erro).toMatch(/não existe/)
    }
  })

  it('Preserva o compartilhado ao remover', async () => {
    const tipo = 'vae' as const
    const so_a = item_falso({ id: 'so_a', nome: 'Só A', tipo, arquivo: 'so_a.safetensors' }, 1)
    const comum = item_falso({ id: 'comum', nome: 'Comum', tipo, arquivo: 'comum.safetensors' }, 2)
    const so_b = item_falso({ id: 'so_b', nome: 'Só B', tipo, arquivo: 'so_b.safetensors' }, 3)
    const de_c = item_falso({ id: 'de_c', nome: 'De C', tipo, arquivo: 'de_c.safetensors' }, 4)
    const so_c = item_falso({ id: 'so_c', nome: 'Só C', tipo, arquivo: 'so_c.safetensors' }, 5)
    const so_d = item_falso({ id: 'so_d', nome: 'Só D', tipo, arquivo: 'so_d.safetensors' }, 6)
    const no = { nome: 'No A', repo: 'https://exemplo/no', commit: 'abc', pasta: 'NoA' }
    const kits: Kit[] = [
      { id: 'a', nome: 'A', descricao: 'A', modelos: ['so_a', 'comum', 'de_c'], nos: [no] },
      { id: 'b', nome: 'B', descricao: 'B', modelos: ['comum', 'so_b'], nos: [] },
      // C parcial (de_c presente, so_c ausente) também protege de_c.
      { id: 'c', nome: 'C', descricao: 'C', modelos: ['de_c', 'so_c'], nos: [] },
      // D ausente não protege nada (nem o próprio arquivo, que nem existe).
      { id: 'd', nome: 'D', descricao: 'D', modelos: ['so_d'], nos: [] },
    ]
    const arq_a = gravar(so_a)
    const arq_comum = gravar(comum)
    const arq_b = gravar(so_b)
    const arq_c = gravar(de_c)
    mkdirSync(pasta_no(no, raiz), { recursive: true })
    await subir({ catalogo: [so_a, comum, so_b, de_c, so_c, so_d], kits })
    expect((await kits_api()).map((k) => k.estado)).toEqual(['instalado', 'instalado', 'parcial', 'ausente'])
    const res = await fetch(`${base}/api/kits/a/remover`, { method: 'POST' })
    expect(res.status).toBe(200)
    const corpo = (await res.json()) as { kit: unknown; bytes_liberados: number }
    const kit_a = esquema_kit.parse(corpo.kit)
    expect(kit_a.arquivos.find((a) => a.id === 'so_a')!.estado).toBe('ausente')
    expect(corpo.bytes_liberados).toBe(so_a.tamanho_bytes)
    expect(existsSync(arq_a)).toBe(false)
    expect(existsSync(arq_comum)).toBe(true)
    expect(existsSync(arq_b)).toBe(true)
    expect(existsSync(arq_c)).toBe(true)
    expect(existsSync(pasta_no(no, raiz))).toBe(true)
    expect((await kits_api()).find((k) => k.id === 'b')!.estado).toBe('instalado')
  })

  it('remover apaga o arquivo que só um kit ausente lista junto', async () => {
    const tipo = 'vae' as const
    const so_a = item_falso({ id: 'so_a', nome: 'Só A', tipo, arquivo: 'so_a.safetensors' }, 1)
    const so_c = item_falso({ id: 'so_c', nome: 'Só C', tipo, arquivo: 'so_c.safetensors' }, 2)
    const kits: Kit[] = [
      { id: 'a', nome: 'A', descricao: 'A', modelos: ['so_a'], nos: [] },
      { id: 'c', nome: 'C', descricao: 'C', modelos: ['so_c'], nos: [] },
    ]
    const arq_a = gravar(so_a)
    await subir({ catalogo: [so_a, so_c], kits })
    const res = await fetch(`${base}/api/kits/a/remover`, { method: 'POST' })
    const corpo = (await res.json()) as { kit: unknown; bytes_liberados: number }
    expect(esquema_kit.parse(corpo.kit).estado).toBe('ausente')
    expect(existsSync(arq_a)).toBe(false)
  })

  // kits-e-motores · 3.7 · Reinício após instalar nó: só a instância lançada pelo app (8188) é
  // encerrada e relançada; a ativa de fora (8189) fica como está e o aviso a cita.
  it('Instância de fora não é reiniciada', async () => {
    const ids = obter_kit('base').modelos
    const catalogo = CATALOGO.map((m) => (ids.includes(m.id) ? item_falso(m, ids.indexOf(m.id) + 1) : m))
    for (const id of ids) gravar(catalogo.find((m) => m.id === id)!)
    limpar_registro_comfyui()
    registrar_pid_comfyui(8188, 4242)
    const no_ar = new Set([8188, 8189])
    const encerrados: number[] = []
    const lancados: string[][] = []
    const probes: ProbesAutoLigarComfyUI = {
      saude: async (porta) => no_ar.has(porta),
      repo_presente: async () => true,
      deps_ok: async () => true,
      classe_movimento: async () => '720p',
      iniciar_processo: (args) => {
        lancados.push(args)
        no_ar.add(Number(args[args.indexOf('--port') + 1]))
        return 5151
      },
      aguardar_ms: async () => {},
      placas: async () => ['0', '1'],
    }
    const encerrador = async (pid: number): Promise<void> => {
      encerrados.push(pid)
      if (pid === 4242) no_ar.delete(8188)
    }
    const executar: ExecutorComandos = async (comando, args) => {
      if (comando === 'git' && args[0] === 'clone') mkdirSync(args[2], { recursive: true })
      return args.includes('import torch;print(torch.__version__)') ? '2.7.0\n' : ''
    }
    await subir({
      catalogo,
      deps_kits: { executar, apos_instalar_no: (no) => aviso_apos_instalar_no(no, probes, { encerrador }) },
    })
    const do_kit: ModeloProgresso[] = []
    inst!.barramento.assinar((tipo, dados) => {
      if (tipo !== 'modelo_progresso') return
      const p = esquema_modelo_progresso.parse(dados)
      if (p.id === 'base') do_kit.push(p)
    })
    const res = await fetch(`${base}/api/kits/base/instalar`, { method: 'POST' })
    expect(res.status).toBe(202)
    const limite = Date.now() + 10_000
    while (Date.now() < limite && !do_kit.some((p) => p.fase === 'concluido' || p.fase === 'erro')) {
      await new Promise((r) => setTimeout(r, 20))
    }
    const final = do_kit.find((p) => p.fase === 'concluido' || p.fase === 'erro')
    expect(final?.fase).toBe('concluido')
    expect(encerrados).toEqual([4242])
    expect(lancados).toHaveLength(1)
    expect(lancados[0]).toEqual(expect.arrayContaining(['--cuda-device', '0', '--port', '8188']))
    expect(pid_da_porta(8188)).toBe(5151)
    expect(pid_da_porta(8189)).toBeNull()
    expect(final?.aviso).toMatch(/reinicie o ComfyUI para usar o nó/i)
    expect(final?.aviso).toMatch(/8189/)
    expect(final?.aviso).not.toMatch(/8188/)
  })
})
