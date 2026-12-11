## MODIFIED Requirements

### Requirement: Autorização e exclusão de vozes próprias
A voz clonada SHALL exigir a confirmação "Tenho autorização para usar esta voz". Uma voz SHALL ser apagada só por `DELETE /api/vozes-locais/:id`, e nenhuma outra operação (apagar série ou canal) SHALL apagar voz. Excluir uma voz usada em alguma série (narrador ou personagem) SHALL ser recusado com 409 em pt-BR, citando o canal e a série de cada uso e pedindo para trocar a voz nessas séries antes; a resposta SHALL trazer `usos` com `canal`, `serie` e `onde`. A lista `GET /api/vozes-locais` SHALL trazer os mesmos `usos` em cada voz (vazio quando não há uso). Voz sem uso SHALL ser apagada, com o arquivo de referência.

#### Scenario: Clonar sem autorização (teste automatizado)
- **WHEN** a voz clonada é enviada sem a confirmação de autorização
- **THEN** a resposta é 400 em pt-BR e nada é salvo

#### Scenario: Áudio de referência fora do limite (teste automatizado)
- **WHEN** o áudio enviado tem 2 ou 45 segundos
- **THEN** a resposta é 400 dizendo o limite de 5 a 30 segundos

#### Scenario: Excluir voz em uso (teste automatizado)
- **WHEN** a voz é a do narrador da série "Mistérios" do canal "Contos" e recebe `DELETE`
- **THEN** a resposta é 409, a mensagem cita "Contos" e "Mistérios" e pede para trocar a voz antes, `usos` traz `{ canal: "Contos", serie: "Mistérios", onde: "narrador" }`, e a voz continua

#### Scenario: Lista com os usos (teste automatizado)
- **WHEN** as vozes são listadas com uma voz usada pelo personagem Ana de uma série e outra sem uso
- **THEN** a primeira traz o uso com canal, série e "personagem Ana", e a segunda traz `usos` vazio

#### Scenario: Excluir voz sem uso (teste automatizado)
- **WHEN** uma voz desenhada sem uso recebe `DELETE`
- **THEN** a resposta é 204 e a voz sai do banco

#### Scenario: Desenhar e ouvir (verificação na tela)
- **WHEN** o usuário descreve uma voz no diálogo "Criar voz", ouve a prévia, troca a semente e salva
- **THEN** a voz salva soa igual à última prévia ouvida e passa a aparecer no seletor

### Requirement: Idioma da voz
Cada voz SHALL ter um idioma `pt`, `en` ou nenhum. Voz padrão SHALL ter o idioma do seu conjunto; voz criada pelo usuário SHALL ficar sem idioma; voz gerada para uma série SHALL ter o idioma do canal dela. Uma voz SHALL servir a uma série quando o idioma dela é o do canal da série ou quando ela não tem idioma; série sem canal conta como `pt`. A voz de uma série SHALL servir só à série dona: SHALL NOT entrar na escolha automática nem aparecer no seletor de voz de outra série, e a escolha manual dela em outra série SHALL ser recusada. Quando a série dona é apagada, a voz SHALL ficar sem série e passar a servir, como as demais vozes sem série, às séries do idioma dela.

#### Scenario: Conjunto do canal em inglês (teste automatizado)
- **WHEN** as vozes disponíveis para uma série de canal `en` são pedidas num workspace com as 52 vozes padrão e uma voz do usuário
- **THEN** a lista traz as 26 vozes `padrao-en_*` e a voz do usuário, e nenhuma voz do conjunto `pt`

#### Scenario: Voz da série fora das outras séries (teste automatizado)
- **WHEN** a série A tem uma voz gerada e as vozes disponíveis para a série B, do mesmo canal, são pedidas
- **THEN** a lista de B não traz a voz de A, e a lista de A traz

#### Scenario: Escolha manual em outra série recusada (teste automatizado)
- **WHEN** o usuário tenta salvar a voz da série A num personagem da série B
- **THEN** a resposta é um erro em pt-BR e o personagem não muda

#### Scenario: Catálogo informa a série dona (teste automatizado)
- **WHEN** o catálogo de vozes é listado
- **THEN** a voz gerada traz a série dona, e as vozes padrão e do usuário vêm sem série

#### Scenario: Voz da série apagada serve ao idioma (teste automatizado)
- **WHEN** a série A, de canal `pt`, é apagada e as vozes disponíveis para a série B, de canal `pt`, são pedidas
- **THEN** a lista de B traz a voz que era de A, e a lista de uma série de canal `en` não traz
