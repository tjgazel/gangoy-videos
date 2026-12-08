## ADDED Requirements

### Requirement: Tela de lista e criação de projetos
A tela "Projetos" SHALL listar o título e o modelo de cada projeto e SHALL oferecer o botão "Novo Projeto", cujo formulário pede título, modelo, duração, número de cenas e personagens (nome + visual).

#### Scenario: Criar projeto e acompanhar o job (F1 C-6, verificação na tela)
- **WHEN** o usuário submete o formulário de novo projeto
- **THEN** o job de geração inicia e a barra global mostra o progresso ao vivo

### Requirement: Tela de detalhe do projeto
A tela "Detalhe do Projeto" SHALL mostrar os personagens (nome + visual), o texto do enredo quando gerado e a lista de cenas (ordem, descrição, seed, duração), com um botão "Regenerar".

#### Scenario: Detalhe e regeneração (F1 C-7, verificação na tela)
- **WHEN** o usuário abre um projeto e clica em "Regenerar"
- **THEN** a geração é reexecutada e as cenas exibidas são substituídas
