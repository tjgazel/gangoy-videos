// narracao-primeiro · D4 · Contrato da linha do tempo do episódio (JSON versionado, guardado no banco).
// Tempos em segundos (float); arquivos são caminhos relativos à pasta do projeto.
import * as z from 'zod'

export const VERSAO_LINHA_DO_TEMPO = 1
export const FPS_LINHA_DO_TEMPO = 30
export const LARGURA_LINHA_DO_TEMPO = 1920
export const ALTURA_LINHA_DO_TEMPO = 1080
// Deslocamento máximo do corte entre duas cenas, para antes ou depois (D3).
export const DESLOCAMENTO_MAX_CORTE_S = 1.5

const tempo = z.number().min(0)

// Campos comuns de todo item de trilha; `id` estável permite referências futuras (música, efeitos).
const base_item = {
  id: z.string().min(1),
  inicio_s: tempo,
  fim_s: tempo,
}

function fim_apos_inicio(item: { inicio_s: number; fim_s: number }): boolean {
  return item.fim_s >= item.inicio_s
}
const msg_tempo = { message: 'O fim do item não pode vir antes do início.', path: ['fim_s'] }

export const esquema_movimento_ken_burns = z.enum(['zoom_in', 'zoom_out', 'pan_esquerda', 'pan_direita'])

export const esquema_visual_cena = z.discriminatedUnion(
  'tipo',
  [
    z
      .object({ tipo: z.literal('imagem'), arquivo: z.string().min(1), movimento: esquema_movimento_ken_burns })
      .strict(),
    z.object({ tipo: z.literal('video'), arquivo: z.string().min(1), congelar_final: z.boolean() }).strict(),
    z.object({ tipo: z.literal('espera'), numero: z.number().int().min(1) }).strict(),
  ],
  { error: 'Visual de cena desconhecido: use imagem, video ou espera.' },
)

export const esquema_palavra_legenda = z
  .object({ texto: z.string(), inicio_s: tempo, fim_s: tempo })
  .strict()
  .refine(fim_apos_inicio, msg_tempo)

export const esquema_estilo_legenda = z
  .object({
    fonte: z.string().min(1),
    cor_texto: z.string().min(1),
    cor_destaque: z.string().min(1),
    posicao: z.enum(['baixo', 'centro', 'topo']),
    max_palavras: z.number().int().min(1).max(12),
  })
  .strict()

export const esquema_item_narracao = z
  .object({
    ...base_item,
    cena_id: z.string().min(1),
    arquivo: z.string().min(1),
    volume: z.number().min(0).max(2),
  })
  .strict()
  .refine(fim_apos_inicio, msg_tempo)

export const esquema_item_cena = z
  .object({ ...base_item, cena_id: z.string().min(1), visual: esquema_visual_cena })
  .strict()
  .refine(fim_apos_inicio, msg_tempo)

export const esquema_item_legenda = z
  .object({ ...base_item, cena_id: z.string().min(1), palavras: z.array(esquema_palavra_legenda).min(1) })
  .strict()
  .refine(fim_apos_inicio, msg_tempo)

export const esquema_trilha_narracao = z
  .object({ id: z.string().min(1), tipo: z.literal('narracao'), itens: z.array(esquema_item_narracao) })
  .strict()
export const esquema_trilha_cenas = z
  .object({ id: z.string().min(1), tipo: z.literal('cenas'), itens: z.array(esquema_item_cena) })
  .strict()
export const esquema_trilha_legenda = z
  .object({ id: z.string().min(1), tipo: z.literal('legenda'), itens: z.array(esquema_item_legenda) })
  .strict()

// Trilhas futuras (musica, sfx, grafico, transicao) entram como novos membros, com `versao: 2`.
export const esquema_trilha = z.discriminatedUnion(
  'tipo',
  [esquema_trilha_narracao, esquema_trilha_cenas, esquema_trilha_legenda],
  { error: 'Tipo de trilha desconhecido nesta versão: use narracao, cenas ou legenda.' },
)

export const esquema_linha_do_tempo = z
  .object({
    versao: z.literal(VERSAO_LINHA_DO_TEMPO, {
      error: `A versão da linha do tempo não é suportada: só a versão ${VERSAO_LINHA_DO_TEMPO} é aceita (a versão 2 não é suportada).`,
    }),
    fps: z.number().int().min(1),
    largura: z.number().int().min(1),
    altura: z.number().int().min(1),
    duracao_s: tempo,
    estilo_legenda: esquema_estilo_legenda,
    trilhas: z.array(esquema_trilha),
  })
  .strict()

// Ajustes guardados: corte entre duas cenas, chaveado pelo par de cena_id e pelas assinaturas de voz.
export const esquema_corte_ajustado = z
  .object({
    cena_a: z.string().min(1),
    cena_b: z.string().min(1),
    assinatura_a: z.string(),
    assinatura_b: z.string(),
    deslocamento_s: z.number().min(-DESLOCAMENTO_MAX_CORTE_S).max(DESLOCAMENTO_MAX_CORTE_S),
  })
  .strict()

export const esquema_ajustes_linha_do_tempo = z
  .object({
    cortes: z.array(esquema_corte_ajustado),
    // Override do estilo da marca do canal neste episódio (parcial).
    estilo_legenda: esquema_estilo_legenda.partial().optional(),
  })
  .strict()

// Corpo do PATCH: o servidor preenche as assinaturas; o cliente manda só o par de cenas e o deslocamento.
export const esquema_patch_linha_do_tempo = z
  .object({
    cortes: z
      .array(
        z
          .object({
            cena_a: z.string().min(1),
            cena_b: z.string().min(1),
            deslocamento_s: z
              .number()
              .min(-DESLOCAMENTO_MAX_CORTE_S, { message: 'O corte só pode mover até 1,5 s.' })
              .max(DESLOCAMENTO_MAX_CORTE_S, { message: 'O corte só pode mover até 1,5 s.' }),
          })
          .strict(),
      )
      .optional(),
    estilo_legenda: esquema_estilo_legenda.partial().optional(),
  })
  .strict()

// Cena que impede a montagem (fala sem palavras, por exemplo).
export const esquema_pendencia_linha_do_tempo = z
  .object({ cena_id: z.string(), numero: z.number().int(), motivo: z.string() })
  .strict()

// Resposta do GET/POST/PATCH `.../linha-do-tempo`.
export const esquema_resposta_linha_do_tempo = z
  .object({
    linha_do_tempo: esquema_linha_do_tempo,
    ajustes: esquema_ajustes_linha_do_tempo,
    desatualizada: z.boolean(),
    pendencias: z.array(esquema_pendencia_linha_do_tempo),
  })
  .strict()

export type MovimentoKenBurnsLinha = z.infer<typeof esquema_movimento_ken_burns>
export type VisualCena = z.infer<typeof esquema_visual_cena>
export type PalavraLegenda = z.infer<typeof esquema_palavra_legenda>
export type EstiloLegenda = z.infer<typeof esquema_estilo_legenda>
export type ItemNarracao = z.infer<typeof esquema_item_narracao>
export type ItemCena = z.infer<typeof esquema_item_cena>
export type ItemLegenda = z.infer<typeof esquema_item_legenda>
export type TrilhaNarracao = z.infer<typeof esquema_trilha_narracao>
export type TrilhaCenas = z.infer<typeof esquema_trilha_cenas>
export type TrilhaLegenda = z.infer<typeof esquema_trilha_legenda>
export type Trilha = z.infer<typeof esquema_trilha>
export type LinhaDoTempo = z.infer<typeof esquema_linha_do_tempo>
export type CorteAjustado = z.infer<typeof esquema_corte_ajustado>
export type AjustesLinhaDoTempo = z.infer<typeof esquema_ajustes_linha_do_tempo>
export type PatchLinhaDoTempo = z.infer<typeof esquema_patch_linha_do_tempo>
export type PendenciaLinhaDoTempo = z.infer<typeof esquema_pendencia_linha_do_tempo>
export type RespostaLinhaDoTempo = z.infer<typeof esquema_resposta_linha_do_tempo>
