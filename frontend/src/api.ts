// F0 · T-1 · Cliente API do Frontend (C-5)
// Base: API_BASE (config.ts)

import type {
  CenaResposta,
  Erro,
  EstadoMontagem,
  EstadoRender,
  EstadoVoz,
  FinalMontagem,
  Gravacao,
  JobResposta,
  JobsEnfileirados,
  KitComEstado,
  ModeloProgresso,
  PersonagemResposta,
  PedidoVoz,
  Pipeline,
  ProjetoResposta,
  RespostaApagarSerie,
  RespostaInstalarModelo,
  ResumoExclusaoSerie,
} from '@compartilhado/contratos';
import type {
  CampoListadoApi,
  CorpoSalvarProvedor,
  ProvedorListadoApi,
  RespostaTestarYoutube,
} from '@compartilhado/contratos/provedores';
import type {
  CorpoChecagemVozLocal,
  CorpoPreviaVozLocal,
  CorpoVozDesenhada,
  FaixaEtariaVozLocalApi,
  GeneroVozLocalApi,
  RespostaListaVozesLocais,
  RespostaPreviaVozLocal,
  RespostaVozesPadrao,
  RespostaVozLocal,
  UsoVozApi,
  VozLocalApi,
} from '@compartilhado/contratos/vozes_locais';
import type { RespostaVozAutomatica } from '@compartilhado/contratos/personagem';
import type { ChecagemVoz } from '@compartilhado/contratos/checagem_voz';
import type {
  PedidoCopiarVozNarrador,
  PedidoVozNarrador,
  RespostaCopiarVozNarrador,
  RespostaNarradoresReferencias,
  RespostaVozNarrador,
} from '@compartilhado/contratos/narrador';
import type {
  Referencia,
  RespostaListaReferencias,
  RespostaReferencia,
  VideoReferencia,
} from '@compartilhado/contratos/referencias';
import type {
  Candidato,
  DetalheTema,
  EstadoCandidato,
  FiltrosRanking,
  FonteBusca,
  ItemComparacao,
  RespostaBusca,
  RespostaComparacao,
  RespostaCusto,
  RespostaEstudoCandidato,
  RespostaJobRadar,
  RespostaTema,
  RespostaTemas,
  ResumoTema,
  Tema as TemaRadar,
  TemaEntrada,
} from '@compartilhado/contratos/radar';
import type { ListaModelosIa } from '@compartilhado/contratos/modelo_ia';
import type {
  Formato,
  PedidoAtualizarFormato,
  PedidoCriarFormato,
  RespostaFormato,
  RespostaListaFormatos,
} from '@compartilhado/contratos/formato';
import { API_BASE, obter_token } from './config';

type ProblemaErro = NonNullable<Erro['problemas']>[number];

export interface StatusApi {
  nome: string;
  versao: string;
}

// Tipos de resposta vêm dos contratos compartilhados (somente `import type`: o zod
// não entra no bundle do renderer, D2).
export type Personagem = PersonagemResposta;
export type Cena = CenaResposta;
export type Projeto = ProjetoResposta;
export type { EstadoMontagem, EstadoRender, FinalMontagem, EstadoVoz, JobResposta, JobsEnfileirados, ModeloProgresso, Pipeline, RespostaInstalarModelo };

export interface Tema {
  tema: 'claro' | 'escuro';
}

export class ErroApi extends Error {
  // 422 de export: números das cenas sem vídeo.
  faltantes?: number[];
  sugestao?: string;
  // 422 de voz/render: o backend indica a cena onde o lote parou.
  interrompida_na_cena?: number;
  // 400 de validação: problemas por campo.
  problemas?: ProblemaErro[];
  // episodio-editavel · 4.1 · Status HTTP da resposta de erro (ex.: 404 de sugestão).
  status?: number;
  // Código estável do erro (ex.: 'prompt_sem_ingles' no 409 do render).
  codigo?: string;
  constructor(
    message: string,
    faltantes?: number[],
    sugestao?: string,
    interrompida_na_cena?: number,
    problemas?: ProblemaErro[],
  ) {
    super(message);
    this.name = 'ErroApi';
    this.faltantes = faltantes;
    this.sugestao = sugestao;
    this.interrompida_na_cena = interrompida_na_cena;
    this.problemas = problemas;
  }
}

export interface StatusFerramenta {
  nome: string;
  rotulo: string;
  estado: 'ok' | 'ausente' | 'falha';
  mensagem: string;
  versao: string | null;
  // ativar-cuda-gpu · T-3.1: sub-estado separado do chip de instalação. null =
  // sem indicação (ferramentas sem torch e ComfyUI não instalado).
  torch_cuda: boolean | null;
  // permissoes-ferramentas · D10: versão mais recente, presente só quando maior que a instalada.
  versao_disponivel?: string;
}

export type FaixaEtaria = 'crianca' | 'adulto' | 'idoso';

export interface Voz {
  id: string;
  nome: string;
  genero?: 'feminino' | 'masculino' | null;
  faixa_etaria?: FaixaEtaria;
}

// voz-provedores · 2.1 · Catálogo unificado (design D2): o id chega qualificado como
// `<provedor>/<id nativo>`; provedor sem chave/instalação vira aviso, nunca erro.
// vozes-padrao · 4.1 · Só existe o VoxCPM2 (`voxcpm/<id>`); `padrao` marca as vozes padrão.
export type ProvedorVoz = 'voxcpm';
export type OrigemVoz = 'design' | 'clonada';
// vozes-ampliadas · Idioma da voz padrão; nulo = voz do usuário, que serve a qualquer idioma.
export type IdiomaVoz = 'pt' | 'en';

export interface VozCatalogo {
  id: string;
  provedor: ProvedorVoz;
  voice_id: string;
  nome: string;
  idioma: IdiomaVoz | null;
  genero: 'feminino' | 'masculino' | null;
  faixa_etaria: FaixaEtaria;
  origem: OrigemVoz;
  padrao: boolean;
  // vozes-ampliadas · 4.1 · Só na clonada padrão (depende do backend, tarefa 2.3).
  fonte?: string | null;
  licenca?: string | null;
  link_fonte?: string | null;
  // vozes-automaticas · 4.4 · Série dona da voz gerada pelo personagem (null/ausente = voz geral).
  projeto_id?: string | null;
  disponivel: true;
}

export interface CatalogoVozes {
  vozes: VozCatalogo[];
  avisos: string[];
}

// endurecer-app · 4.1 · Acrescenta `X-Gangoy-Token` aos headers recebidos; sem token, não mexe.
function com_token(options?: RequestInit): RequestInit | undefined {
  const token = obter_token();
  if (!token) return options;
  return { ...options, headers: { ...(options?.headers as Record<string, string> | undefined), 'X-Gangoy-Token': token } };
}

export async function request<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${url}`, com_token(options));
  } catch {
    // Falha de rede (servidor parado, CORS): o navegador só diz "Failed to fetch".
    throw new ErroApi(
      'Não foi possível falar com o servidor do app.',
      undefined,
      'Confira se o app está aberto; se o problema continuar, reinicie o app.',
    );
  }
  if (!response.ok) {
    const erro = (await response.json().catch(() => ({}))) as Partial<Erro> & { mensagem?: string };
    const err = new ErroApi(
      erro.erro ?? erro.mensagem ?? response.statusText ?? 'Erro na requisição',
      erro.faltantes,
      erro.sugestao,
      erro.interrompida_na_cena,
      erro.problemas,
    );
    err.status = response.status;
    err.codigo = (erro as { codigo?: string }).codigo;
    throw err;
  }
  // episodio-editavel · 4.1 · 204 não tem corpo (ex.: DELETE de sugestão).
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function obter_status(): Promise<StatusApi> {
  return request('/status');
}

// Tarefa 2.1 · Tema — obter e definir o tema da interface (GET/PUT /api/tema).
// obter_tema desenvelopa { tema } e devolve o valor ("claro"|"escuro"), alinhado
// ao consumo em stores/tema.ts (this.atual = tema). definir_tema mantém o objeto.
export async function obter_tema(): Promise<'claro' | 'escuro'> {
  const { tema } = await request<Tema>('/api/tema');
  return tema;
}

export async function definir_tema(tema: 'claro' | 'escuro'): Promise<Tema> {
  return request<Tema>('/api/tema', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tema }),
  });
}

// Tarefa 3.1 · Projetos — listar, criar e atualizar (GET/POST/PUT /api/projetos)
export async function listar_projetos(): Promise<Projeto[]> {
  const { projetos } = await request<{ projetos: Projeto[] }>('/api/projetos');
  return projetos;
}

export async function criar_projeto(corpo: object): Promise<Projeto> {
  const { projeto } = await request<{ projeto: Projeto }>('/api/projetos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  return projeto;
}

export async function atualizar_projeto(id: string, corpo: object): Promise<Projeto> {
  const { projeto } = await request<{ projeto: Projeto }>(`/api/projetos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  return projeto;
}

// Tarefa 4.1 · Personagens — criar e atualizar a voz (POST/PUT /api/projetos/:id/personagens)
export async function criar_personagem(
  id: string,
  p: { nome: string; descricao_visual?: string; genero?: 'feminino' | 'masculino' | null; voz?: string; tipo?: 'personagem' | 'objeto' | 'cenario' },
): Promise<Personagem> {
  const { personagem } = await request<{ personagem: Personagem }>(`/api/projetos/${id}/personagens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(p),
  });
  return personagem;
}

export async function atualizar_voz_personagem(pid: string, cid: string, voz: string): Promise<Personagem> {
  const { personagem } = await request<{ personagem: Personagem }>(`/api/projetos/${pid}/personagens/${cid}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voz }),
  });
  return personagem;
}

// projetos-e-cast · T-5.1 · Edição parcial de personagem (PATCH /api/personagens/:id).
export async function atualizar_personagem(
  id: string,
  campos: { nome?: string; descricao_visual?: string; descricao_visual_en?: string | null; genero?: 'feminino' | 'masculino' | null; faixa_etaria?: FaixaEtaria | null; voz?: string | null },
): Promise<Personagem> {
  const { personagem } = await request<{ personagem: Personagem }>(`/api/personagens/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(campos),
  });
  return personagem;
}

// vozes-automaticas · 4.3 (D10) · "Gerar voz" no cartão: POST /api/personagens/:id/voz-automatica → 202 `{ job }`.
// 404/409/422/503 chegam como Error com a mensagem do backend.
export async function gerar_voz_automatica(id: string): Promise<RespostaVozAutomatica> {
  return request<RespostaVozAutomatica>(`/api/personagens/${encodeURIComponent(id)}/voz-automatica`, { method: 'POST' });
}

// referencias-visuais · 5.1 · Referência visual da ficha: candidatas (202, 4 jobs), aprovar, remover e o lote do projeto.
// Erros chegam como ErroApi com `erro` e `sugestao` do backend.
export async function gerar_candidatas_referencia(id: string): Promise<JobsEnfileirados> {
  return request<JobsEnfileirados>(`/api/personagens/${encodeURIComponent(id)}/referencia/candidatas`, { method: 'POST' });
}

export async function aprovar_referencia(id: string, indice: number): Promise<Personagem> {
  const { personagem } = await request<{ personagem: Personagem }>(`/api/personagens/${encodeURIComponent(id)}/referencia/aprovar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ indice }),
  });
  return personagem;
}

export async function remover_referencia(id: string): Promise<Personagem> {
  const { personagem } = await request<{ personagem: Personagem }>(`/api/personagens/${encodeURIComponent(id)}/referencia`, { method: 'DELETE' });
  return personagem;
}

export interface FichaPulada { id: string; nome: string; motivo: string }

// referencias-visuais · 5.2 · POST /api/projetos/:id/referencias/candidatas → 202 `{ jobs, puladas }`.
export async function gerar_referencias_faltantes(projeto_id: string): Promise<{ jobs: JobsEnfileirados['jobs']; puladas: FichaPulada[] }> {
  return request(`/api/projetos/${encodeURIComponent(projeto_id)}/referencias/candidatas`, { method: 'POST' });
}

// Tarefa 5.1 · Ferramentas — listar status e disparar ação (GET/POST /api/ferramentas)
export interface RespostaFerramentas {
  ferramentas: StatusFerramenta[];
  // permissao-na-origem · checagem única de gravação no workspace (só no topo).
  gravacao: Gravacao;
}

export async function obter_ferramentas(): Promise<RespostaFerramentas> {
  return request<RespostaFerramentas>('/api/ferramentas');
}

export async function acao_ferramenta(
  nome: string,
  acao: 'verificar' | 'instalar' | 'atualizar',
): Promise<{ ferramenta: StatusFerramenta; gravacao: Gravacao }> {
  return request<{ ferramenta: StatusFerramenta; gravacao: Gravacao }>(`/api/ferramentas/${nome}/${acao}`, {
    method: 'POST',
  });
}

// kits-e-motores · 4.1 · Kits de modelos (GET /api/kits, POST /api/kits/:id/instalar e /remover)
export interface RespostaRemoverKit {
  kit: KitComEstado;
  bytes_liberados: number;
}

export async function listar_kits(): Promise<KitComEstado[]> {
  const { kits } = await request<{ kits: KitComEstado[] }>('/api/kits');
  return kits;
}

export function instalar_kit(id: string): Promise<RespostaInstalarModelo> {
  return request<RespostaInstalarModelo>(`/api/kits/${encodeURIComponent(id)}/instalar`, { method: 'POST' });
}

export function remover_kit(id: string): Promise<RespostaRemoverKit> {
  return request<RespostaRemoverKit>(`/api/kits/${encodeURIComponent(id)}/remover`, { method: 'POST' });
}


// Visuais prontos (GET /api/visuais): kits exigidos + estilo + modo de vídeo, com os kits que faltam instalar.
export interface Visual {
  id: string;
  nome: string;
  descricao: string;
  kits: string[];
  estilo_prompt: string;
  modo_video: 'ken_burns' | 'movimento';
  modelo_movimento: 'wan' | null;
  kits_faltando: Array<{ id: string; nome: string; tamanho_bytes: number }>;
  tamanho_faltando: number;
}

export async function listar_visuais(): Promise<Visual[]> {
  const { visuais } = await request<{ visuais: Visual[] }>('/api/visuais');
  return visuais;
}

// modelo-padrao · 5.1 · Modelos com visão instalados no Ollama e o modelo do sistema (GET /api/ollama/modelos).
// Com o Ollama desligado a API responde 503 e o request lança ErroApi com a sugestao.
export async function listar_modelos_ollama(): Promise<ListaModelosIa> {
  return request<ListaModelosIa>('/api/ollama/modelos');
}

// modelo-padrao · 5.1 · Grava o modelo do sistema (PUT /api/ollama/modelo); 422 se não tem visão ou não está instalado.
export async function definir_modelo_ollama(modelo: string): Promise<ListaModelosIa> {
  return request<ListaModelosIa>('/api/ollama/modelo', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ modelo }),
  });
}

// executor-jobs · Render de uma cena (POST /api/render/:id/cena/:ordem → 202 { jobs }).
export async function renderizar_cena(id: string, ordem: number): Promise<JobsEnfileirados> {
  return request(`/api/render/${id}/cena/${ordem}`, { method: 'POST' });
}

// Completa as traduções pt→en do projeto (POST /api/projetos/:id/traduzir-prompts → 202 { jobs }).
export async function completar_traducoes(projeto_id: string): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${projeto_id}/traduzir-prompts`, { method: 'POST' });
}

// video-ken-burns · Vídeo por cena (POST .../videos-pendentes e .../cena/:ordem/video → 202 { jobs }).
export async function gerar_videos_pendentes(id: string): Promise<JobsEnfileirados> {
  return request(`/api/render/${id}/videos-pendentes`, { method: 'POST' });
}

export async function gerar_video_cena(id: string, ordem: number): Promise<JobsEnfileirados> {
  return request(`/api/render/${id}/cena/${ordem}/video`, { method: 'POST' });
}

// Tarefa 8.1 · Voz — listar, sintetizar tudo e sintetizar cena
// (GET /api/vozes, POST /api/voz/:id, POST /api/voz/:id/cena/:ordem)
export async function listar_vozes(): Promise<Voz[]> {
  const { vozes } = await request<{ vozes: Voz[] }>('/api/vozes');
  return vozes;
}

// voz-provedores · 2.1 · Catálogo unificado com avisos (GET /api/vozes). Os componentes
// antigos seguem usando `listar_vozes`, que desembrulha só a lista.
export async function listar_catalogo_vozes(): Promise<CatalogoVozes> {
  return request<CatalogoVozes>('/api/vozes');
}

// vozes-femininas · prévia de voz (POST /api/vozes/previa): devolve o áudio (wav) como Blob.
// voz-provedores · 1.6 · `texto` opcional (1 a 300 caracteres); o backend usa a frase padrão quando ausente.
export async function previa_voz(voz: string, texto?: string): Promise<Blob> {
  const corpo: { voz: string; texto?: string } = { voz };
  if (texto !== undefined) corpo.texto = texto;
  let response: Response;
  try {
    response = await fetch(
      `${API_BASE}/api/vozes/previa`,
      com_token({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
    );
  } catch {
    throw new ErroApi('Não foi possível falar com o servidor do app.');
  }
  if (!response.ok) {
    const erro = (await response.json().catch(() => ({}))) as { erro?: string; mensagem?: string };
    throw new ErroApi(erro.erro ?? erro.mensagem ?? response.statusText ?? 'Erro na requisição');
  }
  return response.blob();
}

// vozes-gratis · 4.2 · Vozes próprias do VoxCPM2 (design D3; contrato em vozes_locais.ts).
export type { UsoVozApi, VozLocalApi };

export async function listar_vozes_locais(): Promise<VozLocalApi[]> {
  const { vozes } = await request<RespostaListaVozesLocais>('/api/vozes-locais');
  return vozes;
}

export async function criar_voz_desenhada(corpo: CorpoVozDesenhada): Promise<VozLocalApi> {
  const { voz } = await request<RespostaVozLocal>('/api/vozes-locais/desenhada', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  return voz;
}

// vozes-das-referencias · 5.1 · Voz do narrador pelas referências (contrato em narrador.ts).
export async function obter_narradores_referencias(projeto_id: string): Promise<RespostaNarradoresReferencias> {
  return request<RespostaNarradoresReferencias>(`/api/projetos/${projeto_id}/narradores-referencias`);
}

export async function pedir_voz_narrador(projeto_id: string, corpo: PedidoVozNarrador): Promise<RespostaVozNarrador> {
  return request<RespostaVozNarrador>(`/api/projetos/${projeto_id}/voz-narrador`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

export async function copiar_voz_narrador(projeto_id: string, corpo: PedidoCopiarVozNarrador): Promise<RespostaCopiarVozNarrador> {
  return request<RespostaCopiarVozNarrador>(`/api/projetos/${projeto_id}/voz-narrador/copiar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

export interface CamposVozClonada {
  nome: string;
  autorizacao: boolean;
  transcricao?: string;
  genero?: GeneroVozLocalApi | null;
  faixa_etaria?: FaixaEtariaVozLocalApi | null;
  // Ausente: sai do nome do arquivo (ex.: "mp3"); só nomeia o temporário no backend.
  extensao?: string;
}

// POST cru com o áudio no corpo e os campos na query (como o upload de documento).
export async function clonar_voz(arquivo: File | Blob, campos: CamposVozClonada): Promise<VozLocalApi> {
  const query = new URLSearchParams({ nome: campos.nome, autorizacao: campos.autorizacao ? 'true' : 'false' });
  const transcricao = campos.transcricao?.trim();
  if (transcricao) query.set('transcricao', transcricao);
  if (campos.genero) query.set('genero', campos.genero);
  if (campos.faixa_etaria) query.set('faixa_etaria', campos.faixa_etaria);
  const nome_arquivo = 'name' in arquivo ? arquivo.name : '';
  const extensao = campos.extensao ?? (/\.([a-z0-9]+)$/i.exec(nome_arquivo)?.[1]?.toLowerCase() ?? '');
  if (extensao) query.set('extensao', extensao);
  const { voz } = await request<RespostaVozLocal>(`/api/vozes-locais/clonada?${query.toString()}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: arquivo,
  });
  return voz;
}

// Sem `semente`, o backend sorteia; nada é salvo. Motor não pronto: 503 (vira ErroApi).
export async function previa_voz_desenhada(corpo: CorpoPreviaVozLocal): Promise<RespostaPreviaVozLocal> {
  return request<RespostaPreviaVozLocal>('/api/vozes-locais/previa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

// vozes-automaticas · 4.5 · Checa o áudio de uma prévia (CPU, nada é salvo). 400/413 viram ErroApi.
export async function checar_voz_local(corpo: CorpoChecagemVozLocal): Promise<ChecagemVoz> {
  return request<ChecagemVoz>('/api/vozes-locais/checagem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

// 409 quando a voz está em uso (ErroApi com a lista na mensagem/sugestão).
export async function excluir_voz_local(id: string): Promise<void> {
  await request(`/api/vozes-locais/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// renomear-voz · 2.1 · PATCH { nome } → { voz }. Nome vazio: 400; repetido: 409 (ErroApi com a mensagem).
export async function renomear_voz_local(id: string, nome: string): Promise<VozLocalApi> {
  const { voz } = await request<RespostaVozLocal>(`/api/vozes-locais/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nome }),
  });
  return voz;
}

// vozes-padrao · 4.5 · Vozes padrão: quantas faltam e o estado do aviso de boas-vindas.
export type { RespostaVozesPadrao };
export async function obter_vozes_padrao(): Promise<RespostaVozesPadrao> {
  return request<RespostaVozesPadrao>('/api/vozes-locais/padrao');
}

// POST → { vozes } (só as recriadas, com o mesmo id de antes).
export async function restaurar_vozes_padrao(): Promise<VozLocalApi[]> {
  const { vozes } = await request<RespostaListaVozesLocais>('/api/vozes-locais/padrao/restaurar', { method: 'POST' });
  return vozes;
}

// PUT → 204: marca o aviso das vozes padrão como visto.
export async function fechar_aviso_vozes_padrao(): Promise<void> {
  await request('/api/vozes-locais/padrao/aviso', { method: 'PUT' });
}

// `pedido.cenas` limita a síntese às cenas pedidas (voz-e-montagem-na-tela · D3); sem pedido, todas.
export async function sintetizar_vozes(id: string, pedido?: PedidoVoz): Promise<JobsEnfileirados> {
  if (pedido) {
    return request(`/api/voz/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pedido),
    });
  }
  return request(`/api/voz/${id}`, { method: 'POST' });
}

export async function obter_projeto(id: string): Promise<Projeto> {
  const { projeto } = await request<{ projeto: Projeto }>(`/api/projetos/${id}`);
  return projeto;
}

export async function listar_personagens(id: string): Promise<Personagem[]> {
  const { personagens } = await request<{ personagens: Personagem[] }>(`/api/projetos/${id}/personagens`);
  return personagens;
}

// PATCH /api/personagens/:id (projetos-e-cast): edita voz e outros campos do personagem.
export async function editar_personagem(personagem_id: string, alteracoes: Record<string, unknown>): Promise<Personagem> {
  const { personagem } = await request<{ personagem: Personagem }>(`/api/personagens/${personagem_id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(alteracoes),
  });
  return personagem;
}

export async function listar_cenas(id: string): Promise<Cena[]> {
  const { cenas } = await request<{ cenas: Cena[] }>(`/api/projetos/${id}/cenas`);
  return cenas;
}

// Estado por etapa do projeto (GET /api/projetos/:id/pipeline).
export async function obter_pipeline(id: string): Promise<Pipeline> {
  return request(`/api/projetos/${id}/pipeline`);
}

// projetos-e-cast · POST gerar-enredo → 202 { jobs: [{ id, referencia: 'enredo:<id>:final' }] }.
// resumo-geral-aprovado · 2.1 · Com `instrucao`, manda `{ instrucao }`; sem ela, a chamada é a de sempre.
export async function gerar_enredo(id: string, instrucao?: string): Promise<JobsEnfileirados> {
  if (instrucao) {
    return request(`/api/projetos/${id}/gerar-enredo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ instrucao }),
    });
  }
  return request(`/api/projetos/${id}/gerar-enredo`, { method: 'POST' });
}

export async function obter_estado_render(id: string): Promise<EstadoRender> {
  return request(`/api/projetos/${id}/estado-render`);
}

export async function obter_estado_voz(id: string): Promise<EstadoVoz> {
  return request<EstadoVoz>(`/api/voz/${id}/estado`);
}

// episodios-e-documento · 6.1 · Sem episódio, a chamada é a de sempre; com `episodio`, manda `{ episodio }`.
export async function exportar_mp4(id: string, episodio?: number): Promise<JobsEnfileirados> {
  if (episodio !== undefined) {
    return request(`/api/exportar/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ episodio }),
    });
  }
  return request(`/api/exportar/${id}`, { method: 'POST' });
}

// documento-por-paginas · 2.1 · Análise do PDF antes do envio (POST cru com o nome na query).
export interface AnaliseDocumento {
  nome: string;
  paginas: number;
  numeracao: 'rotulos' | 'posicao';
  rotulos: string[] | null;
  inicios: string[];
  tamanhos: number[];
}

export async function analisar_documento(arquivo: File): Promise<AnaliseDocumento> {
  return request(`/api/documentos/analisar?nome=${encodeURIComponent(arquivo.name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: arquivo,
  });
}

// episodios-e-documento · 6.1 · Documento da história (POST cru com o nome na query; DELETE remove).
// documento-por-paginas · 2.1 · Intervalo de páginas (rótulo ou posição) vai na query só quando preenchido.
export async function enviar_documento(
  id: string,
  arquivo: File,
  intervalo?: { pagina_inicio?: string; pagina_fim?: string },
): Promise<{ nome: string; caracteres: number; paginas: number; pagina_inicio: number; pagina_fim: number }> {
  let caminho = `/api/projetos/${id}/documento?nome=${encodeURIComponent(arquivo.name)}`;
  if (intervalo?.pagina_inicio) caminho += `&pagina_inicio=${encodeURIComponent(intervalo.pagina_inicio)}`;
  if (intervalo?.pagina_fim) caminho += `&pagina_fim=${encodeURIComponent(intervalo.pagina_fim)}`;
  return request(caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: arquivo,
  });
}

export async function remover_documento(id: string): Promise<void> {
  await request(`/api/projetos/${id}/documento`, { method: 'DELETE' });
}

// apagar-serie · 3.1 · Resumo do que a exclusão apaga (sem efeito colateral) e a exclusão em si.
// DELETE: 409 se um job da série não para (ErroApi com mensagem e sugestão); 404 se a série não existe.
export async function resumo_exclusao(id: string): Promise<ResumoExclusaoSerie> {
  return request<ResumoExclusaoSerie>(`/api/projetos/${encodeURIComponent(id)}/exclusao`);
}

export async function excluir_projeto(id: string): Promise<RespostaApagarSerie> {
  return request<RespostaApagarSerie>(`/api/projetos/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// episodios-e-documento · 6.1 · Plano de episódios e regeneração a partir de um episódio.
export interface EpisodioApi {
  numero: number;
  titulo: string;
  resumo: string;
  cenas: number;
  duracao_s: number;
  estado: 'pendente' | 'andamento' | 'pronto' | 'erro';
  motivo?: string;
  paginas?: string | null;
  texto_fonte?: string;
  // resumo-fiel-documento · 4.2 · Termos do episódio que não aparecem no documento (conferência invertida).
  termos_sem_fonte?: number;
  momentos: string[];
  // episodio-concluido-e-continuacao: conclusão, memória da história e vídeo final do episódio.
  concluido: boolean;
  memoria: string | null;
  final: { existe: boolean; desatualizado: boolean };
}

export async function listar_episodios(id: string): Promise<{ plano_aprovado: boolean; episodios: EpisodioApi[] }> {
  return request(`/api/projetos/${id}/episodios`);
}

// resumo-geral-aprovado · 2.1 · Plano editável: aprovar gera os episódios; salvar devolve o plano atualizado.
export interface PlanoEdicao {
  enredo: string;
  episodios: Array<{ numero: number; titulo: string; resumo: string; momentos?: string[] }>;
}

export async function aprovar_plano(id: string): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${id}/plano/aprovar`, { method: 'POST' });
}

export async function salvar_plano(
  id: string,
  plano: PlanoEdicao,
): Promise<{ plano_aprovado: boolean; episodios: EpisodioApi[] }> {
  return request(`/api/projetos/${id}/plano`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(plano),
  });
}

export async function gerar_episodio(id: string, n: number): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${id}/gerar-enredo/episodio/${n}`, { method: 'POST' });
}

// episodio-concluido-e-continuacao · Concluir/reabrir o episódio, editar a memória e replanejar os próximos.
export async function concluir_episodio(id: string, n: number): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${id}/episodios/${n}/concluir`, { method: 'POST' });
}

export async function reabrir_episodio(id: string, n: number): Promise<{ ok: boolean }> {
  return request(`/api/projetos/${id}/episodios/${n}/concluir`, { method: 'DELETE' });
}

export async function salvar_memoria(id: string, n: number, memoria: string): Promise<{ episodio: EpisodioApi }> {
  return request(`/api/projetos/${id}/episodios/${n}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ memoria }),
  });
}

export async function replanejar_plano(id: string, instrucao?: string): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${id}/plano/replanejar`, {
    method: 'POST',
    ...(instrucao
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ instrucao }) }
      : {}),
  });
}

// voz-e-montagem-na-tela · D13 · Timeline e vídeo final (GET /api/projetos/:id/montagem).
export async function obter_montagem(id: string): Promise<EstadoMontagem> {
  return request(`/api/projetos/${id}/montagem`);
}

// Tarefa 5.2 · Jobs, recursos e workspace (antes eram fetch cru nas stores e telas)
export async function listar_jobs(): Promise<JobResposta[]> {
  const { jobs } = await request<{ jobs: JobResposta[] }>('/api/jobs');
  return jobs;
}

// A API responde 409 fora do estado "interrompido" (vira ErroApi).
export async function retomar_job(id: string): Promise<JobResposta> {
  const { job } = await request<{ job: JobResposta }>(`/api/jobs/${id}/retomar`, { method: 'POST' });
  return job;
}

// Cancela job pendente ou em execução; a API responde 409 nos demais estados (vira ErroApi).
export async function cancelar_job(id: string): Promise<JobResposta> {
  const { job } = await request<{ job: JobResposta }>(`/api/jobs/${id}/cancelar`, { method: 'POST' });
  return job;
}

// Tarefa 2.1 · Descarte e limpeza (DELETE /api/jobs/:id e /api/jobs?status=concluido).
// A API responde 409 para job pendente ou em execução e 404 se não existe (vira ErroApi).
export async function descartar_job(id: string): Promise<void> {
  await request<{ ok: boolean }>(`/api/jobs/${id}`, { method: 'DELETE' });
}

// Apaga os concluídos e devolve quantos saíram; os ids chegam pelo evento SSE jobs_removidos.
export async function limpar_jobs_concluidos(): Promise<{ removidos: number }> {
  return request<{ removidos: number }>('/api/jobs?status=concluido', { method: 'DELETE' });
}

// Histórico paginado (50 por página) da tela Jobs; sem status, traz todos.
export async function historico_jobs(
  pagina: number,
  status?: string,
): Promise<{ jobs: JobResposta[]; total: number; pagina: number; por_pagina: number }> {
  const filtro = status ? `&status=${encodeURIComponent(status)}` : '';
  return request(`/api/jobs/historico?pagina=${pagina}${filtro}`);
}

// Mesma forma da matriz de sugestões (backend/sistema/rotas_recursos.ts).
export interface ClassesSugestao {
  llm: 'nao_recomendado' | 'medio' | 'grande';
  imagem: 'baixa' | 'media' | 'alta';
  movimento: '720p' | '1080p' | '4k';
}

export interface GpuRecursos {
  nome: string;
  vram_total_gb: number;
  vram_livre_gb: number;
  classes: ClassesSugestao;
}

export interface RecursosApi {
  gpus: GpuRecursos[];
  cpu: { nome: string; nucleos: number };
  ram: { total_gb: number; livre_gb: number };
}

export async function obter_recursos(): Promise<RecursosApi> {
  const { recursos } = await request<{ recursos: RecursosApi }>('/api/recursos');
  return recursos;
}

export interface EstadoWorkspace {
  pronto: boolean;
  caminho: string | null;
  sugestao: string;
  // permissao-na-origem · devolvido só pelo PUT /api/workspace.
  gravacao?: Gravacao;
  // migrar-workspace · o PUT do primeiro uso responde `reiniciando: true` e a API reinicia.
  reiniciando?: boolean;
}

// migrar-workspace · resposta de mover/abrir: a API reinicia logo depois.
export interface RespostaTrocaWorkspace {
  reiniciando: boolean;
  caminho?: string;
}

export async function mover_workspace(caminho: string): Promise<RespostaTrocaWorkspace> {
  return request<RespostaTrocaWorkspace>('/api/workspace/mover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho }),
  });
}

export async function abrir_workspace(caminho: string): Promise<RespostaTrocaWorkspace> {
  return request<RespostaTrocaWorkspace>('/api/workspace/abrir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho }),
  });
}

export async function obter_workspace(): Promise<EstadoWorkspace> {
  return request<EstadoWorkspace>('/api/workspace');
}

export async function definir_workspace(caminho: string): Promise<EstadoWorkspace> {
  return request<EstadoWorkspace>('/api/workspace', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caminho }),
  });
}

// imagem-real-por-cena · 2.4 · URL da rota de mídia (GET /api/midia/:id/*caminho), para <img>/<video>/<audio>.
// Cada segmento é codificado, as barras ficam. `versao` (de `atualizado_em`) força recarregar arquivo re-gerado.
// endurecer-app · URL de mídia que já vem pronta do servidor (ex.: `miniatura` da montagem): prefixa a
// API e acrescenta o token de sessão, porque <img>/<video> não mandam header.
export function url_api_midia(caminho_api: string): string {
  const token = obter_token();
  if (!token) return `${API_BASE}${caminho_api}`;
  return `${API_BASE}${caminho_api}${caminho_api.includes('?') ? '&' : '?'}t=${encodeURIComponent(token)}`;
}

export function url_midia(projeto_id: string, caminho: string, versao?: number | string | null): string {
  const resto = caminho.split('/').map(encodeURIComponent).join('/');
  const base = `${API_BASE}/api/midia/${encodeURIComponent(projeto_id)}/${resto}`;
  const token = obter_token();
  const query = [versao === undefined || versao === null ? '' : `v=${versao}`, token ? `t=${encodeURIComponent(token)}` : '']
    .filter(Boolean)
    .join('&');
  return query ? `${base}?${query}` : base;
}


// kits-e-motores · 4.2 (D9) · Placas do ComfyUI na tela Sistema: linha por GPU (GET /api/recursos/placas),
// lista ligada e se a env GANGOY_GPU_COMFYUI a fixa (GET /api/recursos) e gravação da lista (PUT).
export type EstadoPlaca = 'ativo' | 'parado' | 'iniciando' | 'erro';

export interface PlacaApi {
  indice: string;
  nome: string;
  vram_total_gb: number;
  comfyui: boolean;
  porta: number | null;
  estado: EstadoPlaca;
  tempo_medio_ms: { render_imagem: number | null; render_movimento: number | null };
}

export interface GpusComfyuiApi {
  gpus_comfyui: string[];
  gpus_comfyui_fixa: boolean;
}

export async function listar_placas(): Promise<PlacaApi[]> {
  const corpo = await request<{ placas?: PlacaApi[] }>('/api/recursos/placas');
  return corpo.placas ?? [];
}

export async function obter_gpus_comfyui(): Promise<GpusComfyuiApi> {
  const corpo = await request<Partial<GpusComfyuiApi>>('/api/recursos');
  return { gpus_comfyui: corpo.gpus_comfyui ?? ['0'], gpus_comfyui_fixa: corpo.gpus_comfyui_fixa ?? false };
}

export async function definir_gpus_comfyui(gpus: string[]): Promise<GpusComfyuiApi> {
  return request<GpusComfyuiApi>('/api/recursos/gpus-comfyui', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gpus }),
  });
}

// vozes-gratis · 4.4 · GPU da voz escolhida na tela Sistema ("auto" = automática). Traz também a
// lista de placas do ComfyUI, para o aviso de placa dividida.
export interface GpuVozApi {
  gpus: Array<{ nome: string; vram_total_gb: number }>;
  gpu_voz: string;
  gpus_comfyui: string[];
}

export async function obter_gpu_voz(): Promise<GpuVozApi> {
  const corpo = await request<{
    recursos?: { gpus?: Array<{ nome: string; vram_total_gb: number }> };
    gpu_voz?: string;
    gpus_comfyui?: string[];
  }>('/api/recursos');
  return {
    gpus: corpo.recursos?.gpus ?? [],
    gpu_voz: corpo.gpu_voz ?? 'auto',
    gpus_comfyui: corpo.gpus_comfyui ?? ['0'],
  };
}

export async function definir_gpu_voz(gpu: string): Promise<void> {
  await request('/api/recursos/gpu-voz', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gpu }),
  });
}

// episodio-editavel · 4.1 · Edição de cena, reescrita por IA e sugestão pendente.
export interface CenaEdicao {
  texto_fala?: string | null;
  falante?: string;
  prompt_visual?: string | null;
  prompt_visual_pt?: string | null;
  prompt_movimento?: string | null;
  prompt_movimento_pt?: string | null;
  descricao?: string;
  duracao_s?: number;
}

export type AlvoReescrita = 'fala' | 'imagem';

export interface SugestaoCena {
  alvo: AlvoReescrita;
  criado_em: string;
  texto_fala?: string;
  prompt_visual?: string;
  prompt_visual_pt?: string;
  antes: string | null;
  ficha?: { personagem_id: string; nome: string; descricao_visual: string; descricao_visual_en?: string; antes: string };
}

// episodio-editavel · 4.1 · Uso das vozes por personagem no projeto (GET /api/projetos/:id/vozes/uso).
export interface UsoVoz {
  dono: string;
  nome: string;
  voz: string;
  episodios_com_audio: number[];
  vozes_do_audio: string[];
}

// PATCH /api/projetos/:id/cenas/:ordem → 200 { cena }.
export async function editar_cena(id: string, ordem: number, campos: CenaEdicao): Promise<Cena> {
  const { cena } = await request<{ cena: Cena }>(`/api/projetos/${id}/cenas/${ordem}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(campos),
  });
  return cena;
}

// POST /api/projetos/:id/cenas/:ordem/reescrever → 202 { jobs }.
export async function reescrever_cena(
  id: string,
  ordem: number,
  alvo: AlvoReescrita,
  instrucao: string,
): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${id}/cenas/${ordem}/reescrever`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ alvo, instrucao }),
  });
}

// Tarefa 4.2 · Corpo de POST /api/projetos/:id/traduzir (chave: ordem da cena ou id do personagem).
export interface CorpoTraducao {
  alvo: 'cena' | 'personagem';
  chave: number | string;
  campo: 'visual' | 'movimento';
  direcao: 'pt_en' | 'en_pt';
}

// POST /api/projetos/:id/traduzir → 202 { jobs }; 400 { erro } se a origem está vazia.
export async function traduzir_campo(projeto_id: string, corpo: CorpoTraducao): Promise<JobsEnfileirados> {
  return request(`/api/projetos/${projeto_id}/traduzir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
}

// GET /api/projetos/:id/cenas/:ordem/sugestao?alvo=… → 200 { sugestao }; 404 (sem sugestão) vira null.
export async function obter_sugestao(id: string, ordem: number, alvo: AlvoReescrita): Promise<SugestaoCena | null> {
  try {
    const { sugestao } = await request<{ sugestao: SugestaoCena }>(
      `/api/projetos/${id}/cenas/${ordem}/sugestao?alvo=${alvo}`,
    );
    return sugestao;
  } catch (erro) {
    if (erro instanceof ErroApi && erro.status === 404) return null;
    throw erro;
  }
}

// DELETE mesma rota → 204.
export async function descartar_sugestao(id: string, ordem: number, alvo: AlvoReescrita): Promise<void> {
  await request(`/api/projetos/${id}/cenas/${ordem}/sugestao?alvo=${alvo}`, { method: 'DELETE' });
}

// GET /api/projetos/:id/vozes/uso → { vozes }.
export async function uso_vozes(id: string): Promise<UsoVoz[]> {
  const { vozes } = await request<{ vozes: UsoVoz[] }>(`/api/projetos/${id}/vozes/uso`);
  return vozes;
}

// POST /api/projetos/:id/episodios/:n/midia → 202 { jobs } ou 200 { jobs: [] }.
export async function gerar_pendente_episodio(
  id: string,
  n: number,
  tipos?: Array<'voz' | 'imagem' | 'video'>,
): Promise<JobsEnfileirados> {
  if (!tipos) return request(`/api/projetos/${id}/episodios/${n}/midia`, { method: 'POST' });
  return request(`/api/projetos/${id}/episodios/${n}/midia`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tipos }),
  });
}

// POST /api/projetos/:id/cenas/:ordem/midia (corpo opcional { refazer }) -> 202 { jobs } ou 200 { jobs: [] }.
export async function gerar_midia_cena(id: string, ordem: number, refazer?: boolean): Promise<JobsEnfileirados> {
  const base = `/api/projetos/${id}/cenas/${ordem}/midia`;
  if (!refazer) return request(base, { method: 'POST' });
  return request(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refazer: true }),
  });
}

// episodio-editavel · 2.4 · Prévia do episódio: mídia e legendas por cena (tempos em s, relativos à cena).
export interface LegendaPrevia { inicio: number; fim: number; texto: string }
export interface PreviaCena {
  ordem: number;
  duracao_s: number;
  video_url: string | null;
  imagem_url: string | null;
  audio_url: string | null;
  legendas: LegendaPrevia[];
}
export interface PreviaEpisodio { cenas: PreviaCena[] }

// GET /api/projetos/:id/episodios/:n/previa; as URLs `/api/midia/...` voltam absolutas e com token.
export async function obter_previa_episodio(projeto_id: string, n: number): Promise<PreviaEpisodio> {
  const r = await request<PreviaEpisodio>(`/api/projetos/${encodeURIComponent(projeto_id)}/episodios/${n}/previa`);
  const token = obter_token();
  const abs = (u: string | null): string | null => {
    if (!u) return null;
    const base = `${API_BASE}${u}`;
    return token ? `${base}${base.includes('?') ? '&' : '?'}t=${encodeURIComponent(token)}` : base;
  };
  return { cenas: r.cenas.map((c) => ({ ...c, video_url: abs(c.video_url), imagem_url: abs(c.imagem_url), audio_url: abs(c.audio_url) })) };
}

// POST /api/voz/:id/cena/:ordem → 202 { jobs } (síntese de uma cena).
export async function gerar_voz_cena(id: string, ordem: number): Promise<JobsEnfileirados> {
  return request(`/api/voz/${id}/cena/${ordem}`, { method: 'POST' });
}

// configuracao-provedores · 2.1 · Provedores (design D5). Segredos nunca voltam inteiros: só `final`.
export type { ProvedorListadoApi, CampoListadoApi, CorpoSalvarProvedor, RespostaTestarYoutube };

// GET /api/provedores → lista dos provedores com os campos e a origem de cada valor.
export async function listar_provedores(): Promise<ProvedorListadoApi[]> {
  return request<ProvedorListadoApi[]>('/api/provedores');
}

// PUT /api/provedores/:id → provedor atualizado. Envie só os campos alterados.
export async function salvar_provedor(id: string, campos: CorpoSalvarProvedor): Promise<ProvedorListadoApi> {
  return request<ProvedorListadoApi>(`/api/provedores/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(campos),
  });
}

// DELETE /api/provedores/:id/:campo → provedor atualizado (volta ao ambiente ou ao padrão).
export async function remover_campo_provedor(id: string, campo: string): Promise<ProvedorListadoApi> {
  return request<ProvedorListadoApi>(`/api/provedores/${encodeURIComponent(id)}/${encodeURIComponent(campo)}`, {
    method: 'DELETE',
  });
}

// descobrir-canais · 6.1 · POST /api/provedores/youtube/testar → resultado do teste da API key
// (chave recusada e cota esgotada vêm como `ok: false`; sem chave é 409 e vira ErroApi).
export async function testar_api_key_youtube(): Promise<RespostaTestarYoutube> {
  return request<RespostaTestarYoutube>('/api/provedores/youtube/testar', { method: 'POST' });
}

// estudar-referencias · 4.1 · Referências estudadas localmente (contrato em referencias.ts; rotas em
// backend/referencias/rotas_referencias.ts). Erros viram ErroApi (409 da ferramenta de download com a mensagem).
export type { Referencia, VideoReferencia };

// GET /api/referencias → lista com os vídeos de cada referência.
export async function listar_referencias(): Promise<Referencia[]> {
  const { referencias } = await request<RespostaListaReferencias>('/api/referencias');
  return referencias;
}

export async function obter_referencia(id: string): Promise<Referencia> {
  const { referencia } = await request<RespostaReferencia>(`/api/referencias/${encodeURIComponent(id)}`);
  return referencia;
}

// POST { url } → 201 com a referência em "listando" (canal) ou "pronta" (vídeo avulso).
export async function cadastrar_referencia(url: string): Promise<Referencia> {
  const { referencia } = await request<RespostaReferencia>('/api/referencias', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  return referencia;
}

// O tsconfig.node (que também checa este arquivo) não tem a lib DOM: tipo mínimo do XHR.
interface XhrMin {
  status: number;
  statusText: string;
  responseText: string;
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  open(metodo: string, url: string): void;
  setRequestHeader(nome: string, valor: string): void;
  send(corpo: unknown): void;
}

// POST cru com o vídeo no corpo e o nome na query. Usa XMLHttpRequest para informar o
// progresso do envio (0 a 100); o tratamento de erro segue o de `request`.
export function enviar_arquivo_referencia(arquivo: File, ao_progresso?: (pct: number) => void): Promise<Referencia> {
  return new Promise<Referencia>((resolver, rejeitar) => {
    const Xhr = (globalThis as unknown as { XMLHttpRequest: new () => XhrMin }).XMLHttpRequest;
    const xhr = new Xhr();
    xhr.open('POST', `${API_BASE}/api/referencias/arquivo?nome=${encodeURIComponent(arquivo.name)}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    const token = obter_token();
    if (token) xhr.setRequestHeader('X-Gangoy-Token', token);
    if (ao_progresso) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) ao_progresso(Math.round((e.loaded / e.total) * 100));
      };
    }
    xhr.onerror = () =>
      rejeitar(
        new ErroApi(
          'Não foi possível falar com o servidor do app.',
          undefined,
          'Confira se o app está aberto; se o problema continuar, reinicie o app.',
        ),
      );
    xhr.onload = () => {
      let corpo: (Partial<Erro> & { mensagem?: string } & Partial<RespostaReferencia>) | null = null;
      try {
        corpo = JSON.parse(xhr.responseText);
      } catch {
        corpo = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && corpo?.referencia) {
        resolver(corpo.referencia);
        return;
      }
      const err = new ErroApi(corpo?.erro ?? corpo?.mensagem ?? (xhr.statusText || 'Erro na requisição'), undefined, corpo?.sugestao);
      err.status = xhr.status;
      rejeitar(err);
    };
    xhr.send(arquivo);
  });
}

// PUT { video_ids } → referência com a seleção nova (1 a 10 vídeos; fora disso, 400).
export async function definir_selecao_referencia(id: string, video_ids: string[]): Promise<Referencia> {
  const { referencia } = await request<RespostaReferencia>(`/api/referencias/${encodeURIComponent(id)}/selecao`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ video_ids }),
  });
  return referencia;
}

// POST → { jobs } enfileirados; 409 enquanto lista ou sem a ferramenta de download.
// `refazer: true` enfileira de novo todos os vídeos selecionados, mesmo os já estudados.
export async function estudar_referencia(id: string, opcoes: { refazer?: boolean } = {}): Promise<{ jobs: number }> {
  const caminho = `/api/referencias/${encodeURIComponent(id)}/estudar`;
  if (!opcoes.refazer) return request<{ jobs: number }>(caminho, { method: 'POST' });
  return request<{ jobs: number }>(caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refazer: true }),
  });
}

// DELETE → 204; apaga a referência, as fichas e os quadros.
export async function excluir_referencia(id: string): Promise<void> {
  await request<void>(`/api/referencias/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// resumo-fiel-documento · 4.1 · Fatos do documento (rotas em backend/documento/rotas_fatos.ts).
// GET/PUT/juntar devolvem { nivel, fatos, estimativa }; o nível é salvo por atualizar_projeto (nivel_resumo).
export type NivelResumo = 'essencial' | 'equilibrado' | 'detalhado';

export interface FatoDocumento {
  id: string;
  ordem: number;
  texto: string;
  pagina: number;
  importancia: 'essencial' | 'relevante' | 'detalhe';
  personagens: string[];
  selecionado: boolean;
  episodio: number | null;
  travado: boolean;
}

export interface EstimativaFatos {
  fatos: number;
  minutos: number;
  episodios: number;
  fatos_por_episodio: number;
}

export interface RespostaFatos {
  nivel: NivelResumo;
  fatos: FatoDocumento[];
  estimativa: EstimativaFatos;
}

export async function listar_fatos(id: string): Promise<RespostaFatos> {
  return request<RespostaFatos>(`/api/projetos/${encodeURIComponent(id)}/fatos`);
}

// PUT com a lista completa na nova ordem.
export async function salvar_fatos(id: string, fatos: Array<{ id: string; selecionado: boolean }>): Promise<RespostaFatos> {
  return request<RespostaFatos>(`/api/projetos/${encodeURIComponent(id)}/fatos`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fatos }),
  });
}

export async function juntar_fatos(id: string, a: string, b: string): Promise<RespostaFatos> {
  return request<RespostaFatos>(`/api/projetos/${encodeURIComponent(id)}/fatos/juntar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: [a, b] }),
  });
}

// POST → 202 { jobs: [{ id, referencia: 'fatos:<id>' }] }.
export async function extrair_fatos(id: string): Promise<{ jobs: Array<{ id: string; referencia: string }> }> {
  return request<{ jobs: Array<{ id: string; referencia: string }> }>(
    `/api/projetos/${encodeURIComponent(id)}/fatos/extrair`,
    { method: 'POST' },
  );
}

// estudio-base · 4.1 · D9 · Canais: cadastro, marca (logo) e referências vinculadas.
import type { Canal, CanalDetalhado, CanalNaLista, IdiomaCanal, MarcaCanal } from '@compartilhado/contratos/canal';
export type { Canal, CanalDetalhado, CanalNaLista, IdiomaCanal, MarcaCanal, ReferenciaDoCanal } from '@compartilhado/contratos/canal';

export interface DadosCanal {
  nome?: string;
  publico?: string;
  feito_para_criancas?: boolean;
  idioma?: IdiomaCanal;
  marca?: Partial<Omit<MarcaCanal, 'logo'>>;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function caminho_canal(id: string): string {
  return `/api/canais/${encodeURIComponent(id)}`;
}

// GET /api/canais → { canais }
export async function listar_canais(): Promise<CanalNaLista[]> {
  const r = await request<{ canais: CanalNaLista[] }>('/api/canais');
  return r.canais;
}

// GET /api/canais/:id → { canal } (com as referências vinculadas)
export async function ler_canal(id: string): Promise<CanalDetalhado> {
  const r = await request<{ canal: CanalDetalhado }>(caminho_canal(id));
  return r.canal;
}

// POST /api/canais → 201 { canal }
export async function criar_canal(dados: DadosCanal & { nome: string }): Promise<Canal> {
  const r = await request<{ canal: Canal }>('/api/canais', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify(dados),
  });
  return r.canal;
}

// PUT /api/canais/:id → { canal }
export async function editar_canal(id: string, dados: DadosCanal): Promise<Canal> {
  const r = await request<{ canal: Canal }>(caminho_canal(id), {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify(dados),
  });
  return r.canal;
}

// DELETE /api/canais/:id → 204
export async function excluir_canal(id: string): Promise<void> {
  await request<void>(caminho_canal(id), { method: 'DELETE' });
}

// PUT /api/canais/:id/logo com os bytes do arquivo (D7: PNG, JPEG ou WebP até 2 MB) → { canal }
export async function enviar_logo(id: string, arquivo: Blob | File): Promise<Canal> {
  const r = await request<{ canal: Canal }>(`${caminho_canal(id)}/logo`, {
    method: 'PUT',
    headers: { 'Content-Type': arquivo.type || 'application/octet-stream' },
    body: arquivo,
  });
  return r.canal;
}

// GET /api/canais/:id/logo para <img>: `versao` (ex.: `atualizado_em`) fura o cache; o token vai em
// `?t=` porque <img> não manda header (mesmo padrão de `url_midia`).
export function url_logo(id: string, versao?: number | string | null): string {
  const base = `${API_BASE}${caminho_canal(id)}/logo`;
  const token = obter_token();
  const query = [versao === undefined || versao === null ? '' : `v=${versao}`, token ? `t=${encodeURIComponent(token)}` : '']
    .filter(Boolean)
    .join('&');
  return query ? `${base}?${query}` : base;
}

// PUT /api/canais/:id/referencias { ids } → { canal }
export async function vincular_referencias(id: string, ids: string[]): Promise<CanalDetalhado> {
  const r = await request<{ canal: CanalDetalhado }>(`${caminho_canal(id)}/referencias`, {
    method: 'PUT',
    headers: JSON_HEADERS,
    body: JSON.stringify({ ids }),
  });
  return r.canal;
}

// GET /api/canais/:id/series → { series }
export async function listar_series(canal_id: string): Promise<Projeto[]> {
  const r = await request<{ series: Projeto[] }>(`${caminho_canal(canal_id)}/series`);
  return r.series;
}

// descobrir-canais · 6.3 · Radar de nichos (rotas em backend/radar/rotas_radar.ts e rotas_candidatos.ts).
// Erros viram ErroApi (400 de validação, 409 de nome repetido, de busca em andamento e de cota).
const caminho_tema_radar = (id: string): string => `/api/radar/temas/${encodeURIComponent(id)}`;
const caminho_candidato_radar = (id: string): string => `/api/radar/candidatos/${encodeURIComponent(id)}`;

function enviar_json(metodo: string, corpo?: object): RequestInit {
  return { method: metodo, headers: JSON_HEADERS, ...(corpo ? { body: JSON.stringify(corpo) } : {}) };
}

// GET /api/radar/temas → { temas } com a última busca de cada um.
export async function listar_temas_radar(): Promise<ResumoTema[]> {
  return (await request<RespostaTemas>('/api/radar/temas')).temas;
}

// POST /api/radar/temas → 201 { tema }
export async function criar_tema_radar(dados: TemaEntrada): Promise<TemaRadar> {
  return (await request<RespostaTema>('/api/radar/temas', enviar_json('POST', dados))).tema;
}

// PUT /api/radar/temas/:id → { tema }. `termos` e `canal_id` ausentes mantêm o que o tema já tem.
export async function editar_tema_radar(id: string, dados: TemaEntrada): Promise<TemaRadar> {
  return (await request<RespostaTema>(caminho_tema_radar(id), enviar_json('PUT', dados))).tema;
}

// DELETE /api/radar/temas/:id → 204 (apaga buscas, candidatos e thumbnails; as referências ficam)
export async function apagar_tema_radar(id: string): Promise<void> {
  await request<void>(caminho_tema_radar(id), { method: 'DELETE' });
}

// GET /api/radar/temas/:id → tema, histórico das buscas e ranking por idioma (com os filtros da query).
export async function obter_tema_radar(id: string, filtros: FiltrosRanking = {}): Promise<DetalheTema> {
  const query = new URLSearchParams(Object.entries(filtros).map(([chave, valor]): [string, string] => [chave, String(valor)])).toString();
  return request<DetalheTema>(`${caminho_tema_radar(id)}${query ? `?${query}` : ''}`);
}

// POST /api/radar/temas/:id/termos → 202 { job }: a IA local sugere os termos; nunca dispara a busca.
export async function gerar_termos_radar(id: string): Promise<RespostaJobRadar['job']> {
  return (await request<RespostaJobRadar>(`${caminho_tema_radar(id)}/termos`, { method: 'POST' })).job;
}

// GET /api/radar/temas/:id/custo → custo estimado da busca e saldo de cota do dia.
export async function obter_custo_radar(id: string): Promise<RespostaCusto> {
  return request<RespostaCusto>(`${caminho_tema_radar(id)}/custo`);
}

// POST /api/radar/temas/:id/buscar → 202 { busca, job }. Sem `fonte`: API com chave, yt-dlp sem chave.
export async function buscar_radar(id: string, fonte?: FonteBusca): Promise<RespostaBusca> {
  return request<RespostaBusca>(`${caminho_tema_radar(id)}/buscar`, enviar_json('POST', fonte ? { fonte } : {}));
}

// POST /api/radar/temas/:id/parecer → 202 { job }: parecer da IA sobre a última busca concluída.
export async function pedir_parecer_radar(id: string): Promise<RespostaJobRadar['job']> {
  return (await request<RespostaJobRadar>(`${caminho_tema_radar(id)}/parecer`, { method: 'POST' })).job;
}

// GET /api/radar/comparar?temas=a,b → painel e parecer da última busca de cada tema (de 2 a 4 temas).
export async function comparar_temas_radar(ids: string[]): Promise<ItemComparacao[]> {
  const r = await request<RespostaComparacao>(`/api/radar/comparar?temas=${ids.map(encodeURIComponent).join(',')}`);
  return r.itens;
}

// PUT /api/radar/candidatos/:id → { candidato } (novo, salvo ou descartado)
export async function definir_estado_candidato_radar(id: string, estado: Exclude<EstadoCandidato, 'referencia'>): Promise<Candidato> {
  return (await request<{ candidato: Candidato }>(caminho_candidato_radar(id), enviar_json('PUT', { estado }))).candidato;
}

// POST /api/radar/candidatos/:id/avaliar → 202 { job }: triagem "é dark?" avulsa (não gera parecer).
export async function avaliar_candidato_radar(id: string): Promise<RespostaJobRadar['job']> {
  return (await request<RespostaJobRadar>(`${caminho_candidato_radar(id)}/avaliar`, { method: 'POST' })).job;
}

// POST /api/radar/candidatos/:id/estudar → { candidato, referencia }: cadastra o canal e estuda.
export async function estudar_candidato_radar(id: string): Promise<RespostaEstudoCandidato> {
  return request<RespostaEstudoCandidato>(`${caminho_candidato_radar(id)}/estudar`, { method: 'POST' });
}

// URL de uma thumbnail do ranking (`DetalheTema.ranking[...].thumbnails`) para <img>: o token vai em `?t=`.
export function url_thumbnail_radar(caminho: string): string {
  const token = obter_token();
  return `${API_BASE}${caminho}${token ? `?t=${encodeURIComponent(token)}` : ''}`;
}

// formatos · 5.1 · Biblioteca de formatos (rotas em backend/formatos/rotas_formatos.ts).
export type { Formato };

const JSON_CABECALHO = { 'Content-Type': 'application/json' };

// GET /api/formatos → prontos primeiro, depois os da biblioteca.
export async function listar_formatos(): Promise<Formato[]> {
  const { formatos } = await request<RespostaListaFormatos>('/api/formatos');
  return formatos;
}

export async function obter_formato(id: string): Promise<Formato> {
  const { formato } = await request<RespostaFormato>(`/api/formatos/${encodeURIComponent(id)}`);
  return formato;
}

// POST → 201 (formato do zero ou salvo pelo usuário).
export async function criar_formato(corpo: PedidoCriarFormato): Promise<Formato> {
  const { formato } = await request<RespostaFormato>('/api/formatos', {
    method: 'POST',
    headers: JSON_CABECALHO,
    body: JSON.stringify(corpo),
  });
  return formato;
}

// PUT: prontos dão 409; o servidor marca `voce` nos campos que mudaram.
export async function atualizar_formato(id: string, corpo: PedidoAtualizarFormato): Promise<Formato> {
  const { formato } = await request<RespostaFormato>(`/api/formatos/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: JSON_CABECALHO,
    body: JSON.stringify(corpo),
  });
  return formato;
}

// DELETE → 204; as séries que usam o formato não mudam (têm cópia).
export async function apagar_formato(id: string): Promise<void> {
  await request<void>(`/api/formatos/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

// POST → 201 com a cópia (funciona também para os prontos).
export async function duplicar_formato(id: string): Promise<Formato> {
  const { formato } = await request<RespostaFormato>(`/api/formatos/${encodeURIComponent(id)}/duplicar`, { method: 'POST' });
  return formato;
}

// POST /api/formatos/gerar com 1 a 3 ids de referência com ficha → 202 { job: { id, referencia } } (job `gerar_formato`).
export async function gerar_formato_de_referencias(referencias_ids: string[]): Promise<{ job: { id: string; referencia: string } }> {
  return request<{ job: { id: string; referencia: string } }>('/api/formatos/gerar', {
    method: 'POST',
    headers: JSON_CABECALHO,
    body: JSON.stringify({ referencias_ids }),
  });
}
