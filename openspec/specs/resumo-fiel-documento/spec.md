# resumo-fiel-documento Specification

## Purpose
Contar um documento (por exemplo, um livro num intervalo de páginas) só pelos fatos relevantes, com outras palavras e sem inventar: o app extrai os fatos com a página de origem, o usuário escolhe o nível e revisa a lista, os episódios saem dos fatos marcados e a narração é conferida contra o recorte.

## Requirements

### Requirement: Extração dos fatos
Com documento e `modo_documento` `"resumo"`, o job `extrair_fatos` SHALL ler o recorte em lotes de até 12.000 caracteres, com a página de cada parágrafo marcada no texto, levando o resumo acumulado e o elenco de um lote ao outro. Cada lote SHALL devolver fatos com `texto`, `pagina`, `importancia` (`essencial` | `relevante` | `detalhe`) e `personagens`. Os fatos SHALL ser gravados em `fatos_documento` só no fim, na ordem do texto, e SHALL substituir os fatos que não estão travados.

#### Scenario: Fatos com página (teste automatizado)
- **WHEN** um recorte das páginas 3 a 5 passa pelo job com um Ollama fake que devolve 4 fatos
- **THEN** ficam gravados 4 fatos em ordem, cada um com página entre 3 e 5, importância e personagens

#### Scenario: Cancelamento não grava (teste automatizado)
- **WHEN** o job é cancelado depois do primeiro de dois lotes
- **THEN** a lista de fatos anterior continua igual

Criar uma série com documento no modo `resumo` SHALL enfileirar a extração dos fatos, e não o enredo, e SHALL abrir a aba Plano; o enredo só sai do "Gerar episódios".

#### Scenario: Criação no Resumo fiel (teste automatizado)
- **WHEN** o wizard cria uma série com um PDF no Resumo fiel
- **THEN** o documento é enviado, a extração dos fatos é enfileirada, o enredo não é pedido e a tela abre o Plano

### Requirement: Validação dos fatos
Uma resposta de lote inválida ou com fato de página fora do lote SHALL ter uma única nova tentativa, com os erros no prompt; se falhar de novo, o job SHALL falhar sem gravar nada.

#### Scenario: Página fora do lote (teste automatizado)
- **WHEN** a primeira resposta traz um fato da página 9 num lote das páginas 3 a 5, e a segunda vem correta
- **THEN** o segundo prompt cita o erro da página, e os fatos gravados são os da segunda resposta

### Requirement: Nível de resumo
O `nivel_resumo` SHALL definir quais fatos não travados ficam marcados: `essencial` marca só os essenciais; `equilibrado` marca os essenciais e os relevantes; `detalhado` marca todos. A marcação SHALL acontecer ao terminar a extração e a cada troca do nível, sem chamar o Ollama.

#### Scenario: Troca do nível remarca (teste automatizado)
- **WHEN** há 2 fatos essenciais, 3 relevantes e 4 detalhes, e o nível muda de `equilibrado` para `essencial`
- **THEN** ficam marcados 2 fatos, e nenhum pedido vai ao Ollama

### Requirement: Revisão da lista de fatos
A API SHALL oferecer `GET /api/projetos/:id/fatos`, que devolve o nível, os fatos e a estimativa; `PUT /api/projetos/:id/fatos`, que recebe a marcação e a ordem dos fatos; e `POST /api/projetos/:id/fatos/juntar`, que junta dois fatos vizinhos num só (textos unidos, a página do primeiro, a maior importância e os personagens somados). Mudar um fato travado SHALL dar 409. Só a marcação, a ordem e a junção mudam um fato: o texto não é editável.

#### Scenario: Juntar dois fatos (teste automatizado)
- **WHEN** os fatos 2 (relevante, página 4) e 3 (essencial, página 5) são juntados
- **THEN** a lista tem um fato a menos, e o novo fato tem os dois textos, a página 4 e a importância essencial

#### Scenario: Fato travado (teste automatizado)
- **WHEN** um PUT desmarca um fato que pertence a um episódio que já tem cenas
- **THEN** a resposta é 409, e nada muda

### Requirement: Estimativa de episódios
A estimativa SHALL considerar 25 s de narração por fato marcado e `duracao_min × 60 / 25` fatos por episódio (arredondado para baixo, no mínimo 1), com `duracao_min` do formato da série. Ela SHALL devolver o número de fatos marcados, a duração total em minutos e o número de episódios (arredondado para cima).

#### Scenario: Estimativa (teste automatizado)
- **WHEN** há 30 fatos marcados e `duracao_min` 5 no formato da série
- **THEN** a estimativa traz 30 fatos, 12,5 minutos e 3 episódios (12 fatos por episódio)

### Requirement: Episódios a partir dos fatos
No modo `resumo`, o `gerar_enredo` SHALL exigir fatos marcados (sem eles, 409 com a sugestão de extrair os fatos). Ele SHALL dividir os fatos marcados em episódios na ordem da lista, com o número de fatos por episódio da estimativa, e cada episódio em blocos de até 4 fatos. Uma chamada ao Ollama SHALL dar título e resumo a cada episódio e o enredo geral. Cada episódio SHALL gravar em `texto_fonte` o texto das páginas dos seus fatos e, em `pagina_inicio` e `pagina_fim`, a menor e a maior delas.

#### Scenario: Divisão pelos fatos (teste automatizado)
- **WHEN** há 14 fatos marcados e 12 fatos por episódio
- **THEN** saem 2 episódios, com 12 e 2 fatos, o primeiro com 3 blocos de até 4 fatos

#### Scenario: Sem fatos marcados (teste automatizado)
- **WHEN** o plano de um projeto em modo resumo sem fatos marcados é pedido
- **THEN** a resposta é 409 com a sugestão de extrair os fatos

### Requirement: Narração dos fatos
No modo `resumo`, o prompt da fase 2 de cada bloco SHALL listar os fatos do bloco, pedir que eles sejam recontados com outras palavras, na ordem, sem acrescentar nomes, números, datas nem acontecimentos que não estejam no trecho, e SHALL levar o trecho das páginas dos fatos como fonte, avisando que ele não deve ser narrado por inteiro.

#### Scenario: Prompt do resumo fiel (teste automatizado)
- **WHEN** o bloco 1 de um episódio em modo resumo é gerado com um Ollama fake
- **THEN** o prompt contém os fatos do bloco, o trecho das páginas e as instruções de recontar sem inventar e de não narrar o trecho inteiro

Toda cena do narrador SHALL ter fala. Cena do narrador com `texto_fala` vazio SHALL provocar uma nova tentativa, que pede a narração; se ainda vier vazia, a cena SHALL narrar a própria descrição. Se a nova tentativa vier fora do esquema e a primeira era válida, o bloco SHALL ser gravado com a primeira.

#### Scenario: Narrador sem fala é pedido de novo (teste automatizado)
- **WHEN** a primeira resposta traz uma cena do narrador com fala vazia e a segunda narra todas
- **THEN** o segundo prompt pede a narração das cenas do narrador, e as cenas gravadas são as da segunda resposta

#### Scenario: Narrador ainda sem fala (teste automatizado)
- **WHEN** as duas respostas trazem a mesma cena do narrador sem fala
- **THEN** a cena é gravada com a própria descrição como fala

#### Scenario: Nova tentativa inválida (teste automatizado)
- **WHEN** a primeira resposta é válida com um narrador sem fala e a segunda vem fora do esquema
- **THEN** o bloco é gravado com a primeira resposta, com a descrição na cena sem fala

### Requirement: Conferência invertida
No modo `resumo`, depois de cada bloco o servidor SHALL extrair das falas os nomes próprios (palavras com inicial maiúscula fora do começo da frase) e os números escritos com algarismos, e SHALL conferir se cada um aparece no recorte do projeto, comparando sem diferenças de maiúsculas e de acentos. Os termos sem fonte SHALL provocar uma nova tentativa, que os lista. Se ainda sobrar algum, o bloco SHALL ser gravado e o episódio SHALL somar os termos em `termos_sem_fonte`.

#### Scenario: Nome inventado é pedido de novo (teste automatizado)
- **WHEN** a primeira resposta cita "Jerusalém", ausente do recorte, e a segunda não cita
- **THEN** o segundo prompt lista "Jerusalém", e as cenas gravadas são as da segunda resposta

#### Scenario: Termo sem fonte depois da nova tentativa (teste automatizado)
- **WHEN** as duas respostas citam o número "40", ausente do recorte
- **THEN** o bloco é gravado, e a listagem de episódios traz `termos_sem_fonte` 1 para aquele episódio

#### Scenario: Resumo sem invenção passa direto (teste automatizado)
- **WHEN** a resposta reconta os fatos usando só nomes do recorte
- **THEN** não há nova tentativa

### Requirement: Fatos travados depois de gerar
Os fatos de um episódio que já tem cenas SHALL ficar travados. Gerar os episódios de novo SHALL manter os episódios com cenas e os seus fatos, e SHALL redistribuir só os fatos marcados que vêm depois do último fato travado, em episódios numerados a partir do seguinte.

#### Scenario: Redistribuição depois do episódio gerado (teste automatizado)
- **WHEN** o episódio 1 tem cenas, o usuário desmarca 3 fatos do episódio 2 e gera os episódios de novo
- **THEN** o episódio 1 e as suas cenas continuam iguais, e os episódios a partir do 2 são refeitos sem os 3 fatos

### Requirement: Tela dos fatos
A aba Plano de um projeto em modo resumo SHALL mostrar o botão "Extrair fatos" enquanto não houver fatos. Com fatos, SHALL mostrar o seletor de nível, a estimativa, a lista de fatos (marcação, página, importância, setas de ordem e "Juntar com o próximo", com os fatos travados sem controles) e o botão "Gerar episódios", que só fica ativo com pelo menos 1 fato marcado. Os episódios com termos sem fonte SHALL mostrar um aviso.

#### Scenario: Revisar e gerar (verificação na tela)
- **WHEN** o usuário cria um projeto com a bíblia nas páginas 1 a 3, extrai os fatos, troca o nível para Essencial, tira um fato e clica em "Gerar episódios"
- **THEN** a estimativa acompanha cada mudança, e os episódios gerados contam só os fatos marcados, com outras palavras e sem o trecho inteiro
