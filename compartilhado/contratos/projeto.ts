// Contrato de resposta de Projeto (D7): espelha `Projeto` de backend/projetos/projetos.ts.
// `.strict()` para que campo novo no backend sem contrato quebre o teste.
import * as z from 'zod'
import { formato_da_serie_schema } from './formato'

export const esquema_projeto_resposta = z
  .object({
    id: z.string(),
    titulo: z.string(),
    descricao: z.string(),
    resolucao: z.enum(['720p', '1080p']),
    duracao_cena_s: z.number(),
    num_cenas: z.number(),
    modo_voz: z.enum(['narrado', 'personagens']),
    voz_narrador: z.string(),
    modo_video: z.enum(['ken_burns', 'movimento']),
    modelo_movimento: z.enum(['wan']),
    visual: z.string().nullable(),
    fallback_ken_burns: z.boolean(),
    // formatos · 2.1 · cópia do formato da série e o id do formato de origem (nulo se foi apagado).
    formato: formato_da_serie_schema,
    formato_origem_id: z.string().nullable(),
    modo_documento: z.enum(['integral', 'resumo', 'inspiracao']),
    nivel_resumo: z.enum(['essencial', 'equilibrado', 'detalhado']),
    // Só o nome e o tamanho do documento; o texto nunca vai na resposta.
    documento_nome: z.string().nullable(),
    documento_caracteres: z.number(),
    documento_paginas_total: z.number().nullable(),
    documento_pagina_inicio: z.number().nullable(),
    documento_pagina_fim: z.number().nullable(),
    alias: z.string(),
    enredo: z.string().nullable(),
    // estudio-base · 1.5 · canal da série (null em projeto antigo sem canal) e o nome dele (LEFT JOIN).
    canal_id: z.string().nullable(),
    canal_nome: z.string().nullable(),
    // vozes-ampliadas · 3.3 · idioma do canal da série (sem canal: `pt`).
    canal_idioma: z.enum(['pt', 'en']),
    criado_em: z.number(),
    atualizado_em: z.number(),
  })
  .strict()

export type ProjetoResposta = z.infer<typeof esquema_projeto_resposta>
