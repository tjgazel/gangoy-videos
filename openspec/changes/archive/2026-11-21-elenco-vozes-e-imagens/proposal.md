# Proposal

## Why

Quase tudo da antiga `modelo-decide-estrutura` já foi entregue: seletor de modelo, cenas e
duração decididas pelo modelo, cast como semente, voz por gênero, lore, episódios e documento.
Os testes com o Ollama real mostraram o que ainda falta para o vídeo ficar fiel à história:
- **Vozes:** o wizard cria todo projeto em modo "Narrado". As falas dos personagens saem na voz
  do narrador, e o rodízio de vozes por gênero não tem efeito (`voz.ts:36`).
- **Rubrica lida em voz alta:** falas tiradas de documento chegam com travessão e atribuição
  ("— É a mesma música — disse ela"), e o TTS lê tudo (`job_sintetizar_voz.ts:77`).
- **Elenco incompleto:** o modelo só descreve personagens novos ou sem visual. Um falante
  inventado numa cena nasce sem visual e sem gênero (`enredo.ts:240`).
- **Quem está na imagem:** a imagem acha os personagens presentes procurando o nome no texto
  da cena. Uma cena com "a menina" não leva a ficha da Bia.
- **Imagens repetidas:** quando uma fala longa vira cenas seguidas, elas repetem o prompt e o
  seed, e as imagens saem quase iguais.
- **Montagem:** a linha do tempo é uma lista plana, sem separar os episódios.

## What Changes

- **Modo de voz no wizard:** novo campo no passo Técnica. O padrão é "Personagens" quando há
  sementes ou documento, e "Narrado" nos outros casos.
- **Limpeza da fala:** a fala é limpa ao gravar a cena e, de novo, antes da síntese. Sai o
  travessão e sai a atribuição ("disse ela", "perguntou Davi, baixinho").
- **Elenco completo e presentes:**
  - a fase 1 pede todos os personagens que falam ou aparecem, com visual e gênero;
  - a fase 2 pode trazer personagens novos e, em cada cena, `presentes` (nomes);
  - a migration 018 cria a coluna `cenas.presentes`;
  - a imagem usa os `presentes` gravados e só procura nomes no texto quando a coluna está vazia.
- **Variação em fala dividida:** cada parte guarda um índice (`cenas.variacao`, migration 018).
  O seed é somado ao índice, e o prompt ganha um enquadramento que alterna entre as partes.
- **Montagem:** a linha do tempo agrupa os clipes por episódio quando há mais de um.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `telas-projeto`: modo de voz no wizard e linha do tempo da Montagem por episódio.
- `voz-tts`: limpeza da fala antes da síntese.
- `enredo-cenas`: elenco completo, presentes por cena e fala limpa ao gravar.
- `render-comfyui`: presentes gravados e variação de seed e enquadramento.

## Fora do escopo

- Consistência de personagem por LoRA ou IP-Adapter: a imagem continua usando só a ficha
  visual e o seed.
- Legendas no vídeo final.
- Trocar o modo de voz de projetos que já existem: a etapa Voz já permite fazer isso.
