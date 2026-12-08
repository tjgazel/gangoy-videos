# Tasks

## 1. Fundamento do motor de voz

- [x] 1.1 Teste e função pura `resolver_voz` (modo × falante × voz do personagem,
  fallbacks do cenário "Resolução de voz" em `voz-tts`) — `backend/modulos/voz.ts`
  + `testes/voz_resolver.test.ts`; validação: vitest passa os 4 ramos
- [x] 1.2 `servico_tts.ts` com `FuncaoSintetizar` injetável (fake nos testes) e
  `listar_vozes`; cenários "Síntese bem-sucedida" e "Vozes com motor
  presente/ausente" (`voz-tts`) — `backend/modulos/servico_tts.ts` +
  `testes/servico_tts.test.ts`; validação: vitest passa (fake grava WAV de
  bytes, lista vazia com motor ausente)
- [x] 1.3 Script `ferramentas/tts/sintetizar.py` (JSON in/out por stdin/stdout,
  WAV 24 kHz) + pytest do protocolo (campo ausente/erro → `ok:false` pt-BR) —
  `ferramentas/tts/sintetizar.py` + `testes/pytest/test_sintetizar.py`;
  validação: pytest passa (sem pesos, só contrato)
- [x] 1.4 Kokoro-TTS no painel: item + probes `kokoro` (presença = pacote
  importável + `voices/` com arquivos) e ação de instalar idempotente (pip no
  embutido + pesos em `ferramentas/kokoro/pesos/`); cenários "Kokoro-TTS
  ausente", "Instalação idempotente", "Falha de instalação" (`voz-tts`) e
  "Kokoro-TTS no painel" (`ferramentas-ollama`) — `ferramentas.ts`,
  `instalar_kokoro.ts`, `servidor.ts` + `testes/ferramentas_kokoro.test.ts`;
  validação: vitest passa com fakes (no-op 2ª vez, falha pt-BR)

## 2. Banco e contratos

- [x] 2.1 Migration `007_voz.sql` (`modo_voz`/`voz_narrador` em projetos, `voz`
  em personagens, `texto_fala`/`falante` em cenas; defaults da spec
  `projetos`/`personagens`) + teste de aplicação e colunas —
  `banco/migrations/007_voz.sql` + `testes/migration_007.test.ts`; validação:
  vitest confirma colunas e defaults
- [x] 2.2 Contratos zod F3: projeto (`modo_voz` enum, `voz_narrador`),
  personagem (`voz` opcional), cena do enredo (`texto_fala`, `falante`);
  cenários "Modo de voz por projeto" (`projetos`), "Voz na criação"
  (`personagens`) e validações strict (`enredo-cenas`) — `esquema_projeto.ts`,
  `esquema_personagem.ts`, `esquema_enredo.ts` + `testes/contratos_f3.test.ts`;
  validação: vitest rejeita `modo_voz` inválido e cena sem `texto_fala`

## 3. Backend F3

- [x] 3.1 CRUD com voz: `projetos.ts`/`personagens.ts` (+`voz`, PUT de voz) e
  rotas `PUT /api/projetos/:id/personagens/:personagemId`; cenários "Trocar
  voz", "Voz vazia", "Projeto inexistente" (`personagens`/`projetos`) —
  `projetos.ts`, `personagens.ts`, `servidor.ts` + `testes/projetos_voz.test.ts`;
  validação: vitest passa (404 pt-BR, 400 voz vazia)
- [x] 3.2 Enredo F3: `montar_prompt` pede `texto_fala`/`falante` (narrador ou
  personagem), validação de falante no conjunto, persistência e `listar_cenas`
  com os campos; cenários "Cena com fala" e "Falante inexistente"
  (`enredo-cenas`) — `backend/modulos/enredo.ts` + `testes/enredo_f3.test.ts`;
  validação: vitest com Ollama fake (falante inválido → job `erro` citando o
  campo)
- [x] 3.3 Job `sintetizar_voz` (padrão `criar_job` → `executar` →
  concluir/falhar; grava `cena_<ordem>/audio.wav`; motor ausente →
  `mensagem`+`sugestao`; cena sem `texto_fala` usa `descricao`); cenários
  "Síntese bem-sucedida", "Motor ausente" (`voz-tts`) —
  `backend/modulos/job_sintetizar_voz.ts` + `testes/job_sintetizar_voz.test.ts`;
  validação: vitest com fake (WAV gravado no workspace de teste)
- [x] 3.4 Rotas de voz: `GET /api/vozes`, `POST /api/voz/:id` (N jobs),
  `POST /api/voz/:id/cena/:ordem`, `GET /api/voz/:id/estado`; cenários
  "Vozes com motor presente/ausente", "Todas as cenas enfileiradas",
  "Projeto sem cenas" (`voz-tts`) — `backend/servidor.ts` +
  `testes/rotas_voz.test.ts`; validação: vitest (200 lista vazia sem motor;
  N jobs na fila; erro pt-BR sem enredo)

## 4. Frontend

- [x] 4.1 Métodos `api.ts` F3 (`listar_vozes`, `sintetizar_vozes`,
  `sintetizar_voz_cena`, `obter_estado_voz`, `atualizar_voz_personagem`) —
  `api.ts`; validação: `vue-tsc` exit 0
- [x] 4.2 Tela `voz_projeto.vue` (modo, vozes do narrador e por personagem,
  status por cena via SSE, botão "Sintetizar todas") + rota `/projetos/:id/voz`
  + botão "Voz" em `detalhe_projeto.vue`; cenários "Configuração de modo e
  vozes", "Síntese com progresso por cena", "Botão de voz" (`telas-projeto`) —
  `voz_projeto.vue`, `router.ts`, `detalhe_projeto.vue`; validação: `vue-tsc`
  exit 0 e verificação na tela com motor fake

## 5. Verificação final

- [x] 5.1 Suíte completa (`vitest` + `vue-tsc` + pytest) e conferência dos
  cenários [V] (painel Ferramentas com Kokoro, tela Voz de ponta a ponta com
  motor fake, botão "Voz" no detalhe); se `graphify-out/graph.json` existir,
  rodar `graphify update .`; validação: todos os testes verdes e checklist de
  cenários da specs marcados

## Workflow follow-up

- Arquivar a change (`openspec archive`) após a revisão e o 5.1 concluídos.
- Confirmar no arquivamento que as specs F3 entraram nas specs principais.
