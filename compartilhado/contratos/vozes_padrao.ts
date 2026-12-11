// vozes-padrao · 1.1 · As vozes padrão do VoxCPM2 (14 originais + 38 de vozes-ampliadas = 52) (spec voz-local-voxcpm "Vozes padrão", design D1–D2).
// Cada voz é só descrição + semente: o backend as cadastra no workspace com o id fixo
// `padrao-<chave>` (D1), e restaurar recria o mesmo id. A ordem desta lista é a ordem do
// seletor e do rodízio (criança, adulto, idoso, narrador). Mudar a descrição ou a semente
// de uma chave já semeada não atualiza workspaces existentes; só chaves novas entram.
// As sementes das 14 originais vêm da página de candidatas (A = 11, B = 42, C = 777); 4 delas (narrador_f, adulto_f1, adulto_f2, idoso_f1) tiveram a descrição ou a semente corrigidas pela checagem automática. As das 38 novas passaram na checagem automática (idioma e clareza pelo transcritor, altura pela faixa e diferença de timbre no grupo); 6 delas tiveram semente ou descrição trocadas por ela.

export type ChaveVozPadrao = string
export type IdiomaVozPadrao = 'pt' | 'en'

// vozes-ampliadas · 1.2 (D4): idioma, papel e tipo por voz. Desenhada traz descrição e semente;
// clonada traz só a semente (o áudio, a transcrição e a licença vêm da ficha do pacote).
interface VozPadraoBase {
  chave: ChaveVozPadrao
  nome: string
  semente: number
  genero: 'feminino' | 'masculino'
  faixa_etaria: 'crianca' | 'adulto' | 'idoso'
  idioma: IdiomaVozPadrao
  papel: 'personagem' | 'narrador'
}
export interface VozPadraoDesenhada extends VozPadraoBase { tipo: 'desenhada'; descricao: string }
export interface VozPadraoClonada extends VozPadraoBase { tipo: 'clonada' }
export type VozPadrao = VozPadraoDesenhada | VozPadraoClonada

export const PREFIXO_ID_PADRAO = 'padrao-'

export function id_voz_padrao(chave: ChaveVozPadrao): string {
  return `${PREFIXO_ID_PADRAO}${chave}`
}

// Narrador padrão do idioma: a narradora feminina, com o prefixo do provedor. A lista é injetável nos testes.
export function voz_narrador_padrao(idioma: IdiomaVozPadrao, lista: readonly VozPadrao[] = VOZES_PADRAO): string {
  const voz = lista.find((v) => v.papel === 'narrador' && v.idioma === idioma && v.genero === 'feminino')
  if (!voz) throw new Error(`Sem narrador padrão para o idioma ${idioma}`)
  return `voxcpm/${id_voz_padrao(voz.chave)}`
}

// As vozes padrão de papel narrador, com ou sem `voxcpm/`.
export function e_narrador_padrao(id: string, lista: readonly VozPadrao[] = VOZES_PADRAO): boolean {
  const nativo = id.startsWith('voxcpm/') ? id.slice('voxcpm/'.length) : id
  return lista.some((v) => v.papel === 'narrador' && id_voz_padrao(v.chave) === nativo)
}

export function e_voz_padrao(id: string): boolean {
  const nativo = id.startsWith('voxcpm/') ? id.slice('voxcpm/'.length) : id
  return nativo.startsWith(PREFIXO_ID_PADRAO)
}

export const VOZES_PADRAO: readonly VozPadrao[] = [
  { chave: 'crianca_m1', nome: 'Menino curioso', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 101, descricao: 'A nine-year-old schoolboy\'s voice, clearly a boy, boyish timbre, slightly rough, playful' },
  { chave: 'crianca_m2', nome: 'Menino tímido', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 303, descricao: 'A little boy around eight years old, soft boyish voice, shy and gentle, male child' },
  { chave: 'crianca_m3', nome: 'Menino aventureiro', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 1203, descricao: 'An eight-year-old Brazilian boy, high-pitched childish voice, energetic and bold little kid, fast-talking and adventurous' },
  { chave: 'crianca_m4', nome: 'Menino sonhador', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 3104, descricao: 'A seven-year-old Brazilian boy, high-pitched small boyish voice, dreamy and soft, slow, speaks as if lost in thought' },
  { chave: 'crianca_f1', nome: 'Menina animada', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 42, descricao: 'A little Brazilian girl, eight years old, high-pitched girlish voice, excited and giggly' },
  { chave: 'crianca_f2', nome: 'Menina calma', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 403, descricao: 'A young girl around nine, clear and steady girlish voice, thoughtful and serious' },
  { chave: 'crianca_f3', nome: 'Menina travessa', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 1203, descricao: 'A ten-year-old Brazilian girl, bright and cheeky girlish voice, mischievous, quick and teasing, slightly nasal' },
  { chave: 'crianca_f4', nome: 'Menina meiga', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 1204, descricao: 'A six-year-old Brazilian girl, tiny sweet girlish voice, soft and lisping a little, tender and slow' },
  { chave: 'adulto_m1', nome: 'Homem confiante', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 11, descricao: 'A Brazilian man in his mid thirties, firm and confident male voice, medium-low pitch' },
  { chave: 'adulto_m2', nome: 'Rapaz brincalhão', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 11, descricao: 'A young Brazilian man in his twenties, light and friendly male voice, playful' },
  { chave: 'adulto_m3', nome: 'Locutor firme', tipo: 'clonada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 1303 },
  { chave: 'adulto_m4', nome: 'Homem sereno', tipo: 'clonada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 1304 },
  { chave: 'adulto_f1', nome: 'Mulher determinada', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 142, descricao: 'A Brazilian woman in her thirties, clear and firm female voice, medium-low pitch, determined' },
  { chave: 'adulto_f2', nome: 'Moça acolhedora', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 11, descricao: 'A young Brazilian woman in her twenties, soft, sweet and warm female voice, clear diction' },
  { chave: 'adulto_f3', nome: 'Mulher serena', tipo: 'clonada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 1403 },
  { chave: 'adulto_f4', nome: 'Mulher irônica', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 1404, descricao: 'A Brazilian woman in her forties, low and dry female voice, ironic and sharp, relaxed pace with a slight smoky texture' },
  { chave: 'idoso_m1', nome: 'Vovô sábio', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 42, descricao: 'An elderly Brazilian man in his seventies, old raspy male voice, speaks slowly and wisely' },
  { chave: 'idoso_m2', nome: 'Vovô bem-humorado', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 11, descricao: 'An old Brazilian grandfather in his late sixties, aged male voice, tired but good-humored and kind' },
  { chave: 'idoso_m3', nome: 'Velho severo', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 1503, descricao: 'An old Brazilian man in his eighties, gravelly and stern male voice, low pitch, clipped and strict, rarely smiles' },
  { chave: 'idoso_m4', nome: 'Seu Zé simpático', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 1504, descricao: 'A Brazilian man in his seventies, warm and sing-song male voice with a countryside feel, chatty, chuckling and light' },
  { chave: 'idoso_f1', nome: 'Vovó doce', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 11, descricao: 'An elderly Brazilian grandmother in her seventies, old and slightly shaky female voice, sweet and caring, clear diction' },
  { chave: 'idoso_f2', nome: 'Contadora de lendas', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 101, descricao: 'An old Brazilian woman in her eighties, deep and husky aged female voice, slow, mysterious storyteller' },
  { chave: 'idoso_f3', nome: 'Vovó animada', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 1603, descricao: 'An elderly Brazilian woman in her seventies, bright and lively female voice, thin and quick for her age, cheerful and talkative' },
  { chave: 'idoso_f4', nome: 'Senhora elegante', tipo: 'desenhada', idioma: 'pt', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 1604, descricao: 'An elderly Brazilian lady in her late seventies, refined and measured female voice, clear diction, dignified and calm' },
  { chave: 'narrador_m', nome: 'Narrador', tipo: 'desenhada', idioma: 'pt', papel: 'narrador', genero: 'masculino', faixa_etaria: 'adulto', semente: 11, descricao: 'A Brazilian man, deep and engaging male voice, documentary narrator' },
  { chave: 'narrador_f', nome: 'Narradora', tipo: 'desenhada', idioma: 'pt', papel: 'narrador', genero: 'feminino', faixa_etaria: 'adulto', semente: 11, descricao: 'A Brazilian woman in her forties, mature and warm female voice, medium-low pitch, calm and steady, documentary narrator' },
  { chave: 'en_crianca_m1', nome: 'Curious Boy', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 2101, descricao: 'An American nine-year-old schoolboy, clear boyish voice, curious and chatty, slightly rough, playful' },
  { chave: 'en_crianca_m2', nome: 'Shy Boy', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 2202, descricao: 'An American boy around seven years old, high-pitched childish voice, shy and hesitant little kid, gentle' },
  { chave: 'en_crianca_m3', nome: 'Brave Boy', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 2903, descricao: 'An American ten-year-old boy, energetic and bold boyish voice, fast-talking and adventurous, a bit breathless' },
  { chave: 'en_crianca_m4', nome: 'Dreamy Boy', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'crianca', semente: 4704, descricao: 'An American seven-year-old boy, high-pitched childish voice, gentle and thoughtful, soft-spoken little kid' },
  { chave: 'en_crianca_f1', nome: 'Giggly Girl', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 4901, descricao: 'An American girl, eight years old, high-pitched girlish voice, excited and giggly' },
  { chave: 'en_crianca_f2', nome: 'Calm Girl', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 2202, descricao: 'An American girl around nine, clear and steady girlish voice, thoughtful and serious' },
  { chave: 'en_crianca_f3', nome: 'Cheeky Girl', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 4203, descricao: 'An American ten-year-old girl, bright and cheeky girlish voice, mischievous, quick and teasing, slightly nasal' },
  { chave: 'en_crianca_f4', nome: 'Sweet Girl', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'crianca', semente: 2204, descricao: 'An American six-year-old girl, tiny sweet girlish voice, soft with a slight lisp, tender and slow' },
  { chave: 'en_adulto_m1', nome: 'Mike', tipo: 'clonada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 2301 },
  { chave: 'en_adulto_m2', nome: 'Fenn', tipo: 'clonada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 2302 },
  { chave: 'en_adulto_m3', nome: 'Coach', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 2303, descricao: 'An American man in his mid forties, deep and booming male voice, confident and commanding, steady rhythm with a warm gravelly edge' },
  { chave: 'en_adulto_m4', nome: 'Danny', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'adulto', semente: 2304, descricao: 'An American man in his twenties, light and bright male voice, quick and playful, upbeat with a laid-back, easygoing tone' },
  { chave: 'en_adulto_f1', nome: 'Bella', tipo: 'clonada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 2401 },
  { chave: 'en_adulto_f2', nome: 'Emma', tipo: 'clonada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 2402 },
  { chave: 'en_adulto_f3', nome: 'Nicole', tipo: 'clonada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 2803 },
  { chave: 'en_adulto_f4', nome: 'Vera', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'adulto', semente: 2404, descricao: 'An American woman in her forties, low and dry female voice, ironic and sharp, relaxed pace with a slight smoky texture' },
  { chave: 'en_idoso_m1', nome: 'Wise Grandpa', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 2501, descricao: 'An elderly American man in his seventies, old raspy male voice, speaks slowly and wisely' },
  { chave: 'en_idoso_m2', nome: 'Jolly Grandpa', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 2502, descricao: 'An old American grandfather in his late sixties, aged male voice, tired but good-humored and kind' },
  { chave: 'en_idoso_m3', nome: 'Stern Elder', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 2503, descricao: 'An old American man in his eighties, gravelly and stern male voice, low pitch, clipped and strict, rarely smiles' },
  { chave: 'en_idoso_m4', nome: 'Old Hank', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'masculino', faixa_etaria: 'idoso', semente: 2504, descricao: 'An American man in his seventies, warm and drawling male voice with a rural feel, chatty, chuckling and light' },
  { chave: 'en_idoso_f1', nome: 'Sweet Granny', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 2601, descricao: 'An elderly American grandmother in her seventies, old and slightly shaky female voice, sweet and caring' },
  { chave: 'en_idoso_f2', nome: 'Storyteller', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 4602, descricao: 'An old American woman in her eighties, deep and husky aged female voice, slow, mysterious storyteller' },
  { chave: 'en_idoso_f3', nome: 'Lively Granny', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 2603, descricao: 'An elderly American woman in her seventies, bright and lively female voice, quick for her age, cheerful and talkative' },
  { chave: 'en_idoso_f4', nome: 'Dame Eleanor', tipo: 'desenhada', idioma: 'en', papel: 'personagem', genero: 'feminino', faixa_etaria: 'idoso', semente: 2604, descricao: 'An elderly American lady in her late seventies, refined and measured female voice, clear diction, dignified and calm' },
  { chave: 'en_narrador_m', nome: 'Narrator George', tipo: 'clonada', idioma: 'en', papel: 'narrador', genero: 'masculino', faixa_etaria: 'adulto', semente: 2701 },
  { chave: 'en_narrador_f', nome: 'Narrator Heart', tipo: 'clonada', idioma: 'en', papel: 'narrador', genero: 'feminino', faixa_etaria: 'adulto', semente: 2702 },
]

// Frase da prévia de voz no idioma da voz (voz do usuário, sem idioma, ouve em português).
export function frase_previa(idioma: IdiomaVozPadrao | null | undefined): string {
  return idioma === 'en' ? 'Hello! This is my voice for telling the story.' : 'Olá! Esta é a minha voz para contar a história.'
}
