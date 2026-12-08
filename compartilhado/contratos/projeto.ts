// Contrato de resposta de Projeto (D7): espelha `Projeto` de backend/modulos/projetos.ts.
// `.strict()` para que campo novo no backend sem contrato quebre o teste.
import * as z from 'zod'

export const esquema_projeto_resposta = z
  .object({
    id: z.string(),
    titulo: z.string(),
    descricao: z.string(),
    modelo: z.string(),
    estilo: z.string().nullable(),
    resolucao: z.enum(['720p', '1080p']),
    duracao_cena_s: z.number(),
    num_cenas: z.number(),
    modo_voz: z.enum(['narrado', 'personagens']),
    voz_narrador: z.string(),
    checkpoint: z.string().nullable(),
    modo_video: z.enum(['ken_burns', 'movimento']),
    modelo_movimento: z.enum(['ltx', 'wan']),
    visual: z.string().nullable(),
    fallback_ken_burns: z.boolean(),
    max_min_episodio: z.number(),
    seguir_documento: z.boolean(),
    // voz-provedores · 1.7 · Provedor do elenco automático (migration 031; 'local' padrão).
    provedor_elenco: z.enum(['local', 'nuvem']),
    // Só o nome e o tamanho do documento; o texto nunca vai na resposta.
    documento_nome: z.string().nullable(),
    documento_caracteres: z.number(),
    documento_paginas_total: z.number().nullable(),
    documento_pagina_inicio: z.number().nullable(),
    documento_pagina_fim: z.number().nullable(),
    alias: z.string(),
    enredo: z.string().nullable(),
    criado_em: z.number(),
    atualizado_em: z.number(),
  })
  .strict()

export type ProjetoResposta = z.infer<typeof esquema_projeto_resposta>
