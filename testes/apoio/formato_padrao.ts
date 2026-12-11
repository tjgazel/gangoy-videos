// formatos · 1.1/1.2 · Formato padrão dos testes (cópia do pronto Ficção) e helpers para gravar projeto direto no banco.
import type { DatabaseSync } from 'node:sqlite'
import { FORMATO_FICCAO } from '../../backend/formatos/prontos'
import type { DadosFormato, OrigemCampos } from '../../compartilhado/contratos/formato'

/** Dados do formato padrão de teste (cópia profunda, pode ser alterada pelo teste). */
export function dados_formato_padrao_teste(): DadosFormato {
  return structuredClone(FORMATO_FICCAO.dados)
}

/** Origem dos campos do padrão de teste: tudo `pronto`. */
export function origem_campos_padrao_teste(): OrigemCampos {
  return structuredClone(FORMATO_FICCAO.origem_campos)
}

/** JSON gravado em `projetos.formato` (`{ dados, origem_campos }`). */
export function formato_json_padrao_teste(): string {
  return JSON.stringify({ dados: dados_formato_padrao_teste(), origem_campos: origem_campos_padrao_teste() })
}

/** Define `formato.dados.forma.duracao_min` de um projeto já gravado (no lugar do antigo `max_min_episodio`). */
export function definir_duracao_formato(banco: DatabaseSync, projeto_id: string, duracao_min: number): void {
  const dados = dados_formato_padrao_teste()
  dados.forma.duracao_min = duracao_min
  banco
    .prepare('UPDATE projetos SET formato = ? WHERE id = ?')
    .run(JSON.stringify({ dados, origem_campos: origem_campos_padrao_teste() }), projeto_id)
}

/** `projeto.formato` como a API o devolve (padrão de teste, com a duração pedida). */
export function formato_da_serie_teste(duracao_min = 5): { dados: DadosFormato; origem_campos: OrigemCampos } {
  const dados = dados_formato_padrao_teste()
  dados.forma.duracao_min = duracao_min
  return { dados, origem_campos: origem_campos_padrao_teste() }
}
