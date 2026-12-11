## ADDED Requirements

### Requirement: Motor e referências na assinatura da imagem
A assinatura da imagem da cena SHALL incluir, além do prompt e do seed, a marca do motor de imagem e a assinatura de cada referência usada, na ordem. Aprovar, trocar ou remover a referência de uma ficha SHALL deixar desatualizadas as imagens das cenas que a usam ou passariam a usar, sem enfileirar nada. As imagens gravadas antes desta change (geradas pelo Z-Image) SHALL aparecer como desatualizadas, sem nada ser refeito sozinho.

#### Scenario: Referência aprovada desatualiza as cenas da ficha (teste automatizado)
- **WHEN** as cenas 2 e 5 têm imagem em dia, a "Ana" está presente só na 2 e a referência da Ana é aprovada
- **THEN** o estado de render traz a imagem da cena 2 desatualizada e a da cena 5 em dia, e nenhum job é criado

#### Scenario: Troca da referência (teste automatizado)
- **WHEN** a cena 2 foi gerada com a candidata 1 da Ana e a candidata 3 é aprovada no lugar
- **THEN** a imagem da cena 2 fica desatualizada; gerar de novo volta a `false`

#### Scenario: Imagem do motor anterior (teste automatizado)
- **WHEN** uma cena tem imagem e a assinatura gravada pela regra anterior (só prompt e seed)
- **THEN** o estado traz a imagem como desatualizada, e nenhum job é criado
