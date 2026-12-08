# Spec Delta

## MODIFIED Requirements

### Requirement: Painel de ferramentas idempotente
O painel Ferramentas SHALL listar ffmpeg, Ollama, Python embutido, ComfyUI e Kokoro-TTS, cada um com chip de status e botão de verificar idempotente. O Ollama e o ComfyUI SHALL ser apenas detectados, nunca instalados pelo app. O Kokoro-TTS é a única ferramenta instalada pelo app (pacote no Python embutido + pesos, ação idempotente). Uma falha SHALL exibir mensagem em pt-BR.

#### Scenario: Status e ações por ferramenta (C-5, teste automatizado e verificação na tela)
- **WHEN** o usuário abre a tela Ferramentas e aciona verificar/instalar mais
  de uma vez
- **THEN** cada item mostra seu status (presente/ausente), a ação é idempotente
  e uma falha mostra mensagem em pt-BR

#### Scenario: ComfyUI no painel (F2, teste automatizado)
- **WHEN** o painel verifica o ComfyUI com o servidor rodando em `:8188`
- **THEN** o item ComfyUI mostra status "presente"; sem resposta, o status é "ausente"
  e a mensagem indica como iniciar o ComfyUI manualmente

#### Scenario: Kokoro-TTS no painel (F3, teste automatizado e verificação na tela)
- **WHEN** o painel verifica o Kokoro-TTS e depois aciona "Instalar" duas vezes
- **THEN** a instalação é idempotente (segunda vez é no-op), o status fica "presente" e o item mostra mensagem em pt-BR
