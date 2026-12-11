# Proposal: apagar-serie

## Why

A API já tem `DELETE /api/projetos/:id`, mas nenhuma tela oferece o botão, e o canal também não tem botão de apagar. Como `DELETE /api/canais/:id` dá 409 enquanto houver séries, um canal com séries não pode ser apagado pelo app. Além disso, a rota atual apaga a série sem parar os jobs dela, e o banco apaga em cascata as vozes criadas para a série (`vozes_locais.projeto_id`). Decisão do usuário (2026-12-11): uma voz só pode ser apagada pelo "Gerenciar vozes", nunca junto com a série; apagar a série tira só os áudios gerados nela; voz usada numa série de algum canal tem aviso e não é apagada.

## What Changes

- A exclusão da série passa a cancelar antes os jobs pendentes e em execução da série e a esperar que parem; se algum não parar a tempo, nada é apagado (409).
- As vozes criadas para a série ficam, sem dono (`projeto_id` nulo), e passam a servir às séries do idioma delas. Só os áudios gerados na série (falas e narração das cenas, na pasta da série) saem com ela. Nova migração troca o `ON DELETE CASCADE` de `vozes_locais.projeto_id` por `ON DELETE SET NULL`.
- Nova leitura `GET /api/projetos/:id/exclusao` com o que vai sumir (episódios, áudios, jobs ativos) e as vozes que ficam sem dono, para o diálogo de confirmação.
- Aba Configurações da série ganha a seção "Apagar série": diálogo que diz o que some, que as vozes ficam e que não há como desfazer; ao confirmar, volta à visão geral do canal.
- Apagar voz só pelo "Gerenciar vozes" (tela Sistema): a lixeira sai do seletor de voz da série. Voz usada em alguma série mostra o aviso com canal e série e não pode ser apagada; a API recusa com 409 citando canal e série.
- Aba Identidade do canal ganha "Apagar canal": bloqueado, com aviso, enquanto o canal tiver séries; sem séries, confirma e volta à lista de canais.

**Fora do escopo:** lixeira ou desfazer; apagar o canal com as séries num passo só; apagar vários episódios ou séries de uma vez; mover série para outro canal; apagar a voz em uso confirmando mesmo assim; trocar a voz em todas as séries a partir do "Gerenciar vozes".

## Capabilities

### New Capabilities
(nenhuma)

### Modified Capabilities
- `projetos`: exclusão completa da série (jobs cancelados antes, vozes mantidas sem dono, resumo do que some).
- `painel-projeto`: botão "Apagar série" na aba Configurações.
- `canais`: botão "Apagar canal" na aba Identidade, bloqueado enquanto houver séries.
- `esquema-banco`: `vozes_locais.projeto_id` passa a `ON DELETE SET NULL` (migração nova).
- `vozes-automaticas`: a voz gerada fica sem dono quando a série sai.
- `voz-local-voxcpm`: voz sem dono serve às séries do idioma dela; exclusão recusada com canal e série.
- `telas-projeto`: aviso de voz em uso no "Gerenciar vozes"; sai a lixeira do seletor.

## Impact

- Backend: `backend/nucleo/servidor.ts` (rota DELETE e nova rota de resumo), novo `backend/projetos/apagar_serie.ts`, uso de `ExecutorJobs.cancelar/aguardar`; `backend/voz/vozes_locais.ts` (`usos` com canal e série, lista com `usos`).
- Banco: `banco/migrations/007_vozes_sem_dono.sql` (reconstrói `vozes_locais` com `-- gangoy:sem-fk`).
- Frontend: `frontend/src/api.ts`, `frontend/src/telas/projeto/aba_configuracoes.tsx`, novo componente em `frontend/src/componentes/serie/configuracoes/`, `frontend/src/telas/canal/identidade.tsx`, `frontend/src/componentes/voz/` (gerenciar, linha, seletor, voz_config), stores `projeto_atual` e `canais`.
- Sem pasta nova.
