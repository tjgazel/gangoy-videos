# pacote-episodio Specification

## Purpose
Definir o pacote de publicação de cada episódio (variações de título, promessa do vídeo, capa, descrição e tags): como a IA local o gera, como o usuário o aprova antes do roteiro e como a capa é composta com a marca do canal.

## ADDED Requirements

### Requirement: Pacote do episódio
Cada episódio SHALL ter no máximo um pacote, com as variações de título (até 5), o título escolhido, a promessa, o conceito, o texto e o prompt da capa, a descrição e as tags. `GET /api/projetos/:id/episodios/:n/pacote` SHALL responder 200 com `estado` (`sem`, `rascunho` ou `aprovado`), `pacote` (nulo no estado `sem`), `capa` (`existe`, `desatualizada`), `roteiro_desatualizado` e `exemplos`. Episódio inexistente SHALL dar 404.

#### Scenario: Episódio sem pacote (teste automatizado)
- **WHEN** o cliente pede o pacote de um episódio que nunca teve um
- **THEN** a resposta é 200 com `estado` `sem`, `pacote` nulo e `capa.existe` falso

#### Scenario: Episódio inexistente (teste automatizado)
- **WHEN** o cliente pede o pacote do episódio 9 de uma série com 3 episódios
- **THEN** a resposta é 404 com mensagem em pt-BR

### Requirement: Pacote apagado com o episódio
Apagar o episódio (plano novo, edição da lista de episódios ou replanejamento) SHALL apagar o pacote dele. Editar só o resumo ou os momentos de um episódio SHALL manter o pacote.

#### Scenario: Plano novo apaga os pacotes (teste automatizado)
- **WHEN** uma série com pacote aprovado no episódio 1 gera o plano outra vez
- **THEN** o episódio 1 novo não tem pacote

#### Scenario: Resumo editado mantém o pacote (teste automatizado)
- **WHEN** o plano é salvo com outro resumo para o episódio 1, sem mudar a lista de episódios
- **THEN** o pacote do episódio 1 continua igual

### Requirement: Pedido de geração do pacote
`POST /api/projetos/:id/episodios/:n/pacote/gerar`, com `instrucao` opcional, SHALL enfileirar o job `gerar_pacote` e responder `202 { jobs }`. Plano não aprovado SHALL dar 409; job de pacote pendente ou executando para o mesmo episódio, 409. A instrução SHALL entrar no prompt como ajuste pedido pelo usuário.

#### Scenario: Plano não aprovado (teste automatizado)
- **WHEN** o cliente pede a geração do pacote com o plano ainda não aprovado
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

#### Scenario: Pedido repetido (teste automatizado)
- **WHEN** o cliente pede a geração duas vezes seguidas para o mesmo episódio, com o primeiro job ainda pendente
- **THEN** o primeiro pedido responde 202 e o segundo, 409

### Requirement: Conteúdo gerado do pacote
O job `gerar_pacote` SHALL pedir ao modelo de IA do sistema, a partir do resumo e dos momentos do episódio, do formato da série e do idioma e público do canal, exatamente 5 títulos diferentes de 10 a 70 caracteres, a promessa (até 200 caracteres), o conceito da capa (até 300), o texto da capa (até 28) e o prompt da imagem em inglês. SHALL gravar o pacote como rascunho, sem título escolhido. Títulos, promessa e texto da capa SHALL sair no idioma do canal.

#### Scenario: Pacote gerado (teste automatizado)
- **WHEN** o job roda para o episódio 1 de uma série com plano aprovado e o Ollama simulado devolve um JSON válido
- **THEN** o pacote fica em `rascunho`, com 5 títulos, promessa e os três campos da capa, e `titulo` nulo

#### Scenario: Prompt com o episódio e o formato (teste automatizado)
- **WHEN** o prompt é montado para um episódio de uma série num canal `en` com formato de gancho "fato chocante em uma frase"
- **THEN** o prompt contém o resumo e os momentos do episódio, o gancho do formato, o pedido de títulos em inglês e os títulos dos episódios anteriores

### Requirement: Gerar de novo sobre pacote aprovado
Gerar o pacote de novo sobre um pacote aprovado SHALL desfazer a aprovação e trocar os títulos, a promessa e os campos da capa, mantendo a descrição, as tags e a imagem de fundo da capa. O título do episódio SHALL continuar o que estava até a nova aprovação.

#### Scenario: Gerar de novo desfaz a aprovação (teste automatizado)
- **WHEN** o job roda para um episódio com pacote aprovado e descrição gravada
- **THEN** o pacote volta a `rascunho` com os títulos novos, a descrição continua e o título do episódio não muda

### Requirement: Nova tentativa na geração do pacote
Resposta que não passa na validação SHALL gerar uma única nova tentativa, com o motivo da recusa no prompt. Falhando de novo, o job SHALL terminar em erro com mensagem e sugestão em pt-BR, sem alterar o pacote existente.

#### Scenario: Segunda resposta válida (teste automatizado)
- **WHEN** a primeira resposta traz 3 títulos e a segunda traz 5
- **THEN** o segundo pedido cita o motivo da recusa e o pacote é gravado com os 5 títulos

#### Scenario: Duas respostas inválidas (teste automatizado)
- **WHEN** as duas respostas trazem um título de 120 caracteres
- **THEN** o job termina em erro em pt-BR e o pacote anterior continua igual

### Requirement: Exemplos das referências estudadas
A geração do pacote SHALL usar como exemplos de estilo as referências estudadas ligadas ao canal da série e as referências do formato de origem da série, sem repetir: até 8 títulos de vídeo, os de mais views, e até 3 ganchos das fichas. O prompt SHALL dizer que são exemplos e que não devem ser copiados. Os mesmos títulos SHALL vir em `exemplos` no `GET` do pacote. Sem referências, o prompt SHALL seguir sem o bloco de exemplos e `exemplos.titulos` SHALL vir vazio.

#### Scenario: Títulos de mais views (teste automatizado)
- **WHEN** o canal da série tem uma referência com 12 vídeos de views diferentes e o formato de origem aponta para a mesma referência
- **THEN** os exemplos trazem 8 títulos, os de mais views, sem repetição

#### Scenario: Sem referências (teste automatizado)
- **WHEN** o canal não tem referência ligada e o formato de origem é um pronto
- **THEN** o prompt não tem o bloco de exemplos e `exemplos.titulos` vem vazio

### Requirement: Edição do pacote
`PUT /api/projetos/:id/episodios/:n/pacote` SHALL aceitar qualquer subconjunto de `titulos`, `titulo`, `promessa`, `capa_conceito`, `capa_texto`, `capa_prompt`, `descricao` e `tags`, a qualquer momento, sem desfazer a aprovação, e criar o pacote como rascunho quando ele não existe. Um `titulo` fora das variações SHALL entrar na lista.

#### Scenario: Título escrito à mão (teste automatizado)
- **WHEN** o cliente envia um `titulo` que não está nas variações de um pacote em rascunho
- **THEN** o título é gravado, entra na lista de variações e o pacote continua em `rascunho`

#### Scenario: Pacote criado pela edição (teste automatizado)
- **WHEN** o cliente envia só a `promessa` para um episódio sem pacote
- **THEN** o pacote passa a existir em `rascunho` com essa promessa

### Requirement: Limites dos campos do pacote
A edição do pacote SHALL recusar com 400, sem gravar nada: campo desconhecido, `titulo` com mais de 100 caracteres, `capa_texto` com mais de 28, `descricao` com mais de 5.000 e tags que somem mais de 500 caracteres contando as vírgulas. `titulo` nulo ou vazio num pacote aprovado SHALL dar 409.

#### Scenario: Título longo (teste automatizado)
- **WHEN** o cliente envia um `titulo` de 101 caracteres
- **THEN** a resposta é 400 e o pacote não muda

#### Scenario: Título apagado de pacote aprovado (teste automatizado)
- **WHEN** o cliente envia `titulo` nulo para um pacote aprovado
- **THEN** a resposta é 409 e o pacote continua aprovado com o título anterior

### Requirement: Aprovação do pacote
`POST /api/projetos/:id/episodios/:n/pacote/aprovar` SHALL exigir título escolhido, promessa, conceito e texto da capa preenchidos (senão 422, dizendo o que falta), gravar a aprovação e responder 200 com o pacote e `jobs`. A imagem da capa SHALL NOT ser exigida. Aprovar um pacote já aprovado SHALL responder 200 sem criar job.

#### Scenario: Falta o título (teste automatizado)
- **WHEN** o cliente aprova um pacote sem título escolhido
- **THEN** a resposta é 422 citando o título, e o pacote continua em `rascunho`

#### Scenario: Aprovar sem imagem de capa (teste automatizado)
- **WHEN** o cliente aprova um pacote com título, promessa, conceito e texto da capa, sem capa gerada
- **THEN** a resposta é 200 e o estado vira `aprovado`

### Requirement: Aprovação do pacote escreve o roteiro
Se o episódio não tem cenas, o plano está aprovado e o episódio anterior está concluído (ou é o primeiro), aprovar o pacote SHALL enfileirar só o bloco 1 das cenas do episódio e devolver o job em `jobs`. Nos demais casos, `jobs` SHALL vir vazio e nenhuma cena SHALL ser apagada.

#### Scenario: Aprovar escreve o roteiro (teste automatizado)
- **WHEN** o pacote do episódio 1, com título, promessa e capa preenchidos, é aprovado numa série com plano aprovado e sem cenas
- **THEN** o estado vira `aprovado` e a resposta traz o job do bloco 1 do episódio 1

#### Scenario: Anterior não concluído (teste automatizado)
- **WHEN** o pacote do episódio 2 é aprovado e o episódio 1 não está concluído
- **THEN** o estado vira `aprovado` e `jobs` vem vazio

#### Scenario: Episódio que já tem cenas (teste automatizado)
- **WHEN** o pacote de um episódio com cenas é aprovado de novo depois de gerado outra vez
- **THEN** `jobs` vem vazio e as cenas continuam

### Requirement: Título do episódio igual ao do pacote aprovado
Com pacote aprovado, o título do episódio SHALL ser o título do pacote: aprovar e editar o título do pacote aprovado SHALL gravá-lo no episódio, e editar pelo plano (`PUT /api/projetos/:id/plano`) o título de um episódio com pacote aprovado SHALL gravá-lo também no pacote. Pacote em rascunho SHALL NOT mudar o título do episódio.

#### Scenario: Aprovação troca o título do episódio (teste automatizado)
- **WHEN** um episódio com título "Episódio 1" tem o pacote aprovado com o título "O dia em que o rio sumiu"
- **THEN** a listagem de episódios traz "O dia em que o rio sumiu"

#### Scenario: Título editado pelo plano (teste automatizado)
- **WHEN** o plano é salvo com outro título para um episódio de pacote aprovado
- **THEN** o pacote passa a ter esse título, que também aparece nas variações

### Requirement: Roteiro desatualizado em relação ao pacote
O app SHALL guardar, ao gravar o bloco 1 das cenas de um episódio, com que título e promessa ele foi escrito. `roteiro_desatualizado` SHALL ser verdadeiro quando o episódio tem cenas e o título ou a promessa do pacote mudaram desde então, e falso nos demais casos.

#### Scenario: Promessa mudou depois das cenas (teste automatizado)
- **WHEN** as cenas do episódio 1 foram escritas e a promessa do pacote é editada
- **THEN** o `GET` do pacote traz `roteiro_desatualizado` verdadeiro, e volta a falso quando o episódio é gerado de novo

### Requirement: Pedido da capa
`POST /api/projetos/:id/episodios/:n/pacote/capa` SHALL enfileirar a capa e responder `202 { jobs }`. Com `modo` `imagem`, o app SHALL gerar a imagem de fundo e compor a capa; com `nova_versao`, SHALL usar outra semente. Com `modo` `texto`, SHALL só recompor sobre o fundo existente (sem fundo, 409). Pacote sem prompt ou sem texto da capa SHALL dar 409; job de capa ativo para o mesmo episódio, 409.

#### Scenario: Só o texto (teste automatizado)
- **WHEN** o texto da capa muda e o cliente pede `modo` `texto`
- **THEN** o job não chama o ComfyUI e grava a capa nova sobre o mesmo fundo

#### Scenario: Outra versão (teste automatizado)
- **WHEN** o cliente pede `modo` `imagem` com `nova_versao` duas vezes
- **THEN** os dois pedidos ao ComfyUI levam sementes diferentes

#### Scenario: Texto sem fundo (teste automatizado)
- **WHEN** o cliente pede `modo` `texto` para um episódio sem imagem de fundo
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

### Requirement: Capa composta com a marca do canal
A imagem de fundo SHALL ser gerada no ComfyUI local, em 1280×720, sem texto, a partir do prompt da capa e do estilo visual da série. A capa composta SHALL ser um JPEG de 1280×720 de até 2 MB na pasta do projeto, com o texto da capa na fonte dos títulos e nas cores da marca do canal e o logo, quando existe.

#### Scenario: Capa gerada (teste automatizado)
- **WHEN** o job de capa roda com o ComfyUI e o render simulados
- **THEN** o fundo e a capa são gravados na pasta do episódio, o pedido ao ComfyUI é de 1280×720 e a composição recebe o texto e a marca do canal

#### Scenario: Marca na capa (verificação na tela)
- **WHEN** o usuário gera a capa de um episódio num canal com fonte Bebas Neue e cor de destaque amarela
- **THEN** a capa mostra o texto curto em Bebas Neue, com a palavra de destaque em amarelo, legível sobre a imagem

### Requirement: Capa desatualizada
`capa.existe` SHALL ser verdadeiro quando o arquivo da capa composta existe. `capa.desatualizada` SHALL ser verdadeiro quando o texto da capa, o prompt da capa ou a marca do canal mudam depois da composição, e voltar a falso quando a capa é composta de novo.

#### Scenario: Texto mudou (teste automatizado)
- **WHEN** a capa foi composta e o texto da capa é editado
- **THEN** o `GET` traz `capa.existe` verdadeiro e `capa.desatualizada` verdadeiro, e depois do pedido com `modo` `texto` traz `capa.desatualizada` falso

#### Scenario: Marca mudou (teste automatizado)
- **WHEN** a capa foi composta e a cor de destaque do canal muda
- **THEN** o `GET` traz `capa.desatualizada` verdadeiro

### Requirement: Descrição e tags depois do roteiro
`POST /api/projetos/:id/episodios/:n/pacote/descricao` SHALL enfileirar o job `gerar_descricao` e responder `202 { jobs }`; episódio sem cenas ou sem pacote aprovado SHALL dar 409. O job SHALL pedir ao modelo de IA do sistema, a partir do título, da promessa, do resumo e das falas do episódio, a descrição (até 1.500 caracteres, no idioma do canal) e de 5 a 15 tags, com uma nova tentativa na resposta inválida.

#### Scenario: Descrição gerada (teste automatizado)
- **WHEN** o job roda para um episódio com cenas e o Ollama simulado devolve descrição e 8 tags
- **THEN** o pacote guarda a descrição e as 8 tags, e o prompt continha o título, a promessa e falas do episódio

#### Scenario: Episódio sem cenas (teste automatizado)
- **WHEN** o cliente pede a descrição de um episódio sem cenas
- **THEN** a resposta é 409 com mensagem em pt-BR, e nenhum job é criado

### Requirement: Tags aparadas
Antes de gravar as tags geradas, o app SHALL tirar `#` e tags repetidas (sem diferenciar maiúsculas), cortar cada tag em 30 caracteres e descartar as últimas até a soma caber em 500 caracteres contando as vírgulas.

#### Scenario: Tags aparadas (teste automatizado)
- **WHEN** a resposta traz "#Mistério", "mistério" e tags que somam 620 caracteres
- **THEN** fica uma só "Mistério", sem `#`, e a soma das tags gravadas não passa de 500 caracteres
