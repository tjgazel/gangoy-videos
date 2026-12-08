# Spec Delta

## Purpose

Gerencia visualmente o fluxo de produção de um projeto, acompanhando as etapas de Enredo, Voz, Imagem e Renderização.

## ADDED Requirements

### Requirement: Checklist de prontidão de projeto
O sistema SHALL apresentar um conjunto de indicadores de status para cada etapa do pipeline de produção de um projeto.

#### Scenario: Verificação de etapas concluídas
- **WHEN** um usuário abre o detalhe de um projeto
- **THEN** o sistema deve exibir o status atual de cada etapa (ex: "Enredo Gerado", "Voz Sincronizada", "Renderização Pendente")

### Requirement: Habilitação dinâmica de ações de workflow
O sistema SHALL habilitar ou desabilitar as ações de produção (ex: Botão de Renderizar, Botão de Exportar) com base no sucesso das etapas anteriores.

#### Scenario: Fluxo de renderização bloqueado por voz
- **WHEN** a etapa de síntese de voz de um projeto ainda não foi concluída
- **THEN** o sistema deve desabilitar o botão de "Renderizar" e exibir um aviso de que a voz é necessária

#### Scenario: Fluxo de exportação habilitado
- **WHEN** todos os vídeos das cenas de um projeto foram renderizados com sucesso
- **THEN** o sistema deve habilitar o botão "Exportar MP4 Final"

