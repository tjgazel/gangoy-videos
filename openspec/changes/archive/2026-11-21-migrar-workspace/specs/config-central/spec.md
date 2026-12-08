# Spec Delta

## ADDED Requirements

### Requirement: Pasta de dados do app
O `Config` SHALL ter `dir_dados`, lido de `GANGOY_DIR_DADOS`, ou `raiz_app/dados` quando a variável não existe. O ponteiro do workspace SHALL ser lido e gravado só a partir desse caminho.

#### Scenario: Padrão e variável (teste automatizado)
- **WHEN** `carregar_config` roda sem a variável e, depois, com `GANGOY_DIR_DADOS`
- **THEN** o primeiro caso devolve `<raiz_app>/dados` e o segundo devolve o valor da variável
