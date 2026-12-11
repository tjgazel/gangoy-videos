## ADDED Requirements

### Requirement: Formato da série nos prompts
O prompt do plano e o do bloco SHALL levar um trecho "Formato da série", montado da cópia do formato na série, com até 800 caracteres (lições cortadas em 5): tipo de fala, tom, lições e a forma. O prompt do plano SHALL levar a forma inteira; no bloco, o gancho e a promessa (até `promessa_s` segundos) SHALL entrar só no primeiro bloco de cada episódio, e o fechamento só no último.

#### Scenario: Forma no bloco certo (teste automatizado)
- **WHEN** os prompts do bloco 1 e do bloco 3 (último) de um episódio são montados numa série com gancho "fato chocante em uma frase" e `promessa_s` 25
- **THEN** o bloco 1 contém o gancho e a promessa até 25 s e não o fechamento; o bloco 3 contém o fechamento e não o gancho; os dois contêm o tom

#### Scenario: Trecho com teto (teste automatizado)
- **WHEN** o formato tem tom, gancho, fechamento e orientação no tamanho máximo e 5 lições de 160 caracteres
- **THEN** o trecho "Formato da série" do prompt tem no máximo 800 caracteres

### Requirement: Corpo do formato só sem documento ou em inspiração
O corpo do formato (`tipo` e `orientacao`) SHALL entrar nos prompts só em série sem documento ou com `modo_documento` `inspiracao`. Nos modos `integral` e `resumo`, só a forma SHALL valer, e a estrutura segue o documento.

#### Scenario: Corpo com e sem documento (teste automatizado)
- **WHEN** o prompt do plano é montado numa série de corpo `lista` sem documento, depois com documento em `inspiracao` e depois em `integral`
- **THEN** os dois primeiros contêm o corpo de lista e a orientação, e o terceiro não contém o corpo, mas contém o gancho

### Requirement: Só narrador corrigido no servidor
Numa série com `falas` `so_narrador`, o prompt SHALL pedir toda fala com `falante` "narrador", e o servidor SHALL trocar por "narrador" o falante de qualquer cena com fala que venha diferente, antes de gravar, sem criar personagem por causa desse falante. As sementes continuam no elenco e nas imagens.

#### Scenario: Falante trocado por narrador (teste automatizado)
- **WHEN** numa série `so_narrador` o Ollama fake devolve uma cena falada por "Bia", personagem semente, e outra por "Rosa", que não existe
- **THEN** as duas cenas são gravadas com `falante` "narrador", Rosa não é criada e Bia continua cadastrada

### Requirement: Ritmo de fala pelo formato
O prompt do bloco SHALL pedir, para cada cena, fala de no máximo `round(ppm / 60 × duracao_s)` palavras, usando o `ppm` do formato da série, e SHALL citar o máximo para a maior duração da faixa do projeto. O prompt SHALL NOT citar limite em caracteres.

#### Scenario: Limite de palavras no prompt (teste automatizado)
- **WHEN** o prompt do bloco é montado numa série com `ppm` 150 em movimento por IA (cenas de 3 a 6 s)
- **THEN** o prompt pede no máximo 15 palavras para uma cena de 6 s e não menciona caracteres por fala

### Requirement: Idioma do canal no roteiro
As instruções dos prompts SHALL continuar em pt-BR, mas SHALL pedir `texto_fala`, `descricao` e os títulos no idioma do canal da série (`pt` em português do Brasil, `en` em inglês), `prompt_visual` em inglês e os campos `*_pt` em português.

#### Scenario: Canal em inglês (teste automatizado)
- **WHEN** os prompts do plano e do bloco são montados numa série de um canal com `idioma` `en`
- **THEN** os dois pedem falas, descrições e títulos em inglês e os campos `*_pt` em português

### Requirement: Público do canal no roteiro
Os prompts do plano e do bloco SHALL levar o `publico` do canal numa linha própria. Com `feito_para_criancas`, SHALL acrescentar as regras fixas: sem violência gráfica, sem medo intenso e com linguagem simples.

#### Scenario: Canal feito para crianças (teste automatizado)
- **WHEN** os prompts são montados num canal com público "crianças de 6 a 9 anos" e `feito_para_criancas`, e depois num canal sem a marca
- **THEN** o primeiro contém o público e as três regras; o segundo contém o público e não as regras

### Requirement: Papel de roteirista de vídeos
Os prompts do plano e do bloco SHALL apresentar o modelo como "roteirista de vídeos", sem "animados".

#### Scenario: Papel no prompt (teste automatizado)
- **WHEN** os prompts do plano e do bloco são montados
- **THEN** os dois contêm "roteirista de vídeos" e nenhum contém "vídeos animados"

#### Scenario: Roteiro documental (verificação na tela)
- **WHEN** o usuário cria uma série com o formato Documental narrado, sem documento, e gera o plano e o episódio 1
- **THEN** o episódio abre com um fato chocante, todas as falas são do narrador e as falas cabem no tempo das cenas
