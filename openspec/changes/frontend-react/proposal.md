# Proposal

## Why

A próxima change do roteiro (narração primeiro, linha do tempo e render) usa o Remotion, que é React: as composições, os gráficos com a marca do canal e o Player da prévia são componentes React. Com o app em Vue, a tela do estúdio precisaria de uma ilha React com ponte de estado. Além disso, 60 dos 74 componentes do app ainda são Vuetify e seriam reescritos de qualquer jeito. Portar agora, antes do estúdio, é o momento mais barato.

## What Changes

- **BREAKING (interno):** o renderer passa de Vue 3 + Pinia + vue-router + Vuetify + shadcn-vue para React 19 + React Router + Zustand + shadcn/ui (Radix) + Tailwind 4 + `lucide-react`. Vue, Vuetify, Pinia e shadcn-vue saem do `package.json`.
- Todas as telas são portadas para o kit novo, com o mesmo comportamento, as mesmas rotas (hash) e os mesmos `data-testid`: Início, Canais, Canal, Descobrir, Fila e GPU, Modelos, Sistema, Configurações, Primeiro uso, Nova série e as telas internas da série (Plano, Episódios, Personagens, Vídeos, Configurações e o Episódio).
- O kit novo vale para o app inteiro: o reset de CSS do Tailwind passa a ser global e somem os ajustes de convivência com o Vuetify (escopo `.estudio`, `important` nos utilitários).
- Os testes de UI passam de `@vue/test-utils` para Testing Library (React), com as mesmas afirmações.
- Durante a migração, o app Vue continua funcionando; a troca da entrada do renderer e a remoção do Vue acontecem no fim.

**Fora do escopo:** narração primeiro, linha do tempo, Remotion e qualquer recurso novo nas telas (esta change só porta o que existe); redesenho das telas da série além de trocar o kit (o Estúdio do episódio vem na `narracao-primeiro`); backend, API, banco e processo principal do Electron, que não mudam.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `ui-estudio`: o kit passa a ser o do app inteiro (React + shadcn/ui), sem Vuetify e com reset global; o porte preserva rotas e comportamento.
- `shell-workspace`: o shell deixa de ser Vue + Vuetify; sai o requisito das classes do Vuetify 2.
- `testes-componente`: a suíte de componentes passa a montar componentes React.
- `dashboard-controle`: a tabela de GPUs deixa de exigir o componente do Vuetify.

## Impact

- `frontend/` inteiro (cerca de 12 mil linhas de `.vue` e `.ts`), `electron.vite.config.ts`, `vitest.config.ts`, `tsconfig.web.json`, `components.json`, `package.json`.
- `testes/ui/` (103 arquivos) reescritos; os testes de backend não mudam.
- Dependências novas: `react`, `react-dom`, `react-router`, `zustand`, `@vitejs/plugin-react`, `radix-ui`, `lucide-react`, `sonner`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`.
