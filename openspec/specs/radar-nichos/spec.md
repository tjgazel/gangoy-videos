# radar-nichos Specification

## Purpose
Radar de nichos na seção Descobrir: a partir de um tema, achar no YouTube os canais que crescem agora (pela YouTube Data API ou pelo yt-dlp), dar nota e triagem a cada um, mostrar o painel e o parecer do nicho, e levar os canais escolhidos para o estudo de referências. Os dados de canais de terceiros somem em até 30 dias.

## Requirements

### Requirement: Temas cadastrados
O app SHALL manter uma biblioteca global de temas em `/api/radar/temas` (criar, listar, obter, editar, apagar). Um tema SHALL ter nome (único, sem diferenciar maiúsculas), de 1 a 10 palavras-chave, até 20 exclusões, idiomas (`pt`, `en` ou os dois) e, opcionalmente, um canal do app. Dados inválidos SHALL responder 400 e nome repetido 409, em pt-BR. Apagar um tema SHALL apagar as suas buscas, os candidatos e as thumbnails guardadas, sem apagar referências já estudadas.

#### Scenario: Criar tema (teste automatizado)
- **WHEN** `POST /api/radar/temas` recebe nome "Mistérios históricos", 3 palavras-chave, 2 exclusões e os idiomas `pt` e `en`
- **THEN** a resposta traz o tema com esses dados, sem termos e sem buscas

#### Scenario: Tema inválido (teste automatizado)
- **WHEN** o tema é enviado sem palavra-chave, sem idioma ou com um `canal_id` que não existe
- **THEN** a resposta é 400 e nada é gravado

#### Scenario: Apagar tema (teste automatizado)
- **WHEN** um tema com candidatos, thumbnails e um candidato já estudado é apagado
- **THEN** somem as buscas, os candidatos e a pasta de thumbnails do tema, e a referência estudada continua na biblioteca

### Requirement: Termos de busca sugeridos e revisados
`POST /api/radar/temas/:id/termos` SHALL enfileirar um job que pede à IA local de 3 a 8 termos de busca por idioma do tema, a partir das palavras-chave e das exclusões, e grava a sugestão no tema. O usuário SHALL poder editar, apagar e acrescentar termos (de 1 a 10 por idioma, até 80 caracteres cada) antes de buscar. Nenhuma busca SHALL rodar com termos que o usuário não viu: gerar termos nunca dispara a busca.

#### Scenario: Sugestão gravada (teste automatizado)
- **WHEN** o job roda para um tema em `pt` e `en` com o Ollama simulado devolvendo 5 termos por idioma
- **THEN** o tema passa a ter 5 termos em cada idioma e nenhuma busca foi criada

#### Scenario: Resposta inválida da IA (teste automatizado)
- **WHEN** o Ollama simulado devolve um JSON fora do formato duas vezes seguidas
- **THEN** o job termina em erro com mensagem em pt-BR e os termos anteriores do tema ficam como estavam

#### Scenario: Termos revisados (teste automatizado)
- **WHEN** o usuário salva o tema com 11 termos em `pt`
- **THEN** a resposta é 400 e os termos anteriores ficam

### Requirement: Custo de cota antes de buscar
`GET /api/radar/temas/:id/custo` SHALL devolver o custo estimado da busca com os termos atuais (número de buscas e teto de unidades das demais chamadas), o consumo e o saldo do dia para cada limite, e a hora em que a cota zera. O app SHALL contar localmente o consumo de cada chamada à API, por dia do fuso do Pacífico. Uma busca pela API cujo custo estimado passa do saldo SHALL ser recusada com 409 e a oferta do fallback, sem chamar a API.

#### Scenario: Estimativa (teste automatizado)
- **WHEN** o tema tem 4 termos em `pt` e 3 em `en` e nada foi consumido no dia
- **THEN** o custo traz 7 buscas, o teto de unidades calculado e os saldos cheios

#### Scenario: Saldo insuficiente (teste automatizado)
- **WHEN** o consumo do dia deixa 5 buscas de saldo e a busca pedida custa 7
- **THEN** `POST /api/radar/temas/:id/buscar` responde 409 com o saldo, a hora em que a cota zera e a sugestão de usar o fallback, e nenhuma chamada à API é feita

#### Scenario: Virada do dia (teste automatizado)
- **WHEN** o relógio passa da meia-noite do Pacífico
- **THEN** o consumo do dia volta a zero

### Requirement: Busca de canais sob demanda
`POST /api/radar/temas/:id/buscar` SHALL enfileirar o job de busca do tema com os termos atuais. A busca SHALL rodar só por esse pedido do usuário, nunca de forma periódica nem automática. Sem termos, a rota SHALL responder 400; com outra busca do tema em andamento, 409.

#### Scenario: Pedido recusado (teste automatizado)
- **WHEN** a busca é pedida para um tema sem termos, e depois para um tema com busca em andamento
- **THEN** as respostas são 400 e 409, e nenhuma busca nova é criada

#### Scenario: Nada periódico (teste automatizado)
- **WHEN** o servidor sobe com temas cadastrados e o relógio avança 48 horas
- **THEN** nenhuma busca é criada e nenhuma chamada à API é feita

### Requirement: Coleta pela YouTube Data API
Para cada termo e idioma, a busca SHALL pedir à YouTube Data API os vídeos mais vistos dos últimos 90 dias, reunir os canais donos e ler de cada um as estatísticas, a data de criação e os últimos vídeos (título, views, data, duração e thumbnail), sem shorts nem lives. Canal com uma exclusão do tema no nome ou nos títulos da amostra SHALL ficar de fora. O job SHALL informar o progresso por etapa e gravar na busca o custo real.

#### Scenario: Busca completa (teste automatizado)
- **WHEN** a busca roda com a API simulada devolvendo vídeos de 6 canais, um deles com "gameplay" no nome e "gameplay" nas exclusões
- **THEN** o tema passa a ter 5 candidatos com estatísticas e amostra de vídeos, a busca fica `concluida` com fonte `api` e o custo real gravado

#### Scenario: Erro da API (teste automatizado)
- **WHEN** a API simulada responde cota esgotada no meio da busca
- **THEN** o job termina em erro com mensagem em pt-BR e sugestão do fallback, os candidatos já completos ficam gravados e o consumo do dia fica marcado como esgotado

### Requirement: Idioma do canal na busca pela API
Na busca pela API, o canal em que a maioria dos vídeos que informam o idioma do áudio fala outra língua que não a do termo SHALL ficar de fora. Sem nenhum vídeo informando o idioma, o canal SHALL ficar. A leitura do idioma SHALL vir na mesma chamada dos vídeos, sem custo extra de cota.

#### Scenario: Canal de outro idioma (teste automatizado)
- **WHEN** a busca em `pt` acha 3 canais, um com os vídeos em `pt`, um com os vídeos em `ru` e um sem idioma informado
- **THEN** o tema passa a ter 2 candidatos, sem o canal em `ru`

### Requirement: Busca sem API pelo yt-dlp
Quando não há API key, ou quando o usuário escolhe o fallback, a busca SHALL rodar pelo `yt-dlp`, sem login nem cookies, com os mesmos termos, e gravar os candidatos com o que for possível ler. Candidato sem inscritos ou sem data de criação SHALL levar a marca "dados parciais". Sem o `yt-dlp` instalado e sem API key, a rota SHALL responder 409 dizendo as duas saídas (cadastrar a chave ou instalar a ferramenta).

#### Scenario: Fallback sem chave (teste automatizado)
- **WHEN** a busca é pedida sem API key e o `yt-dlp` simulado devolve vídeos de 4 canais sem inscritos
- **THEN** a busca conclui com fonte `ytdlp`, 4 candidatos marcados "dados parciais" e nenhum consumo de cota

#### Scenario: Sem chave e sem ferramenta (teste automatizado)
- **WHEN** não há API key nem `yt-dlp` instalado
- **THEN** a resposta é 409 com as duas saídas e nenhuma busca é criada

### Requirement: Nota "cresce agora"
Cada candidato SHALL ter uma nota de 0 a 100 calculada das views por inscrito (mediana dos últimos vídeos longos dividida pelos inscritos), das views dos vídeos publicados nos últimos 30 dias, da idade do canal (mais novo pontua mais) e da cadência de publicação. Componente sem dado SHALL ficar fora do cálculo, sem contar como zero.

#### Scenario: Canal novo em alta vence canal grande parado (teste automatizado)
- **WHEN** um canal de 8 meses com 20 mil inscritos e mediana de 60 mil views é comparado a um de 6 anos com 2 milhões de inscritos e mediana de 80 mil views
- **THEN** a nota do primeiro é maior

#### Scenario: Inscritos ocultos (teste automatizado)
- **WHEN** um candidato vem sem o número de inscritos
- **THEN** a nota é calculada só com os outros componentes e o candidato leva "dados parciais"

### Requirement: Ranking por idioma
O detalhe do tema SHALL listar os candidatos em um ranking por idioma, com os candidatos completos antes dos de "dados parciais" e, em cada grupo, da maior nota para a menor, com filtros por estado, triagem e faixa de inscritos. Candidato já existente SHALL ser atualizado pela busca nova, guardando a nota anterior e mantendo o estado; um `descartado` SHALL continuar descartado.

#### Scenario: Ranking separado (teste automatizado)
- **WHEN** o tema tem 3 candidatos em `pt` e 2 em `en`
- **THEN** o detalhe do tema traz duas listas, cada uma ordenada pela nota

#### Scenario: Parciais depois dos completos (teste automatizado)
- **WHEN** o tema tem um candidato parcial com nota 100 e um completo com nota 50
- **THEN** o completo vem primeiro no ranking

#### Scenario: Descartado continua descartado (teste automatizado)
- **WHEN** um candidato `descartado` aparece de novo numa busca
- **THEN** as estatísticas e a nota mudam, a nota anterior fica guardada e o estado continua `descartado`

### Requirement: Triagem automática e avulsa
Ao fim de uma busca, o app SHALL enfileirar a triagem "é dark?" dos 15 candidatos de maior nota de cada idioma que ainda não têm triagem. `POST /api/radar/candidatos/:id/avaliar` SHALL enfileirar a triagem de um candidato qualquer, refazendo a anterior se houver.

#### Scenario: Os 15 melhores por idioma (teste automatizado)
- **WHEN** uma busca termina com 20 candidatos em `pt` e 10 em `en`, nenhum triado
- **THEN** a triagem é enfileirada para 15 em `pt` e 10 em `en`

#### Scenario: Avaliar um candidato (teste automatizado)
- **WHEN** `POST /api/radar/candidatos/:id/avaliar` é chamado para um candidato fora dos 15
- **THEN** um job de triagem desse candidato é enfileirado

### Requirement: Veredito "é dark?" pela visão local
A triagem SHALL baixar até 6 thumbnails dos últimos vídeos do canal, guardá-las na pasta do tema, mostrá-las ao modelo de IA do sistema e gravar, em pt-BR, o veredito (`sim`, `nao` ou `incerto`), se aparece rosto de apresentador, o estilo visual e o motivo. Sem modelo de IA escolhido, SHALL terminar com o erro de modelo não escolhido, o candidato SHALL ficar "não avaliado" e o resto do radar SHALL continuar funcionando.

#### Scenario: Veredito gravado (teste automatizado)
- **WHEN** a triagem roda com o download e o Ollama simulados devolvendo `sim`
- **THEN** o candidato passa a ter veredito `sim`, estilo e motivo em texto, e as thumbnails existem na pasta do tema

#### Scenario: Sem modelo de visão (teste automatizado)
- **WHEN** nenhum modelo de IA do sistema está gravado
- **THEN** o job termina em erro com a sugestão "Escolha o modelo de IA em Sistema.", o candidato fica "não avaliado" e o ranking continua disponível

#### Scenario: Triagem em canais reais (verificação na tela)
- **WHEN** o usuário busca um tema real e olha a triagem de 5 canais que conhece, entre dark e com apresentador
- **THEN** o veredito e o motivo batem com as thumbnails mostradas em pelo menos 4 deles

### Requirement: Painel do nicho
Cada busca concluída SHALL gravar o painel do tema, calculado sem IA e por idioma: canais encontrados, canais novos (até 12 meses), canais pequenos em alta (menos de 50 mil inscritos com views por inscrito a partir de 1), mediana de views dos vídeos recentes, concentração (fatia das views de 30 dias nos 3 maiores canais) e, entre os triados, a fatia de canais dark. Candidatos descartados SHALL ficar fora do painel.

#### Scenario: Números do painel (teste automatizado)
- **WHEN** a busca conclui com 10 candidatos conhecidos em `pt`, 3 deles novos, 2 pequenos em alta e 1 descartado
- **THEN** o painel de `pt` traz 9 canais, 3 novos, 2 pequenos em alta e a concentração calculada dos 9

### Requirement: Parecer da IA local
Depois da triagem automática de uma busca, o app SHALL pedir à IA local um parecer do nicho a partir do painel e dos 10 melhores candidatos de cada idioma: oportunidade (`alta`, `media` ou `baixa`), saturação, até 3 riscos, 3 ângulos de conteúdo e um resumo de até 400 caracteres, em pt-BR, guardado na busca. `POST /api/radar/temas/:id/parecer` SHALL refazer o parecer da última busca. Falha do parecer SHALL NOT invalidar a busca nem o painel.

#### Scenario: Parecer gravado (teste automatizado)
- **WHEN** o job roda com o Ollama simulado devolvendo um parecer válido
- **THEN** a última busca do tema passa a ter oportunidade, saturação, riscos, 3 ângulos e resumo

#### Scenario: Parecer falha (teste automatizado)
- **WHEN** o Ollama simulado devolve JSON inválido duas vezes
- **THEN** o job termina em erro, a busca continua `concluida` com o painel e sem parecer

### Requirement: Evolução entre buscas
O detalhe do tema SHALL trazer o histórico das buscas concluídas (data, fonte, custo, painel e parecer de cada uma) e, para cada número do painel, a variação em relação à busca anterior do mesmo idioma. Cada candidato SHALL mostrar a variação da nota e dos inscritos desde a busca anterior. Com uma única busca, as variações SHALL vir vazias, não zeradas.

#### Scenario: Variação do painel (teste automatizado)
- **WHEN** o tema tem duas buscas concluídas, com 9 e depois 12 canais em `pt`
- **THEN** o histórico traz as duas e a variação de canais em `pt` é +3

#### Scenario: Primeira busca (teste automatizado)
- **WHEN** o tema tem uma única busca
- **THEN** todas as variações vêm nulas

### Requirement: Comparação de temas
`GET /api/radar/comparar` SHALL receber de 2 a 4 temas e devolver, de cada um, o painel e o parecer da última busca concluída, por idioma, na mesma forma. Tema sem busca concluída SHALL aparecer como "sem busca". Menos de 2 ou mais de 4 temas SHALL responder 400.

#### Scenario: Dois temas lado a lado (teste automatizado)
- **WHEN** a comparação é pedida para um tema com busca e outro sem
- **THEN** a resposta traz o painel e o parecer do primeiro e o segundo marcado "sem busca"

#### Scenario: Fora do limite (teste automatizado)
- **WHEN** a comparação é pedida para 1 ou 5 temas
- **THEN** a resposta é 400

### Requirement: Estado do candidato
`PUT /api/radar/candidatos/:id` SHALL trocar o estado do candidato entre `novo`, `salvo` e `descartado`. O estado `referencia` SHALL ser dado só pelo estudo do candidato e SHALL NOT ser trocado por essa rota.

#### Scenario: Salvar e descartar (teste automatizado)
- **WHEN** o estado de um candidato `novo` é trocado para `salvo` e depois para `descartado`
- **THEN** o candidato fica com cada estado pedido

#### Scenario: Estado reservado (teste automatizado)
- **WHEN** o `PUT` pede o estado `referencia`, ou é feito num candidato já em `referencia`
- **THEN** a resposta é 400 e o estado não muda

### Requirement: Candidato vira referência estudada
`POST /api/radar/candidatos/:id/estudar` SHALL cadastrar o canal como referência com estudo automático da pré-seleção, gravar a referência no candidato e passar o estado para `referencia`. Se o tema tem canal do app, SHALL vincular a referência a ele sem desfazer os vínculos existentes. Canal que já é referência SHALL ser reutilizado. Sem a ferramenta de download, SHALL responder o mesmo 409 do estudo por link e o candidato SHALL ficar como estava.

#### Scenario: Estudar candidato com canal no tema (teste automatizado)
- **WHEN** o usuário manda estudar um candidato de um tema ligado ao canal "Gangoy Mistérios", que já tem outra referência vinculada
- **THEN** existe uma referência com a URL do canal do YouTube em estudo automático, o candidato está `referencia` apontando para ela e o canal do app tem as duas referências vinculadas

#### Scenario: Canal já na biblioteca (teste automatizado)
- **WHEN** o candidato é de um canal que já é referência
- **THEN** nenhuma referência nova é criada e o candidato aponta para a existente

#### Scenario: Ferramenta ausente (teste automatizado)
- **WHEN** o `yt-dlp` não está instalado
- **THEN** a resposta é 409 com a mensagem da ferramenta e o candidato continua `novo`

### Requirement: Tela Radar
A aba Radar de Descobrir SHALL mostrar a lista de temas (nome, idiomas, canal ligado, data da última busca e oportunidade do parecer), com "Novo tema" e "Comparar" (de 2 a 4 temas marcados, lado a lado). Sem API key, o topo da aba SHALL avisar e levar a Configurações.

#### Scenario: Sem chave (teste automatizado)
- **WHEN** a aba abre sem API key configurada
- **THEN** aparece o aviso com o link para Configurações e o botão da busca é "Buscar sem a API"

#### Scenario: Comparar temas (teste automatizado)
- **WHEN** o usuário marca dois temas e clica em "Comparar"
- **THEN** os painéis e os pareceres aparecem lado a lado, com o selo "opinião da IA" nos pareceres

### Requirement: Tema aberto no Radar
O tema aberto SHALL mostrar, nesta ordem: palavras-chave e exclusões; os termos por idioma, com "Gerar termos" e edição; o custo e o saldo de cota com o botão "Buscar" (e "Buscar sem a API" quando falta chave ou saldo); o progresso do job; o painel com as variações; o parecer, sempre com o selo "opinião da IA" e separado dos números medidos; o histórico das buscas; e o ranking por idioma.

#### Scenario: Do tema à busca (teste automatizado)
- **WHEN** com a API simulada, o usuário cria um tema, gera os termos, apaga um e clica em "Buscar"
- **THEN** as rotas de tema, termos, custo e busca são chamadas nessa ordem, o custo mostrado bate com os termos restantes e o progresso aparece

#### Scenario: Parecer com selo (teste automatizado)
- **WHEN** o tema aberto tem uma busca com painel e parecer
- **THEN** o parecer aparece num bloco próprio com o selo "opinião da IA", fora do bloco dos números

#### Scenario: Fluxo real (verificação na tela)
- **WHEN** com uma API key real, o usuário busca um tema em português e outro em inglês, repete a busca de um deles e estuda um candidato
- **THEN** os rankings trazem canais do idioma certo com números plausíveis, o saldo de cota cai conforme o custo mostrado, o painel mostra a variação entre as duas buscas, a comparação mostra os dois temas e o candidato estudado aparece na Biblioteca com as fichas

### Requirement: Candidato no ranking
Cada candidato do ranking SHALL mostrar nome, inscritos, nota com a variação, idade do canal, thumbnails, a triagem com o motivo, a marca "dados parciais" quando houver, o link do canal (aberto no navegador externo) e as ações Salvar, Descartar, Avaliar e Estudar. Depois de estudado, SHALL mostrar o estado do estudo e o link para a referência na Biblioteca.

#### Scenario: Estudar pelo ranking (teste automatizado)
- **WHEN** o usuário clica em "Estudar" num candidato
- **THEN** a rota de estudar é chamada, o candidato passa a mostrar "Em estudo" e o link para a Biblioteca
