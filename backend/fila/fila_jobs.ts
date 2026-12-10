// F0 · T-9 · Fila de jobs (C-8, C-10): persistência dos jobs no banco do app.
// Falha mantém mensagem + sugestao estruturadas para a API devolver; ao fechar,
// o que estava executando vira interrompido; retomar só vale para interrompidos.
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { BarramentoEventos } from '../nucleo/barramento_eventos'

export type StatusJob = 'pendente' | 'executando' | 'concluido' | 'erro' | 'interrompido'
export type PrioridadeJob = 'interativo' | 'batch'

export interface Job {
  id: string
  nome: string
  gpu: string | null
  prioridade: PrioridadeJob
  status: StatusJob
  mensagem: string | null
  sugestao: string | null
  // F3 · T-3.4 · Correlação opcional (migration 008): 'voz:<projeto_id>:cena_<ordem>'
  // no job `sintetizar_voz` — o estado por cena encontra o job certo (null nos demais).
  referencia: string | null
  // executor-jobs · D-4 · Migration 009: progresso 0–100, etapa legível, projeto,
  // instante do cancelamento (epoch ms) e parâmetros (JSON) para reexecutar o job.
  progresso: number
  etapa: string | null
  projeto_id: string | null
  cancelado_em: number | null
  parametros: string | null
  // fila-e-historico-jobs · D7 · Migration 019: término do job (epoch ms); null enquanto ativo.
  finalizado_em: number | null
  // kits-e-motores · D7 · Migration 002: início da execução (epoch ms); null nos jobs antigos.
  iniciado_em: number | null
}

// Protocolo da fila (C-9): cada mudança de status anuncia o job inteiro,
// envelopado — a barra, o painel e os toasts consomem { job }.
// executor-jobs · D-2 · O barramento é por instância: cada servidor vincula o seu ao seu banco.
// Sem vínculo, a fila não emite.
const barramentos = new WeakMap<DatabaseSync, BarramentoEventos>()

export function vincular_barramento(banco: DatabaseSync, barramento: BarramentoEventos): void {
  barramentos.set(banco, barramento)
}

function anunciar(banco: DatabaseSync, job: Job): void {
  barramentos.get(banco)?.emitir('job_atualizado', { job })
}

type LinhaJob = {
  id: string
  nome: string
  gpu: string | null
  prioridade: PrioridadeJob
  status: StatusJob
  mensagem: string | null
  sugestao: string | null
  referencia: string | null
  progresso: number
  etapa: string | null
  projeto_id: string | null
  cancelado_em: number | null
  parametros: string | null
  finalizado_em: number | null
  iniciado_em: number | null
}

// Chave do recurso sem GPU (mesma de `chave_recurso(null)` do agendador).
const CHAVE_COMPARTILHADA = 'compartilhada'

// Enfileira um job como 'pendente' (padrão: GPU compartilhada, prioridade batch).
// `referencia` (F3 · T-3.4): correlação opcional — 'voz:<projeto_id>:cena_<ordem>'
// no job `sintetizar_voz`; null nos demais (migration 008).
export function criar_job(
  banco: DatabaseSync,
  dados: {
    nome: string
    gpu?: string | null
    prioridade?: PrioridadeJob
    referencia?: string | null
    // executor-jobs · D-4: `parametros` é gravado como JSON (undefined → NULL).
    projeto_id?: string | null
    parametros?: unknown
  },
): Job {
  const id = randomUUID()
  banco
    .prepare(
      'INSERT INTO jobs (id, nome, gpu, prioridade, status, referencia, projeto_id, parametros, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      id,
      dados.nome,
      dados.gpu ?? null,
      dados.prioridade ?? 'batch',
      'pendente',
      dados.referencia ?? null,
      dados.projeto_id ?? null,
      dados.parametros === undefined ? null : JSON.stringify(dados.parametros),
      Date.now(),
    )
  const job = obter_job(banco, id) as Job
  anunciar(banco, job)
  return job
}

export function obter_job(banco: DatabaseSync, id: string): Job | null {
  const linha = banco.prepare('SELECT * FROM jobs WHERE id = ?').get(id) as LinhaJob | undefined
  return linha ?? null
}

export function listar_jobs(banco: DatabaseSync): Job[] {
  const linhas = banco
    .prepare('SELECT * FROM jobs ORDER BY criado_em ASC, id ASC')
    .all() as LinhaJob[]
  return linhas
}

// fila-e-historico-jobs · 1.3 · Histórico paginado (D5): 50 por página, do mais novo para o
// mais antigo; `status` filtra e vale tanto para a página quanto para o total.
export const POR_PAGINA_HISTORICO = 50
export const STATUS_JOB: readonly StatusJob[] = ['pendente', 'executando', 'concluido', 'erro', 'interrompido']

export interface PaginaHistorico {
  jobs: Job[]
  total: number
  pagina: number
  por_pagina: number
}

export function listar_historico(
  banco: DatabaseSync,
  opcoes: { pagina: number; status?: StatusJob },
): PaginaHistorico {
  const filtro = opcoes.status ? 'WHERE status = ?' : ''
  const parametros = opcoes.status ? [opcoes.status] : []
  const { n } = banco
    .prepare(`SELECT COUNT(*) AS n FROM jobs ${filtro}`)
    .get(...parametros) as { n: number }
  const linhas = banco
    .prepare(`SELECT * FROM jobs ${filtro} ORDER BY criado_em DESC, rowid DESC LIMIT ? OFFSET ?`)
    .all(...parametros, POR_PAGINA_HISTORICO, (opcoes.pagina - 1) * POR_PAGINA_HISTORICO) as LinhaJob[]
  return { jobs: linhas, total: n, pagina: opcoes.pagina, por_pagina: POR_PAGINA_HISTORICO }
}

// fila-e-historico-jobs · 1.2 · Descarte: só job finalizado (concluido/erro/interrompido) sai.
// Toda remoção anuncia `jobs_removidos` { ids } (só quando houver ids).
function anunciar_removidos(banco: DatabaseSync, ids: string[]): void {
  if (ids.length > 0) barramentos.get(banco)?.emitir('jobs_removidos', { ids })
}

export function remover_job(banco: DatabaseSync, id: string): 'removido' | 'ativo' | 'inexistente' {
  const job = obter_job(banco, id)
  if (!job) return 'inexistente'
  if (job.status === 'pendente' || job.status === 'executando') return 'ativo'
  banco.prepare('DELETE FROM jobs WHERE id = ?').run(id)
  anunciar_removidos(banco, [id])
  return 'removido'
}

// Apaga todos os concluídos e devolve os ids removidos.
export function limpar_concluidos(banco: DatabaseSync): string[] {
  const ids = (banco.prepare("SELECT id FROM jobs WHERE status = 'concluido'").all() as { id: string }[]).map((l) => l.id)
  banco.prepare("DELETE FROM jobs WHERE status = 'concluido'").run()
  anunciar_removidos(banco, ids)
  return ids
}

// fila-e-historico-jobs · 1.5 · Limpeza por idade (D8). Concluídos saem após 7 dias; erros e
// interrompidos após 30. Um erro só sai se há job mais novo na mesma `referencia` (o card do
// episódio não perde o erro sozinho). Pendente e executando nunca saem.
export const DIAS_HISTORICO_CONCLUIDO = 7
export const DIAS_HISTORICO_FALHA = 30
const MS_DIA = 24 * 60 * 60 * 1000

export function limpar_jobs_antigos(banco: DatabaseSync, agora: number): string[] {
  const corte_concluido = agora - DIAS_HISTORICO_CONCLUIDO * MS_DIA
  const corte_falha = agora - DIAS_HISTORICO_FALHA * MS_DIA
  const ids = (
    banco
      .prepare(
        `DELETE FROM jobs WHERE
           (status = 'concluido' AND finalizado_em < ?)
           OR (status = 'interrompido' AND finalizado_em < ?)
           OR (status = 'erro' AND finalizado_em < ? AND (
                 referencia IS NULL
                 OR EXISTS (SELECT 1 FROM jobs o WHERE o.referencia = jobs.referencia AND o.criado_em > jobs.criado_em)))
         RETURNING id`,
      )
      .all(corte_concluido, corte_falha, corte_falha) as { id: string }[]
  ).map((l) => l.id)
  anunciar_removidos(banco, ids)
  return ids
}

export function marcar_executando(banco: DatabaseSync, id: string, agora: number = Date.now()): Job | null {
  banco.prepare("UPDATE jobs SET status = 'executando', iniciado_em = ? WHERE id = ?").run(agora, id)
  const job = obter_job(banco, id)
  if (job) anunciar(banco, job)
  return job
}

// Concluído limpa a falha anterior, se houver (o job pode ter falhado e sido retomado).
export function concluir_job(banco: DatabaseSync, id: string, agora: number): Job | null {
  banco
    .prepare("UPDATE jobs SET status = 'concluido', mensagem = NULL, sugestao = NULL, finalizado_em = ? WHERE id = ?")
    .run(agora, id)
  const job = obter_job(banco, id)
  if (job) anunciar(banco, job)
  return job
}

// C-8: a falha guarda mensagem + sugestao estruturadas no registro do job.
export function falhar_job(banco: DatabaseSync, id: string, mensagem: string, sugestao: string, agora: number): Job {
  banco
    .prepare("UPDATE jobs SET status = 'erro', mensagem = ?, sugestao = ?, finalizado_em = ? WHERE id = ?")
    .run(mensagem, sugestao, agora, id)
  const job = obter_job(banco, id) as Job
  anunciar(banco, job)
  return job
}

// executor-jobs · D-4 · Grava o progresso (0–100) e a etapa e anuncia o job. Job inexistente → null.
export function atualizar_progresso(banco: DatabaseSync, id: string, progresso: number, etapa?: string | null): Job | null {
  banco.prepare('UPDATE jobs SET progresso = ?, etapa = ? WHERE id = ?').run(progresso, etapa ?? null, id)
  const job = obter_job(banco, id)
  if (job) anunciar(banco, job)
  return job
}

// executor-jobs · D-5 · Início da execução: só um job 'pendente' passa a 'executando'
// (progresso 0, etapa e falha anteriores limpas). Outro estado → null (não executa).
// kits-e-motores · D7: grava `iniciado_em` (relógio do executor) no mesmo UPDATE.
// kits-e-motores · 3.5 (D7): `gpu` (a placa que pegou um job do grupo) também vai neste UPDATE,
// guardado por status: dois workers não pegam o mesmo job. Sem `gpu`, a coluna fica como está.
export function iniciar_execucao(banco: DatabaseSync, id: string, agora: number = Date.now(), gpu?: string): Job | null {
  const { changes } = banco
    .prepare(
      "UPDATE jobs SET status = 'executando', progresso = 0, etapa = NULL, mensagem = NULL, sugestao = NULL, iniciado_em = ?, gpu = COALESCE(?, gpu) WHERE id = ? AND status = 'pendente'",
    )
    .run(agora, gpu ?? null, id)
  if (Number(changes) === 0) return null
  const job = obter_job(banco, id)
  if (job) anunciar(banco, job)
  return job
}

// executor-jobs · D-5 · Estado final da execução. Só vale para job ainda 'executando':
// um job já interrompido (fechar o app, cancelamento) não é sobrescrito. Devolve o job atual.
export function finalizar_execucao(
  banco: DatabaseSync,
  id: string,
  final:
    | { status: 'concluido' }
    | { status: 'erro'; mensagem: string; sugestao: string }
    | { status: 'interrompido' },
  agora: number,
): Job | null {
  let changes: number | bigint
  if (final.status === 'concluido') {
    ;({ changes } = banco
      .prepare(
        "UPDATE jobs SET status = 'concluido', progresso = 100, mensagem = NULL, sugestao = NULL, finalizado_em = ? WHERE id = ? AND status = 'executando'",
      )
      .run(agora, id))
  } else if (final.status === 'erro') {
    ;({ changes } = banco
      .prepare("UPDATE jobs SET status = 'erro', mensagem = ?, sugestao = ?, finalizado_em = ? WHERE id = ? AND status = 'executando'")
      .run(final.mensagem, final.sugestao, agora, id))
  } else {
    ;({ changes } = banco
      .prepare("UPDATE jobs SET status = 'interrompido', finalizado_em = ? WHERE id = ? AND status = 'executando'")
      .run(agora, id))
  }
  const job = obter_job(banco, id)
  if (job && Number(changes) > 0) anunciar(banco, job)
  return job
}

// executor-jobs · D-6 · Cancelar job 'pendente': vira 'interrompido' com `cancelado_em`, e o
// worker não o vê mais. A guarda no UPDATE decide a corrida; outro estado → null.
export function cancelar_pendente(banco: DatabaseSync, id: string, agora: number): Job | null {
  const { changes } = banco
    .prepare("UPDATE jobs SET status = 'interrompido', cancelado_em = ?, finalizado_em = ? WHERE id = ? AND status = 'pendente'")
    .run(agora, agora, id)
  if (Number(changes) === 0) return null
  const job = obter_job(banco, id)
  if (job) anunciar(banco, job)
  return job
}

// executor-jobs · D-6 · Cancelar job 'executando': o mesmo padrão com guarda. Se o job já
// terminou (o `finalizar_execucao` chegou antes), não muda nada e devolve null. Quem chega
// depois (o `finalizar_execucao` do manipulador abortado) não sobrescreve nem anuncia de novo.
export function cancelar_executando(banco: DatabaseSync, id: string, agora: number): Job | null {
  const { changes } = banco
    .prepare("UPDATE jobs SET status = 'interrompido', cancelado_em = ?, finalizado_em = ? WHERE id = ? AND status = 'executando'")
    .run(agora, agora, id)
  if (Number(changes) === 0) return null
  const job = obter_job(banco, id)
  if (job) anunciar(banco, job)
  return job
}

// executor-jobs · D-4 · Próximo pendente do recurso `chave` (`gpu ?? 'compartilhada'`):
// interativo antes de batch e, na mesma classe, FIFO. Só lê, não muda o status.
// kits-e-motores · 3.5 (D7) · Com `grupo` (worker de uma placa da lista do ComfyUI), também
// entram os pendentes com `gpu = grupo.valor`, na mesma ordem. Se o primeiro for do grupo e
// `grupo.aceitar` o recusar (outra placa o terminaria antes), vale o próximo só desta chave.
export interface FiltroGrupo {
  valor: string
  aceitar: (job: Job) => boolean
}

const ORDEM_PENDENTES = "ORDER BY (prioridade = 'batch') ASC, criado_em ASC, rowid ASC LIMIT 1"

export function proximo_pendente(banco: DatabaseSync, chave: string, grupo?: FiltroGrupo): Job | null {
  const filtro_gpu = chave === CHAVE_COMPARTILHADA ? 'gpu IS NULL' : 'gpu = ?'
  const argumentos = chave === CHAVE_COMPARTILHADA ? [] : [chave]
  const so_da_chave = (): Job | null =>
    (banco
      .prepare(`SELECT * FROM jobs WHERE status = 'pendente' AND ${filtro_gpu} ${ORDEM_PENDENTES}`)
      .get(...argumentos) as LinhaJob | undefined) ?? null
  if (!grupo) return so_da_chave()
  const primeiro = banco
    .prepare(`SELECT * FROM jobs WHERE status = 'pendente' AND (${filtro_gpu} OR gpu = ?) ${ORDEM_PENDENTES}`)
    .get(...argumentos, grupo.valor) as LinhaJob | undefined
  if (!primeiro) return null
  if (primeiro.gpu !== grupo.valor || grupo.aceitar(primeiro)) return primeiro
  return so_da_chave()
}

// kits-e-motores · 3.5 (D7) · Jobs em execução agora (a regra de espera olha as placas ocupadas).
export function jobs_executando(banco: DatabaseSync): Job[] {
  return banco.prepare("SELECT * FROM jobs WHERE status = 'executando'").all() as LinhaJob[]
}

// C-10: o app fechou com jobs na GPU — eles voltam 'interrompidos', aguardando retomar.
export function ao_fechar_aplicacao(banco: DatabaseSync, agora: number): number {
  const { changes } = banco
    .prepare("UPDATE jobs SET status = 'interrompido', finalizado_em = ? WHERE status = 'executando'")
    .run(agora)
  const quantas = Number(changes)
  if (quantas > 0) {
    for (const job of listar_jobs(banco)) {
      if (job.status === 'interrompido') anunciar(banco, job)
    }
  }
  return quantas
}

// C-10: retomar devolve o job 'interrompido' ou 'erro' para a fila ('pendente'); qualquer
// outro estado não tem opção de retomar (null → a API responde 409).
// kits-e-motores · 3.5 (D7) · `gpu` (opcional) troca a coluna no mesmo UPDATE: o executor devolve
// ao grupo do ComfyUI o job de render que já tinha gravado uma placa.
export function retomar_job(banco: DatabaseSync, id: string, gpu?: string): Job | null {
  const job = obter_job(banco, id)
  if (!job || (job.status !== 'interrompido' && job.status !== 'erro')) return null
  banco
    .prepare(
      "UPDATE jobs SET status = 'pendente', sugestao = NULL, mensagem = NULL, cancelado_em = NULL, finalizado_em = NULL, progresso = 0, etapa = NULL, gpu = COALESCE(?, gpu) WHERE id = ?",
    )
    .run(gpu ?? null, id)
  const novo = obter_job(banco, id)
  if (novo) anunciar(banco, novo)
  return novo
}

// C-7 na base: pendentes ordenados com interativo antes de batch e, na mesma
// classe, na ordem de chegada (FIFO).
export function prontos_para_agendar(banco: DatabaseSync): Job[] {
  const linhas = banco
    .prepare(
      "SELECT * FROM jobs WHERE status = 'pendente' ORDER BY (prioridade = 'batch') ASC, criado_em ASC, id ASC",
    )
    .all() as LinhaJob[]
  return linhas
}
