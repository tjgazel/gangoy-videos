## Why

Hoje, ao gerar o enredo, o app monta o plano e já escreve as cenas de todos os episódios em sequência, sem o usuário ver o plano antes. Numa história longa (um livro, por exemplo), isso gasta horas de GPU num plano que pode estar errado e não deixa o usuário corrigir o rumo. O usuário quer revisar o resumo geral e a lista de episódios com calma, editar, voltar depois e só então liberar a escrita, um episódio por vez.

## What Changes

- **Plano para aprovação:** o job de enredo grava o plano (resumo geral, elenco e episódios) e **para**; não enfileira mais o episódio 1. O projeto ganha `plano_aprovado_em` (nulo enquanto não aprovado), e gerar um plano novo volta o projeto a "não aprovado".
- **Revisão no Roteiro:** a etapa Roteiro mostra o plano para revisão: resumo geral editável e cada episódio com título e resumo editáveis (e os momentos, numa história sem documento). Sem documento e antes da aprovação, dá para acrescentar e remover episódios. As edições são salvas pelo botão "Salvar plano" e ficam no banco, para retomar depois.
- **Pedir ajuste à IA:** "Gerar o plano de novo" aceita uma instrução opcional (ex.: "deixe os episódios mais curtos"), que entra no prompt do plano.
- **Aprovar:** "Aprovar e gerar o episódio 1" grava a aprovação e enfileira só o episódio 1.
- **Um episódio por vez:** a cadeia de blocos para no fim do episódio; o episódio seguinte não é mais enfileirado sozinho. Cada card ganha "Gerar este episódio" (no próximo pendente, quando o anterior está pronto) e "Gerar de novo este episódio" (num episódio já gerado).
- **BREAKING (comportamento):** gerar de novo um episódio apaga as cenas dele e as dos episódios seguintes, que voltam a pendentes e não são mais regerados em cadeia. Isso mantém a ordem das cenas contínua, porque a pasta de mídia de cada cena usa a ordem.
- **Pipeline:** com plano não aprovado, a etapa Roteiro fica `pendente` com o motivo "Revise e aprove o plano para gerar o episódio 1."
- Projetos antigos que já têm cenas são tratados como aprovados (migration).

Fora do escopo: ver e editar a lore e as cenas de um episódio (change `episodio-editavel`); marcar um episódio como concluído, a memória da história e o replanejamento (change `episodio-concluido-e-continuacao`); acrescentar ou remover episódios depois da aprovação; e editar o elenco nesta tela (continua na etapa Personagens).

## Capabilities

### New Capabilities
<!-- nenhuma -->

### Modified Capabilities
- `episodios`: aprovação do plano, edição do plano, geração de um episódio por vez e a nova regra de gerar de novo.
- `enredo-cenas`: o job de enredo só grava o plano, aceita instrução de ajuste e o pipeline mostra a espera pela aprovação.
- `telas-projeto`: revisão, edição e aprovação do plano na etapa Roteiro e os botões por episódio.

## Impact

- Banco: migration `022_plano_aprovado` (coluna em `projetos`).
- Backend: `backend/modulos/job_enredo.ts`, `backend/modulos/enredo.ts` (prompt do plano com instrução), `backend/rotas/episodios.ts` (rotas novas e a regra nova), `backend/servidor.ts` (rota do enredo com instrução), `backend/modulos/servico_estado_projeto.ts`.
- Frontend: `etapa_roteiro.vue` (e um componente novo para o plano), `api.ts`.
- Testes de cadeia que esperam todos os episódios gerados de uma vez passam a esperar só o episódio 1 depois da aprovação.
