# Design: apagar-serie

## Context

- `DELETE /api/projetos/:id` (`backend/nucleo/servidor.ts:578`) chama `excluir_projeto` (`backend/projetos/projetos.ts:288`, um `DELETE FROM projetos`) e apaga `projetos/<alias>` com guarda contra alias vazio, `.`, `..` e barras. O banco roda com `foreign_keys = ON` (`backend/nucleo/banco.ts:78`), e as tabelas da série usam `ON DELETE CASCADE` (`banco/migrations/001_esquema.sql`, inclusive `jobs.projeto_id` na linha 242; `pacotes` cai via `episodios`).
- Faltam três coisas: (1) a linha do job sai em cascata, mas o executor (`backend/fila/executor_jobs.ts`) segue com o manipulador rodando e escrevendo numa pasta e em linhas que não existem mais; (2) `vozes_locais.projeto_id` tem `ON DELETE CASCADE` (`banco/migrations/006_vozes_da_serie.sql:4`), então apagar a série apaga as vozes criadas para ela, o que a decisão do usuário proíbe; (3) não há botão na tela.
- Exclusão de voz hoje: `DELETE /api/vozes-locais/:id` (`backend/voz/rotas_vozes_locais.ts:281`) chama `excluir` (`backend/voz/vozes_locais.ts:344`), que já recusa com 409 a voz em uso, listando `usos` (`backend/voz/vozes_locais.ts:215`: narrador e personagens, só com o título da série, sem o canal). A tela só sabe do uso depois de confirmar (o erro aparece). Há dois caminhos de apagar: o "Gerenciar vozes" da tela Sistema e a lixeira do `SeletorVoz` na configuração de voz da série (`frontend/src/componentes/voz/voz_config.tsx:66` e `:75`, prop `excluir`). Cenas não guardam id de voz: a voz vem do personagem (`falante`) ou do narrador.
- `DELETE /api/canais/:id` (`backend/canais/rotas_canais.ts:70`, `excluir_canal` em `backend/canais/canais.ts:185`) dá 409 com séries. A store `canais` tem `excluir` (`frontend/src/stores/canais.ts:139`), mas nenhuma tela a chama.
- Confirmação destrutiva no app: `DialogoConfirmar` (`frontend/src/componentes/comum/dialogo_confirmar.tsx`, com `destrutivo` e `ocupado`) e o hook `use_confirmar`.

## Goals / Non-Goals

**Goals:** apagar a série pela tela sem deixar job rodando nem apagar voz; o usuário sabe o que perde antes de confirmar; voz só sai pelo "Gerenciar vozes" e nunca enquanto alguma série a usa; o canal vazio pode ser apagado pela tela.

**Non-Goals:** lixeira, desfazer, exclusão em lote, apagar canal com séries num passo, trocar a voz em massa.

## Decisions

**D1. Ordem da exclusão num módulo só (`backend/projetos/apagar_serie.ts`).** `apagar_serie({ banco, executor, workspace }, id)`: (a) lista os jobs `pendente`/`executando` com `projeto_id = id`, chama `executor.cancelar` em cada e espera os em execução com `executor.aguardar` e teto de 10 s; se algum não terminar, lança `ErroOperacional` 409 sem apagar nada; (b) lê os nomes das vozes com `projeto_id = id` (para a resposta); (c) `excluir_projeto`; (d) apaga a pasta com a guarda atual. A rota fica fina. *Descartado:* deixar a cascata apagar a linha do job e confiar que o manipulador falhe sozinho (escreveria na pasta apagada e pode recriá-la).

**D2. Vozes da série ficam sem dono; só os áudios saem.** Decisão do usuário (2026-12-11): apagar a série nunca apaga voz. A voz com `projeto_id = id` fica com `projeto_id` nulo e passa a servir às séries do idioma dela (regra "Idioma da voz"); o `.wav` da voz clonada, se houver, fica. Os áudios gerados na série (falas e narração em `cenas.voz_audio`, arquivos em `projetos/<alias>`) saem com a pasta. Quem solta a voz é o banco (D7), não o código: `apagar_serie` não mexe em `vozes_locais`. *Descartado:* apagar a voz usada só pela série e manter a usada por outra (a proposta anterior; contraria a decisão); `UPDATE ... SET projeto_id = NULL` no código mantendo o CASCADE (um `DELETE FROM projetos` fora de `apagar_serie` voltaria a apagar vozes).

**D3. Resumo antes de confirmar: `GET /api/projetos/:id/exclusao`.** Devolve `titulo`, `canal_id`, `episodios`, `audios` (cenas com `voz_audio`), `vozes_sem_dono` (nomes) e `jobs_ativos`, sem efeito colateral. O diálogo diz que as vozes ficam (e quais passam a ficar sem dono) e que só os áudios da série somem. *Descartado:* texto genérico no diálogo (o usuário não saberia que um job em curso será cancelado nem que as vozes ficam).

**D4. Jobs sem `projeto_id`.** O cancelamento só enxerga jobs com `projeto_id`. A tarefa 1.4 confere as chamadas de `executor.enfileirar(` e acrescenta `projeto_id` onde o job é de uma série e não o leva. *Descartado:* procurar o id da série dentro de `referencia` ou `parametros` (frágil).

**D5. Tela.** Seção "Apagar série" no fim da aba Configurações, fora do `<form>` (o Enter do formulário não a aciona), em componente novo `frontend/src/componentes/serie/configuracoes/secao_apagar_serie.tsx`. Usa `DialogoConfirmar` com `destrutivo` e `ocupado`; depois do sucesso chama `reiniciar_projeto_atual()` e navega com `replace` para `/canais/<canal_id>/visao-geral` (a série apagada não fica no histórico).

**D6. Canal com séries: exigir apagar as séries antes.** Mantém o 409 de `excluir_canal`; a tela mostra o botão desabilitado com a contagem (`num_series` já vem do backend) e o link para a aba Séries. *Descartado:* "apagar canal e todas as séries" num clique (um erro apagaria muito trabalho de uma vez, e cada série tem jobs a tratar).

**D7. Migração `banco/migrations/007_vozes_sem_dono.sql`.** A 006 já rodou no workspace do usuário, então não se edita. SQLite não altera a ação de uma chave estrangeira: a 007 começa com `-- gangoy:sem-fk` (o executor de `backend/nucleo/banco.ts:104` desliga as chaves, roda na transação e confere `foreign_key_check`), cria `vozes_locais_nova` com as colunas e `CHECK` atuais (001 + 005 + 006) e `projeto_id TEXT REFERENCES projetos(id) ON DELETE SET NULL`, copia as linhas, apaga a antiga e renomeia (mesmo molde da `003_formatos.sql`). Nenhuma tabela referencia `vozes_locais`. O teste "apagar a série apaga as vozes dela" de `testes/backend/nucleo/banco_migracao_006.test.ts` roda com todas as migrações e passa a esperar a voz sem dono. *Descartado:* editar a 006 (não roda de novo em banco já migrado).

**D8. Voz em uso: aviso que impede.** `usos` passa a devolver objetos `{ canal, serie, onde }` (`onde`: "narrador" ou "personagem <nome>"; `canal` nulo para série sem canal), e o texto do 409 de `excluir` cita canal e série e diz para trocar a voz nessas séries antes de apagar. `GET /api/vozes-locais` traz `usos` em cada voz, para o "Gerenciar vozes" mostrar o aviso na linha ("Em uso em <canal> › <série> (narrador)") e desabilitar "Apagar" sem precisar tentar. Voz sem uso apaga com a confirmação atual. A lixeira do `SeletorVoz` sai (prop `excluir` e o fluxo de confirmação), e `voz_config.tsx` deixa de passá-la: apagar voz só pelo "Gerenciar vozes". Interpretação de "deve ter o aviso para não apagar": aviso que impede. *Nota (alternativa):* aviso com confirmação ("Apagar mesmo assim"), que exigiria definir o que acontece com o narrador e os personagens que a usam; fica fora até o usuário pedir.

## Risks / Trade-offs

- Um manipulador que ignora o `AbortSignal` deixa a série presa no 409 até terminar; a mensagem sugere esperar ou cancelar o job na Fila.
- No Windows, um arquivo aberto (ffmpeg, player) pode impedir o `rmSync` da pasta; o banco já foi apagado nesse ponto. Mitigação: cancelar e aguardar os jobs antes; o erro do `rmSync` vira aviso no log, não falha da rota.
- Voz mantida sem dono passa a aparecer como voz livre nos seletores das séries do idioma dela; é o comportamento desejado. Vozes de séries apagadas acumulam no "Gerenciar vozes"; o usuário as apaga ali.
- A migração 007 reconstrói `vozes_locais`: risco de perder coluna ou `CHECK`; o teste de banco em uso migrado confere todas as colunas e valores.

## Open Questions

Todas decididas pelo usuário em 2026-12-11.

1. **Vozes ao apagar a série.** Decidido: a voz nunca sai com a série; fica sem dono (D2, D7). Voz só sai pelo "Gerenciar vozes", e a usada em alguma série tem aviso e não sai (D8).
2. **Força da confirmação da série.** Decidido: (a) diálogo com o resumo e botão "Apagar série", sem digitar o título.
3. **Canal com séries.** Decidido: (a) exigir apagar as séries antes; mantém o 409 (D6).
4. **Botão "Apagar canal" nesta change.** Decidido: (a) sim, na aba Identidade (tarefa 4.1).
