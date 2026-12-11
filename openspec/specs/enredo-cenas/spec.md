# enredo-cenas Specification

## Purpose
Geração de enredo e cenas ordenadas, com seed determinístico, via Ollama local com resposta validada em contrato.

## Requirements

### Requirement: Cenas ordenadas com seed determinístico
As cenas SHALL ser criadas pelo enredo em ordem 1..N (1-based, única por projeto), com `seed` = `hex(sha256(projeto_id + ":cena:" + ordem))`, e `GET /api/projetos/:id/cenas` SHALL devolvê-las ordenadas por `ordem`.

#### Scenario: Ordem e seed das cenas (F1 C-3, teste automatizado)
- **WHEN** as cenas de um projeto são criadas e listadas
- **THEN** a lista vem ordenada por `ordem`, cada `ordem` é única e o seed é hex e determinístico (mesma entrada, mesma saída)

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar os prompts em pt-BR, chamar o Ollama (injetável) e validar cada resposta com o contrato da fase antes de gravar. A geração SHALL ter duas fases:
- **Fase 1:** devolve `enredo`, `personagens[]` e `episodios[]`. Em resposta válida, o sistema SHALL, numa única transação: salvar o `enredo`, substituir os episódios, apagar as cenas anteriores, zerar `num_cenas` e sincronizar o cast.
- **Fase 2, uma por episódio:** devolve `cenas[]` e SHALL listar os personagens já cadastrados no projeto. Cada cena do contrato SHALL ter `texto_fala` (string; vazia quando a cena é só visual), `falante` (string não vazia: "narrador" ou o nome de um personagem, existente ou novo) e `duracao_s` (inteiro dentro da faixa do projeto: 3 a 6 com movimento por IA, 3 a 12 com movimento suave). Em resposta válida, o sistema SHALL, numa única transação: gravar as cenas do episódio, atualizar `num_cenas` com o total de cenas do projeto e criar os falantes novos.

Em resposta inválida, em qualquer fase, SHALL registrar o job como `erro`, com `mensagem` em pt-BR e `sugestao`, sem alterar o que já estava gravado antes daquele job.

#### Scenario: Resposta válida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON válido nas duas fases
- **THEN** o `enredo` é salvo no projeto e as cenas são criadas em ordem

#### Scenario: Cena com fala (F3, teste automatizado)
- **WHEN** um Ollama fake devolve cena com `texto_fala` e `falante` válidos
- **THEN** as cenas criadas trazem `texto_fala` e `falante` na listagem `GET /api/projetos/:id/cenas`

#### Scenario: Cena só visual (teste automatizado)
- **WHEN** um Ollama fake devolve uma cena com `texto_fala` ""
- **THEN** a cena é gravada com fala vazia e sai em silêncio na voz e na montagem

#### Scenario: Falante inexistente (F3, teste automatizado)
- **WHEN** um Ollama fake devolve uma cena cujo `falante` não é "narrador" nem um personagem do projeto
- **THEN** o job conclui sem erro e um personagem com esse nome é criado com origem `modelo` (antes: `erro`)

#### Scenario: Resposta inválida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON inválido na fase 2 duas vezes seguidas, como uma cena sem `descricao`
- **THEN** o job do episódio termina em `erro` com `mensagem` em pt-BR e `sugestao`, e as cenas dos episódios anteriores continuam gravadas

#### Scenario: Regeneração (F1 DT-5, teste automatizado)
- **WHEN** o enredo de um projeto é gerado de novo
- **THEN** os episódios e as cenas anteriores são substituídos, sem histórico

### Requirement: Número de cenas decidido pelo modelo
O número de cenas de cada bloco de episódio SHALL ser decidido pelo modelo a partir da história, limitado a um teto de segurança por bloco: o maior entre a chave `enredo_max_cenas` (padrão 30, de 1 a 120) e o número de cenas de 3 s que cabem no limite de duração do bloco, nunca acima de 120. O total do projeto SHALL ser a soma dos episódios, sem teto próprio. As cenas SHALL ser gravadas com `ordem` contínua, na ordem dos episódios e, dentro de cada um, na ordem da resposta. Uma resposta com mais cenas que o teto SHALL ser rejeitada com `mensagem` em pt-BR citando o teto.

#### Scenario: Número de cenas variável (teste automatizado)
- **WHEN** um Ollama fake devolve 7 cenas para o único episódio de um projeto criado com `num_cenas` 5
- **THEN** o projeto passa a ter 7 cenas, com ordem de 1 a 7, e `num_cenas` igual a 7

#### Scenario: Teto de segurança (teste automatizado)
- **WHEN** a configuração `enredo_max_cenas` vale 4, o bloco tem limite de 180 s (teto de 60) e o Ollama fake devolve 61 cenas, duas vezes
- **THEN** o job do bloco termina em `erro` citando o teto de 60 cenas, e as cenas dos episódios anteriores são mantidas

#### Scenario: Teto acompanha a duração (teste automatizado)
- **WHEN** a configuração `enredo_max_cenas` vale 4 e o Ollama fake devolve 5 cenas para um bloco de 180 s
- **THEN** as 5 cenas são gravadas

### Requirement: Duração por cena
Cada cena SHALL carregar `duracao_s` (inteiro dentro da faixa do projeto, padrão 5), decidida pelo modelo; o prompt do bloco SHALL pedir a faixa do projeto (4 a 12 s com movimento suave, 3 a 6 s com movimento por IA), e a renderização SHALL usar a duração da cena no lugar de `duracao_cena_s` do projeto, salvo quando o pedido de render informar a duração explicitamente.

#### Scenario: Duração gravada (teste automatizado)
- **WHEN** um Ollama fake devolve uma cena com `duracao_s: 4`
- **THEN** a listagem `GET /api/projetos/:id/cenas` traz essa cena com `duracao_s: 4`

#### Scenario: Render usa a duração da cena (teste automatizado)
- **WHEN** uma cena com `duracao_s: 3` é renderizada sem duração no pedido, num projeto com `duracao_cena_s: 5`
- **THEN** o vídeo da cena é pedido com 3 s

#### Scenario: Duração visível na etapa Cenas (verificação na tela)
- **WHEN** o usuário abre a tela de um episódio com cenas geradas
- **THEN** cada card de cena mostra a sua duração em segundos

#### Scenario: Cena longa com movimento suave (teste automatizado)
- **WHEN** num projeto em `ken_burns` o Ollama fake devolve uma cena com `duracao_s: 10`
- **THEN** a cena é gravada com 10 s; num projeto em `movimento`, a mesma resposta é recusada e pedida de novo

### Requirement: Geração do enredo enfileirada
`POST /api/projetos/:id/gerar-enredo` SHALL criar o job da fase 1, com `referencia` `enredo:<projeto_id>:final`, e responder `202 { jobs: [{ id, referencia }] }`. O corpo MAY trazer `instrucao` (texto de até 1.000 caracteres), que SHALL entrar no prompt do plano como ajuste pedido pelo usuário. O job SHALL gravar o plano e SHALL NOT enfileirar episódios. Enquanto houver job de enredo pendente ou executando, a etapa `roteiro` SHALL ficar em `andamento`; com o último job em erro, em `erro` com `motivo`. Com plano e sem aprovação, SHALL ficar `pendente` com o motivo "Revise e aprove o plano para gerar o episódio 1.". Projeto inexistente SHALL dar 404.

#### Scenario: Enfileirar o enredo (teste automatizado)
- **WHEN** `POST /api/projetos/:id/gerar-enredo` é chamado com um Ollama fake válido
- **THEN** a resposta é 202 com um job de `referencia` `enredo:<id>:final`, e, quando ele conclui, o plano está gravado e não há cenas nem jobs de episódio

#### Scenario: Pipeline acompanha o enredo (teste automatizado)
- **WHEN** o job de enredo de um projeto está executando, e depois conclui sem aprovação
- **THEN** a etapa `roteiro` fica em `andamento` e depois `pendente` com o motivo da aprovação; se o job falhar, fica em `erro` com `motivo`

#### Scenario: Ajuste pedido pelo usuário (teste automatizado)
- **WHEN** o enredo é gerado com `instrucao` "Faça episódios mais curtos"
- **THEN** o prompt do plano contém a instrução; uma `instrucao` com mais de 1.000 caracteres dá 400

### Requirement: Elenco completo no plano
O prompt da fase 1 SHALL pedir, em `personagens`, todos os personagens que falam ou aparecem, cada um com `descricao_visual`, `genero` e `faixa_etaria` (`crianca`, `adulto` ou `idoso`), e, em `objetos` e `cenarios`, os objetos e lugares que aparecem em 2 ou mais cenas ou são importantes para o enredo, cada um com `descricao_visual` e `descricao_visual_en`. Os personagens novos dos blocos SHALL vir com a faixa também. O sync SHALL continuar só acrescentando: ficha que já existe não é sobrescrita.

#### Scenario: Prompt pede o elenco inteiro (teste automatizado)
- **WHEN** a fase 1 roda num projeto com a semente Bia já descrita
- **THEN** o prompt pede todos os personagens que falam ou aparecem, com visual e gênero, e a ficha da Bia não muda depois do sync

#### Scenario: Objetos e cenários do plano (teste automatizado)
- **WHEN** a fase 1 devolve o objeto "Ovo" e o cenário "Cabana do Léo", com visual nos dois idiomas
- **THEN** as duas fichas são criadas com o tipo certo, sem gênero nem voz, e uma segunda geração do plano não as sobrescreve

#### Scenario: Faixa etária pedida e gravada (teste automatizado)
- **WHEN** a fase 1 devolve o personagem "Léo" com `faixa_etaria: "crianca"` e o prompt do plano e o do bloco são montados
- **THEN** os dois prompts pedem `faixa_etaria`, e "Léo" é criado como criança

### Requirement: Personagens novos e presentes na fase 2
A resposta da fase 2 SHALL aceitar `personagens`, `objetos` e `cenarios` novos e, em cada cena, `presentes` (até 4 personagens e 2 objetos) e `cenario` (um nome). Personagens novos SHALL ser criados com visual e gênero e voz pela regra "Voz exclusiva e adequada do personagem"; objetos e cenários novos, com visual. A cena SHALL gravar em `presentes` e `cenario` só os nomes que existem nas fichas do tipo certo depois do sync, incluindo o falante quando ele é personagem.

#### Scenario: Falante inventado ganha ficha (teste automatizado)
- **WHEN** a fase 2 devolve a falante nova "Rosa" em `personagens`, com visual e gênero feminino, e uma cena com `presentes: ["Rosa", "Bia", "Zé"]`
- **THEN** Rosa é criada com visual, gênero e uma voz feminina, e a cena grava `presentes` como ["Rosa", "Bia"] (Zé não existe)

#### Scenario: Objeto e cenário na cena (teste automatizado)
- **WHEN** a fase 2 devolve o objeto novo "Ovo" e uma cena com `presentes: ["Léo", "Ovo"]` e `cenario: "Praia"`, sem ficha de "Praia"
- **THEN** o Ovo é criado como objeto, a cena grava `presentes` ["Léo", "Ovo"] e `cenario` nulo

### Requirement: Fala limpa ao gravar
A fala de cada cena SHALL passar por `limpar_rubrica` antes de ser gravada, tanto na fase 2 quanto na geração de uma fase só.

#### Scenario: Cena gravada sem rubrica (teste automatizado)
- **WHEN** o modelo devolve a fala "— Conheço, sim — respondeu a avó."
- **THEN** a cena é gravada com a fala "Conheço, sim."

### Requirement: Prompts da cena e fichas nos dois idiomas
O prompt do bloco SHALL pedir por cena `prompt_visual` (inglês, até 400, obrigatório no esquema), `prompt_visual_pt` (até 400) e o par opcional `prompt_movimento`/`prompt_movimento_pt` (até 200: o que se move e a câmera). As fases de personagens SHALL pedir `descricao_visual` e `descricao_visual_en`. O lado inglês que pareça português SHALL passar por `garantir_ingles` antes de gravar, e o hash de cada par SHALL ser gravado.

#### Scenario: Cena sem prompt visual é recusada (teste automatizado)
- **WHEN** o Ollama fake devolve uma cena sem `prompt_visual`
- **THEN** a validação falha e o job pede de novo pela regra de tentativas atual

#### Scenario: Inglês em português é traduzido antes de gravar (teste automatizado)
- **WHEN** o Ollama fake devolve a `descricao_visual_en` em português e, no pedido de tradução, o texto em inglês
- **THEN** o personagem é gravado com a tradução no lado inglês e a ficha em português como veio

#### Scenario: Pares gravados na cena (teste automatizado)
- **WHEN** o Ollama fake devolve os quatro campos numa cena
- **THEN** a cena gravada e a listagem trazem os quatro, com `traducao_desatualizada: false`

### Requirement: Contato com objetos e seres vivos no roteiro
O prompt das cenas SHALL pedir que, quando um personagem segura, carrega ou toca um objeto, o `prompt_visual` descreva as mãos e o contato de forma concreta. SHALL pedir também que um ser que nasce, fala ou age por conta própria seja personagem, e não objeto; o objeto de onde ele sai continua como objeto.

#### Scenario: Regras no prompt (teste automatizado)
- **WHEN** o prompt do plano e o do bloco são montados
- **THEN** os dois contêm a regra de descrever as mãos e o contato com o objeto e a regra de que um ser vivo que age é personagem

#### Scenario: Ovo nas mãos (verificação na tela)
- **WHEN** o episódio 1 de "As aventuras de Léo e o Dragão" é gerado de novo e a cena em que Léo leva o ovo para casa ganha imagem
- **THEN** o ovo aparece nas mãos do Léo, com a mesma aparência das outras cenas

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

### Requirement: Pacote aprovado nos prompts do episódio
O prompt de cada bloco de cenas SHALL trazer o título e a promessa do pacote aprovado do episódio, num trecho de até 400 caracteres. No primeiro bloco, SHALL pedir que a promessa seja apresentada dentro do tempo da promessa do formato da série, sem entregar a resposta; nos blocos do meio, que as cenas não se desviem dela; no último, que o episódio entregue o que foi prometido.

#### Scenario: Primeiro bloco (teste automatizado)
- **WHEN** o prompt do bloco 1 de 3 é montado com o título "O dia em que o rio sumiu", a promessa "Você vai entender por que um rio inteiro desapareceu em uma noite" e formato com `promessa_s` 25
- **THEN** o prompt contém o título, a promessa e o pedido de apresentá-la até 25 s, e não contém o pedido de entrega do último bloco

#### Scenario: Último bloco (teste automatizado)
- **WHEN** o prompt do bloco 3 de 3 é montado com o mesmo pacote
- **THEN** o prompt contém o título, a promessa e o pedido de entregar o que foi prometido

#### Scenario: Episódio de um bloco só (teste automatizado)
- **WHEN** o prompt do único bloco de um episódio é montado
- **THEN** o prompt contém o pedido de apresentar a promessa e o de entregá-la

### Requirement: Bloco de cenas só com pacote aprovado
A escrita de um bloco de cenas de um episódio sem pacote aprovado SHALL terminar em erro com mensagem e sugestão em pt-BR, sem chamar o Ollama e sem gravar cena.

#### Scenario: Bloco sem pacote aprovado (teste automatizado)
- **WHEN** o job de cenas roda para um episódio com pacote em rascunho
- **THEN** o job termina em erro em pt-BR citando o pacote, e o Ollama simulado não recebe pedido
