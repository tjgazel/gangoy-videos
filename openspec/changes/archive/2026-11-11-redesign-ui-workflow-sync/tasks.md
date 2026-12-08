# Tasks

## 1. Frontend: Novo Layout e Componentes

- [x] 1.1 Reestruturar `App.vue` para incluir `v-navigation-drawer` (Menu Lateral) e organizar o layout principal (Dashboard, Projetos, Pipeline, Ferramentas).
- [x] 1.2 Criar o componente de `Dashboard` com cards de métricas de sistema (CPU, RAM, GPU) e status da fila.
- [x] 1.3 Implementar o componente de `ProjetoStepStatus` (Checklist de Prontidão) no `detalhe_projeto.vue`.
- [x] 1.4 Atualizar o `cabecalho.vue` para o novo padrão de layout.

## 2. Frontend: Sincronia de Dados (Reatividade)

- [x] 2.1 Implementar o polling/SSE para atualizar o status de produção (Voz/Render) no `detalhe_projeto.vue`.
- [x] 2.2 Adicionar lógica de habilitação/desabilitação de botões de fluxo com base nos status de etapa.

## 3. Testes e Verificação

- [x] 3.1 Realizar teste visual do novo layout no ambiente de desenvolvimento.
- [x] 3.2 Verificar se os novos indicadores de status de projeto refletem corretamente os dados do backend.
