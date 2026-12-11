// apagar-serie · Respostas de `DELETE /api/projetos/:id` e de `GET /api/projetos/:id/exclusao`.

// Resposta do DELETE: jobs cancelados antes de apagar e nomes das vozes que ficaram sem dono.
export interface RespostaApagarSerie {
  ok: true
  jobs_cancelados: number
  vozes_sem_dono: string[]
}

// Resumo do que a exclusão apaga, sem efeito colateral.
export interface ResumoExclusaoSerie {
  titulo: string
  canal_id: string | null
  episodios: number
  audios: number
  vozes_sem_dono: string[]
  jobs_ativos: number
}
