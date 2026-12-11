// formatos · 1.2 (D3) · Os três formatos prontos (D3).
// O literal da `003_formatos.sql` repete estes dados; um teste os compara.
import { CAMINHOS_FORMATO, type DadosFormato, type OrigemCampos } from '../../compartilhado/contratos/formato'

export const ID_PRONTO_FICCAO = 'pronto:ficcao'

export const DADOS_FICCAO: DadosFormato = {
  forma: {
    gancho: 'Uma cena concreta que abre no meio da ação.',
    promessa_s: 25,
    fechamento: 'Um desfecho que fecha o arco e deixa uma pergunta no ar.',
    ppm: 150,
    duracao_min: 5,
  },
  corpo: {
    tipo: 'livre',
    orientacao: 'Cenas encadeadas com personagens e diálogo, sem estrutura fixa.',
  },
  falas: 'dialogo',
  tom: 'Narrativo e envolvente, com emoção contida.',
  licoes: [],
  estilo_cena: {
    proporcao_grafico: 0,
    proporcao_video_ia: 0.15,
    graficos: ['cartela'],
    clima_musica: 'Trilha cinematográfica, tensa e emotiva.',
    efeitos: 'frequentes',
  },
}

export const ID_PRONTO_DOCUMENTAL = 'pronto:documental'
export const ID_PRONTO_LISTA = 'pronto:lista'

export const DADOS_DOCUMENTAL: DadosFormato = {
  forma: {
    gancho: 'Um fato chocante em uma frase.',
    promessa_s: 25,
    fechamento: 'Um fecho que resume o que mudou e aponta o que vem depois.',
    ppm: 155,
    duracao_min: 8,
  },
  corpo: {
    tipo: 'cronologia',
    orientacao: 'Os fatos em ordem de tempo, cada bloco com uma virada e o contexto necessário.',
  },
  falas: 'so_narrador',
  tom: 'Informativo e direto, com curiosidade.',
  licoes: [],
  estilo_cena: {
    proporcao_grafico: 0.2,
    proporcao_video_ia: 0.1,
    graficos: ['cartela', 'numero', 'citacao'],
    clima_musica: 'Trilha discreta de documentário, com tensão leve.',
    efeitos: 'poucos',
  },
}

export const DADOS_LISTA: DadosFormato = {
  forma: {
    gancho: 'A promessa do item número 1, sem revelá-lo.',
    promessa_s: 25,
    fechamento: 'O item número 1 e uma frase que convida a comentar a própria lista.',
    ppm: 160,
    duracao_min: 8,
  },
  corpo: {
    tipo: 'lista',
    orientacao: 'Itens numerados em contagem regressiva, cada um com um fato e um exemplo.',
  },
  falas: 'so_narrador',
  tom: 'Animado e rápido, com ritmo de contagem.',
  licoes: [],
  estilo_cena: {
    proporcao_grafico: 0.3,
    proporcao_video_ia: 0.1,
    graficos: ['cartela', 'numero', 'lista'],
    clima_musica: 'Trilha animada e marcada, com ritmo constante.',
    efeitos: 'poucos',
  },
}

export interface FormatoPronto {
  id: string
  nome: string
  descricao: string
  origem: 'pronto'
  dados: DadosFormato
  origem_campos: OrigemCampos
}

const todo_pronto = (): OrigemCampos => Object.fromEntries(CAMINHOS_FORMATO.map((c) => [c, 'pronto'])) as OrigemCampos

export const FORMATO_FICCAO: FormatoPronto = {
  id: ID_PRONTO_FICCAO,
  nome: 'Ficção com personagens',
  descricao: 'História com personagens e diálogo, como o roteiro sempre foi.',
  origem: 'pronto',
  dados: DADOS_FICCAO,
  origem_campos: todo_pronto(),
}

export const FORMATO_DOCUMENTAL: FormatoPronto = {
  id: ID_PRONTO_DOCUMENTAL,
  nome: 'Documental narrado',
  descricao: 'Um narrador conta fatos em ordem de tempo, com gráficos e citações.',
  origem: 'pronto',
  dados: DADOS_DOCUMENTAL,
  origem_campos: todo_pronto(),
}

export const FORMATO_LISTA: FormatoPronto = {
  id: ID_PRONTO_LISTA,
  nome: 'Lista / Top N',
  descricao: 'Contagem de itens numerados, narrada, com números e listas na tela.',
  origem: 'pronto',
  dados: DADOS_LISTA,
  origem_campos: todo_pronto(),
}

/** Os três prontos, na ordem da listagem. */
export const FORMATOS_PRONTOS: readonly FormatoPronto[] = [FORMATO_FICCAO, FORMATO_DOCUMENTAL, FORMATO_LISTA]
