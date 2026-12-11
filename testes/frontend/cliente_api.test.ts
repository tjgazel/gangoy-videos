// Tarefa 1.1 · cliente_api — teste do request<T> via obter_status()
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ErroApi,
  acao_ferramenta,
  atualizar_projeto,
  criar_projeto,
  definir_tema,
  listar_vozes,
  obter_ferramentas,
  obter_montagem,
  sintetizar_vozes,
  atualizar_voz_personagem,
  criar_personagem,
  exportar_mp4,
  gerar_enredo,
  listar_projetos,
  url_midia,
  listar_modelos_ollama,
  definir_modelo_ollama,
  obter_estado_render,
  obter_estado_voz,
  obter_status,
  obter_tema,
  listar_jobs,
  retomar_job,
  cancelar_job,
  renderizar_cena,
  gerar_videos_pendentes,
  gerar_video_cena,
  obter_recursos,
  obter_workspace,
  definir_workspace,
  estudar_referencia,
  obter_narradores_referencias,
  pedir_voz_narrador,
  copiar_voz_narrador,
} from '../../frontend/src/api';

import { obter_token } from '../../frontend/src/config';
const BASE = 'http://127.0.0.1:8787';

function mockarFetch(corpo: unknown, ok: boolean, status: number, statusText = '') {
  const fetchMock = vi.fn(async () => ({
    ok,
    status,
    statusText,
    json: async () => corpo,
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('request<T> (via obter_status)', () => {
  it('falha de rede vira ErroApi em pt-BR (sem "Failed to fetch")', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }));
    const erro = await obter_status().catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect((erro as ErroApi).message).toBe('Não foi possível falar com o servidor do app.');
    expect((erro as ErroApi).sugestao).toMatch(/reinicie|aberto/i);
  });

  it('resolve o JSON quando a resposta é 200', async () => {
    const fetchMock = mockarFetch({ ok: true }, true, 200);
    await expect(obter_status()).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/status`, undefined);
  });

  it('rejeita com ErroApi (mensagem em erro) quando a resposta é 400', async () => {
    const fetchMock = mockarFetch({ erro: 'Dados inválidos.' }, false, 400, 'Bad Request');
    let capturado: unknown;
    await obter_status().then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).message).toBe('Dados inválidos.');
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/status`, undefined);
  });

  it('rejeita com ErroApi quando a resposta é 404', async () => {
    mockarFetch({ erro: 'Projeto não encontrado.' }, false, 404, 'Not Found');
    let capturado: unknown;
    await obter_status().then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).message).toBe('Projeto não encontrado.');
  });

  it('rejeita com ErroApi levando sugestao e faltantes quando a resposta é 422', async () => {
    mockarFetch(
      { erro: 'Cena 2 — falhou', sugestao: 'Rode de novo.', faltantes: [2] },
      false,
      422,
      'Unprocessable Entity',
    );
    let capturado: unknown;
    await obter_status().then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).sugestao).toBe('Rode de novo.');
    expect((capturado as ErroApi).faltantes).toEqual([2]);
  });

  it('422 com interrompida_na_cena repassa a cena em ErroApi', async () => {
    mockarFetch({ erro: 'Síntese parou.', interrompida_na_cena: 3 }, false, 422, 'Unprocessable Entity');
    let capturado: unknown;
    await obter_status().then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).interrompida_na_cena).toBe(3);
  });

  it('422 com faltantes numéricos repassa a lista em ErroApi', async () => {
    mockarFetch({ erro: 'Faltam vídeos.', faltantes: [2, 4] }, false, 422, 'Unprocessable Entity');
    let capturado: unknown;
    await obter_status().then(() => null, (e) => (capturado = e));
    expect((capturado as ErroApi).faltantes).toEqual([2, 4]);
  });

  it('400 com problemas repassa os mesmos problemas em ErroApi', async () => {
    const problemas = [{ campo: 'titulo', mensagem: 'obrigatório' }];
    mockarFetch({ erro: 'Dados inválidos.', problemas }, false, 400, 'Bad Request');
    let capturado: unknown;
    await obter_status().then(() => null, (e) => (capturado = e));
    expect((capturado as ErroApi).problemas).toEqual(problemas);
  });
});

// Tarefa 3.1 · Projetos — listar_projetos() / criar_projeto() / atualizar_projeto()
describe('Projetos (listar / criar / atualizar)', () => {
  const exemplo = {
    id: 'p1',
    titulo: 'Meu projeto',
    resolucao: '720p',
    num_cenas: 3,
    duracao_cena_s: 5,
    personagens: [],
  };

  it('listar_projetos() resolve Projeto[] (desenvelopando { projetos }) e chama GET sem corpo', async () => {
    const fetchMock = mockarFetch({ projetos: [exemplo] }, true, 200);
    await expect(listar_projetos()).resolves.toEqual([exemplo]);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos`, undefined);
  });

  it('criar_projeto() envia POST com body JSON e desenvelopa { projeto }', async () => {
    const corpo = { titulo: 'Meu projeto', resolucao: '720p', num_cenas: 3, duracao_cena_s: 5, personagens: [] };
    const fetchMock = mockarFetch({ projeto: exemplo }, true, 200);
    await expect(criar_projeto(corpo)).resolves.toEqual(exemplo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  });

  it('atualizar_projeto() envia PUT com body JSON e desenvelopa { projeto }', async () => {
    const corpo = { titulo: 'Meu projeto', resolucao: '720p', num_cenas: 3, duracao_cena_s: 5, personagens: [] };
    const fetchMock = mockarFetch({ projeto: exemplo }, true, 200);
    await expect(atualizar_projeto('p1', corpo)).resolves.toEqual(exemplo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  });
});

// Tarefa 2.1 · Tema — obter_tema() / definir_tema()
describe('Tema (obter_tema / definir_tema)', () => {
  it('obter_tema() desenvelopa { tema } e resolve o valor "claro" quando a resposta é 200', async () => {
    const fetchMock = mockarFetch({ tema: 'claro' }, true, 200);
    await expect(obter_tema()).resolves.toBe('claro');
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/tema`, undefined);
  });

  it('definir_tema() envia PUT com JSON e resolve { tema }', async () => {
    const fetchMock = mockarFetch({ tema: 'escuro' }, true, 200);
    await expect(definir_tema('escuro')).resolves.toEqual({ tema: 'escuro' });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/tema`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tema: 'escuro' }),
    });
  });
});

// Tarefa 4.1 · Personagens — criar_personagem() / atualizar_voz_personagem()
describe('Personagens (criar / atualizar voz)', () => {
  it('criar_personagem() envia POST com body JSON, responde 201 e desenvelopa { personagem }', async () => {
    const corpo = { nome: 'Zé', descricao_visual: 'robô' };
    const fetchMock = mockarFetch({ personagem: { id: 'c1', nome: 'Zé', descricao_visual: 'robô' } }, true, 201);
    await expect(criar_personagem('p1', corpo)).resolves.toEqual({ id: 'c1', nome: 'Zé', descricao_visual: 'robô' });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/personagens`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  });

  it('atualizar_voz_personagem() envia PUT com { voz } em 200 e desenvelopa { personagem }', async () => {
    const fetchMock = mockarFetch(
      { personagem: { id: 'c1', nome: 'Zé', descricao_visual: 'robô', voz: 'voz_amelia' } },
      true,
      200,
    );
    await expect(atualizar_voz_personagem('p1', 'c1', 'voz_amelia')).resolves.toEqual({
      id: 'c1',
      nome: 'Zé',
      descricao_visual: 'robô',
      voz: 'voz_amelia',
    });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/personagens/c1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voz: 'voz_amelia' }),
    });
  });
});

// Tarefa 5.1 · Ferramentas — obter_ferramentas() / acao_ferramenta()
describe('Ferramentas (obter / ação)', () => {
  const exemplo = { nome: 'ffmpeg', rotulo: 'FFmpeg', estado: 'ok', mensagem: 'presente', versao: '6.1' };

  const gravacao = { estado: 'ok', mensagem: 'ok' };

  it('obter_ferramentas() resolve { ferramentas, gravacao } e chama GET sem corpo', async () => {
    const fetchMock = mockarFetch({ ferramentas: [exemplo], gravacao }, true, 200);
    await expect(obter_ferramentas()).resolves.toEqual({ ferramentas: [exemplo], gravacao });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/ferramentas`, undefined);
  });

  it('acao_ferramenta() envia POST sem body e devolve { ferramenta, gravacao }', async () => {
    const fetchMock = mockarFetch({ ferramenta: exemplo, gravacao }, true, 200);
    await expect(acao_ferramenta('ffmpeg', 'instalar')).resolves.toEqual({ ferramenta: exemplo, gravacao });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/ferramentas/ffmpeg/instalar`, {
      method: 'POST',
    });
  });

  it('acao_ferramenta() rejeita com ErroApi quando a ferramenta é desconhecida (400)', async () => {
    mockarFetch(
      { erro: 'Ferramenta desconhecida. Use um dos nomes: ffmpeg, ollama, python, comfyui.' },
      false,
      400,
      'Bad Request',
    );
    let capturado: unknown;
    await acao_ferramenta('gimp', 'instalar').then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).message).toBe(
      'Ferramenta desconhecida. Use um dos nomes: ffmpeg, ollama, python, comfyui.',
    );
  });
});

// Tarefa 8.1 · Voz — listar_vozes() / sintetizar_vozes()
describe('Render por cena e fila (202)', () => {
  it('renderizar_cena() envia POST /api/render/:id/cena/:ordem e resolve { jobs }', async () => {
    const corpo = { jobs: [{ id: 'j1', referencia: 'imagem:p1:cena_2' }] };
    const fetchMock = mockarFetch(corpo, true, 202);
    await expect(renderizar_cena('p1', 2)).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/render/p1/cena/2`, { method: 'POST' });
  });

  it('cancelar_job(id) chama POST /api/jobs/:id/cancelar e devolve o job', async () => {
    const fetchMock = mockarFetch({ job: { id: 'j1' } }, true, 200);
    await expect(cancelar_job('j1')).resolves.toEqual({ id: 'j1' });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/jobs/j1/cancelar`, { method: 'POST' });
  });

  it('cancelar_job rejeita com ErroApi em português quando a API responde 409', async () => {
    mockarFetch({ erro: 'Só é possível cancelar jobs pendentes ou em execução.' }, false, 409, 'Conflict');
    let capturado: unknown;
    await cancelar_job('j1').then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).message).toBe('Só é possível cancelar jobs pendentes ou em execução.');
  });
});

describe('Voz (listar / sintetizar tudo / cena)', () => {
  it('listar_vozes() resolve Voz[] e chama GET /api/vozes sem corpo', async () => {
    const fetchMock = mockarFetch({ vozes: [{ id: 'v1', nome: 'Ámbar' }] }, true, 200);
    await expect(listar_vozes()).resolves.toEqual([{ id: 'v1', nome: 'Ámbar' }]);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/vozes`, undefined);
  });

  it('sintetizar_vozes() envia POST sem body e resolve { jobs } (202)', async () => {
    const fetchMock = mockarFetch({ jobs: [{ id: 'j1', referencia: 'voz:p1:cena_1' }] }, true, 202);
    await expect(sintetizar_vozes('p1')).resolves.toEqual({ jobs: [{ id: 'j1', referencia: 'voz:p1:cena_1' }] });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/voz/p1`, { method: 'POST' });
  });

  it('obter_montagem() chama GET /api/projetos/:id/montagem e devolve o estado', async () => {
    const corpo = { cenas: [], final: { presente: false } };
    const fetchMock = mockarFetch(corpo, true, 200);
    await expect(obter_montagem('p1')).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/montagem`, undefined);
  });
});

// Follow-up · Caminhos dos exports pré-existentes — cada um deve bater com a
// rota real do backend (confirmado via curl: /status, /gerar-enredo,
// /estado-render, /api/voz/:id/estado, /api/exportar/:id).
describe('Caminhos dos exports pré-existentes', () => {
  it('gerar_enredo() chama POST /api/projetos/:id/gerar-enredo', async () => {
    const fetchMock = mockarFetch({ jobs: [{ id: 'j9', referencia: 'enredo:p1:final' }] }, true, 202);
    await expect(gerar_enredo('p1')).resolves.toEqual({ jobs: [{ id: 'j9', referencia: 'enredo:p1:final' }] });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/gerar-enredo`, { method: 'POST' });
  });

  it('obter_estado_render() chama GET /api/projetos/:id/estado-render', async () => {
    const fetchMock = mockarFetch({ cenas: [], final: { presente: false, caminho: null, tamanho_bytes: null } }, true, 200);
    await obter_estado_render('p1').then(() => null);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/estado-render`, undefined);
  });

  it('obter_estado_voz() chama GET /api/voz/:id/estado', async () => {
    const fetchMock = mockarFetch({ alias: 'p1', cenas: [] }, true, 200);
    await obter_estado_voz('p1').then(() => null);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/voz/p1/estado`, undefined);
  });

  it('exportar_mp4() chama POST /api/exportar/:id', async () => {
    const fetchMock = mockarFetch({ jobs: [{ id: 'j3', referencia: 'export:p1:final' }] }, true, 202);
    await expect(exportar_mp4('p1')).resolves.toEqual({ jobs: [{ id: 'j3', referencia: 'export:p1:final' }] });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/exportar/p1`, { method: 'POST' });
  });
});

// Tarefa 5.2 · Funções novas usam a base única (config.ts)
describe('Jobs, recursos e workspace', () => {
  it('listar_jobs() chama GET /api/jobs e devolve os jobs', async () => {
    const fetchMock = mockarFetch({ jobs: [{ id: 'j1' }] }, true, 200);
    await expect(listar_jobs()).resolves.toEqual([{ id: 'j1' }]);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/jobs`, undefined);
  });

  it('retomar_job(id) chama POST /api/jobs/:id/retomar e devolve o job', async () => {
    const fetchMock = mockarFetch({ job: { id: 'j1' } }, true, 200);
    await expect(retomar_job('j1')).resolves.toEqual({ id: 'j1' });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/jobs/j1/retomar`, { method: 'POST' });
  });

  it('retomar_job rejeita com ErroApi quando a API responde 409', async () => {
    mockarFetch({ erro: 'Só jobs interrompidos podem ser retomados.' }, false, 409, 'Conflict');
    let capturado: unknown;
    await retomar_job('j1').then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
  });

  it('obter_recursos() chama GET /api/recursos e desenvelopa recursos', async () => {
    const recursos = { gpus: [], cpu: { nome: 'x', nucleos: 4 }, ram: { total_gb: 16, livre_gb: 8 } };
    const fetchMock = mockarFetch({ recursos }, true, 200);
    await expect(obter_recursos()).resolves.toEqual(recursos);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/recursos`, undefined);
  });

  it('obter_workspace() chama GET /api/workspace e devolve o corpo', async () => {
    const corpo = { pronto: false, caminho: null, sugestao: '/ws' };
    const fetchMock = mockarFetch(corpo, true, 200);
    await expect(obter_workspace()).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/workspace`, undefined);
  });

  it('definir_workspace(caminho) chama PUT /api/workspace com o caminho', async () => {
    const corpo = { pronto: true, caminho: '/ws', sugestao: '/ws' };
    const fetchMock = mockarFetch(corpo, true, 200);
    await expect(definir_workspace('/ws')).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caminho: '/ws' }),
    });
  });
});

// video-ken-burns · 6.1 · vídeo por cena (202 { jobs }; 422 vira ErroApi)
describe('Vídeo por cena (202)', () => {
  it('gerar_videos_pendentes() envia POST /api/render/:id/videos-pendentes e resolve { jobs }', async () => {
    const corpo = { jobs: [{ id: 'j1', referencia: 'video:p1:cena_1' }] };
    const fetchMock = mockarFetch(corpo, true, 202);
    await expect(gerar_videos_pendentes('p1')).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/render/p1/videos-pendentes`, { method: 'POST' });
  });

  it('gerar_video_cena() envia POST /api/render/:id/cena/:ordem/video e resolve { jobs }', async () => {
    const corpo = { jobs: [{ id: 'j2', referencia: 'video:p1:cena_3' }] };
    const fetchMock = mockarFetch(corpo, true, 202);
    await expect(gerar_video_cena('p1', 3)).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/render/p1/cena/3/video`, { method: 'POST' });
  });

  it('erro 422 vira ErroApi com erro + sugestao', async () => {
    mockarFetch({ erro: 'Modo movimento em breve.', sugestao: 'Use Ken Burns.' }, false, 422, 'Unprocessable Entity');
    let capturado: unknown;
    await gerar_video_cena('p1', 1).then(() => null, (e) => (capturado = e));
    expect(capturado).toBeInstanceOf(ErroApi);
    expect((capturado as ErroApi).message).toBe('Modo movimento em breve.');
    expect((capturado as ErroApi).sugestao).toBe('Use Ken Burns.');
  });
});

describe('listar_modelos_ollama', () => {
  it('devolve o objeto inteiro do GET /api/ollama/modelos', async () => {
    const corpo = {
      modelos: [{ nome: 'alfa', tamanho_bytes: 10, cabe_na_vram: true }],
      escolhido: null,
      escolhido_instalado: false,
      sugerido: 'alfa',
      vram_total_gb: 12,
    };
    const fetchMock = mockarFetch(corpo, true, 200);
    await expect(listar_modelos_ollama()).resolves.toEqual(corpo);
    expect(fetchMock.mock.calls[0]).toEqual([`${BASE}/api/ollama/modelos`, undefined]);
  });

  it('503 com erro e sugestao vira ErroApi com a mesma sugestao', async () => {
    mockarFetch(
      { erro: 'O Ollama não está respondendo.', sugestao: 'Ligue o Ollama em Sistema → Ferramentas e tente de novo.' },
      false,
      503,
    );
    const falha = await listar_modelos_ollama().catch((e: unknown) => e);
    expect(falha).toBeInstanceOf(ErroApi);
    expect((falha as ErroApi).sugestao).toBe('Ligue o Ollama em Sistema → Ferramentas e tente de novo.');
  });
});

describe('definir_modelo_ollama', () => {
  it('envia PUT /api/ollama/modelo com { modelo } e devolve o objeto', async () => {
    const corpo = { modelos: [], escolhido: 'modelo-a', escolhido_instalado: true, sugerido: null, vram_total_gb: null };
    const fetchMock = mockarFetch(corpo, true, 200);
    await expect(definir_modelo_ollama('modelo-a')).resolves.toEqual(corpo);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/api/ollama/modelo`);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual({ modelo: 'modelo-a' });
  });

  it('422 vira ErroApi com a sugestao', async () => {
    mockarFetch({ erro: 'Sem visão.', sugestao: 'Escolha outro modelo.' }, false, 422);
    const falha = await definir_modelo_ollama('x').catch((e: unknown) => e);
    expect(falha).toBeInstanceOf(ErroApi);
    expect((falha as ErroApi).sugestao).toBe('Escolha outro modelo.');
  });
});

// endurecer-app · 4.1 · Token de sessão nas chamadas do cliente e entrega ao renderer.
describe('token de sessão', () => {
  const doc_com_meta = (conteudo: string | null) => ({
    querySelector: (sel: string) =>
      sel === 'meta[name="gangoy-token"]' && conteudo !== null ? { getAttribute: () => conteudo } : null,
  });

  it('header_em_toda_chamada_preserva_os_originais', async () => {
    vi.stubGlobal('window', { gangoy: { token: 'X' } });
    const fetchMock = mockarFetch({ projetos: [], projeto: {} }, true, 200);
    await listar_projetos();
    await cancelar_job('p1');
    const [, init1] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const [, init2] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect((init1.headers as Record<string, string>)['X-Gangoy-Token']).toBe('X');
    expect((init2.headers as Record<string, string>)['X-Gangoy-Token']).toBe('X');
    expect(init2.method).toBe('POST');
    await criar_projeto({ nome: 'a' });
    const [, init3] = fetchMock.mock.calls[2] as unknown as [string, RequestInit];
    expect(init3.headers).toMatchObject({ 'Content-Type': 'application/json', 'X-Gangoy-Token': 'X' });
  });

  it('sem_token_comporta_se_como_antes', async () => {
    vi.stubGlobal('window', {});
    const fetchMock = mockarFetch({ ok: true }, true, 200);
    await obter_status();
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/status`, undefined);
  });

  it('url_midia_leva_t_depois_de_v', () => {
    vi.stubGlobal('window', { gangoy: { token: 'X' } });
    expect(url_midia('p1', 'cena_1/imagem.png', 5)).toBe(`${BASE}/api/midia/p1/cena_1/imagem.png?v=5&t=X`);
    expect(url_midia('p1', 'cena_1/imagem.png')).toBe(`${BASE}/api/midia/p1/cena_1/imagem.png?t=X`);
  });

  it('url_midia_sem_token_nao_acrescenta_t', () => {
    vi.stubGlobal('window', {});
    expect(url_midia('p1', 'a.png', 5)).toBe(`${BASE}/api/midia/p1/a.png?v=5`);
  });

  it('obter_token_usa_a_ponte', () => {
    vi.stubGlobal('window', { gangoy: { token: 'ponte' } });
    vi.stubGlobal('document', doc_com_meta('meta'));
    expect(obter_token()).toBe('ponte');
  });

  it('obter_token_usa_a_meta_sem_ponte', () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', doc_com_meta('X'));
    expect(obter_token()).toBe('X');
  });

  it('obter_token_vazio_sem_ponte_nem_meta', () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', doc_com_meta(null));
    expect(obter_token()).toBe('');
  });
});

// vozes-das-referencias · 2.5 · estudar de novo (refazer: true no corpo)
describe('estudar_referencia', () => {
  it('sem opções envia só o POST, sem corpo', async () => {
    const fetchMock = mockarFetch({ jobs: 2 }, true, 202);
    await expect(estudar_referencia('r1')).resolves.toEqual({ jobs: 2 });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/referencias/r1/estudar`, { method: 'POST' });
  });

  it('com refazer envia { refazer: true } em JSON', async () => {
    const fetchMock = mockarFetch({ jobs: 3 }, true, 202);
    await expect(estudar_referencia('r1', { refazer: true })).resolves.toEqual({ jobs: 3 });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/referencias/r1/estudar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refazer: true }),
    });
  });
});

// vozes-das-referencias · 5.1 · Voz do narrador pelas referências
describe('voz do narrador pelas referências', () => {
  it('obter_narradores_referencias() chama GET /api/projetos/:id/narradores-referencias', async () => {
    const corpo = { idioma: 'pt', perfis: [], vozes_do_canal: [], tem_audio_narrado: false };
    const fetchMock = mockarFetch(corpo, true, 200);
    await expect(obter_narradores_referencias('p1')).resolves.toEqual(corpo);
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/narradores-referencias`, undefined);
  });

  it('pedir_voz_narrador() chama POST /api/projetos/:id/voz-narrador com o corpo', async () => {
    const fetchMock = mockarFetch({ job: { id: 'j1' } }, true, 202);
    await pedir_voz_narrador('p1', { referencia_id: 'r1', genero: 'feminino', sotaque: 'britanico' });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/voz-narrador`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ referencia_id: 'r1', genero: 'feminino', sotaque: 'britanico' }),
    });
  });

  it('copiar_voz_narrador() chama POST .../voz-narrador/copiar e devolve a voz', async () => {
    const fetchMock = mockarFetch({ voz: { id: 'v2' } }, true, 201);
    await expect(copiar_voz_narrador('p1', { voz_id: 'voxcpm/v1' })).resolves.toEqual({ voz: { id: 'v2' } });
    expect(fetchMock).toHaveBeenCalledWith(`${BASE}/api/projetos/p1/voz-narrador/copiar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voz_id: 'voxcpm/v1' }),
    });
  });
});
