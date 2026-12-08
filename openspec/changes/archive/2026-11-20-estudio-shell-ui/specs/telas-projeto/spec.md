# Spec Delta

## MODIFIED Requirements

### Requirement: Tela de lista e criação de projetos
A tela "Projetos" SHALL listar o título e o modelo de cada projeto e SHALL oferecer o botão "Novo Projeto", cujo formulário pede título, modelo, duração, número de cenas e personagens (nome + visual).

#### Scenario: Criar projeto e acompanhar o job (F1 C-6, verificação na tela)
- **WHEN** o usuário submete o formulário de novo projeto
- **THEN** o job de geração inicia e o dock de jobs mostra o job ativo com rótulo amigável

### Requirement: Tela de detalhe do projeto
O projeto SHALL abrir num layout com cabeçalho (título do projeto), o stepper de etapas e a etapa atual em rotas aninhadas `/projetos/:id/{roteiro,personagens,cenas,voz,render,montagem}`. A etapa Roteiro SHALL mostrar o enredo e o botão "Gerar roteiro" (ou "Regenerar"); Personagens SHALL listar nome e visual (só leitura); Cenas SHALL listar ordem, descrição, seed e duração.

#### Scenario: Detalhe e regeneração (F1 C-7, verificação na tela)
- **WHEN** o usuário abre a etapa Roteiro de um projeto e clica em "Regenerar"
- **THEN** a geração é reexecutada, as cenas exibidas na etapa Cenas são substituídas e o stepper é recalculado

#### Scenario: Botão de voz (F3, verificação na tela)
- **WHEN** o usuário abre um projeto com cenas
- **THEN** o stepper oferece a etapa Voz ao lado de Render e, ao clicar, a tela de voz aparece dentro do layout do projeto

#### Scenario: Navegação ponta a ponta (verificação na tela)
- **WHEN** o usuário abre um projeto pela lista e percorre o stepper
- **THEN** chega às etapas Roteiro, Personagens, Cenas, Voz, Render e Montagem sem digitar URL, e as telas de voz e render aparecem dentro do layout do projeto

#### Scenario: Etapa de roteiro sem enredo (teste automatizado)
- **WHEN** a etapa Roteiro é montada com um projeto sem enredo
- **THEN** mostra o estado vazio e o botão "Gerar roteiro"

## ADDED Requirements

### Requirement: Store do projeto atual
O frontend SHALL manter um store único com o projeto aberto, suas cenas, personagens e a pipeline, recarregados juntos ao trocar de projeto e após ações que mudam o estado (gerar roteiro, sintetizar, renderizar, exportar).

#### Scenario: Carregar projeto (teste automatizado)
- **WHEN** o store carrega o projeto `p1` com a API simulada
- **THEN** expõe projeto, cenas ordenadas por `ordem`, personagens e as seis etapas, e `carregando` volta a falso

#### Scenario: Falha ao carregar (teste automatizado)
- **WHEN** a API responde 404 para o projeto
- **THEN** o store expõe o erro com a mensagem da API e `projeto` fica nulo

### Requirement: Etapa Montagem com exportação
A etapa Montagem SHALL ter o botão "Exportar", que chama a exportação existente e, ao concluir, mostra o caminho do MP4 final em fonte monoespaçada. Em falha, SHALL mostrar a mensagem, as cenas faltantes e a sugestão.

#### Scenario: Exportar com sucesso (teste automatizado)
- **WHEN** o usuário clica em "Exportar" e a API devolve `caminho_final`
- **THEN** a tela mostra o caminho e o store recarrega a pipeline

#### Scenario: Exportar na tela (verificação na tela)
- **WHEN** um projeto com todas as cenas renderizadas e com voz chega à etapa Montagem e o usuário clica em "Exportar"
- **THEN** o caminho de `video_final.mp4` aparece e a etapa fica pronta no stepper
