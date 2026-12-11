// referencias-visuais · 3.2 (D4, D6) · Estado da referência visual de uma ficha e as ações de aprovar e remover.
// O campo `referencia` sai só do banco (colunas, candidatas, jobs ativos e visual da série), sem ler o disco;
// a URL leva `?v=` com a data da aprovação ou da candidata, para o cache do navegador.
import { copyFileSync, existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { ReferenciaFicha } from '../../compartilhado/contratos/personagem'
import { VISUAIS } from '../modelos/visuais'
import { ErroOperacional } from '../nucleo/erros'
import { gravar_atomico } from '../nucleo/gravacao_atomica'
import { pasta_ficha } from '../nucleo/caminhos'
import { assinatura_candidata, prompt_referencia, type TipoReferencia } from './prompt_referencia'

export const NOME_REFERENCIA = 'referencia.png'
export const nome_candidata = (indice: number): string => `candidata_${indice}.png`

// Texto de estilo do visual da série ('personalizado', nulo ou desconhecido: sem estilo).
export function estilo_da_serie(visual: string | null | undefined): string | null {
  return VISUAIS.find((v) => v.id === visual)?.estilo_prompt ?? null
}

// Assinatura do prompt de candidata de hoje; null quando a ficha não tem o inglês (não há prompt).
export function assinatura_de_hoje(
  ficha: { tipo: TipoReferencia; descricao_visual_en: string | null; seed: string },
  visual: string | null,
): string | null {
  try {
    return assinatura_candidata(prompt_referencia(ficha, estilo_da_serie(visual)))
  } catch {
    return null
  }
}

export const url_ficha = (projeto_id: string, ficha_id: string, arquivo: string, versao: number): string =>
  `/api/midia/${encodeURIComponent(projeto_id)}/fichas/${encodeURIComponent(ficha_id)}/${arquivo}?v=${versao}`

// `linha` é a linha de `personagens`; `visual` é o visual da série (`projetos.visual`).
export function ler_referencia(banco: DatabaseSync, linha: Record<string, unknown>, visual: string | null): ReferenciaFicha {
  const id = linha.id as string
  const projeto_id = linha.projeto_id as string
  const indice = (linha.referencia_indice as number | null | undefined) ?? null
  const aprovada = indice !== null
  const candidatas = (
    banco
      .prepare('SELECT indice, criada_em FROM candidatas_referencia WHERE personagem_id = ? ORDER BY indice')
      .all(id) as Array<{ indice: number; criada_em: number }>
  ).map((c) => ({ indice: c.indice, url: url_ficha(projeto_id, id, nome_candidata(c.indice), c.criada_em) }))
  const gerando = Boolean(
    banco
      .prepare("SELECT 1 FROM jobs WHERE referencia LIKE ? AND status IN ('pendente', 'executando') LIMIT 1")
      .get(`ref_visual:${id}:%`),
  )
  const atual = aprovada
    ? assinatura_de_hoje(
        {
          tipo: ((linha.tipo as TipoReferencia | undefined) ?? 'personagem'),
          descricao_visual_en: (linha.descricao_visual_en as string | null | undefined) ?? null,
          seed: linha.seed as string,
        },
        visual,
      )
    : null
  return {
    aprovada,
    url: aprovada ? url_ficha(projeto_id, id, NOME_REFERENCIA, (linha.referencia_aprovada_em as number | null) ?? 0) : null,
    indice,
    desatualizada: aprovada && atual !== (linha.referencia_assinatura as string | null),
    candidatas,
    gerando,
  }
}

interface FichaEProjeto {
  id: string
  projeto_id: string
  alias: string
}

function buscar_ficha(banco: DatabaseSync, ficha_id: string): FichaEProjeto {
  const linha = banco
    .prepare('SELECT p.id AS id, p.projeto_id AS projeto_id, j.alias AS alias FROM personagens p JOIN projetos j ON j.id = p.projeto_id WHERE p.id = ?')
    .get(ficha_id) as FichaEProjeto | undefined
  if (!linha) throw new ErroOperacional('Personagem não encontrado.', 'Atualize a lista de personagens.', 404)
  return linha
}

// D6 · Copia a candidata para `referencia.png` e grava índice, assinatura (a da candidata) e data. Aprovar
// outra candidata troca a referência. 404 sem a ficha; 409 se a candidata ainda não foi gerada.
export async function aprovar_referencia(banco: DatabaseSync, workspace: string, ficha_id: string, indice: number): Promise<void> {
  const ficha = buscar_ficha(banco, ficha_id)
  const candidata = banco
    .prepare('SELECT assinatura FROM candidatas_referencia WHERE personagem_id = ? AND indice = ?')
    .get(ficha_id, indice) as { assinatura: string } | undefined
  const pasta = pasta_ficha(workspace, ficha.alias, ficha_id)
  const origem = path.join(pasta, nome_candidata(indice))
  if (!candidata || !existsSync(origem)) {
    throw new ErroOperacional(
      `A candidata ${indice} ainda não foi gerada.`,
      'Espere a rodada terminar ou gere as candidatas de novo.',
      409,
    )
  }
  await gravar_atomico(path.join(pasta, NOME_REFERENCIA), async (tmp) => copyFileSync(origem, tmp))
  banco
    .prepare('UPDATE personagens SET referencia_indice = ?, referencia_assinatura = ?, referencia_aprovada_em = ? WHERE id = ?')
    .run(indice, candidata.assinatura, Date.now(), ficha_id)
}

// Apaga `referencia.png` e limpa a aprovação, mantendo as candidatas. Sem referência: não muda nada.
export function remover_referencia(banco: DatabaseSync, workspace: string, ficha_id: string): void {
  const ficha = buscar_ficha(banco, ficha_id)
  rmSync(path.join(pasta_ficha(workspace, ficha.alias, ficha_id), NOME_REFERENCIA), { force: true })
  banco
    .prepare('UPDATE personagens SET referencia_indice = NULL, referencia_assinatura = NULL, referencia_aprovada_em = NULL WHERE id = ?')
    .run(ficha_id)
}
