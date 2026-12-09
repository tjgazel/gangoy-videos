# Tasks

Cada tarefa mexe em no máximo 5 arquivos de código. A ordem é: teste primeiro, implementação mínima e suíte verde ao fim de cada tarefa.

## 1. Backend

- [x] 1.1 `vozes_locais.ts`: `assegurar_nome_livre` (409) chamada ao criar desenhada e ao clonar (antes de copiar o áudio); semeadura e restauração das padrão usam "<nome> (padrão)" quando o nome está ocupado.
  - Testes em `testes/vozes_locais.test.ts` e `testes/rotas_vozes_locais.test.ts`.
  - Cobre: Criar com nome repetido; Clonar com nome repetido; Restaurar padrão com nome ocupado.
- [x] 1.2 `vozes_locais.ts`: método `renomear(id, nome)` (trim e vazio de `validar_comuns`, `assegurar_nome_livre` ignorando a própria voz, 404 se não existir, UPDATE só do nome) e rota `PATCH /api/vozes-locais/:id` em `rotas/vozes_locais.ts`.
  - Testes em `testes/rotas_vozes_locais.test.ts`.
  - Cobre: Renomear voz desenhada; Nome vazio; Voz inexistente; Voz padrão renomeada continua renomeada; Renomear para nome de outra voz; Renomear para o próprio nome.

## 2. Tela

- [x] 2.1 `api.ts` (`renomear_voz_local`) e `gerenciar_vozes.vue`: lápis por voz (`renomear-voz-gerenciar`), campo inline com Salvar/Cancelar, Enter e Esc, recarga da lista e `vozes-alteradas`; erro (inclusive o 409) no painel.
  - Teste em `testes/ui/gerenciar_vozes.test.ts`.
  - Cobre: Renomear no painel.

## 3. Verificação

- [x] 3.1 Suíte completa e typecheck verdes; conferir na tela que o nome novo aparece no seletor e no cartão, que a voz soa igual e que um nome repetido mostra o aviso no painel e no "Criar voz".
  - Cobre: Nome novo nas telas.
