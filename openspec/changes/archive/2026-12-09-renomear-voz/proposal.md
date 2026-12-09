# Proposal

## Why

O painel "Gerenciar vozes" só deixa ouvir e excluir. Para corrigir um nome ("Homem adulto forte voz firme") ou adaptar uma voz padrão a uma história, o editor hoje precisa excluir e criar de novo, o que troca o id e desfaz a voz dos personagens que a usam. E dois nomes iguais deixam o seletor ambíguo: o editor não sabe qual voz está escolhendo.

## What Changes

- Cada voz do painel (padrão, desenhada ou clonada) ganha um botão de lápis que abre um campo com o nome atual; salvar grava o nome novo.
- Só o nome muda: id (`voxcpm/<id>`), tipo, descrição, semente, gênero, faixa e os personagens e narradores que usam a voz ficam iguais.
- Rota nova `PATCH /api/vozes-locais/:id` com `{ nome }`: nome vazio ou só espaços → 400 (mesma mensagem da criação); voz inexistente → 404.
- **Nome único:** criar (desenhada ou clonada) ou renomear com um nome que outra voz já tem (sem diferenciar maiúsculas e espaços nas pontas) → 409 "Já existe uma voz chamada <nome>.". Renomear uma voz para o próprio nome, ou só mudar maiúsculas, é aceito.
- A voz padrão renomeada mantém o nome novo ao reiniciar o app e ao "Restaurar vozes padrão", que só recria as ausentes. Se o nome de uma padrão recriada já estiver em uso, ela volta como "<nome> (padrão)".
- Seletor de vozes, cartões e a própria lista mostram o nome novo depois de salvar.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `voz-local-voxcpm`: novos requisitos "Renomear voz própria" e "Nome único de voz".

## Fora do escopo

- Editar descrição, semente, gênero, faixa ou o áudio de referência de uma voz existente.
- Renomear vozes de outros provedores.
- Corrigir repetições antigas no banco: hoje não há nenhuma, e a checagem vale para toda gravação nova.

## Impact

- Backend: `backend/modulos/vozes_locais.ts` (método `renomear`, checagem de nome único na criação, na clonagem e na restauração) e `backend/rotas/vozes_locais.ts` (rota PATCH).
- Frontend: `frontend/src/api.ts` (`renomear_voz_local`) e `frontend/src/componentes/voz/gerenciar_vozes.vue`. O "Criar voz" já mostra a mensagem de erro do backend.
- Sem migração de banco: a coluna `nome` já existe em `vozes_locais`.
