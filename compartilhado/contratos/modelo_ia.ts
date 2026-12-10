// modelo-padrao · D8 · Mensagem e sugestão do erro "sem modelo de IA escolhido". O backend lança o erro
// com estes textos e o frontend reconhece a sugestão para mostrar o link para Sistema: uma constante só.
export const MSG_SEM_MODELO_IA = 'Nenhum modelo de IA foi escolhido.'
export const SUGESTAO_SEM_MODELO_IA = 'Escolha o modelo de IA em Sistema.'

// modelo-padrao · D5 · Modelo com visão na lista de Sistema. `cabe_na_vram`: nulo quando o tamanho ou a VRAM
// não são conhecidos.
export interface ModeloIa {
  nome: string
  tamanho_bytes: number | null
  cabe_na_vram: boolean | null
}

// Corpo de GET /api/ollama/modelos e de PUT /api/ollama/modelo.
export interface ListaModelosIa {
  modelos: ModeloIa[]
  escolhido: string | null
  escolhido_instalado: boolean
  sugerido: string | null
  vram_total_gb: number | null
}
