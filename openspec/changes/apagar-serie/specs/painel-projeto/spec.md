## ADDED Requirements

### Requirement: Apagar série na aba Configurações
A aba Configurações SHALL ter, abaixo do formulário e fora dele, a seção "Apagar série" com um botão destrutivo. A confirmação SHALL dizer o título, quantos episódios saem, que a mídia da série sai do disco com os áudios gerados nela, que as vozes ficam (citando as da série, que passam a ficar sem dono), quantos jobs serão cancelados e que não há como desfazer. Confirmado, o app SHALL apagar a série e ir para a visão geral do canal; um erro SHALL aparecer na seção, sem sair da tela.

#### Scenario: Confirmar e voltar ao canal (teste automatizado)
- **WHEN** o usuário clica em "Apagar série" e confirma
- **THEN** a confirmação mostrou episódios, áudios, as vozes que ficam e o aviso de que não há desfazer, a API de exclusão recebeu o id da série, e a rota passa a ser `/canais/<canal_id>/visao-geral`

#### Scenario: Cancelar não apaga (teste automatizado)
- **WHEN** o usuário abre a confirmação e cancela
- **THEN** a API de exclusão não é chamada e a aba continua aberta

#### Scenario: Apagar pela tela (verificação na tela)
- **WHEN** no Chrome, o usuário apaga uma série com episódios, áudios e uma voz gerada para ela
- **THEN** volta à visão geral do canal, a série some das séries recentes e da aba Séries, e a voz continua no "Gerenciar vozes", sem aviso de uso
