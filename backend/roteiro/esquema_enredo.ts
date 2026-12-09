// F1 · T-1 · Contrato de resposta do enredo (C-8): JSON que o Ollama deve
// devolver quando o usuário dispara `gerar-enredo`. Validação strict (D-1):
// qualquer campo desconhecido na raiz ou dentro de `cenas` é rejeitado com o
// caminho claro do campo. `cenas` deve ter ≥ 1 item (DT-4).
import { z } from 'zod'
import { validar, type ResultadoValidacao } from '../nucleo/validar'

// episodios-e-documento · 4.1 · Cena e personagem extraídos para reuso nos contratos por fase.
const esquema_cena = z
  .object({
    ordem:     z.number().int().min(1),
    descricao: z.string().min(1),
    // F3 · T-2.2 · Cena com fala (spec enredo-cenas): fala do personagem
    // e quem fala na cena — obrigatórios na resposta do Ollama.
    // projetos-e-cast (verificação na tela): cena só visual pode vir com fala vazia. Grava ''
    // (não null): a voz e a montagem usam `texto_fala ?? descricao`, e '' mantém a cena em silêncio.
    texto_fala: z.string().nullable().transform((t) => (t ?? '').trim()),
    falante:    z.string().min(1),
    // projetos-e-cast · D-4 · duração escolhida pelo modelo (3 a 6 s), obrigatória.
    duracao_s:  z.number().int().min(3).max(12),
    // Descrição visual curta em inglês para o SDXL (obrigatória) e o mesmo em português; o
    // movimento (o que se move e a câmera) também vem nos dois idiomas, opcional.
    prompt_visual: z.string().trim().min(1).max(400),
    prompt_visual_pt: z.string().trim().max(400).optional(),
    prompt_movimento: z.string().trim().max(200).optional(),
    prompt_movimento_pt: z.string().trim().max(200).optional(),
    // Nomes de quem aparece na cena (até 4; a normalização da fase 2 trunca antes do zod).
    presentes: z.array(z.string()).max(6).optional(),
    // Nome do lugar da cena (fase 2); o servidor só grava se for ficha de cenário.
    cenario: z.string().trim().min(1).optional(),
    // Parte da fala dividida (0, 1, 2…): preenchida pela normalização, o modelo não precisa mandar.
    variacao: z.number().int().min(0).optional(),
  })
  .strict()

// O modelo às vezes manda "Feminina", "neutro" ou omite o gênero (ex.: espíritos, animais).
// Em vez de recusar o plano inteiro: feminino/masculino (com flexão e caixa) ou nulo.
function normalizar_genero(valor: unknown): 'feminino' | 'masculino' | null {
  if (typeof valor !== 'string') return null
  const v = valor.trim().toLowerCase()
  if (v === 'feminino' || v === 'feminina') return 'feminino'
  if (v === 'masculino' || v === 'masculina') return 'masculino'
  return null
}

// Faixa etária desconhecida ou ausente vira nula (= adulto na escolha da voz), sem recusar a resposta.
function normalizar_faixa(valor: unknown): 'crianca' | 'adulto' | 'idoso' | null {
  if (typeof valor !== 'string') return null
  const v = valor.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  return v === 'crianca' || v === 'adulto' || v === 'idoso' ? v : null
}

const esquema_personagem = z
  .object({
    nome:             z.string().min(1),
    descricao_visual: z.string().min(1),
    // Mesma descrição física em inglês (opcional); passa por `garantir_ingles` antes de gravar.
    descricao_visual_en: z.string().trim().min(1).max(600).optional(),
    genero:           z.preprocess(normalizar_genero, z.enum(['feminino', 'masculino']).nullable()),
    faixa_etaria:     z.preprocess(normalizar_faixa, z.enum(['crianca', 'adulto', 'idoso']).nullable()).optional(),
  })
  .strict()

export const esquema_enredo = z
  .object({
    ok: z.literal(true),
    enredo: z.string().min(1),
    cenas: z.array(esquema_cena).min(1),
    // projetos-e-cast · D-4 · cast sugerido pelo modelo (opcional, padrão []).
    personagens: z.array(esquema_personagem).default([]),
  })
  .strict()

export type EnredoOllama = z.infer<typeof esquema_enredo>

// episodios-e-documento · 4.9 · D9: um momento por bloco de ~1,5 min, de 2 a 8 por episódio.
const esquema_momentos = z.array(z.string().trim().min(1)).min(2).max(8)

// roteiro-e-objetos · D2: objeto ou cenário do plano (visual nos dois idiomas).
const esquema_ficha_extra = z
  .object({
    nome: z.string().trim().min(1),
    descricao_visual: z.string().trim().min(1),
    descricao_visual_en: z.string().trim().min(1).max(600).optional(),
  })
  .strict()

function montar_esquema_plano<M extends z.ZodTypeAny>(momentos: M) {
  return z
    .object({
      ok: z.literal(true),
      enredo: z.string().min(1),
      personagens: z.array(esquema_personagem).default([]),
      objetos: z.array(esquema_ficha_extra).default([]),
      cenarios: z.array(esquema_ficha_extra).default([]),
      episodios: z
        .array(
          z
            .object({
              titulo: z.string().min(1),
              resumo: z.string().min(1),
              momentos,
            })
            .strict(),
        )
        .min(1)
        .max(20),
    })
    .strict()
}

// episodios-e-documento · 4.1 · Fase 1 (plano de episódios): enredo, personagens e 1 a 20 episódios.
// 4.9 · D9: sem documento, cada episódio traz `momentos` (2 a 8), que viram os blocos.
export const esquema_plano = montar_esquema_plano(esquema_momentos)

export type PlanoOllama = z.infer<typeof esquema_plano>

// documento-por-paginas · 1.6 · D7: resposta de um lote da fase 1 com documento: resumo acumulado,
// personagens vistos até aqui e um item por episódio do lote (o servidor confere os números).
export const esquema_lote_documento = z
  .object({
    ok: z.literal(true),
    resumo: z.string().trim().min(1),
    personagens: z.array(esquema_personagem).default([]),
    episodios: z
      .array(
        z
          .object({
            numero: z.number().int().min(1),
            titulo: z.string().trim().min(1),
            resumo: z.string().trim().min(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()

export type LoteDocumentoOllama = z.infer<typeof esquema_lote_documento>

// episodios-e-documento · 4.1 · Fase 2 (cenas de um episódio).
export const esquema_episodio = z
  .object({
    ok: z.literal(true),
    cenas: z.array(esquema_cena).min(1),
    // Só os personagens NOVOS do bloco (com visual e gênero); o cast é só por adição.
    personagens: z.array(esquema_personagem).default([]),
    // roteiro-e-objetos · D2: objetos e cenários NOVOS do bloco (só acrescentam).
    objetos: z.array(esquema_ficha_extra).default([]),
    cenarios: z.array(esquema_ficha_extra).default([]),
  })
  .strict()

export type EpisodioOllama = z.infer<typeof esquema_episodio>

export function validar_enredo(json: unknown): ResultadoValidacao<EnredoOllama> {
  return validar(esquema_enredo, json)
}
