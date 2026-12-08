# Proposal

## Why

A F2 entregou imagem e vídeo por cena, mas o projeto ainda não tem voz. A F0 já
decidiu: "Kokoro-TTS pt-BR, motor plugável; por projeto: voz própria por
personagem ou modo narrado". A F3 entrega isso: cada cena ganha um áudio local,
gerado pelo Kokoro-TTS (82M, Apache-2.0, roda em CPU), pronto para a montagem
final da F4 (mix de áudio + vídeo).

## What Changes

- **Kokoro-TTS no painel Ferramentas**: status + **instalação idempotente** —
  o app é a primeira ferramenta que o Gangoy Vídeos instala (D-8): `pip` no
  Python embutido + download dos pesos; falha com mensagem em pt-BR
- **Modo de voz por projeto**: "narrado" (um narrador único) × "personagens"
  (cada personagem fala com a própria voz); voz do narrador e voz por
  personagem, escolhidas entre as vozes pt-BR do Kokoro
- **Enredo (F1) estendido**: cada cena passa a ter `texto_fala` (o que será
  falado) e `falante` (narrador ou nome de personagem) no contrato do Ollama
- **Job `sintetizar_voz` na fila por cena**: síntese plugável (produção: Kokoro
  via Python embutido, JSON in/out; teste: fake injetável), salva
  `projetos/<alias>/cena_<ordem>/audio.wav`
- **Tela "Voz"**: modo, vozes do narrador e dos personagens, status por cena e
  botão "Sintetizar todas"; botão "Voz" no detalhe do projeto

**Fora do escopo**: mix final de áudio + vídeo (F4), edição de áudio, outros
motores TTS (só a interface é plugável), treino/fino-tuning de voz, upload.

## Capabilities

### New Capabilities

- `voz-tts`: Motor de voz Kokoro-TTS (detecção e instalação), síntese por cena
  como job na fila com falha estruturada, resolução de voz por modo do projeto
  e falante da cena

### Modified Capabilities

- `ferramentas-ollama`: painel lista Kokoro-TTS com instalar idempotente
  (detectar → baixar/verificar → reportar)
- `enredo-cenas`: cena ganha `texto_fala` e `falante` (narrador ou personagem)
- `projetos`: `modo_voz` (`narrado` | `personagens`) e `voz_narrador`
- `personagens`: `voz` (id de voz Kokoro) por personagem
- `telas-projeto`: tela "Voz" e botão "Voz" no detalhe do projeto

## Impact

| Área | O que muda |
|---|---|
| Backend | `ferramentas.ts` (+probe/instalação `kokoro`); novos `servico_tts.ts` e `job_sintetizar_voz.ts`; módulos `enredo`/`projetos`/`personagens` (+campos de voz); rotas `/api/vozes`, `/api/voz/*` |
| Banco | Migration 007: `modo_voz`/`voz_narrador` (projetos), `voz` (personagens), `texto_fala`/`falante` (cenas) |
| Ferramentas | Python embutido + pacote Kokoro + pesos em `ferramentas/kokoro/`; script de síntese JSON in/out |
| Frontend | `api.ts` (novos métodos), tela `voz_projeto.vue`, botão "Voz" em `detalhe_projeto.vue` |
| Fila de jobs | Novo tipo `sintetizar_voz`; agendador e SSE sem mudança |
