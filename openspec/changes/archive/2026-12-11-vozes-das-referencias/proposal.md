# Proposal

## Why

A série nasce com a narradora padrão, qualquer que seja o narrador dos canais estudados: quem estudou um canal de narrador grave e pausado precisa descrever a voz à mão no "Criar voz". O estudo já ouve a fala (transcrição e ritmo), e a vozes-automaticas já deixou prontos a descrição por moldura, a busca por sementes e a checagem. Falta ligar as duas pontas, sem nunca clonar a voz de outro canal.

## What Changes

- O estudo de um vídeo passa a registrar o **perfil do narrador**: gênero (pela altura medida), idade aparente (presumida adulta), altura (F0 mediana), variação da entonação, ritmo de fala, tom (texto do modelo) e sotaque (presumido pelo idioma), mais 38 números do timbre, usados só para **evitar** vozes parecidas. A ficha do canal ganha o perfil resumido, sem IA.
- "Estudar de novo" na Biblioteca refaz as fichas dos vídeos selecionados (as fichas atuais não têm narrador).
- Novo job `criar_voz_narrador`: desenha uma voz própria para o narrador da série com o perfil de uma referência da série (do canal ou do formato de origem). Só descrição em texto e semente chegam ao VoxCPM2; nenhum áudio da referência.
- A checagem de voz ganha a **altura alvo** (perto da altura do narrador da referência) e a lista de **vozes a evitar** (variação com timbre parecido com o do narrador da referência é reprovada).
- Diálogo "Criar voz pelas referências" na configuração de voz da série: mostra o perfil, deixa corrigir gênero, idade e sotaque, enfileira o job e, ao terminar, troca a voz do narrador.
- Outra série do mesmo canal pode usar a mesma voz: "Usar nesta série" copia a descrição e a semente (voz idêntica, sem gerar de novo).

Fora do escopo:
- Clonar ou usar como amostra o áudio de qualquer referência.
- Medir o sotaque (segue pendente, ver design D10) e medir a idade pela voz.
- Disparo automático, sem clique, ao criar a série.
- Voz de personagem a partir de referências; checar o ritmo da voz gerada.
- Download de qualquer modelo novo.

## Capabilities

### New Capabilities
- `voz-narrador-referencias`: voz desenhada do narrador da série a partir do perfil do narrador de uma referência estudada (job, descrição, troca do narrador, cópia entre séries do canal e diálogo).

### Modified Capabilities
- `estudo-referencias`: a ficha do vídeo e a do canal passam a trazer o perfil do narrador; a Biblioteca o mostra e ganha "Estudar de novo".
- `checagem-voz`: altura alvo informada no pedido e timbres a evitar.

## Impact

- Backend: `backend/referencias/` (job de estudo, resumo do canal, rota de estudo, medição do narrador), `backend/voz/` (checagem, busca, descrição, job e rotas novos), `backend/fila/agendador_gpu.ts`, `backend/pacote/exemplos_referencias.ts` (exporta as referências da série), `backend/nucleo/servidor.ts`.
- Contratos: `compartilhado/contratos/narrador.ts` (novo), `referencias.ts`, `checagem_voz.ts`.
- Python: `ferramentas/tts/medir_voz.py` devolve também a variação da entonação.
- Frontend: Biblioteca (fichas e botão), configuração de voz da série (botão e diálogo), `api.ts`.
- Sem migração de banco (as fichas são JSON), sem pasta nova (sem delta de `estrutura-codigo`), sem dependência nova.
- Fichas já estudadas ficam sem perfil até o "Estudar de novo".
