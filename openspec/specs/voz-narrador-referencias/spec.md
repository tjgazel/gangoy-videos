# voz-narrador-referencias Specification

## Purpose
Desenha uma voz própria para o narrador da série com o perfil (gênero, idade, altura, ritmo, tom e sotaque) do narrador de uma referência estudada, sem nunca clonar nem usar como amostra a voz de outro canal.

## Requirements

### Requirement: Perfis disponíveis para a série
`GET /api/projetos/:id/narradores-referencias` SHALL devolver os perfis de narrador das referências da série (as ligadas ao canal dela e as do formato de origem, sem repetir), cada um com o id e o nome da referência, o idioma e o perfil resumido. Referência sem perfil de narrador SHALL ficar de fora. A resposta SHALL trazer também as vozes de narrador já criadas pelas referências em outras séries do mesmo canal.

#### Scenario: Referências do canal e do formato (teste automatizado)
- **WHEN** a série está num canal ligado à referência A e veio de um formato gerado das referências A e B, as duas com perfil
- **THEN** a resposta traz os perfis de A e de B, uma vez cada

#### Scenario: Referência sem perfil (teste automatizado)
- **WHEN** a única referência da série foi estudada sem perfil do narrador
- **THEN** a lista de perfis vem vazia

### Requirement: Pedido da voz do narrador
`POST /api/projetos/:id/voz-narrador` SHALL receber a referência escolhida e, opcionalmente, gênero, idade e sotaque corrigidos, enfileirar o job de voz do narrador em prioridade interativa e responder 202 com o job. SHALL responder 400 quando a referência não é da série, não tem perfil, o gênero fica indefinido ou o sotaque não é do idioma do canal; 409 com job de voz do narrador pendente ou em execução para a série; e 503 sem o VoxCPM2 pronto. As mensagens SHALL vir em pt-BR.

#### Scenario: Pedido aceito (teste automatizado)
- **WHEN** o pedido traz uma referência da série com perfil `masculino` e o VoxCPM2 está pronto
- **THEN** a resposta é 202 com o job, em prioridade interativa, na placa da voz

#### Scenario: Gênero indefinido (teste automatizado)
- **WHEN** o perfil da referência não tem gênero e o pedido não informa um
- **THEN** a resposta é 400 pedindo o gênero, e nenhum job é criado; com `genero: "feminino"` no pedido, a resposta é 202

#### Scenario: Pedido repetido e motor ausente (teste automatizado)
- **WHEN** um segundo pedido chega com o job ainda ativo, e outro chega sem o VoxCPM2 pronto
- **THEN** o primeiro recebe 409 e o segundo 503, e nenhum job novo é criado

### Requirement: Voz desenhada, nunca clonada
O job SHALL gerar a voz só por descrição em texto e semente. SHALL NOT enviar ao motor de voz nenhum áudio de referência, nem salvar a voz como clonada. A voz aprovada SHALL ser salva como voz desenhada da série.

#### Scenario: Só texto e semente chegam ao motor (teste automatizado)
- **WHEN** o job roda com um motor simulado que registra os pedidos
- **THEN** todos os pedidos trazem descrição e semente, nenhum traz amostra de áudio, e a voz salva é do tipo desenhada

### Requirement: Descrição da voz pelo perfil
A descrição SHALL ser escrita em inglês, com uma parte fixa (gênero, idade, sotaque e o papel de narrador), traços vindos das medidas (voz grave ou aguda dentro da faixa do gênero, ritmo lento ou rápido, entonação calma ou expressiva) e de 2 a 4 traços que o modelo do sistema tira do tom do narrador. O sotaque do perfil SHALL valer só quando o idioma da referência é o do canal; senão vale o sotaque padrão do idioma do canal. Se o modelo falhar, o job SHALL seguir sem os traços dele.

#### Scenario: Narrador grave e pausado (teste automatizado)
- **WHEN** o perfil é `masculino`, adulto, 90 Hz, 130 palavras por minuto, de referência `pt` numa série de canal `pt`, e o modelo devolve "mysterious, serious"
- **THEN** a descrição cita um homem brasileiro narrador, voz grave, ritmo lento, "mysterious" e "serious"

#### Scenario: Referência em outro idioma (teste automatizado)
- **WHEN** a referência é `en`, com sotaque `americano`, e o canal da série é `pt`
- **THEN** a descrição pede sotaque brasileiro

#### Scenario: Modelo indisponível (teste automatizado)
- **WHEN** a chamada ao modelo falha
- **THEN** a descrição sai com a parte fixa e os traços das medidas, e o job continua

### Requirement: Busca da variação do narrador
O job SHALL buscar a variação como a voz automática de personagem (frase neutra do idioma do canal, até 8 tentativas, primeira aprovada, ajuste da descrição por altura), checando cada tentativa com a altura alvo do perfil e com os timbres dos narradores de todas as referências da série como timbres a evitar. Sem variação aprovada, SHALL NOT salvar voz, o narrador SHALL continuar como estava e o job SHALL terminar concluído com o resumo dos motivos.

#### Scenario: Variação parecida com a referência é reprovada (teste automatizado)
- **WHEN** a primeira tentativa tem semelhança 0,80 com o narrador da referência e a segunda é aprovada
- **THEN** a voz salva tem a descrição e a semente da segunda

#### Scenario: Altura alvo na busca (teste automatizado)
- **WHEN** o perfil mede 120 Hz e as quatro primeiras tentativas ficam acima de 143 Hz
- **THEN** elas ficam em alerta de altura e, da quinta em diante, a descrição pede voz mais grave

#### Scenario: Nenhuma aprovada (teste automatizado)
- **WHEN** as 8 tentativas ficam em alerta ou não verificadas
- **THEN** nenhuma voz é salva, a série segue com o narrador que tinha e o job termina concluído, com os motivos no resumo

### Requirement: Voz salva e troca do narrador
A voz aprovada SHALL ser salva na série com o nome "Narrador · <título da série>" (respeitando o nome único), o gênero, a idade e o idioma do canal, a descrição e a semente aprovadas, e SHALL passar a ser a voz do narrador da série. Cancelar o job SHALL interromper a síntese e a checagem, sem salvar voz e sem trocar o narrador.

#### Scenario: Narrador trocado (teste automatizado)
- **WHEN** o job aprova uma voz para a série "Mistérios do Mar", de canal `pt`
- **THEN** existe a voz desenhada "Narrador · Mistérios do Mar", de idioma `pt`, e ela é a voz do narrador da série

#### Scenario: Cenas narradas ficam desatualizadas (teste automatizado)
- **WHEN** a série já tem cenas com áudio do narrador e o job troca a voz
- **THEN** essas cenas aparecem como desatualizadas

#### Scenario: Cancelamento (teste automatizado)
- **WHEN** o job é cancelado na segunda tentativa
- **THEN** ele termina `interrompido`, nenhuma voz é salva e o narrador não muda

### Requirement: Mesma voz em outra série do canal
`POST /api/projetos/:id/voz-narrador/copiar` SHALL receber uma voz de narrador desenhada, em uso em outra série do mesmo canal, criar na série do pedido uma voz com a mesma descrição e a mesma semente e torná-la a voz do narrador. Voz que não é narrador desenhado de outra série do mesmo canal SHALL ser recusada com 400 em pt-BR.

#### Scenario: Cópia idêntica (teste automatizado)
- **WHEN** a série B copia a voz do narrador da série A, do mesmo canal
- **THEN** a série B ganha uma voz própria com a mesma descrição e a mesma semente, que vira a voz do narrador dela, e a voz da série A não muda

#### Scenario: Voz de outro canal (teste automatizado)
- **WHEN** o pedido traz a voz do narrador de uma série de outro canal
- **THEN** a resposta é 400 e nada é criado

### Requirement: Criar voz pelas referências na tela
A configuração de voz da série SHALL ter, junto do narrador, o botão "Criar voz pelas referências" quando houver perfil ou voz do canal disponível. O diálogo SHALL mostrar o perfil da referência escolhida, deixar corrigir gênero, idade e sotaque, avisar quando já há áudio narrado e ter "Gerar". Com job ativo, SHALL mostrar "Gerando voz…". Ao terminar, o seletor do narrador SHALL mostrar a voz nova sem recarregar a página. Cada voz do canal SHALL ter "Usar nesta série".

#### Scenario: Botão conforme as referências (teste automatizado)
- **WHEN** a série não tem referência com perfil nem voz do canal, e depois passa a ter uma referência com perfil
- **THEN** o botão não aparece no primeiro caso e aparece no segundo

#### Scenario: Gerar pelo diálogo (teste automatizado)
- **WHEN** o usuário abre o diálogo, troca o sotaque para `britanico` numa série de canal `en` e clica em "Gerar"
- **THEN** a API é chamada com a referência e o sotaque escolhidos, e o diálogo mostra "Gerando voz…"

#### Scenario: Gênero obrigatório (teste automatizado)
- **WHEN** o perfil escolhido não tem gênero e o usuário não escolheu um
- **THEN** "Gerar" fica desabilitado, com o aviso para escolher o gênero

#### Scenario: Voz do narrador na tela (verificação na tela)
- **WHEN** o usuário gera a voz numa série ligada a um canal estudado de narrador masculino e espera o job terminar
- **THEN** o narrador passa a usar "Narrador · <título>", a prévia toca uma voz masculina no idioma do canal, com jeito parecido ao da referência e timbre que não se confunde com o dela

#### Scenario: Usar a voz em outra série (verificação na tela)
- **WHEN** o usuário abre o diálogo numa segunda série do mesmo canal e clica em "Usar nesta série"
- **THEN** o narrador da segunda série passa a soar igual ao da primeira
