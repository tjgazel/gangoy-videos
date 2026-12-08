# Design

## Context

O sistema migra de um modelo de navegação baseado em páginas simples para um modelo de **Dashboard de Controle** com fluxo de trabalho linear. (Ver `proposal.md` para motivação).

## Goals / Non-Goals

**Goals:**
- Implementar `v-navigation-drawer` (Vuetify) como componente principal de layout.
- Criar um Dashboard com `v-card` para métricas de hardware e software.
- Implementar a lógica de "Checklist de Prontidão" na tela de detalhes de projeto, baseada no estado atual das etapas (enredo, voz, imagem, renderização).

**Non-Goals:**
- Alterar a lógica de negócio do backend (a lógica de controle de estado será movida para o frontend).
- Implementar novos gráficos complexos ou animações pesadas.

## Decisions

| Decisão | Racional | Alternativa Considerada |
| :--- | :--- | :--- |
| **Layout Lateral (Drawer)** | Maior área útil vertical e acesso persistente às ferramentas e monitor de fila. | Menu superior (menos intuitivo para apps de produtividade complexos). |
| **Estado via Polling/SSE** | O frontend deve realizar polling frequente (ou usar SSE já existente) para manter os cards de status atualizados sem recarregar a página. | Atualização manual do usuário (experiência pobre). |
| **Componentização de Checklists** | Criar um componente reutilizável `ProjectStepStatus` que recebe o estado de uma etapa e retorna visual (Check/Aviso/Loading). | Repetir a lógica de `v-alert` em todas as telas. |

## Risks / Trade-offs

- **[Risk]** Aumento de requisições ao backend devido ao polling para manter a interface "viva". $\to$ **Mitigation:** Usar intervalos de polling inteligentes e priorizar o uso de eventos SSE para mudanças críticas (como conclusão de jobs).
- **[Risk]** Complexidade na manutenção de múltiplos estados de projeto (ex: o que acontece se o usuário cancelar um job no meio do fluxo). $\to$ **Mitigation:** Centralizar o estado de "Pipeline" em um `store` do Pinia no frontend.

---
*Decisões de implementação detalhadas de componentes serão tratadas durante a fase de execução das tarefas.*
