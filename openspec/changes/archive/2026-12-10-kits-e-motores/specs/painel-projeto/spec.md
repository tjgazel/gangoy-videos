## MODIFIED Requirements

### Requirement: Aba Configurações
A aba SHALL reunir, num formulário com "Salvar", à vista: o título, a ideia, o visual (cards), o modo de voz, a voz do narrador (`seletor_voz`) e a duração média do episódio. Em "Avançado", recolhido: o modelo do Ollama, o modo de vídeo ("Ken Burns" ou "Wan 2.2 14B") e, com o Wan 2.2 14B, a opção "Usar Ken Burns se faltar memória de vídeo". O documento e as páginas SHALL aparecer só para leitura. Uma ideia diferente SHALL pedir confirmação de que o plano e as cenas serão gerados de novo e, confirmada, gerar o enredo.

#### Scenario: Salvar o modo de vídeo (teste automatizado)
- **WHEN** o usuário abre "Avançado", troca o modo de vídeo para "Wan 2.2 14B" e salva
- **THEN** o projeto é gravado com `modo_video` `movimento` e `visual` `personalizado`

#### Scenario: Ideia nova (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** o projeto é gravado com a ideia nova e a geração do enredo é chamada

#### Scenario: Avançado recolhido (teste automatizado)
- **WHEN** o usuário abre a aba
- **THEN** vê os cards de visual e não vê os campos de modelo do Ollama e modo de vídeo até abrir "Avançado"

## REMOVED Requirements

### Requirement: Descrição do checkpoint e do estilo
**Reason**: A imagem usa sempre o Z-Image Turbo; não há checkpoint nem LoRA a escolher, logo não há descrição a mostrar.
**Migration**: O estilo vem do visual escolhido nos cards (spec `visual-projeto`), que já trazem nome e descrição.
