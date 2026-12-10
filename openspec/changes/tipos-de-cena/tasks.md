# Tasks: tipos-de-cena

Cada tarefa: teste primeiro, implementação mínima, no máximo 5 arquivos de produção. Sem compatibilidade com o antigo.

## 1. Dados e contratos

- [ ] 1.1 Esquema: testes em `testes/backend/nucleo/esquema.test.ts` (`cenas` com `tipo` restrito a `grafico`/`imagem`/`video_ia` e padrão `imagem`, `grafico`, `efeito_en`, `efeito_pt`, `assinatura_efeito`; `episodios.musica`; `projetos` sem `modo_video`, `modelo_movimento` e `fallback_ken_burns`); depois `banco/migrations/001_esquema.sql`. Cobre esquema-banco ("Restrições de valor", "Colunas e índices removidos") e projetos (REMOVED "Modo de vídeo do projeto").
- [ ] 1.2 Contratos de cena e gráfico: testes do esquema zod de gráfico (4 modelos, campos obrigatórios, `palavra_gatilho` opcional) e da cena com `tipo`, `grafico`, `efeito_*`; depois `compartilhado/contratos/grafico.ts` (novo), `cena.ts`, `index.ts`. Cobre graficos-cena "Modelos de gráfico e seus campos".
- [ ] 1.3 Contratos de projeto e episódio: testes sem campos de modo de vídeo e com `musica` do episódio (blocos); depois `compartilhado/contratos/projeto.ts`, o contrato de episódio e `backend/projetos/esquema_projeto.ts`, `projetos.ts`. Cobre projetos e trilha-sonora "Blocos de música do episódio" (formato).
- [ ] 1.4 Linha do tempo v2: testes do contrato (v1 recusada; trilhas `musica` e `efeitos`; visual `grafico`; `marca` na raiz); depois `compartilhado/contratos/linha_do_tempo.ts`. Cobre linha-do-tempo "Formato versionado" e "Visual da cena".

## 2. Visual e roteiro

- [ ] 2.1 Visual: testes de `video_ia` por visual, kits (`base` sempre, `video_ia` só quando permitido) e faixa de duração; depois `backend/modelos/visuais.ts` e quem lê a faixa (`projetos.ts`). Cobre visual-projeto ("Visuais do projeto", "Visual gravado no projeto", "Faixa de duração da cena pelo visual").
- [ ] 2.2 Correção da resposta do LLM: testes de `video_ia` acima do limite `max(1, floor(n/6))` virando `imagem`, `video_ia` em visual sem vídeo IA virando `imagem`, gráfico inválido virando `imagem`, `musica` inválida virando nulo; depois `backend/roteiro/esquema_enredo.ts` e `backend/roteiro/corrigir_resposta_cenas.ts` (novo). Cobre enredo-cenas "Tipo da cena escolhido pelo modelo" e "Gráfico e efeito sonoro na resposta da cena".
- [ ] 2.3 Prompts e gravação: testes com chat fake (prompt pede `tipo`, gráfico, efeito e blocos de música, com um exemplo por tipo; cenas e `episodios.musica` gravados); depois `backend/roteiro/enredo.ts` e o job de cenas do episódio. Cobre enredo-cenas ("Geração de enredo via Ollama", "Duração por cena", "Blocos de música na resposta do episódio").
- [ ] 2.4 Edição de cena: testes do `PATCH` (troca de tipo, gráfico e efeito; 400 para `video_ia` em visual sem vídeo IA; assinaturas e estado desatualizado de efeito); depois as rotas de cena e `backend/projetos/servico_estado_projeto.ts`. Cobre edicao-cena ("Edição de cena", "Assinatura e estado desatualizado").

## 3. Mídia por tipo

- [ ] 3.1 Fim do Ken Burns em ffmpeg: testes de que `render_video` não existe e de que cena de imagem não gera `video.mp4`; depois apagar `backend/midia/job_video_ken_burns.ts` e `backend/midia/ken_burns.ts`, e ajustar `backend/fila/manipuladores_jobs.ts` e `backend/midia/enfileirar_video.ts`. Cobre video-por-cena (REMOVED) e permissoes-ferramentas ("Erro de permissão nos jobs de ferramenta").
- [ ] 3.2 Plano de mídia por tipo: testes (gráfico sem imagem; `video_ia` com kit encadeia vídeo; sem kit marca "caiu para imagem" sem job; vídeos pendentes só de `video_ia`); depois `backend/midia/plano_midia_cena.ts`, `enfileirar_video.ts` e `rotas_render.ts`. Cobre graficos-cena "Cena de gráfico sem imagem", video-por-cena "Vídeos pendentes só das cenas de vídeo IA" e movimento-ia "Checagens antes do envio".
- [ ] 3.3 Movimento por cena: testes de falta de memória marcando a cena como imagem (sem Ken Burns em ffmpeg); depois `backend/midia/job_movimento.ts`. Cobre movimento-ia ("Job de vídeo por movimento", "Falta de memória cai para imagem animada") e render-comfyui ("Renderização de vídeo por cena").
- [ ] 3.4 Grafo de música: teste do grafo ACE-Step 1.5 válido contra o fixture de `object_info` (instrumental, duração, seed, tags com clima e estilo); depois `backend/comfyui/workflow_musica.ts` (novo) e `testes/fixtures/comfyui_nos_core.json`. Cobre trilha-sonora "Job de música do bloco" (grafo).
- [ ] 3.5 Grafo de efeito: teste do grafo MMAudio (bf16, 25 passos, cfg 4,5, negativo, duração até 8 s; com e sem quadros do vídeo, conforme o nó de carregar vídeo existir no fixture); depois `backend/comfyui/workflow_efeito.ts` (novo) e o fixture. Cobre trilha-sonora "Job de efeito sonoro da cena" e "Efeito guiado pelo vídeo" (grafo).
- [ ] 3.6 Job de música: testes (duração pelas falas do bloco + 3 s, saída `episodio_N/musica_B.flac`, assinatura, enfileirado depois da última voz, kit `base` ausente não enfileira e avisa); depois `backend/midia/job_musica.ts` (novo), `manipuladores_jobs.ts`, o encadeamento no job de voz e o agendador (grupo `comfyui`). Cobre trilha-sonora ("Job de música do bloco", "Assinatura e enfileiramento da música", "Jobs de áudio no grupo do ComfyUI", "Kit base ausente").
- [ ] 3.7 Job de efeito: testes (saída `cena_N/efeito.flac`, assinatura, `video_ia` espera o vídeo, sem efeito não há job); depois `backend/midia/job_efeito.ts` (novo), `manipuladores_jobs.ts` e o encadeamento após o vídeo. Cobre trilha-sonora "Job de efeito sonoro da cena" e "Efeito guiado pelo vídeo".
- [ ] 3.8 Gerar pendente e etapa render: testes de `tipos` com `efeito` e `musica` no pendente do episódio e na cena, e da etapa render contada pelo visual da cena; depois `backend/roteiro/rotas_cenas.ts`, `plano_midia_cena.ts` e o serviço de pipeline. Cobre edicao-cena ("Gerar o pendente do episódio", "Gerar a cena") e pipeline-producao ("Etapa render contada pelo visual da cena").

## 4. Linha do tempo e Remotion

- [ ] 4.1 Montagem v2: testes da montagem pura (visual `grafico`; blocos de música com sobreposição de 1,5 s; efeitos no início da cena; `marca` com logo; desatualizada quando música ou efeito mudam); depois `backend/linha_do_tempo/montar_linha_do_tempo.ts` e `linhas_do_tempo.ts`. Cobre linha-do-tempo ("Trilhas de música e efeitos na montagem", "Marca do canal na linha do tempo", "Persistência e API", "Linha do tempo desatualizada").
- [ ] 4.2 Volume e entrada do gráfico: testes das funções puras (volume 0,35 → 0,12 sob narração com rampa de 250 ms, crossfade e fades de 1 s; quadro de entrada pela `palavra_gatilho`); depois `video/calculos.ts`. Cobre trilha-sonora "Mixagem com crossfade e ducking" e graficos-cena "Entrada do gráfico pela palavra falada".
- [ ] 4.3 Gráficos no Remotion: testes de componente dos 4 modelos com a marca (textos, cores, fonte, logo opcional); depois `video/graficos/` (novo, um arquivo por modelo, até 300 linhas cada) e `video/visual_cena.tsx`. Cobre graficos-cena "Desenho com a marca do canal" e render-remotion "Gráfico desenhado na composição".
- [ ] 4.4 Áudio na composição: testes de que `Episodio` toca música e efeitos com o volume calculado e anima a imagem no Remotion; depois `video/episodio.tsx` e a URL do logo/arquivos de áudio no renderizador. Cobre render-remotion ("Composição única", "Imagem animada no Remotion").

## 5. Telas

- [ ] 5.1 Cliente e configurações: testes (tipos de cena, gráfico, efeito e música no cliente; aba Configurações e passo Técnica sem modo de vídeo); depois `frontend/src/api.ts`, `use_form_configuracoes.ts`, `avancado_configuracoes.tsx` e `novo_projeto.tsx`. Cobre painel-projeto "Aba Configurações sem modo de vídeo" e telas-projeto (REMOVED).
- [ ] 5.2 Card da cena: testes (seletor de tipo; editor do gráfico por modelo; campo de efeito com player; card de gráfico mostra o gráfico desenhado; aviso "vídeo IA: caiu para imagem" com o motivo); depois o card da cena e `editor_grafico.tsx` (novo). Cobre tela-episodio ("Card de cena simples", "Queda de vídeo IA visível no card").
- [ ] 5.3 Cabeçalho e música: testes (progresso conta gráficos como prontos, efeitos e música; painel de música com blocos, estado, player e "Gerar de novo"; "Assistir episódio" com música); depois `cabecalho_episodio.tsx`, `painel_musica.tsx` (novo) e os hooks da tela. Cobre tela-episodio ("Cabeçalho", "Painel de música do episódio", "Assistir episódio").

## 6. Verificação

- [ ] 6.1 Suíte completa e typecheck verdes; `openspec validate tipos-de-cena --strict`; `graphify update .`. Verificação real no Chrome (obrigatória): episódio novo num visual `realista` com os três tipos de cena e os quatro gráficos, 2-3 blocos de música e efeitos; conferir na tela os cards, o painel de música e a queda de vídeo IA (sem o kit), e no MP4 exportado o ducking, o crossfade e a entrada do gráfico na palavra. Registrar no design os tempos de música e efeito por placa. Apagar o canal e a série de teste.
