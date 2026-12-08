# Tasks

> Uma tarefa por vez, teste primeiro, sem Kokoro, ffmpeg, Ollama, rede nem banco real nos testes. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. CRLF: `backend/modulos/enredo.ts`, `backend/servidor.ts`, `frontend/src/api.ts`, `frontend/src/componentes/projeto/card_personagem.vue`. `enredo.ts` é grande: localize com grep e leia trechos.

## 1. Backend

- [x] 1.1 Ajuste de tom na síntese
  - A prévia e o job herdam o ajuste por usarem `sintetizar` (ffmpeg padrão do app); o teste cobre `sintetizar` direto.
  - Modelo: sonnet
  - Cobre: voz-tts, Voz com ajuste de tom (os dois cenários automatizados); design D1 e D2
  - Arquivos: `backend/modulos/voz.ts` (`separar_ajuste`), `backend/modulos/servico_tts.ts` (`sintetizar` com ffmpeg injetável), `testes/voz_ajuste_tom.test.ts` (novo)
  - Teste primeiro: os cenários com TTS e ffmpeg falsos; a voz sem sufixo não chama o ffmpeg; a prévia (rota existente) recebe a voz base.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.2 Catálogo com faixa etária
  - Extra: `componentes_da_voz` separa misturas só no `+` seguido de letra (o `+` do `@tom+5` não separa); `testes/rotas_voz.test.ts` e `testes/servico_tts.test.ts` ajustados pelo campo novo.
  - Modelo: sonnet
  - Cobre: voz-tts, Lista de vozes disponíveis (os quatro cenários); design D3
  - Arquivos: `backend/modulos/vozes_derivadas.ts`, `backend/modulos/servico_tts.ts` (`listar_vozes`), `compartilhado/contratos/voz.ts` (se o contrato da voz for estrito), `testes/vozes_idade.test.ts` (novo)
  - Teste primeiro: "Vozes por idade"; os cenários antigos continuam verdes.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.3 Faixa etária na ficha e na API
  - Extra: fixtures com `faixa_etaria: null` em `testes/enredo.test.ts`, `enredo_f3.test.ts`, `enredo_prompt.test.ts` e `ui/etapa_personagens.test.ts`.
  - Modelo: sonnet
  - Cobre: personagens, Faixa etária do personagem (os dois cenários); design D4
  - Arquivos: `banco/migrations/030_personagem_faixa_etaria.sql` (novo), `backend/modulos/personagens.ts`, `compartilhado/contratos/personagem.ts`, `backend/contratos/esquema_personagem.ts`, `testes/personagem_faixa.test.ts` (novo)
  - Teste primeiro: os cenários; objeto e cenário sem faixa.
  - Feito quando: o teste e a suíte de personagens verdes

- [x] 1.4 Rodízio por gênero e faixa
  - Feita antes da 1.3: a 1.2 fez o rodízio dar voz de criança a adultos; sem faixa, o rodízio usa só vozes adultas.
  - Modelo: sonnet
  - Cobre: voz-tts, Voz por gênero em round-robin (os quatro cenários); personagens, Voz automática do personagem do enredo ("Personagem novo com voz do gênero"); design D5
  - Arquivos: `backend/modulos/voz.ts` (`escolher_voz`), `testes/voz_rodizio_faixa.test.ts` (novo)
  - Teste primeiro: "Criança e adulto"; os cenários antigos do rodízio continuam verdes.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.5 Faixa etária no enredo
  - Modelo: sonnet
  - Cobre: enredo-cenas, Elenco completo no plano (os três cenários); personagens, Voz automática do personagem do enredo ("Criança do enredo com voz infantil"); design D4 e D5
  - Arquivos: `backend/modulos/enredo.ts` (regras de elenco e `gravar_cast`), `backend/contratos/esquema_enredo.ts`, `testes/enredo_faixa_etaria.test.ts` (novo)
  - Teste primeiro: os cenários com o Ollama fake.
  - Feito quando: o teste e a suíte de enredo verdes

## 2. Frontend

- [x] 2.1 Faixa etária no card e no seletor de voz
  - Extra: `testes/ui/ordem_vozes.test.ts` (bloco com faixa).
  - Modelo: sonnet
  - Cobre: telas-projeto, Etapa Personagens editável ("Faixa etária e vozes infantis" e os automatizados antigos); design D6
  - Arquivos: `frontend/src/api.ts`, `frontend/src/componentes/projeto/card_personagem.vue`, `frontend/src/componentes/voz/seletor_voz.vue`, `frontend/src/componentes/voz/ordem_vozes.ts`, `testes/ui/card_personagem.test.ts`
  - Teste primeiro: o cenário; o seletor ordena por gênero e faixa e mostra o chip.
  - Feito quando: os testes de UI verdes e o typecheck limpo

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - O usuário achou o `rubberband` robótico, ouviu 5 métodos e escolheu o E (Kokoro na velocidade `vel/2^(tom/12)` + reamostragem no ffmpeg); implementado em `servico_tts.ts` e `ferramentas/tts/sintetizar.py` (`velocidade`), com testes. Vozes aprovadas pelo usuário (`comparacao-voz/metodo_e/`).
  - Modelo: sonnet
  - Cobre: voz-tts, "Ouvir a voz de criança"; telas-projeto, "Edição sobrevive à re-geração"
  - Passos:
    - `npx vitest run`, `npm run typecheck` e `graphify update .`;
    - backup do banco e reinício do `npm run dev`;
    - no Chrome, em "As aventuras de Léo e o Dragão": marcar o Léo como "Criança", escolher "Menino 12 anos" e ouvir a prévia; ouvir também "Menina 6 anos", "Vovó" e "Vovô";
    - gerar a voz de uma fala do Léo e conferir no player da cena;
    - se alguma voz soar artificial, ajustar o tom da entrada no catálogo e mostrar ao usuário.
  - Feito quando: suíte e typecheck verdes e as vozes aprovadas pelo usuário
  - Conferido na tela: as seis vozes listadas com faixa e gênero; prévias geradas pelo caminho real (Kokoro + ffmpeg) em `comparacao-voz/previas/`; o seletor põe primeiro as vozes da faixa; Léo salvo como Criança com "Menino 12 anos" e a fala da cena 2 gerada. Corrigido na tela: o chip de origem mostrava "Mistura pt" nas vozes com `@tom+` (`ordem_vozes.ts`, com teste). Não reproduzido: numa primeira tentativa, o Salvar gravou a voz sem a faixa; nas tentativas seguintes gravou as duas.

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
