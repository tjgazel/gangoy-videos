## ADDED Requirements

### Requirement: Painel de ferramentas idempotente
O painel Ferramentas SHALL listar ffmpeg, Ollama e Python embutido, cada um com chip de status e botão de verificar/instalar idempotente. Uma falha SHALL exibir mensagem em pt-BR. O Ollama SHALL ser apenas detectado, nunca instalado pelo app.

#### Scenario: Status e ações por ferramenta (C-5, teste automatizado e verificação na tela)
- **WHEN** o usuário abre a tela Ferramentas e aciona verificar/instalar mais de uma vez
- **THEN** cada item mostra seu status (presente/ausente), a ação é idempotente e uma falha mostra mensagem em pt-BR

### Requirement: Serviço Ollama com keep_alive por request
O serviço Ollama SHALL listar os modelos instalados e SHALL enviar `keep_alive` por request: `0` quando há conflito de GPU com outro job, sem forçar `0` quando não há conflito. O app SHALL NOT usar variável de ambiente para isso.

#### Scenario: Listagem e política keep_alive (C-12, teste automatizado)
- **WHEN** o serviço consulta um servidor Ollama fake
- **THEN** lista os modelos; com contexto de conflito na mesma GPU a request carrega `keep_alive: 0`, e sem conflito não força `0`
