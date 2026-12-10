// narracao-primeiro · 6.5 · Exportação por episódio: valida só a linha do tempo e os arquivos do episódio pedido.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listar_jobs } from '../../../backend/fila/fila_jobs'
import { criar_manipulador_exportar } from '../../../backend/montagem/job_exportar'
import { aguardar_jobs, type RespostaJobs } from '../../apoio/aguardar_jobs'
import { criar_ambiente, criar_projeto_com_cenas, type Ambiente, type CenaFalsa } from '../../apoio/projeto_com_narracao'
import { ffmpeg_fake, renderizador_fake, type Registro } from '../../apoio/exportar_fakes'

let amb: Ambiente
let registro: Registro
beforeEach(async () => {
  registro = { render: [], ffmpeg: [] }
  amb = await criar_ambiente({
    manipuladores: { exportar: criar_manipulador_exportar({ renderizar: renderizador_fake(registro), ffmpeg: ffmpeg_fake(registro), sondar: async () => 4 }) },
  })
})
afterEach(async () => { await amb.parar() })

const P = (...t: string[]) => t.map((texto, i) => ({ texto, inicio: i * 0.8, fim: i * 0.8 + 0.7 }))
const completa = (n: number): CenaFalsa => ({ fala: `Fala ${n}.`, audio_s: 2, palavras: P('Fala', `${n}.`), imagem: true })
const jobs_exportar = () => listar_jobs(amb.inst.banco).filter((j) => j.nome === 'exportar')
const montar = (id: string, n: number) => fetch(`${amb.base}/api/projetos/${id}/episodios/${n}/linha-do-tempo`, { method: 'POST' })
const exportar = (id: string, corpo?: unknown) =>
  fetch(`${amb.base}/api/exportar/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) })

// Cenas 1-2 no episódio 1 e 3-4 no episódio 2.
async function criar_projeto_dois_episodios() {
  const p = await criar_projeto_com_cenas(amb, [completa(1), completa(2), completa(3), completa(4)])
  amb.inst.banco.prepare('UPDATE cenas SET episodio = 2 WHERE projeto_id = ? AND ordem >= 3').run(p.id)
  return p
}

describe('narracao-primeiro 6.5 — exportação por episódio', () => {
  it('Episódio incompleto: o 2 (com linha do tempo) é enfileirado e o 1 (sem ela) dá 422', async () => {
    const p = await criar_projeto_dois_episodios()
    expect((await montar(p.id, 2)).status).toBe(200)

    const ok = await exportar(p.id, { episodio: 2 })
    expect(ok.status).toBe(202)
    const corpo = (await ok.json()) as RespostaJobs
    expect(corpo.jobs).toEqual([{ id: expect.any(String), referencia: `export:${p.id}:ep_2` }])
    const parametros = JSON.parse(jobs_exportar()[0].parametros as string)
    expect(parametros).toMatchObject({ episodio: 2, multi_episodio: true, alias: p.alias })
    expect(Object.keys(parametros).sort()).toEqual(['alias', 'episodio', 'linha_do_tempo', 'multi_episodio', 'workspace'])
    const [job] = await aguardar_jobs(amb.inst, corpo.jobs)
    expect(job.status, String(job.mensagem)).toBe('concluido')

    const falha = await exportar(p.id, { episodio: 1 })
    expect(falha.status).toBe(422)
    const erro = (await falha.json()) as { erro: string; problemas: Array<{ campo: string; mensagem: string }> }
    expect(erro.erro).toContain('linha do tempo')
    expect(erro.problemas).toEqual([{ campo: 'linha_do_tempo', mensagem: 'ainda não foi montada' }])
    expect(jobs_exportar()).toHaveLength(1)
  })

  it('multi sem episodio → 422 pedindo o episódio, sem job', async () => {
    const p = await criar_projeto_dois_episodios()
    const res = await exportar(p.id)
    expect(res.status).toBe(422)
    const corpo = (await res.json()) as { erro: string; sugestao: string }
    expect(corpo.erro).toContain('episódio')
    expect(corpo.sugestao).toContain('Informe o episódio')
    expect(jobs_exportar()).toHaveLength(0)
  })

  it('episódio que não existe → 422, sem job', async () => {
    const p = await criar_projeto_dois_episodios()
    expect((await exportar(p.id, { episodio: 9 })).status).toBe(422)
    expect(jobs_exportar()).toHaveLength(0)
  })
})
