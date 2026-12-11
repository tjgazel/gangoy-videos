# vozes-automaticas Specification

## Purpose
Gera uma voz desenhada própria para o personagem que ficou sem voz livre na série, a partir da ficha dele, conferida automaticamente antes de substituir a voz reaproveitada.

## Requirements

### Requirement: Disparo da voz automática
Depois de o enredo atribuir vozes ao elenco, e na inicialização depois do preenchimento das vozes faltantes, o backend SHALL enfileirar um job de voz automática para cada personagem com gênero que esteja com voz repetida (menos o mais antigo dos que dividem a voz) ou sem voz. SHALL NOT enfileirar para personagem que já teve uma tentativa automática, que já tem fala sintetizada, ou que já tem job de voz automática pendente ou em execução, nem quando o VoxCPM2 não está pronto.

#### Scenario: Quinto personagem repetido (teste automatizado)
- **WHEN** o enredo cria cinco homens adultos numa série com as vozes padrão e o VoxCPM2 está pronto
- **THEN** só o quinto ganha um job de voz automática, em prioridade batch, e os cinco seguem com as vozes atribuídas

#### Scenario: Disparo idempotente (teste automatizado)
- **WHEN** o disparo roda duas vezes seguidas para a mesma série
- **THEN** existe um único job para o personagem repetido

#### Scenario: Tentativa anterior e fala sintetizada (teste automatizado)
- **WHEN** um personagem repetido já teve tentativa automática, e outro já tem uma cena com áudio
- **THEN** nenhum dos dois ganha job

#### Scenario: VoxCPM2 ausente (teste automatizado)
- **WHEN** o VoxCPM2 não está pronto
- **THEN** nenhum job é enfileirado e nenhum personagem é marcado como tentado

### Requirement: Descrição da voz pela ficha
O job SHALL montar a descrição da voz em inglês com o gênero, a faixa etária e o sotaque do idioma do canal (brasileiro em `pt`, americano em `en`), acrescida de traços de timbre e jeito escritos pelo modelo do sistema a partir da ficha do personagem. Para criança, a descrição SHALL NOT conter palavras que puxam a voz para o grave (como "whispery", "slow", "deep"). Se o modelo falhar ou não houver modelo, o job SHALL seguir só com a parte fixa.

#### Scenario: Menino de canal em português (teste automatizado)
- **WHEN** o job descreve a voz de um menino criança de série de canal `pt` e o modelo devolve "whispery, slow and shy"
- **THEN** a descrição cita um menino brasileiro, traz "shy" e não traz "whispery" nem "slow"

#### Scenario: Modelo indisponível (teste automatizado)
- **WHEN** a chamada ao modelo falha
- **THEN** o job usa a descrição fixa de gênero, faixa e sotaque e continua

### Requirement: Busca da variação aprovada
O job SHALL sintetizar a frase neutra do idioma do canal com a descrição e uma semente por tentativa, checar cada áudio (spec `checagem-voz`) e parar na primeira tentativa com estado `aprovada`, até o limite de 8 tentativas. Quando as tentativas falham por altura no mesmo sentido, o job SHALL ajustar a descrição (mais aguda ou mais grave) nas tentativas seguintes. As sementes SHALL ser determinísticas para o mesmo personagem.

#### Scenario: Terceira tentativa aprovada (teste automatizado)
- **WHEN** as duas primeiras tentativas ficam em alerta e a terceira é aprovada
- **THEN** o job salva a voz com a descrição e a semente da terceira e não faz a quarta

#### Scenario: Ajuste por altura (teste automatizado)
- **WHEN** as quatro primeiras tentativas de uma criança ficam em alerta por voz grave demais
- **THEN** da quinta em diante a descrição pede voz mais aguda

#### Scenario: Nenhuma aprovada (teste automatizado)
- **WHEN** as 8 tentativas ficam em alerta ou não verificadas
- **THEN** nenhuma voz é salva, o personagem segue com a voz que tinha, fica marcado como tentado e o job termina concluído, com o resumo dos motivos

### Requirement: Voz gerada pertence à série
A voz aprovada SHALL ser salva como voz desenhada da série do personagem, com o nome do personagem, o gênero e a faixa dele e o idioma do canal, guardando a descrição e a semente aprovadas. O nome SHALL respeitar a regra de nome único de voz. Apagar a série SHALL NOT apagar a voz: ela SHALL ficar sem série dona e passar a servir às séries do idioma dela; só os áudios gerados na série saem com ela. A voz SHALL sair apenas pelo "Gerenciar vozes".

#### Scenario: Voz salva na série (teste automatizado)
- **WHEN** o job aprova uma voz para "Tonho", homem adulto de uma série de canal `pt`
- **THEN** existe uma voz desenhada da série, masculina, adulta, de idioma `pt`, com "Tonho" no nome

#### Scenario: Voz fica quando a série sai (teste automatizado)
- **WHEN** a série de "Tonho" é apagada
- **THEN** a voz de "Tonho" continua, sem série dona, e aparece nas vozes disponíveis de outra série de canal `pt`

### Requirement: Troca da voz do personagem
Ao salvar a voz, o job SHALL dá-la ao personagem. No job disparado automaticamente, a troca SHALL acontecer só se o personagem ainda tiver a voz que tinha no enfileiramento e não tiver fala sintetizada; senão a voz fica salva na série e o personagem não muda. No job pedido pelo usuário, a troca SHALL acontecer mesmo com fala sintetizada, e as cenas dele ficam desatualizadas.

#### Scenario: Troca ao terminar (teste automatizado)
- **WHEN** o job automático aprova a voz e o personagem segue com a voz repetida, sem áudio
- **THEN** o personagem passa a usar a voz nova e deixa de ter voz repetida

#### Scenario: Usuário trocou a voz durante o job (teste automatizado)
- **WHEN** o usuário escolhe outra voz para o personagem enquanto o job automático roda
- **THEN** a escolha do usuário fica e a voz gerada só é salva na série

#### Scenario: Áudio gerado durante o job (teste automatizado)
- **WHEN** uma cena do personagem ganha áudio enquanto o job automático roda
- **THEN** o personagem mantém a voz e a voz gerada só é salva na série

### Requirement: Job de voz automática na fila
O job SHALL rodar na placa da voz, em série com a síntese das cenas, e reportar a tentativa atual no progresso. Cancelar o job SHALL interromper a síntese e a checagem em andamento, sem salvar voz e sem marcar o personagem como tentado.

#### Scenario: Mesma placa da síntese (teste automatizado)
- **WHEN** a voz está configurada na placa `1` e um job de voz automática é enfileirado
- **THEN** ele é gravado na placa `1`, como um `sintetizar_voz`

#### Scenario: Cancelamento (teste automatizado)
- **WHEN** o job é cancelado na segunda tentativa
- **THEN** ele termina `interrompido`, nenhuma voz é salva e o personagem não fica marcado como tentado

### Requirement: Gerar voz pelo cartão do personagem
O cartão do personagem sem voz ou com voz repetida SHALL ter o botão "Gerar voz", que enfileira o job de voz automática em prioridade interativa, mesmo que o personagem já tenha tentativa anterior ou fala sintetizada. Com job pendente ou em execução para o personagem, o cartão SHALL mostrar "Gerando voz…" no lugar do botão, e o pedido repetido SHALL ser recusado. Ao terminar o job, o cartão SHALL refletir a voz nova sem recarregar a página.

#### Scenario: Pedido pela API (teste automatizado)
- **WHEN** a geração de voz é pedida para um personagem com voz repetida e VoxCPM2 pronto
- **THEN** a resposta é 202 com o job, em prioridade interativa; um segundo pedido com o job ainda ativo recebe 409 em pt-BR

#### Scenario: VoxCPM2 ausente (teste automatizado)
- **WHEN** a geração é pedida sem o VoxCPM2 pronto
- **THEN** a resposta é 503 em pt-BR e nenhum job é criado

#### Scenario: Voz gerada na tela (verificação na tela)
- **WHEN** o usuário clica "Gerar voz" no cartão de um personagem com "Voz repetida" e espera o job terminar
- **THEN** o cartão mostra "Gerando voz…", depois perde o chip "Voz repetida", o seletor mostra a voz nova e a prévia dela toca no idioma do canal
