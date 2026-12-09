// Tradução dos pares PT/EN de uma cena (4.3): o job `traducao:<projeto>:cena:<ordem>:<campo>` aparece na
// fila; enquanto estiver pendente/executando (ou o POST em andamento) o par fica "traduzindo".
// Ao terminar, recarrega a cena. A chamada à API fica aqui (hook), não nos componentes de apresentação.
import { useEffect, useState } from 'react'
import { traduzir_campo } from '@/api'
import type { DirecaoTraducao } from '@/componentes/comum/campo_bilingue'
import { use_jobs_de } from '@/hooks/use_jobs_de'
import { useFilaStore, type JobFila } from '@/stores/fila'
import { useProjetoAtualStore } from '@/stores/projeto_atual'

export type CampoTraducao = 'visual' | 'movimento'

export function use_traducao_cena(projeto_id: string, ordem: number) {
  const prefixo = `traducao:${projeto_id}:cena:${ordem}:`
  const [enviando, set_enviando] = useState<Record<CampoTraducao, boolean>>({ visual: false, movimento: false })
  const jobs = use_jobs_de({ projeto_id, tipo: 'traducao', referencia: prefixo })

  const job_ativo = (campo: CampoTraducao) =>
    jobs.some((j) => j.referencia === prefixo + campo && (j.status === 'pendente' || j.status === 'executando'))
  const traduzindo = (campo: CampoTraducao) => enviando[campo] || job_ativo(campo)

  useEffect(
    () =>
      useFilaStore.getState().observar((job, anterior) => {
        if (!job.referencia?.startsWith(prefixo)) return
        if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) {
          void useProjetoAtualStore.getState().recarregar()
        }
      }),
    [prefixo],
  )

  async function traduzir(campo: CampoTraducao, direcao: DirecaoTraducao) {
    if (traduzindo(campo)) return
    set_enviando((e) => ({ ...e, [campo]: true }))
    try {
      const { jobs: novos } = await traduzir_campo(projeto_id, { alvo: 'cena', chave: ordem, campo, direcao })
      for (const j of novos ?? []) useFilaStore.getState().aplicar(j as unknown as JobFila)
    } catch {
      // Falha de rede ou validação: o par volta ao normal e o usuário pode tentar de novo.
    } finally {
      set_enviando((e) => ({ ...e, [campo]: false }))
    }
  }

  return { traduzindo, traduzir }
}
