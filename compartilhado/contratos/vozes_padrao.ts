// vozes-padrao · 1.1 · As 14 vozes padrão do VoxCPM2 (spec voz-local-voxcpm "Vozes padrão", design D1–D2).
// Cada voz é só descrição + semente: o backend as cadastra no workspace com o id fixo
// `padrao-<chave>` (D1), e restaurar recria o mesmo id. A ordem desta lista é a ordem do
// seletor e do rodízio (criança, adulto, idoso, narrador). Mudar a descrição ou a semente
// de uma chave já semeada não atualiza workspaces existentes; só chaves novas entram.
// As sementes vêm da página de candidatas (A = 11, B = 42, C = 777).

export type ChaveVozPadrao =
  | 'crianca_m1' | 'crianca_m2' | 'crianca_f1' | 'crianca_f2'
  | 'adulto_m1' | 'adulto_m2' | 'adulto_f1' | 'adulto_f2'
  | 'idoso_m1' | 'idoso_m2' | 'idoso_f1' | 'idoso_f2'
  | 'narrador_m' | 'narrador_f'

export interface VozPadrao {
  chave: ChaveVozPadrao
  nome: string
  descricao: string
  semente: number
  genero: 'feminino' | 'masculino'
  faixa_etaria: 'crianca' | 'adulto' | 'idoso'
}

export const PREFIXO_ID_PADRAO = 'padrao-'

export function id_voz_padrao(chave: ChaveVozPadrao): string {
  return `${PREFIXO_ID_PADRAO}${chave}`
}

// vozes-padrao · 2.2 · Narrador de um projeto novo (spec voz-tts — "Narrador padrão").
export const VOZ_NARRADOR_PADRAO = `voxcpm/${PREFIXO_ID_PADRAO}narrador_f`

// As vozes padrão dos narradores (`padrao-narrador_m` e `padrao-narrador_f`), com ou sem `voxcpm/`.
export function e_narrador_padrao(id: string): boolean {
  const nativo = id.startsWith('voxcpm/') ? id.slice('voxcpm/'.length) : id
  return nativo.startsWith(`${PREFIXO_ID_PADRAO}narrador_`)
}

export function e_voz_padrao(id: string): boolean {
  const nativo = id.startsWith('voxcpm/') ? id.slice('voxcpm/'.length) : id
  return nativo.startsWith(PREFIXO_ID_PADRAO)
}

export const VOZES_PADRAO: readonly VozPadrao[] = [
  { chave: 'crianca_m1', nome: 'Menino curioso', genero: 'masculino', faixa_etaria: 'crianca', semente: 101, descricao: 'A nine-year-old schoolboy\'s voice, clearly a boy, boyish timbre, slightly rough, playful' },
  { chave: 'crianca_m2', nome: 'Menino tímido', genero: 'masculino', faixa_etaria: 'crianca', semente: 303, descricao: 'A little boy around eight years old, soft boyish voice, shy and gentle, male child' },
  { chave: 'crianca_f1', nome: 'Menina animada', genero: 'feminino', faixa_etaria: 'crianca', semente: 42, descricao: 'A little Brazilian girl, eight years old, high-pitched girlish voice, excited and giggly' },
  { chave: 'crianca_f2', nome: 'Menina calma', genero: 'feminino', faixa_etaria: 'crianca', semente: 303, descricao: 'A young girl around nine, clear and steady girlish voice, thoughtful and serious' },
  { chave: 'adulto_m1', nome: 'Homem confiante', genero: 'masculino', faixa_etaria: 'adulto', semente: 11, descricao: 'A Brazilian man in his mid thirties, firm and confident male voice, medium-low pitch' },
  { chave: 'adulto_m2', nome: 'Rapaz brincalhão', genero: 'masculino', faixa_etaria: 'adulto', semente: 11, descricao: 'A young Brazilian man in his twenties, light and friendly male voice, playful' },
  { chave: 'adulto_f1', nome: 'Mulher determinada', genero: 'feminino', faixa_etaria: 'adulto', semente: 42, descricao: 'A Brazilian woman in her thirties, clear and firm female voice, determined' },
  { chave: 'adulto_f2', nome: 'Moça acolhedora', genero: 'feminino', faixa_etaria: 'adulto', semente: 777, descricao: 'A young Brazilian woman in her twenties, soft, sweet and warm female voice' },
  { chave: 'idoso_m1', nome: 'Vovô sábio', genero: 'masculino', faixa_etaria: 'idoso', semente: 42, descricao: 'An elderly Brazilian man in his seventies, old raspy male voice, speaks slowly and wisely' },
  { chave: 'idoso_m2', nome: 'Vovô bem-humorado', genero: 'masculino', faixa_etaria: 'idoso', semente: 11, descricao: 'An old Brazilian grandfather in his late sixties, aged male voice, tired but good-humored and kind' },
  { chave: 'idoso_f1', nome: 'Vovó doce', genero: 'feminino', faixa_etaria: 'idoso', semente: 42, descricao: 'An elderly Brazilian grandmother in her seventies, old and slightly shaky female voice, sweet and caring' },
  { chave: 'idoso_f2', nome: 'Contadora de lendas', genero: 'feminino', faixa_etaria: 'idoso', semente: 101, descricao: 'An old Brazilian woman in her eighties, deep and husky aged female voice, slow, mysterious storyteller' },
  { chave: 'narrador_m', nome: 'Narrador', genero: 'masculino', faixa_etaria: 'adulto', semente: 11, descricao: 'A Brazilian man, deep and engaging male voice, documentary narrator' },
  { chave: 'narrador_f', nome: 'Narradora', genero: 'feminino', faixa_etaria: 'adulto', semente: 42, descricao: 'Mulher adulta brasileira, voz feminina suave, calma e acolhedora, narradora de documentário' },
]
