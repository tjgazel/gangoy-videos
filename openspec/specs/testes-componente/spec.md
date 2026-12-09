# testes-componente Specification

## Purpose
Suíte de testes de componente Vue (ambiente happy-dom) que monta telas com a API simulada, para que bugs visíveis sejam pegos pelo `npm test` antes de chegar à tela.

## Requirements

### Requirement: Suíte de componentes ao lado da suíte de backend
O comando `npm test` SHALL rodar duas suítes: os testes de backend em ambiente Node e os testes de componente em ambiente de DOM simulado, separados por pasta. O alias `@compartilhado` SHALL resolver igual nas duas suítes, no build do renderer e no typecheck.

#### Scenario: As duas suítes rodam juntas (teste automatizado)
- **WHEN** o desenvolvedor roda `npm test`
- **THEN** os testes de `testes/backend/**/*.test.ts` rodam em ambiente Node, os de `testes/ui/**/*.test.tsx` rodam com DOM simulado e um teste de componente consegue montar um componente React do kit

#### Scenario: Alias compartilhado resolve (teste automatizado)
- **WHEN** um teste de cada suíte importa um módulo via `@compartilhado/...`
- **THEN** o import resolve e `npm run typecheck` passa sem erro

### Requirement: Teste de fumaça por tela alterada
Toda tela ou componente alterado SHALL ter um teste de fumaça que o monta com a API simulada e afirma que nenhum texto de atributo vazado (como `title=` ou `data-testid=`) aparece no texto renderizado e que nenhum erro é registrado no console.

#### Scenario: Tela montada sem lixo nem erro (teste automatizado)
- **WHEN** o teste monta a tela com a API simulada e espera as promessas pendentes
- **THEN** o texto renderizado não contém `title=` nem `data-testid=` e o console não registrou erro nem aviso do React
