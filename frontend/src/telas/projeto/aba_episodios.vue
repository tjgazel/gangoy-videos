<script setup lang="ts">
// Aba Episódios: kanban com a situação de cada episódio; clicar abre o editor do episódio.
import { computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import KanbanEpisodios from '../../componentes/projeto/kanban_episodios.vue'
import { useFilaStore } from '../../stores/fila'
import { useProjetoAtualStore } from '../../stores/projeto_atual'

const router = useRouter()
const projeto_atual = useProjetoAtualStore()
const fila = useFilaStore()

// Número do episódio pela referência do job de cenas: `enredo:<id>:ep_<n>`.
function episodio_do_job(referencia: string | null): number | null {
  const prefixo = `enredo:${projeto_atual.id}:ep_`
  if (!referencia?.startsWith(prefixo)) return null
  const n = Number(referencia.slice(prefixo.length))
  return Number.isInteger(n) ? n : null
}

const jobs_ativos = computed<number[]>(() => {
  const ativos = new Set<number>()
  for (const job of fila.jobs) {
    const n = episodio_do_job(job.referencia)
    if (n !== null && (job.status === 'pendente' || job.status === 'executando')) ativos.add(n)
  }
  return [...ativos]
})

// Mensagem do último job de cenas com erro de cada episódio; sem job, o motivo da listagem.
const erros = computed<Record<number, string>>(() => {
  const resultado: Record<number, string> = {}
  const ultimo: Record<number, number> = {}
  for (const job of fila.jobs) {
    const n = episodio_do_job(job.referencia)
    if (n === null || job.status !== 'erro' || !job.mensagem) continue
    const criado = job.criado_em ?? 0
    if (ultimo[n] === undefined || criado >= ultimo[n]) {
      ultimo[n] = criado
      resultado[n] = job.mensagem
    }
  }
  for (const ep of projeto_atual.episodios) {
    if (ep.estado === 'erro' && ep.motivo && !(ep.numero in resultado)) resultado[ep.numero] = ep.motivo
  }
  return resultado
})

// Primeiro episódio não concluído com cenas; senão o primeiro sem cenas cujo anterior está concluído (ou o 1).
const proximo = computed<number | null>(() => {
  const eps = projeto_atual.episodios
  if (eps.length === 0) return null
  const com_cenas = (n: number) => projeto_atual.cenas.some((c) => c.episodio === n)
  const aberto = eps.find((e) => !e.concluido && com_cenas(e.numero))
  if (aberto) return aberto.numero
  const sem_cenas = eps.find((e, i) => !com_cenas(e.numero) && (i === 0 || eps[i - 1]!.concluido))
  return sem_cenas ? sem_cenas.numero : 1
})

// Job do projeto que termina (concluído ou com erro) recarrega episódios, cenas e mídia.
const desligar = fila.observar((job, anterior) => {
  if (!projeto_atual.id || !job.referencia?.includes(`:${projeto_atual.id}:`)) return
  if ((job.status === 'concluido' || job.status === 'erro') && anterior !== job.status) void projeto_atual.recarregar()
})
onBeforeUnmount(desligar)

function abrir(numero: number): void {
  void router.push(`/projetos/${projeto_atual.id}/episodios/${numero}`)
}
</script>

<template>
  <kanban-episodios
    :episodios="projeto_atual.episodios"
    :cenas="projeto_atual.cenas"
    :estado_render="projeto_atual.estado_render"
    :estado_voz="projeto_atual.estado_voz"
    :jobs_ativos="jobs_ativos"
    :erros="erros"
    :proximo="proximo"
    @abrir="abrir"
  />
</template>
