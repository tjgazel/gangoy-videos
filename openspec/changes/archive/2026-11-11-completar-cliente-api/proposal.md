# Proposal

## Why

O app não abre: o `frontend/src/api.ts` só exporta 8 funções e não fornece os 14 exports (funções e tipos) que as telas, stores e o router importam. Como o router importa todas as telas estaticamente, qualquer export ausente quebra o grafo de ESM inteiro e o boot falha com `SyntaxError: ... does not provide an export named 'definir_tema'`.

## What Changes

- Completar `frontend/src/api.ts` com as funções que chamam os endpoints já existentes no backend (tema, projetos, personagem, ferramentas, loras, render e vozes).
- Adicionar os tipos compartilhados `StatusFerramenta`, `Voz` e `EstadoVoz` ao cliente.
- Garantir que todo import de telas/stores/resolver tenha correspondente exportado, desbloqueando o boot e as telas de render, voz, ferramentas e novo projeto.
- Sem mudança de comportamento de backend: os endpoints já existem e já estão cobertos pelas specs existentes.

## Capabilities

### New Capabilities

- `cliente-api`: cliente de API do frontend (módulo `api.ts`) que expõe uma função tipada para cada endpoint que as telas consomem, com o método, o caminho e o formato de resposta corretos.

### Modified Capabilities

(nenhuma — o comportamento dos endpoints já está nas specs `projetos`, `personagens`, `ferramentas-ollama`, `render-comfyui`, `voz-tts` e `shell-workspace`; aqui só se materializa o cliente que as chama)

## Impact

- Código: `frontend/src/api.ts` (único arquivo de implementação).
- Sem mudança de API de backend, sem nova dependência.
- Resolve o boot e habilita as telas de render, voz, ferramentas e criação de projeto que hoje não carregam.

## Fora de escopo

- Criar, alterar ou remover qualquer endpoint no `backend/servidor.ts`.
- Ajustar o layout, o tema ou a navegação das telas (já cobertos por outras specs).
- Refatorar o router ou a forma como as telas importam o cliente.
