# Spec Delta

## ADDED Requirements

### Requirement: Alias do projeto
O sistema SHALL gerar automaticamente um alias a partir do título do projeto em
criação: minúsculo, sem acento, espaços substituídos por hífens. O alias SHALL
ser devolvido em todas as respostas da API de projetos e SHALL ser único por
workspace — em caso de colisão, o sufixo `-2`, `-3`… é acrescentado. O alias
servirá como nome da pasta `projetos/<alias>/` no workspace.

#### Scenario: Alias gerado pelo título (F2, teste automatizado)
- **WHEN** um projeto é criado com o título "Minha Série Aventura"
- **THEN** a resposta inclui `alias: "minha-serie-aventura"`

#### Scenario: Colisão de alias (F2, teste automatizado)
- **WHEN** um segundo projeto é criado com o mesmo título "Minha Série Aventura"
- **THEN** o segundo recebe `alias: "minha-serie-aventura-2"`
