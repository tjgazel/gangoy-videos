// narracao-primeiro · 4.4 · D4 · Linha do tempo no banco: gravar/ler por projeto e episódio, desatualização e cascade.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { ErroOperacional } from '../../../backend/nucleo/erros'
import { pasta_cena } from '../../../backend/nucleo/caminhos'
import { obter_projeto } from '../../../backend/projetos/projetos'
import {
  ajustar_linha_do_tempo,
  ler_linha_do_tempo,
  montar_e_gravar,
  type ContextoLinhaDoTempo,
} from '../../../backend/linha_do_tempo/linhas_do_tempo'
import { esquema_resposta_linha_do_tempo } from '../../../compartilhado/contratos/linha_do_tempo'
import { criar_ambiente, criar_projeto_com_cenas, wav, type Ambiente, type CenaFalsa } from '../../apoio/projeto_com_narracao'

let amb: Ambiente
beforeEach(async () => { amb = await criar_ambiente() })
afterEach(async () => { await amb.parar() })

const P = (...t: string[]) => t.map((texto, i) => ({ texto, inicio: i * 0.8, fim: i * 0.8 + 0.7 }))
const completa = (n: number): CenaFalsa => ({ fala: `Fala ${n}.`, audio_s: 2, palavras: P('Fala', `${n}.`), imagem: true })

function ctx(): ContextoLinhaDoTempo {
  return { banco: amb.inst.banco, workspace: amb.workspace, sondar: async () => 4 }
}

async function preparar(cenas: CenaFalsa[]) {
  const p = await criar_projeto_com_cenas(amb, cenas)
  const projeto = obter_projeto(amb.inst.banco, p.id)!
  return { projeto, ordens: cenas.map((_, i) => i + 1) }
}

describe('narracao-primeiro 4.4 — linhas_do_tempo', () => {
  it('grava e lê por projeto e episódio', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2), completa(3)])
    expect(await ler_linha_do_tempo(ctx(), projeto, 1, ordens)).toBeNull()
    const gravada = await montar_e_gravar(ctx(), projeto, 1, ordens)
    const lida = await ler_linha_do_tempo(ctx(), projeto, 1, ordens)
    expect(lida).toEqual(gravada)
    expect(esquema_resposta_linha_do_tempo.safeParse(lida).success).toBe(true)
    expect(lida!.linha_do_tempo.versao).toBe(1)
    expect(lida!.desatualizada).toBe(false)
    const cenas = lida!.linha_do_tempo.trilhas.find((t) => t.tipo === 'cenas')!.itens
    expect(cenas).toHaveLength(3)
    expect(lida!.linha_do_tempo.duracao_s).toBeCloseTo(2.4 + 2.4 + 2.4, 6)
    // arquivos relativos à pasta do projeto
    const nar = lida!.linha_do_tempo.trilhas.find((t) => t.tipo === 'narracao')!.itens[0] as { arquivo: string }
    expect(nar.arquivo).toBe('cena_1/audio.wav')
    // outro episódio não tem linha do tempo
    expect(await ler_linha_do_tempo(ctx(), projeto, 2, [])).toBeNull()
  })

  it('remontar substitui a linha do tempo (uma por projeto e episódio)', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2)])
    await montar_e_gravar(ctx(), projeto, 1, ordens)
    await montar_e_gravar(ctx(), projeto, 1, ordens)
    const n = amb.inst.banco.prepare('SELECT COUNT(*) AS n FROM linhas_do_tempo WHERE projeto_id = ?').get(projeto.id) as { n: number }
    expect(n.n).toBe(1)
  })

  it('pendências: 422 com problemas e nada gravado', async () => {
    const { projeto, ordens } = await preparar([completa(1), { fala: 'sem voz', audio_s: null, palavras: null }, { fala: 'sem palavras', audio_s: 2, palavras: null }])
    const erro = await montar_e_gravar(ctx(), projeto, 1, ordens).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroOperacional)
    const e = erro as ErroOperacional
    expect(e.status).toBe(422)
    const problemas = e.extras?.problemas as Array<{ numero: number }>
    expect(problemas.map((p) => p.numero)).toEqual([2, 3])
    expect(await ler_linha_do_tempo(ctx(), projeto, 1, ordens)).toBeNull()
  })

  it('desatualizada depois de ressintetizar uma cena', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2)])
    await montar_e_gravar(ctx(), projeto, 1, ordens)
    amb.inst.banco.prepare('UPDATE cenas SET assinatura_voz = ? WHERE projeto_id = ? AND ordem = 2').run('voz-2-nova', projeto.id)
    expect((await ler_linha_do_tempo(ctx(), projeto, 1, ordens))!.desatualizada).toBe(true)
  })

  it('desatualizada quando o arquivo de áudio é regravado', async () => {
    const { projeto, ordens } = await preparar([completa(1)])
    await montar_e_gravar(ctx(), projeto, 1, ordens)
    writeFileSync(path.join(pasta_cena(amb.workspace, projeto.alias, 1), 'audio.wav'), wav(3))
    expect((await ler_linha_do_tempo(ctx(), projeto, 1, ordens))!.desatualizada).toBe(true)
  })

  it('desatualizada quando entra ou sai cena do episódio', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2), completa(3)])
    await montar_e_gravar(ctx(), projeto, 1, ordens)
    expect((await ler_linha_do_tempo(ctx(), projeto, 1, [1, 2]))!.desatualizada).toBe(true)
    expect((await ler_linha_do_tempo(ctx(), projeto, 1, ordens))!.desatualizada).toBe(false)
  })

  it('PATCH: ressintetizar a cena com a mesma assinatura (audio.wav novo) descarta o corte', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2)])
    const base = await montar_e_gravar(ctx(), projeto, 1, ordens)
    const [c1, c2] = base.linha_do_tempo.trilhas.find((t) => t.tipo === 'cenas')!.itens
    const r = await ajustar_linha_do_tempo(ctx(), projeto, 1, ordens, { cortes: [{ cena_a: c1.cena_id, cena_b: c2.cena_id, deslocamento_s: -0.7 }] })
    expect(r.ajustes.cortes).toHaveLength(1)
    // Mesma voz e mesmo texto (assinatura igual), mas o áudio foi regerado com outra duração.
    writeFileSync(path.join(pasta_cena(amb.workspace, projeto.alias, 2), 'audio.wav'), wav(3))
    const remontada = await montar_e_gravar(ctx(), projeto, 1, ordens)
    expect(remontada.ajustes.cortes).toHaveLength(0)
  })

  it('PATCH: ajuste é guardado e reaplicado ao remontar; mudar a voz descarta o corte', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2)])
    const base = await montar_e_gravar(ctx(), projeto, 1, ordens)
    const [c1, c2] = base.linha_do_tempo.trilhas.find((t) => t.tipo === 'cenas')!.itens
    const r = await ajustar_linha_do_tempo(ctx(), projeto, 1, ordens, { cortes: [{ cena_a: c1.cena_id, cena_b: c2.cena_id, deslocamento_s: -0.7 }] })
    expect(r.ajustes.cortes).toHaveLength(1)
    const cenas = r.linha_do_tempo.trilhas.find((t) => t.tipo === 'cenas')!.itens
    expect(cenas[0].fim_s).toBeLessThan(c1.fim_s)
    expect(cenas[1].inicio_s).toBe(cenas[0].fim_s)
    const remontada = await montar_e_gravar(ctx(), projeto, 1, ordens)
    expect(remontada.ajustes.cortes).toHaveLength(1)
    amb.inst.banco.prepare('UPDATE cenas SET assinatura_voz = ?, voz_palavras_assinatura = ? WHERE projeto_id = ? AND ordem = 2').run('outra', 'outra', projeto.id)
    expect((await montar_e_gravar(ctx(), projeto, 1, ordens)).ajustes.cortes).toHaveLength(0)
  })

  it('PATCH inválido (3 s) dá 422 e não muda o guardado', async () => {
    const { projeto, ordens } = await preparar([completa(1), completa(2)])
    const base = await montar_e_gravar(ctx(), projeto, 1, ordens)
    const [c1, c2] = base.linha_do_tempo.trilhas.find((t) => t.tipo === 'cenas')!.itens
    const erro = await ajustar_linha_do_tempo(ctx(), projeto, 1, ordens, { cortes: [{ cena_a: c1.cena_id, cena_b: c2.cena_id, deslocamento_s: 3 }] }).catch((e: unknown) => e)
    expect((erro as ErroOperacional).status).toBe(422)
    expect(await ler_linha_do_tempo(ctx(), projeto, 1, ordens)).toEqual(base)
  })

  it('PATCH sem linha do tempo montada dá 404', async () => {
    const { projeto, ordens } = await preparar([completa(1)])
    const erro = await ajustar_linha_do_tempo(ctx(), projeto, 1, ordens, { estilo_legenda: { max_palavras: 3 } }).catch((e: unknown) => e)
    expect((erro as ErroOperacional).status).toBe(404)
  })

  it('estilo da legenda vem da marca do canal e o override do episódio vale', async () => {
    const { projeto, ordens } = await preparar([completa(1)])
    const base = await montar_e_gravar(ctx(), projeto, 1, ordens)
    expect(base.linha_do_tempo.estilo_legenda).toMatchObject({ cor_destaque: '#F5B700', fonte: 'Inter', max_palavras: 4 })
    const r = await ajustar_linha_do_tempo(ctx(), projeto, 1, ordens, { estilo_legenda: { max_palavras: 2 } })
    expect(r.linha_do_tempo.estilo_legenda.max_palavras).toBe(2)
    expect((await montar_e_gravar(ctx(), projeto, 1, ordens)).linha_do_tempo.estilo_legenda.max_palavras).toBe(2)
  })

  it('cascade: apagar o projeto apaga a linha do tempo', async () => {
    const { projeto, ordens } = await preparar([completa(1)])
    await montar_e_gravar(ctx(), projeto, 1, ordens)
    amb.inst.banco.prepare('DELETE FROM projetos WHERE id = ?').run(projeto.id)
    const n = amb.inst.banco.prepare('SELECT COUNT(*) AS n FROM linhas_do_tempo').get() as { n: number }
    expect(n.n).toBe(0)
  })
})
