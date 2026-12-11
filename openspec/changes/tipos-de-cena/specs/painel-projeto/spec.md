## ADDED Requirements

### Requirement: Aba Configurações sem modo de vídeo
A aba SHALL reunir, num formulário com "Salvar", à vista: título, ideia, visual (cards), modo de voz, voz do narrador e a seção Formato, com documento e páginas só para leitura. Ela SHALL NOT ter "Avançado", modo de vídeo, queda para Ken Burns nem modelo do Ollama. Uma ideia diferente SHALL pedir confirmação de que o plano e as cenas serão gerados de novo e, confirmada, gerar o enredo.

#### Scenario: Sem modo de vídeo (teste automatizado)
- **WHEN** o usuário abre a aba, troca o visual para `animacao_3d` e salva
- **THEN** a aba não mostra "Avançado", modo de vídeo, "Usar Ken Burns se faltar memória de vídeo" nem modelo do Ollama, e o PUT leva `visual` `animacao_3d` sem `modo_video`

#### Scenario: Ideia nova (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** o projeto é gravado com a ideia nova e a geração do enredo é chamada

#### Scenario: Campos à vista (teste automatizado)
- **WHEN** o usuário abre a aba
- **THEN** vê os cards de visual e a seção Formato sem abrir nada

## REMOVED Requirements

### Requirement: Aba Configurações
**Reason**: o modo de vídeo do projeto e a opção de queda para Ken Burns saem (design D9), e com eles o "Avançado" da aba; o modelo do Ollama já é do sistema (change modelo-padrao).
**Migration**: título, ideia, visual, modo de voz, voz do narrador, seção Formato e documento só para leitura seguem em "Aba Configurações sem modo de vídeo".
