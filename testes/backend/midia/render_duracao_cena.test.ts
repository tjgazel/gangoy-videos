// projetos-e-cast · T-3.6 · O render usa `cenas.duracao_s` no lugar de `duracao_cena_s` do projeto,
// salvo quando o pedido informa a duração explicitamente.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { abrir_banco } from '../../../backend/nucleo/banco'
import { obter_projeto } from '../../../backend/projetos/projetos'
import { enfileirar_video_cena } from '../../../backend/midia/enfileirar_video'
import { executar_video_ken_burns, type DadosVideoKenBurns } from '../../../backend/midia/job_video_ken_burns'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import type { ExecutarFfmpeg } from '../../../backend/nucleo/executar_ffmpeg'
import { canal_semente } from '../../apoio/canal_semente'
import { formato_json_padrao_teste } from '../../apoio/formato_padrao'

let dir: string
let banco: ReturnType<typeof abrir_banco>

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'gangoy-dur-cena-'))
  banco = abrir_banco(path.join(dir, 'teste.sqlite'))
  banco
    .prepare(
      "INSERT INTO projetos (id, titulo, alias, duracao_cena_s, num_cenas, canal_id, criado_em, atualizado_em, formato) VALUES ('p1', 'P', 'proj', 5, 1, ?, 1, 1, ?)",
    )
    .run(canal_semente(banco), formato_json_padrao_teste())
  banco
    .prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, duracao_s) VALUES ('c1', 'p1', 1, 'd', 'abcdef0123456789', 1, 3)")
    .run()
})

afterAll(() => {
  banco.close()
  try { rmSync(dir, { recursive: true, force: true }) } catch { /* ok */ }
})

function enfileirar(duracao_s?: number): DadosVideoKenBurns {
  const enfileirar_fake = vi.fn((pedido: { parametros: unknown }) => ({ id: 'j1', parametros: pedido.parametros }))
  const executor = { enfileirar: enfileirar_fake } as never
  const projeto = obter_projeto(banco, 'p1')!
  enfileirar_video_cena(banco, executor, projeto, 1, 'interativo', dir, duracao_s)
  return enfileirar_fake.mock.calls[0][0].parametros as DadosVideoKenBurns
}

async function frames_pedidos(dados: DadosVideoKenBurns): Promise<string> {
  const pasta = pasta_cena(dados.workspace, dados.alias, dados.ordem)
  mkdirSync(pasta, { recursive: true })
  writeFileSync(path.join(pasta, 'imagem.png'), 'x')
  let args: string[] = []
  const executar_ffmpeg: ExecutarFfmpeg = async (a) => { args = a; writeFileSync(a[a.length - 1], 'v') }
  await executar_video_ken_burns(
    dados,
    { reportar: () => {}, signal: new AbortController().signal },
    { ffmpeg_binario: () => 'ffmpeg', executar_ffmpeg },
  )
  return args[args.indexOf('-frames:v') + 1]
}

describe('render_duracao_cena', () => {
  it('usa a duração da cena (3 s) e não a do projeto (5 s)', async () => {
    const dados = enfileirar()
    expect(dados.duracao_cena_s).toBe(3)
    expect(await frames_pedidos(dados)).toBe('72')
  })

  it('a duração explícita no pedido vence a da cena', async () => {
    const dados = enfileirar(6)
    expect(dados.duracao_cena_s).toBe(6)
    expect(await frames_pedidos(dados)).toBe('144')
  })
})
