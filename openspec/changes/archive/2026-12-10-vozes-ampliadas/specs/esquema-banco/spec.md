## ADDED Requirements

### Requirement: Idioma e licença da voz no banco
A migração `005_vozes_idioma_licenca.sql` SHALL acrescentar à tabela `vozes_locais` as colunas `idioma` (nulo, `pt` ou `en`), `fonte`, `licenca` e `link_fonte`, todas opcionais, preservando as vozes existentes. As vozes de id `padrao-...` já cadastradas SHALL ficar com `idioma` `pt`, e as demais sem idioma.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** a migração roda num banco com as 14 vozes padrão, uma voz do usuário e personagens com voz
- **THEN** as 14 ficam com `idioma` `pt`, a voz do usuário fica sem idioma, e nenhuma voz nem personagem muda nos outros campos

#### Scenario: Idioma inválido recusado (teste automatizado)
- **WHEN** uma voz é gravada com `idioma` `es`
- **THEN** o banco recusa a gravação
