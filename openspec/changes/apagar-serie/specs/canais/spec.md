## ADDED Requirements

### Requirement: Apagar canal pela tela
A aba Identidade do canal SHALL ter um botão destrutivo "Apagar canal". Com séries no canal, o botão SHALL ficar desabilitado, com o aviso "Apague as <n> séries do canal antes." e o link para a aba Séries. Sem séries, o botão SHALL abrir uma confirmação que diz que o logo e os vínculos com referências saem e que não há como desfazer; confirmado, o app SHALL apagar o canal e ir para `/canais`.

#### Scenario: Canal com séries (teste automatizado)
- **WHEN** a aba Identidade abre para um canal com 2 séries
- **THEN** "Apagar canal" está desabilitado e o aviso cita as 2 séries

#### Scenario: Canal sem séries (teste automatizado)
- **WHEN** o usuário clica em "Apagar canal" num canal sem séries e confirma
- **THEN** a API de exclusão do canal recebe o id e a rota passa a ser `/canais`
