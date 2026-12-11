# formatos-serie Specification

## Purpose
Biblioteca global de formatos de série (molde do roteiro, tipo de fala, tom, lições e estilo de cena), com modelos prontos, geração a partir de referências estudadas e edição com a origem de cada campo.

## Requirements

### Requirement: Biblioteca global de formatos
A API SHALL permitir listar, ler, criar, atualizar e apagar formatos em `/api/formatos`, numa biblioteca única para todos os canais. Cada formato SHALL ter `id`, `nome`, `descricao`, `origem` (`pronto`, `referencias`, `zero` ou `copia`), `referencias_ids`, `dados`, `origem_campos`, `criado_em` e `atualizado_em`. A listagem SHALL trazer os prontos primeiro e depois os da biblioteca. Formato inexistente SHALL dar 404 com mensagem em pt-BR.

#### Scenario: Ciclo do formato (teste automatizado)
- **WHEN** um formato é criado do zero, lido, atualizado com outro nome e apagado
- **THEN** ele aparece na listagem depois dos três prontos, a leitura traz o nome novo e, depois de apagado, a leitura dá 404

### Requirement: Modelos prontos só leitura
O sistema SHALL oferecer três formatos prontos, com os ids fixos `pronto:ficcao` (Ficção com personagens), `pronto:documental` (Documental narrado) e `pronto:lista` (Lista/Top N), sempre presentes, mesmo num banco novo, com `origem` `pronto` e todos os campos com origem `pronto`. Atualizar ou apagar um pronto SHALL dar 409. `POST /api/formatos/:id/duplicar` SHALL criar na biblioteca uma cópia de qualquer formato, com `origem` `copia`.

#### Scenario: Valores dos prontos (teste automatizado)
- **WHEN** a listagem é lida num banco novo
- **THEN** Ficção traz `dialogo`, corpo `livre`, 150 ppm e 5 min; Documental traz `so_narrador`, `cronologia`, 155 ppm e 8 min; Lista traz `so_narrador`, `lista`, 160 ppm e 8 min; os três com `promessa_s` 25

#### Scenario: Pronto não se edita (teste automatizado)
- **WHEN** um `PUT` ou `DELETE` é feito em `pronto:ficcao`
- **THEN** a resposta é 409 com mensagem em pt-BR, e o pronto continua igual

#### Scenario: Duplicar um pronto (teste automatizado)
- **WHEN** `pronto:documental` é duplicado
- **THEN** surge um formato novo com `origem` `copia` e os mesmos `dados`, que aceita `PUT`

### Requirement: Conteúdo do formato validado
Os `dados` do formato SHALL ser validados de forma estrita, sem campos desconhecidos: `forma` (`gancho` e `fechamento` até 200 caracteres, `promessa_s` de 5 a 60, `ppm` de 100 a 200, `duracao_min` de 3 a 10), `corpo` (`tipo` `livre`, `lista`, `cronologia` ou `misterio`, `orientacao` até 300), `falas` (`dialogo` ou `so_narrador`), `tom` (até 200), `licoes` (até 5 textos de até 160) e `estilo_cena`. Dados inválidos SHALL dar 400 citando o campo.

#### Scenario: Faixa fora do limite (teste automatizado)
- **WHEN** um formato é gravado com `forma.ppm` 220 ou `forma.duracao_min` 2
- **THEN** a resposta é 400 no formato de erro padrão, citando o campo

#### Scenario: Campo desconhecido (teste automatizado)
- **WHEN** os `dados` trazem `forma.velocidade`
- **THEN** a resposta é 400, e nada é gravado

### Requirement: Estilo de cena guardado
`estilo_cena` SHALL ter `proporcao_grafico` (0 a 0,5), `proporcao_video_ia` (0 a 0,3), `graficos` (subconjunto de `cartela`, `numero`, `citacao` e `lista`), `clima_musica` (até 160) e `efeitos` (`nenhum`, `poucos` ou `frequentes`). Ele SHALL ser gravado e editável, sem efeito na geração nesta versão.

#### Scenario: Estilo gravado (teste automatizado)
- **WHEN** um formato é gravado com `graficos` ["cartela", "numero"] e `efeitos` `poucos`
- **THEN** a leitura devolve os mesmos valores; com `graficos` ["mapa"], a resposta é 400

### Requirement: Origem por campo
`origem_campos` SHALL mapear o caminho de cada campo (por exemplo `forma.ppm`) para `pronto`, `medido`, `ia` ou `voce`. Ao atualizar um formato, todo campo com valor diferente do gravado SHALL passar a ter origem `voce`; os demais mantêm a origem.

#### Scenario: Campo editado vira "você" (teste automatizado)
- **WHEN** num formato gerado de referências o `PUT` muda só `forma.ppm`
- **THEN** `forma.ppm` passa a ter origem `voce`, e `forma.duracao_min` continua `medido`

### Requirement: Formato a partir de referências
`POST /api/formatos/gerar` SHALL receber de 1 a 3 ids de referência da Biblioteca com ficha (canal com ficha do canal ou vídeo com ficha, cadastrada à mão ou pelo Radar), enfileirar o job `gerar_formato` e responder 202. Referência sem ficha, inexistente ou fora de 1 a 3 SHALL dar 400 sem criar job. O formato SHALL ser gravado com `origem` `referencias` e os ids em `referencias_ids`.

#### Scenario: Referência sem ficha (teste automatizado)
- **WHEN** o pedido traz um canal ainda sem ficha do canal, ou 4 referências
- **THEN** a resposta é 400 com mensagem em pt-BR, e nenhum job é criado

#### Scenario: Referência estudada pelo Radar (teste automatizado)
- **WHEN** o pedido traz uma referência com ficha do canal criada a partir de um candidato do Radar
- **THEN** a resposta é 202 e o job `gerar_formato` é enfileirado

### Requirement: Medidas das referências sem IA
O job SHALL calcular sem IA, com origem `medido`: `ppm` = média das palavras por minuto das fichas, `duracao_min` = média das durações arredondada e limitada a 3-10, e `promessa_s` = média do tempo da primeira virada das fichas de vídeo, limitada a 5-60. Os demais campos SHALL vir do Ollama, com origem `ia`.

#### Scenario: Medidas calculadas (teste automatizado)
- **WHEN** duas fichas de vídeo têm 140 e 160 palavras por minuto, 600 s e 780 s de duração e primeira virada em 20 s e 30 s, e o Ollama fake devolve o resto válido
- **THEN** o formato gravado tem `ppm` 150, `duracao_min` 10 (11,5 limitado), `promessa_s` 25, os três com origem `medido`, e o gancho com origem `ia`

### Requirement: Nova tentativa na geração do formato
A resposta do Ollama SHALL ser validada pela mesma regra do conteúdo do formato. Quando falhar, o job SHALL pedir de novo uma única vez, com os erros no prompt; falhando de novo, SHALL terminar em `erro` com `mensagem` em pt-BR, sem gravar formato.

#### Scenario: Segunda resposta inválida (teste automatizado)
- **WHEN** o Ollama fake devolve duas vezes `corpo.tipo` "novela"
- **THEN** o segundo prompt cita o erro, o job termina em `erro` e nenhum formato é criado

### Requirement: Apagar formato sem afetar séries
Apagar um formato da biblioteca SHALL manter intactas as séries que o copiaram, que passam a ter `formato_origem_id` nulo. Atualizar um formato SHALL NOT alterar a cópia de nenhuma série.

#### Scenario: Série mantém a cópia (teste automatizado)
- **WHEN** uma série foi criada a partir de um formato que depois é editado e apagado
- **THEN** a série continua com os mesmos `formato.dados`, e `formato_origem_id` fica nulo

### Requirement: Tela Formatos
A tela Formatos (`/formatos`) SHALL listar os prontos e os da biblioteca e ter "Novo" com três caminhos: duplicar um pronto, gerar de referências (seletor de 1 a 3 com ficha, ou o link para a Biblioteca se não houver) e do zero (com os valores de Ficção). O editor SHALL ter as seções Forma, Corpo, Falas, Tom e lições e Estilo de cena (com o selo "usado a partir da tipos-de-cena"), com o selo de origem em cada campo. Apagar SHALL pedir confirmação dizendo que as séries não mudam.

#### Scenario: Novo do zero (teste automatizado)
- **WHEN** o usuário escolhe "Novo" › "Do zero"
- **THEN** o editor abre com os valores de Ficção, e salvar cria um formato com `origem` `zero` e os campos com origem `voce`

#### Scenario: Sem referência com ficha (teste automatizado)
- **WHEN** o usuário escolhe "Novo" › "De referências" e nenhuma referência tem ficha
- **THEN** o diálogo mostra o aviso com o link para `/descobrir/biblioteca`, e "Gerar" fica desabilitado

#### Scenario: Pronto sem edição na tela (teste automatizado)
- **WHEN** o usuário abre um pronto
- **THEN** os campos ficam só leitura, sem "Apagar", e "Duplicar" cria a cópia e abre o editor dela

#### Scenario: Editor com origens (verificação na tela)
- **WHEN** o usuário gera um formato a partir de dois vídeos estudados e abre o editor
- **THEN** ppm, duração e promessa mostram o selo "medido", os textos mostram "IA", a seção Estilo de cena traz o selo "usado a partir da tipos-de-cena" e, ao editar o ppm, o selo dele vira "você"

#### Scenario: Apagar com confirmação (verificação na tela)
- **WHEN** o usuário apaga um formato usado por uma série
- **THEN** a confirmação diz que as séries não mudam e, confirmada, o formato some da lista e a série continua com o formato dela
