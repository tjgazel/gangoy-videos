# Spec Delta

## MODIFIED Requirements

### Requirement: Seletor de modo de vídeo e vídeos pendentes
As opções do render e o passo Técnica do wizard SHALL ter o seletor de modo de vídeo com
"Ken Burns", "LTX-Video (leve)" e "Wan 2.2 5B (qualidade)", todos habilitados. Com LTX ou Wan,
a etapa Render SHALL mostrar o chip dos pesos, o botão "Instalar pesos (X GB)" se faltar algo
(baixa só ao clique, com progresso) e a opção "Usar Ken Burns se faltar memória de vídeo".
"Gerar vídeos pendentes" SHALL ficar desabilitado sem cena pendente ou sem os pesos.

#### Scenario: Três modos e estado dos pesos (teste automatizado)
- **WHEN** o componente da etapa Render recebe um projeto em `movimento`/`wan` e o pacote `wan` `parcial`
- **THEN** o seletor mostra "Wan 2.2 5B (qualidade)", o chip indica pesos faltando, o botão mostra
  o tamanho que falta e "Gerar vídeos pendentes" fica desabilitado

#### Scenario: Modo movimento desabilitado (verificação na tela)
- **WHEN** o usuário abre as opções do render
- **THEN** "Ken Burns" está selecionado e nenhum dos três modos aparece desabilitado ou com "em breve"

#### Scenario: Instalar pesos pela tela (verificação na tela)
- **WHEN** o usuário escolhe "LTX-Video (leve)" e clica em "Instalar pesos (X GB)"
- **THEN** a barra avança arquivo por arquivo e, no fim, o chip mostra os pesos instalados e o
  botão de vídeos pendentes habilita

#### Scenario: Gerar vídeos pendentes (verificação na tela)
- **WHEN** há cenas com imagem e sem vídeo e o usuário clica em "Gerar vídeos pendentes"
- **THEN** só essas cenas mostram progresso de vídeo e terminam com o player

#### Scenario: Modo escolhido no wizard (verificação na tela)
- **WHEN** o usuário cria um projeto escolhendo "Wan 2.2 5B (qualidade)" no passo Técnica
- **THEN** a etapa Render do projeto novo abre com esse modo selecionado
