## MODIFIED Requirements

### Requirement: Vozes próprias do VoxCPM2
O usuário SHALL poder criar vozes VoxCPM2 de dois tipos, salvas no banco e listadas no catálogo como `voxcpm/<id>`, com nome, gênero e faixa etária, e sem idioma (valem para canais `pt` e `en`):
- **desenhada:** descrição em texto e semente fixa;
- **clonada:** áudio de referência de 5 a 30 segundos, com transcrição opcional, copiado para a pasta de vozes do workspace.

#### Scenario: Criar voz desenhada (teste automatizado)
- **WHEN** `POST` de voz desenhada é chamado com nome, descrição e semente
- **THEN** a voz aparece no catálogo como `voxcpm/<id>`, com `origem: "design"`, `idioma` nulo e custo zero

### Requirement: Vozes padrão
O app SHALL trazer uma lista versionada de 52 vozes padrão, em dois conjuntos de 26, um por idioma (`pt` e `en`). Cada conjunto SHALL ter 4 vozes por gênero em cada faixa (criança, adulto, idoso) e 2 de narrador, uma de cada gênero, na faixa adulto. Cada voz SHALL ter o id fixo `padrao-<chave>`; as chaves do conjunto `en` começam com `en_`. As 14 vozes anteriores SHALL continuar no conjunto `pt` com a mesma chave; a descrição e a semente SHALL mudar só quando a voz falhar na checagem de idioma, clareza, altura ou semelhança, e a troca SHALL ficar registrada no design.
- Na inicialização, o backend SHALL cadastrar no workspace cada chave da lista que ainda não foi semeada nesse workspace, sem gerar áudio, e SHALL guardar as chaves semeadas.
- Uma voz padrão apagada SHALL NOT voltar sozinha.
- "Restaurar vozes padrão" SHALL recriar, com o mesmo id e os mesmos dados da lista, só as vozes padrão que faltam.
- O catálogo SHALL marcar a voz padrão com `padrao: true` e com o idioma do conjunto.
- Quando a semeadura cadastra alguma voz, o aviso de vozes padrão SHALL ficar pendente, mesmo que já tenha sido fechado antes.

#### Scenario: Composição da lista (teste automatizado)
- **WHEN** o teste conta as vozes da lista por idioma, papel, gênero e faixa
- **THEN** cada idioma tem 4 vozes de personagem por gênero e faixa e 1 narrador por gênero, nenhuma chave se repete e toda voz de criança ou de idoso é desenhada

#### Scenario: Primeira inicialização (teste automatizado)
- **WHEN** o backend inicia num workspace sem vozes padrão semeadas e com o VoxCPM2 pronto
- **THEN** o catálogo traz as 52 vozes `voxcpm/padrao-<chave>` com `padrao: true`, idioma, gênero e faixa etária, e o aviso de vozes padrão fica pendente

#### Scenario: Workspace que já tinha as 14 (teste automatizado)
- **WHEN** o backend inicia num workspace que já semeou as 14 vozes anteriores, apagou `padrao-idoso_m2` e fechou o aviso
- **THEN** só as 38 vozes novas são cadastradas, `padrao-idoso_m2` continua apagada, as outras 13 não mudam e o aviso volta a ficar pendente

#### Scenario: Chave nova numa versão futura (teste automatizado)
- **WHEN** a lista ganha uma 53ª chave e o backend reinicia num workspace que já semeou as 52
- **THEN** só a voz nova é cadastrada

#### Scenario: Apagada não volta sozinha (teste automatizado)
- **WHEN** o usuário apaga `voxcpm/padrao-en_adulto_f1` e o backend reinicia
- **THEN** a voz continua apagada, e as outras seguem iguais, sem duplicar

#### Scenario: Restaurar (teste automatizado)
- **WHEN** o usuário restaura as vozes padrão com uma desenhada e uma clonada apagadas
- **THEN** as 2 voltam com o mesmo id e os mesmos dados, a clonada com o áudio de referência de volta no workspace, e nenhuma é duplicada

#### Scenario: Aviso único (teste automatizado)
- **WHEN** o usuário fecha o aviso de vozes padrão e o backend reinicia sem voz nova para semear
- **THEN** o aviso não aparece de novo

#### Scenario: Ouvir as vozes padrão (verificação na tela)
- **WHEN** o usuário abre "Gerenciar vozes" num workspace novo e ouve a prévia das 38 vozes novas
- **THEN** cada uma soa com o gênero e a faixa da etiqueta, as do conjunto `en` falam inglês sem sotaque brasileiro, e duas vozes da mesma combinação não se confundem

## ADDED Requirements

### Requirement: Vozes padrão clonadas de amostras livres
O pacote do app SHALL trazer, para cada voz padrão clonada, um áudio de referência sintético (WAV mono de 24 kHz, de 5 a 30 segundos) e uma ficha com fonte, licença, link, voz de origem, transcrição e o hash do áudio. A única fonte aceita SHALL ser o Kokoro-82M, com licença `Apache-2.0`. Voz de criança e voz de idoso SHALL NOT ser clonadas.

#### Scenario: Pacote conferido (teste automatizado)
- **WHEN** o teste lê a lista de vozes padrão, as fichas e os áudios do pacote
- **THEN** toda voz clonada tem áudio de 5 a 30 segundos com o hash da ficha, fonte "Kokoro-82M" e licença "Apache-2.0"; não há ficha nem áudio sem voz na lista; e duas vozes não usam a mesma voz de origem

### Requirement: Semeadura das vozes padrão clonadas
Ao semear ou restaurar uma voz padrão clonada, o backend SHALL copiar o áudio do pacote para a pasta de vozes do workspace e cadastrar a voz como clonada, com a transcrição, a fonte, a licença e o link da ficha. Se o áudio não estiver no pacote, o backend SHALL deixar essa voz sem cadastrar e sem marcar como semeada, registrar o aviso e seguir com as outras.

#### Scenario: Semear voz clonada (teste automatizado)
- **WHEN** o backend semeia uma voz padrão clonada num workspace novo
- **THEN** o áudio de referência existe na pasta de vozes do workspace, e a voz aparece como clonada, com `padrao: true`, transcrição, fonte, licença e link

#### Scenario: Áudio ausente no pacote (teste automatizado)
- **WHEN** o áudio de uma voz clonada não existe no pacote e o backend inicia
- **THEN** as outras vozes são cadastradas, essa não, e na inicialização seguinte, com o áudio presente, ela é cadastrada

#### Scenario: Síntese com voz padrão clonada (teste automatizado)
- **WHEN** uma cena usa uma voz padrão clonada
- **THEN** o motor recebe o áudio de referência do workspace e a transcrição, como em qualquer voz clonada

### Requirement: Idioma da voz
Cada voz SHALL ter um idioma `pt`, `en` ou nenhum. Voz padrão SHALL ter o idioma do seu conjunto; voz criada pelo usuário SHALL ficar sem idioma. Uma voz SHALL servir a uma série quando o idioma dela é o do canal da série ou quando ela não tem idioma; série sem canal conta como `pt`.

#### Scenario: Conjunto do canal em inglês (teste automatizado)
- **WHEN** as vozes disponíveis para uma série de canal `en` são pedidas num workspace com as 52 vozes padrão e uma voz do usuário
- **THEN** a lista traz as 26 vozes `padrao-en_*` e a voz do usuário, e nenhuma voz do conjunto `pt`
