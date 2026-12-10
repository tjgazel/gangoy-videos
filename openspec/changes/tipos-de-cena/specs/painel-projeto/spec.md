## ADDED Requirements

### Requirement: Aba Configurações sem modo de vídeo
A aba SHALL reunir, num formulário com "Salvar", à vista: o título, a ideia, o visual (cards), o modo de voz, a voz do narrador (`seletor_voz`) e a duração média do episódio. Em "Avançado", recolhido: o modelo do Ollama. Sem modo de vídeo: o vídeo IA vem do visual. Documento e páginas SHALL ficar só para leitura. Uma ideia diferente SHALL pedir confirmação de que o plano e as cenas serão gerados de novo e, confirmada, gerar o enredo.

#### Scenario: Avançado sem modo de vídeo (teste automatizado)
- **WHEN** o usuário abre "Avançado" e salva o projeto
- **THEN** a aba não mostra modo de vídeo nem "Usar Ken Burns se faltar memória de vídeo", e o projeto é gravado sem `modo_video`

#### Scenario: Ideia nova (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** o projeto é gravado com a ideia nova e a geração do enredo é chamada

#### Scenario: Avançado recolhido (teste automatizado)
- **WHEN** o usuário abre a aba
- **THEN** vê os cards de visual e não vê o campo de modelo do Ollama até abrir "Avançado"

## REMOVED Requirements

### Requirement: Aba Configurações
**Reason**: o modo de vídeo do projeto e a opção de queda para Ken Burns saem (design D9).
**Migration**: os campos de título, ideia, visual, voz, duração e modelo do Ollama seguem em "Aba Configurações sem modo de vídeo".
