## MODIFIED Requirements

### Requirement: Modo de vídeo do projeto
O contrato de projeto SHALL incluir `modo_video` (`"ken_burns"` | `"movimento"`, default
`"ken_burns"`), `modelo_movimento` (só `"wan"`, default `"wan"`) e `fallback_ken_burns`
(booleano, default `true`). Valor fora
da lista SHALL ser rejeitado citando o campo.

#### Scenario: Default e persistência (teste automatizado)
- **WHEN** um projeto é criado sem os campos e depois atualizado com `modo_video: "movimento"`
  e `fallback_ken_burns: false`
- **THEN** a primeira leitura devolve `"ken_burns"`, `"wan"` e `true`, e a segunda devolve os
  valores atualizados

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um projeto é atualizado com `modo_video: "slideshow"` ou `modelo_movimento: "ltx"`
- **THEN** a resposta é 400 citando o campo inválido

## REMOVED Requirements

### Requirement: Validação do checkpoint na atualização
**Reason**: O projeto não tem mais `checkpoint`; a imagem usa sempre o Z-Image Turbo do kit `imagem`.
**Migration**: Nenhuma: o estilo vem do `visual` do projeto (spec `visual-projeto`).

### Requirement: Checkpoint padrão do projeto
**Reason**: O contrato de projeto deixa de ter `checkpoint`; não há modelo de imagem a escolher.
**Migration**: A geração de imagem exige o kit `imagem` (spec `render-comfyui`, requisito "Renderização de imagem por cena com o kit Imagem").
