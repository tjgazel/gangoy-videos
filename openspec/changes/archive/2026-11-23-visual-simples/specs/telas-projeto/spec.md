# Spec Delta

## MODIFIED Requirements

### Requirement: Seletor de modo de vídeo e vídeos pendentes
O seletor de modo de vídeo com "Ken Burns", "LTX-Video (leve)" e "Wan 2.2 5B (qualidade)", todos habilitados, SHALL ficar em "Avançado", na aba Configurações e no passo Técnica do wizard; à vista, o movimento vem do visual escolhido. Com LTX ou Wan,
a aba Configurações SHALL mostrar o chip dos pesos, o botão "Instalar pesos (X GB)" se faltar algo
(baixa só ao clique, com progresso) e a opção "Usar Ken Burns se faltar memória de vídeo".
"Gerar vídeos" na tela do episódio SHALL ficar desabilitado sem cena pendente ou sem os pesos.

#### Scenario: Três modos e estado dos pesos (teste automatizado)
- **WHEN** a aba Configurações recebe um projeto em `movimento`/`wan` e o pacote `wan` `parcial`
- **THEN** o seletor mostra "Wan 2.2 5B (qualidade)", o chip indica pesos faltando e o botão mostra
  o tamanho que falta

#### Scenario: Modo movimento desabilitado (verificação na tela)
- **WHEN** o usuário abre "Avançado" na aba Configurações
- **THEN** nenhum dos três modos aparece desabilitado ou com "em breve"

#### Scenario: Instalar pesos pela tela (verificação na tela)
- **WHEN** o usuário escolhe "LTX-Video (leve)" e clica em "Instalar pesos (X GB)"
- **THEN** a barra avança arquivo por arquivo e, no fim, o chip mostra os pesos instalados

#### Scenario: Gerar vídeos pendentes (verificação na tela)
- **WHEN** há cenas do episódio com imagem e sem vídeo e o usuário clica em "Gerar vídeos" em "Avançado"
- **THEN** só essas cenas mostram progresso de vídeo e terminam com o player

#### Scenario: Modo escolhido no wizard (verificação na tela)
- **WHEN** o usuário cria um projeto escolhendo o visual "Animação 3D" no passo Técnica
- **THEN** a aba Configurações do projeto novo mostra esse visual, e o "Avançado" mostra o LTX
