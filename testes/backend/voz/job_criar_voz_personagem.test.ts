// vozes-automaticas · 3.3 · Manipulador `criar_voz_personagem` (design D4, D6; spec "Voz gerada pertence à
// série", "Troca da voz do personagem", "Nenhuma aprovada", "Cancelamento").
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { banco_temporario, projeto_de_teste, type BancoTemporario } from '../../apoio/auxiliar_enredo'
import { criar_personagem, obter_personagem, atualizar_voz_personagem } from '../../../backend/personagens/personagens'
import { criar_vozes_locais, vozes_do_elenco, type VozesLocais } from '../../../backend/voz/vozes_locais'
import { criar_manipulador_criar_voz_personagem, type DepsJobCriarVozPersonagem } from '../../../backend/voz/job_criar_voz_personagem'
import { ler_medidas_voz } from '../../../backend/voz/medidas_voz'
import type { ApoioJob } from '../../../backend/fila/ciclo_job'
import type { ChecagemVoz, ItemChecagem } from '../../../compartilhado/contratos/checagem_voz'

const ok: ItemChecagem = { estado: 'ok', valor: null, motivo: null }
const aprovada = (): ChecagemVoz => ({ estado: 'aprovada', itens: { idioma: ok, clareza: ok, altura: ok, semelhanca: { ...ok, parecida_com: null } } })
const alerta = (): ChecagemVoz => ({ estado: 'alerta', itens: { idioma: ok, clareza: { estado: 'alerta', valor: 0.5, motivo: 'Clareza baixa.' }, altura: ok, semelhanca: { ...ok, parecida_com: null } } })

let tmp: BancoTemporario
let workspace: string
let vozes: VozesLocais
let projeto: string
let personagem: string
let sinteses: { descricao: string; semente: number; texto: string; saida: string }[]
let checagens: (() => ChecagemVoz)[]
let tentativa: number
let ao_sintetizar: (n: number) => void
let deps: DepsJobCriarVozPersonagem

const V_ANTIGA = 'voxcpm/padrao-adulto_m1'

beforeEach(() => {
  tmp = banco_temporario()
  workspace = mkdtempSync(path.join(tmpdir(), 'gangoy-voz-auto-'))
  let n = 0
  vozes = criar_vozes_locais({
    banco: tmp.banco, workspace, ffprobe: async () => 10, ffmpeg: async () => {}, gerar_id: () => `va${++n}`,
  })
  projeto = projeto_de_teste(tmp.banco, 1)
  const p = criar_personagem(tmp.banco, projeto, { nome: 'Tonho', descricao_visual: 'homem', genero: 'masculino', faixa_etaria: 'adulto', voz: null })
  personagem = p.id
  tmp.banco.prepare('UPDATE personagens SET voz = ? WHERE id = ?').run(V_ANTIGA, personagem)
  sinteses = []
  checagens = []
  tentativa = 0
  ao_sintetizar = () => {}
  deps = {
    banco: tmp.banco,
    vozes: () => vozes,
    motor: { sintetizar: async (p) => { sinteses.push({ descricao: p.descricao ?? '', semente: p.semente, texto: p.texto, saida: p.saida }); writeFileSync(p.saida, 'bruto'); ao_sintetizar(sinteses.length); return { saida: p.saida, duracao_s: 3 } } },
    gpu_voz: () => '1',
    ffmpeg: async (args) => { writeFileSync(args[args.length - 1]!, 'wav') },
    checar_audio: async () => (checagens[tentativa++] ?? alerta)(),
    chat: async () => ({ message: { content: JSON.stringify({ tracos: 'warm, calm' }) } }),
    modelo: () => 'modelo-fake',
  }
})
afterEach(() => { tmp.fechar(); rmSync(workspace, { recursive: true, force: true }) })

function rodar(origem: 'automatico' | 'usuario' = 'automatico', signal: AbortSignal = new AbortController().signal, voz_anterior: string | null = V_ANTIGA) {
  const etapas: (string | null | undefined)[] = []
  const apoio = {
    job: { id: 'j1', gpu: null }, signal, url_comfyui: null,
    parametros: { projeto_id: projeto, personagem_id: personagem, voz_anterior, origem, workspace },
    reportar: (_p: number, etapa?: string | null) => { etapas.push(etapa) },
  } as unknown as ApoioJob
  return { fim: criar_manipulador_criar_voz_personagem(deps)(apoio), etapas }
}
const voz_do = () => obter_personagem(tmp.banco, projeto, personagem)!.voz
const tentada = () => (tmp.banco.prepare('SELECT voz_tentada_em AS t FROM personagens WHERE id = ?').get(personagem) as { t: number | null }).t
const n_vozes_da_serie = () => (tmp.banco.prepare('SELECT COUNT(*) AS n FROM vozes_locais WHERE projeto_id = ?').get(projeto) as { n: number }).n

describe('criar_voz_personagem', () => {
  it('Voz salva na série: desenhada, masculina, adulta, idioma pt, com "Tonho" no nome, descrição e semente da aprovada', async () => {
    checagens = [alerta, aprovada]
    await rodar().fim
    const v = vozes.listar().find((x) => x.projeto_id === projeto)!
    expect(v).toMatchObject({ tipo: 'desenhada', genero: 'masculino', faixa_etaria: 'adulto', idioma: 'pt', semente: sinteses[1].semente, descricao: sinteses[1].descricao })
    expect(v.nome).toContain('Tonho')
    expect(sinteses[0].descricao).toMatch(/Brazilian/)
    expect(sinteses[0].descricao).toContain('warm')
  })

  it('Voz fica quando a série sai: sem dono, ela serve a outra série do idioma e o personagem a guarda', async () => {
    checagens = [aprovada]
    await rodar().fim
    const v = vozes.listar().find((x) => x.projeto_id === projeto)!
    // o que a migração 007 faz ao apagar a série (ON DELETE SET NULL)
    tmp.banco.prepare('UPDATE vozes_locais SET projeto_id = NULL WHERE id = ?').run(v.id)
    const outra = projeto_de_teste(tmp.banco, 1)
    expect(vozes_do_elenco(tmp.banco, 'pt', outra).map((x) => x.id)).toContain(v.voz_id)
    expect(vozes.obter(v.id)).not.toBeNull()
  })

  it('Troca ao terminar: o personagem passa a usar a voz nova e é marcado como tentado', async () => {
    checagens = [aprovada]
    await rodar().fim
    expect(voz_do()).toBe(vozes.listar().find((x) => x.projeto_id === projeto)!.voz_id)
    expect(tentada()).not.toBeNull()
  })

  it('nome único: sufixo numérico quando o nome já existe', async () => {
    const serie = tmp.banco.prepare('SELECT titulo FROM projetos WHERE id = ?').get(projeto) as { titulo: string }
    vozes.criar_desenhada({ nome: `Tonho · ${serie.titulo}`, descricao: 'x', semente: 1 })
    checagens = [aprovada]
    await rodar().fim
    expect(vozes.listar().find((x) => x.projeto_id === projeto)!.nome).toBe(`Tonho · ${serie.titulo} 2`)
  })

  it('Usuário trocou a voz durante o job: a escolha fica e a voz só é salva na série', async () => {
    checagens = [aprovada]
    ao_sintetizar = () => { atualizar_voz_personagem(tmp.banco, projeto, personagem, 'voxcpm/padrao-adulto_m2') }
    await rodar().fim
    expect(voz_do()).toBe('voxcpm/padrao-adulto_m2')
    expect(n_vozes_da_serie()).toBe(1)
  })

  it('Áudio gerado durante o job: o personagem mantém a voz e a voz só é salva na série', async () => {
    checagens = [aprovada]
    ao_sintetizar = () => { tmp.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, falante, voz_audio) VALUES ('c1', ?, 1, 'd', 's', 1, 'Tonho', 'a.wav')").run(projeto) }
    await rodar().fim
    expect(voz_do()).toBe(V_ANTIGA)
    expect(n_vozes_da_serie()).toBe(1)
    expect(tentada()).not.toBeNull()
  })

  it('grava as medidas da voz aprovada (medindo o WAV aprovado) para a próxima voz da série', async () => {
    const medidos: string[] = []
    const medidas = { f0_mediana_hz: 118, mfcc: Array.from({ length: 38 }, (_, i) => i), duracao_s: 3 }
    deps.medidor = { medir: async (wav) => { medidos.push(wav); return { estado: 'ok', medidas } } }
    checagens = [alerta, aprovada]
    await rodar().fim
    const v = vozes.listar().find((x) => x.projeto_id === projeto)!
    expect(ler_medidas_voz(tmp.banco, v.id)).toEqual(medidas)
    expect(medidos).toHaveLength(1)
    expect(path.basename(medidos[0]!)).toBe('tentativa_2.wav')
  })

  it('medidor com erro: a voz é salva igual, sem medidas', async () => {
    deps.medidor = { medir: async () => ({ estado: 'erro', mensagem: 'x' }) }
    checagens = [aprovada]
    await rodar().fim
    const v = vozes.listar().find((x) => x.projeto_id === projeto)!
    expect(ler_medidas_voz(tmp.banco, v.id)).toBeNull()
  })

  it('pedido do usuário troca mesmo com fala sintetizada', async () => {
    tmp.banco.prepare("INSERT INTO cenas (id, projeto_id, ordem, descricao, seed, criado_em, falante, voz_audio) VALUES ('c1', ?, 1, 'd', 's', 1, 'Tonho', 'a.wav')").run(projeto)
    checagens = [aprovada]
    await rodar('usuario').fim
    expect(voz_do()).toBe(vozes.listar().find((x) => x.projeto_id === projeto)!.voz_id)
  })

  it('Nenhuma aprovada: não salva voz, mantém a voz, marca como tentado e conclui com o resumo dos motivos', async () => {
    const r = rodar()
    await r.fim
    expect(sinteses).toHaveLength(8)
    expect(n_vozes_da_serie()).toBe(0)
    expect(voz_do()).toBe(V_ANTIGA)
    expect(tentada()).not.toBeNull()
    expect(r.etapas.at(-1)).toMatch(/Clareza baixa/)
  })

  it('Cancelamento na segunda tentativa: lança, não salva, não marca como tentado', async () => {
    const c = new AbortController()
    ao_sintetizar = (n) => { if (n === 2) c.abort() }
    await expect(rodar('automatico', c.signal).fim).rejects.toThrow()
    expect(sinteses).toHaveLength(2)
    expect(n_vozes_da_serie()).toBe(0)
    expect(tentada()).toBeNull()
  })

  it('apaga os áudios temporários ao fim (com sucesso e com cancelamento)', async () => {
    checagens = [aprovada]
    await rodar().fim
    expect(sinteses.every((s) => !existsSync(s.saida) && !existsSync(path.dirname(s.saida)))).toBe(true)
    const c = new AbortController()
    ao_sintetizar = () => c.abort()
    sinteses = []
    await expect(rodar('automatico', c.signal).fim).rejects.toThrow()
    expect(existsSync(path.dirname(sinteses[0].saida))).toBe(false)
  })

  it('modelo falha: segue com a descrição fixa', async () => {
    deps.chat = async () => { throw new Error('fora') }
    checagens = [aprovada]
    await rodar().fim
    expect(sinteses[0].descricao).toMatch(/Brazilian/)
  })

  it('personagem sem gênero: falha orientando, sem sintetizar', async () => {
    tmp.banco.prepare('UPDATE personagens SET genero = NULL WHERE id = ?').run(personagem)
    await expect(rodar().fim).rejects.toThrow(/gênero/i)
    expect(sinteses).toHaveLength(0)
  })
})
