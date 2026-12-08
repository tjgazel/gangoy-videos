# Proposal

## Why

O app não tem voz de criança nem de idoso: das 54 vozes do Kokoro instaladas, nenhuma é infantil, e em português só existem Dora, Alex e Santa. Em "As aventuras de Léo e o Dragão", o Léo tem 12 anos e fala com a voz adulta do Alex. Um teste com o ffmpeg do app mostrou que subir o tom da voz em 3 a 5 semitons, sem mudar a duração, dá uma voz de criança aceitável; descer 2 semitons e falar um pouco mais devagar dá uma voz de idoso.

## What Changes

- **Vozes por idade no catálogo:** seis vozes novas, derivadas por ajuste de tom: menina e menino de ~6 e ~12 anos (Dora e Alex com tom acima) e vovó e vovô (Dora e Alex com tom abaixo e fala mais lenta). Cada voz do catálogo passa a ter uma faixa etária (criança, adulto ou idoso).
- **Ajuste de tom na síntese:** o id da voz aceita sufixos de tom e velocidade (`pm_alex@tom+3`, `pm_alex@tom-2@vel0.92`). A síntese gera a voz base e aplica o ajuste com o ffmpeg do app, sem mudar o texto falado. A prévia da voz usa o mesmo caminho.
- **Faixa etária do personagem:** a ficha ganha `faixa_etaria` (criança, adulto ou idoso), pedida à IA no plano e nos blocos e editável na etapa Personagens.
- **Rodízio por idade:** a voz automática escolhe entre as vozes do mesmo gênero e da mesma faixa etária; adultos não recebem vozes de criança nem de idoso.
- **Seletor de voz:** mostra a faixa etária de cada voz e põe primeiro as da faixa do personagem.

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `voz-tts`: lista de vozes com faixa etária, rodízio por gênero e idade, e síntese com ajuste de tom.
- `personagens`: faixa etária na ficha e na voz automática.
- `enredo-cenas`: o plano pede a faixa etária de cada personagem.
- `telas-projeto`: a etapa Personagens edita a faixa etária e o seletor ordena as vozes pela faixa.

## Impact

- **Backend:** migration 030 (`personagens.faixa_etaria`); `vozes_derivadas.ts` (catálogo com faixa); `voz.ts` (`escolher_voz`, faixa da voz); `servico_tts.ts` (sufixo de tom e ffmpeg); `enredo.ts` (regras de elenco e `gravar_cast`); `personagens.ts`, contratos e rotas.
- **Frontend:** `card_personagem.vue` (faixa etária), `seletor_voz.vue` e `ordem_vozes.ts`.
- **Vozes já atribuídas:** não mudam sozinhas; personagens existentes ficam como adultos até a faixa ser marcada, e trocar a voz é escolha do usuário.
- **Fora do escopo:**
  - clonagem de voz por outro motor de TTS;
  - vozes de criança em outros idiomas;
  - mudar a voz do narrador automaticamente.
