# Proposal

## Why

A interface atual é focada em páginas individuais e não reflete a natureza de "fluxo de produção" do sistema. Isso cria uma desconexão entre o que o backend está executando (processamento pesado de vídeo/voz) e a percepção do usuário, além de uma navegação menos intuitiva para um processo multi-etapas.

## What Changes

- **Layout de Dashboard:** Implementação de uma navegação lateral (`Navigation Drawer`) para acesso rápido entre áreas (Dashboard, Projetos, Monitor de Pipeline, Configurações).
- **Interface de Controle (Dashboard):** Criação de um painel de métricas com cards de status (Recursos de GPU, Modelos, Status da Fila).
- **Navegação Contextual (Pipeline):** A interface de detalhe de projeto agora deve exibir um fluxo visual de estados (Checklist de Prontidão), habilitando botões de etapas subsequentes (Voz $\to$ Render $\to$ Exportar) conforme os jobs de backend são concluídos.
- **Feedback de Execução:** Interface mais responsiva que comunica o progresso granular das tarefas em execução.

## Capabilities

### New Capabilities
- `dashboard-controle`: Interface de monitoramento de recursos do sistema e status global de jobs.
- `pipeline-producao`: Lógica de interface para gerenciar o fluxo de estados de um projeto (Enredo $\to$ Voz $\to$ Imagem $\to$ Render $\to$ Export).

### Modified Capabilities
- (nenhuma)

## Impact

- **Frontend:** Reestruturação completa do `App.vue`, `router.ts` e componentes de layout.
- **UX/UI:** Mudança no modelo de interação (de páginas simples para um fluxo de trabalho guiado).
- **Integração:** Necessidade de novos endpoints ou maior granularidade nos estados de retorno para alimentar os checklists de prontidão.

---
*Fora do escopo: Implementação de lógica de backend para novas funcionalidades de vídeo ou IA.*
