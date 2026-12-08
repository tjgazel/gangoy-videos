# Design

## Context

F0–F2 já fornecem: fila de jobs com SSE (`fila_jobs.ts`, padrão de handler em
`job_render_video.ts`), painel de ferramentas com probes injetáveis
(`ferramentas.ts`), workspace `projetos/<alias>/cena_<ordem>/` e injeção de
binário em teste (`FuncaoFfmpeg` em `job_exportar.ts:46`). Kokoro-TTS (82M,
Apache-2.0) roda em CPU, com vozes pt-BR na v1.0 (ex.: `pf_dora`, `pm_alex`,
`pm_santa`) e G2P do português via espeak-ng (`misaki` + `espeakng-loader`).
Vide proposal.md para o motivo.

## Goals / Non-Goals

**Goals:** síntese local por cena plugável (fake nos testes), instalação
idempotente do motor, voz por personagem/narrador resolvida de forma
determinística, integração mínima com enredo/telas da F1–F2.

**Non-Goals:** mix de áudio+vídeo (F4), outros motores, streaming de áudio.

## Decisions

- **D-1 Pacote do motor: `kokoro-onnx` (onnxruntime), com `kokoro` (PyTorch)
  como fallback.** Alternativas: XTTS/ponto-a-ponto (descartado: processo e
  VRAM a mais, F0 escolheu Kokoro). ONNX: menor instalação (~150 MB vs ~1 GB do
  torch), inferência determinística; mesmos pesos 82M v1.0 e vozes. A escolha
  final é validada no apply (o que instalar limpo no Python embutido vence);
  a interface `servico_tts.ts` é a mesma nos dois casos.
- **D-2 Instalação = ação idempotente síncrona no padrão D-8**
  (detectar → baixar/verificar → reportar): (1) `pip install kokoro-onnx
  espeakng-loader` no prefixo embutido; (2) download dos pesos
  (`onnx-community/Kokoro-82M-v1.0-ONNX`, inclui `voices/*.bin`) para
  `ferramentas/kokoro/pesos/`. Presença = pacote importável + `voices/` com
  arquivos. Alternativa descartada: instalar como job da fila (quebra o
  padrão das ações de ferramentas e a UI de status simples).
- **D-3 Ponte Node↔Python via script JSON in/out**
  (`ferramentas/tts/sintetizar.py`): stdin `{"texto","voz","saida","pesos"}`,
  stdout `{"ok",...}` ou `{"ok":false,"erro","sugestao"}`; Node chama
  `execFile(python, [script])` atrás da função injetável
  `FuncaoSintetizar` em `servico_tts.ts` — mesmo padrão de `FuncaoFfmpeg`
  (testes usam fake que escreve WAV mudo). Alternativa descartada: servidor
  TTS local (porta extra e processo residente para um trabalho de lote).
- **D-4 Saída em WAV 24 kHz mono** (nativo do Kokoro) em
  `cena_<ordem>/audio.wav`. Alternativa MP3 descartada: codec a mais e a F4
  re-encoda na montagem.
- **D-5 Resolução de voz = função pura testável**
  `resolver_voz(projeto, personagens, cena)`: modo "narrado" ou falante
  "narrador" → `voz_narrador`; modo "personagens" + falante existente → `voz`
  do personagem (nula → `voz_narrador`); falante desconhecido → `voz_narrador`
  (defensivo, sem falhar).
- **D-6 Migration 007**: `projetos.modo_voz TEXT NOT NULL DEFAULT 'narrado'`
  CHECK `('narrado','personagens')`, `projetos.voz_narrador TEXT DEFAULT
  'pf_dora'`, `personagens.voz TEXT NULL`, `cenas.texto_fala TEXT NULL`,
  `cenas.falante TEXT NULL`. Linhas antigas com NULL → síntese usa `descricao`
  (compatibilidade, já na spec).
- **D-7 Enredo: extensão do mesmo prompt único da F1** — cada cena pede
  `texto_fala` (1–3 falas curtas) e `falante` ("narrador" ou um dos
  personagens listados; projeto sem personagens → todos "narrador"). Contrato
  `RespostaEnredoOllama` vira strict com os dois campos; `falante` fora do
  conjunto → job `erro` citando o campo. Alternativa descartada: segunda
  chamada ao Ollama só para falas (custo extra e prompt duplicado).
- **D-8 Rotas e job** (espelha F2): `GET /api/vozes`;
  `POST /api/voz/:id` (um job `sintetizar_voz` por cena, `prioridade:
  'batch'`); `POST /api/voz/:id/cena/:ordem`; `GET /api/voz/:id/estado`
  (status por cena, como `estado-render`); `PUT
  /api/projetos/:id/personagens/:personagemId` (voz). Handler
  `job_sintetizar_voz.ts` no padrão `criar_job → marcar_executando →
  concluir/falhar`; SSE reutiliza `job_atualizado`.
- **D-9 Frontend** (espelha F2): tela `voz_projeto.vue` no padrão
  `render_projeto.vue` (seletor de modo, vozes, status por cena, botão
  "Sintetizar todas"); rota `/projetos/:id/voz`; botão "Voz" em
  `detalhe_projeto.vue`; `api.ts` ganha `listar_vozes`, `sintetizar_vozes`,
  `obter_estado_voz`, `atualizar_voz_personagem`.

## Risks / Trade-offs

- [Voz pt-BR fraca em textos muito curtos (nota oficial do Kokoro)] → prompt
  pede 1–3 falas por cena; aceitável na F3.
- [espeak-ng (G2P pt-BR) em Windows] → `espeakng-loader` embute o binário;
  validado no passo de instalação; falha vira mensagem pt-BR com orientação.
- [Instalação pesada (centenas de MB) na primeira vez] → ação idempotente com
  status e mensagem; baixa uma única vez.
- [Scheduler da F0 dimensiona demanda por GPU; TTS é CPU] → job
  `sintetizar_voz` declara demanda CPU (sem GPU); confirmar no apply como o
  agendador trata job sem GPU — se exigir GPU, rodar na GPU com mais VRAM livre
  (comportamento seguro, só serializa).
