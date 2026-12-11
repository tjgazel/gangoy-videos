// vozes-gratis · 2.5 · Contrato da API de vozes próprias do VoxCPM2 (design D3).
// GET    /api/vozes-locais            → RespostaListaVozesLocais
// POST   /api/vozes-locais/desenhada  (CorpoVozDesenhada, JSON) → 201 RespostaVozLocal
// POST   /api/vozes-locais/clonada    corpo CRU = o áudio (Content-Type: application/octet-stream),
//        campos na query (QueryVozClonada) → 201 RespostaVozLocal
// POST   /api/vozes-locais/previa     (CorpoPreviaVozLocal, JSON) → 200 RespostaPreviaVozLocal;
//        motor não pronto → 503. Nada é salvo: o front guarda a última semente ouvida e a envia
//        ao salvar a desenhada. O WAV vem em base64 no JSON (vira `data:audio/wav;base64,...`
//        direto no <audio>, sem header extra a expor no CORS).
// POST   /api/vozes-locais/checagem  (CorpoChecagemVozLocal, JSON até 5 MB) → 200 ChecagemVoz
//        (vozes-automaticas · 4.2 · D9). Roda na CPU e não salva nada; WAV inválido → 400.
// DELETE /api/vozes-locais/:id        → 204 | 404 | 409 { erro, sugestao, usos: UsoVozApi[] }
//        (apagar-serie · D8: voz em uso em qualquer série não se apaga; cada voz de GET traz `usos`).
// Erros: { erro, sugestao } em pt-BR (400 nos dados inválidos).

export type TipoVozLocalApi = 'desenhada' | 'clonada'
export type GeneroVozLocalApi = 'feminino' | 'masculino'
export type FaixaEtariaVozLocalApi = 'crianca' | 'adulto' | 'idoso'

// apagar-serie · 2.1 (D8) · Onde a voz é usada: `canal` nulo = série sem canal; `onde` = "narrador" ou "personagem <nome>".
export interface UsoVozApi {
  canal: string | null
  serie: string
  onde: string
}

export interface VozLocalApi {
  id: string
  voz_id: string // `voxcpm/<id>`
  nome: string
  tipo: TipoVozLocalApi
  descricao: string | null
  semente: number | null
  arquivo_referencia: string | null
  transcricao_referencia: string | null
  genero: GeneroVozLocalApi | null
  faixa_etaria: FaixaEtariaVozLocalApi | null
  autorizacao_em: number | null
  criada_em: number
  padrao: boolean // voz padrão (id `padrao-<chave>`, change vozes-padrao)
  // vozes-ampliadas · 2.3 · idioma do conjunto (voz do usuário: nulo) e origem da padrão clonada.
  idioma: 'pt' | 'en' | null
  fonte: string | null
  licenca: string | null
  link_fonte: string | null
  // vozes-automaticas · 1.3: série dona da voz gerada (nulo nas vozes padrão e do usuário).
  projeto_id: string | null
  // apagar-serie · 2.1: usos da voz (só em GET /api/vozes-locais); lista vazia = pode apagar.
  usos?: UsoVozApi[]
}

export interface RespostaListaVozesLocais {
  vozes: VozLocalApi[]
}

// vozes-padrao · 1.3
// GET  /api/vozes-locais/padrao           → RespostaVozesPadrao
// POST /api/vozes-locais/padrao/restaurar → RespostaListaVozesLocais (só as recriadas)
// PUT  /api/vozes-locais/padrao/aviso     → 204 (aviso marcado como visto)
export interface RespostaVozesPadrao {
  faltam: number
  aviso: 'pendente' | 'visto' | null
}

export interface RespostaVozLocal {
  voz: VozLocalApi
}

export interface CorpoVozDesenhada {
  nome: string
  descricao: string
  semente: number
  genero?: GeneroVozLocalApi | null
  faixa_etaria?: FaixaEtariaVozLocalApi | null
}

// Valores da query string do upload. `autorizacao` precisa ser "true" (a confirmação
// "Tenho autorização para usar esta voz"); `extensao` (ex.: "mp3") só nomeia o temporário.
export interface QueryVozClonada {
  nome: string
  autorizacao: 'true' | 'false'
  transcricao?: string
  genero?: GeneroVozLocalApi
  faixa_etaria?: FaixaEtariaVozLocalApi
  extensao?: string
}

export interface CorpoPreviaVozLocal {
  descricao: string
  texto?: string // até 300 caracteres; ausente = frase padrão
  semente?: number // inteiro ≥ 0; ausente = sorteada
}

export interface RespostaPreviaVozLocal {
  semente: number
  wav_base64: string
  // vozes-padrao · 4.10 · Descrição enviada ao VoxCPM2 (em inglês; igual à digitada se já estava).
  // O front a reusa nas outras variações e ao salvar a voz, para o som não mudar.
  descricao_modelo: string
}

// vozes-automaticas · 4.2 · D9 · Checagem do áudio da prévia (a resposta é um `ChecagemVoz`).
// `projeto_id` (quando o diálogo abre pelo cartão do personagem) liga o idioma esperado (o do canal
// da série) e a comparação de timbre; sem ele, `idioma` e `semelhanca` não são comparados.
export interface CorpoChecagemVozLocal {
  wav_base64: string
  texto: string // o texto falado no áudio
  genero?: GeneroVozLocalApi | null
  faixa_etaria?: FaixaEtariaVozLocalApi | null
  projeto_id?: string | null
}
