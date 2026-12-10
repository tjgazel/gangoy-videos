# Design

## Decisões

**D1 · `modo_documento` no lugar de `seguir_documento`.** A migration 040 cria `projetos.modo_documento` (`TEXT NOT NULL DEFAULT 'resumo'`) e `projetos.nivel_resumo` (`TEXT NOT NULL DEFAULT 'equilibrado'`) e preenche o modo a partir de `seguir_documento` (1 vira `integral`, 0 vira `inspiracao`). A coluna antiga fica no banco, sem uso, porque o SQLite não remove coluna com segurança dentro das migrations deste projeto. No código, `seguir_documento` some dos contratos, de `projetos.ts`, de `enredo.ts` e das telas. Onde a regra antiga dizia "seguir_documento ligado", agora vale `modo_documento === 'integral'`.
*Descartado:* manter o booleano e acrescentar um `resumo` à parte, porque isso criaria uma combinação sem sentido (resumo com `seguir_documento` desligado).

**D2 · Tabela `fatos_documento`.** Colunas: `id`, `projeto_id`, `ordem`, `texto`, `pagina`, `importancia`, `personagens` (JSON), `selecionado` (0/1) e `episodio` (NULL até gerar). O fato está travado quando o seu `episodio` tem cenas. A consulta faz um JOIN com `cenas`, sem coluna própria. Os fatos ficam ligados ao projeto com `ON DELETE CASCADE`.

**D3 · Extração em lotes, com páginas marcadas.** O job reaproveita `ler_paginas_do_recorte` e `dividir_em_lotes`, com as partes cortadas **por página**, para que cada lote tenha páginas inteiras. Cada parágrafo entra no prompt prefixado com `[p. N]`. O resumo acumulado (até 3.000 caracteres) e o elenco passam de um lote ao outro, como na leitura de hoje (D7 e D8 da change anterior). A página de cada fato é validada contra as páginas do lote. O modelo é o do projeto, e o job tem a mesma prioridade do `gerar_enredo`.
*Descartado:* extrair os fatos dentro do próprio `gerar_enredo`, porque o usuário precisa revisar a lista antes de dividir os episódios.

**D4 · 25 s por fato.** Uma frase de fato recontada dá cerca de 2 a 3 falas curtas, e a 145 palavras por minuto isso fica entre 20 e 30 s. Com `max_min_episodio` 5, cabem 12 fatos por episódio. A constante `SEGUNDOS_POR_FATO` fica num só lugar e será ajustada depois do teste real.
*Descartado:* a duração total como controle (opção B), que o usuário descartou para não cortar fatos essenciais num trecho denso.

**D5 · Blocos de até 4 fatos.** Isso dá cerca de 100 s, perto dos 900 caracteres (cerca de 1,5 min) dos blocos de hoje. Assim, `duracao_do_bloco` e o teto de cenas continuam valendo sem mudança. O `episodios.blocos` grava, para cada bloco, uma string com um fato por linha no formato `[p. N] texto do fato`. A fase 2 tira dali os fatos e as páginas que vão como fonte. Na redistribuição (D9), o enredo do projeto só é reescrito quando nenhum episódio tem cenas.

**D6 · Título e resumo dos episódios numa só chamada.** Os fatos são curtos. Um pedido leva a lista de fatos dividida por episódio e devolve o título e o resumo de cada episódio, o enredo, os personagens novos (com a mesma regra do elenco do lote) e o resumo acumulado. Acima de 12.000 caracteres, os episódios seguem em lotes, como em D3.

**D7 · `texto_fonte` vem das páginas dos fatos.** O texto do episódio passa a ser o das páginas entre a menor e a maior página dos seus fatos. A fase 2 recebe só o trecho das páginas dos fatos do bloco, como fonte, para não estourar o contexto.

**D8 · Conferência invertida por heurística.** Ela olha duas coisas:
- **nomes:** palavras com inicial maiúscula que não estão no começo da frase (depois de `.`, `!`, `?` ou de travessão de diálogo);
- **números:** sequências de algarismos.

Cada termo é procurado, já normalizado (sem acento, em minúsculas, com as mesmas regras do `normalizar` de `documento.ts`), no **recorte inteiro**, nos nomes do elenco e no título do projeto. O recorte inteiro entra porque o fato de um bloco pode citar um nome que aparece em outra página. Números escritos por extenso ficam de fora.
*Descartado:* um segundo pedido ao LLM como juiz, que dobraria o tempo de cada bloco e também erra; e comparação por embeddings, que exigiria um modelo a mais.

**D9 · Travamento e redistribuição.** O "Gerar episódios" apaga só os episódios **sem cenas** a partir do primeiro episódio sem cenas que vem depois do último com cenas, e os fatos voltam a `episodio = NULL`. Em seguida, divide os fatos marcados que ainda não têm episódio e vêm depois do último fato travado. Episódios com cenas, as suas cenas e `plano_aprovado_em` não mudam. Se nada tem cenas, o resultado é o mesmo de gerar do zero, que também zera a aprovação do plano.

**D10 · Junção.** A junção só vale entre fatos vizinhos, porque juntar fatos distantes embaralharia a ordem do texto. Os textos são unidos com espaço, fica a página do primeiro e a maior importância (`essencial` > `relevante` > `detalhe`), os personagens são somados sem repetir, e o fato fica marcado se um dos dois estava. O PUT da lista recebe `{ fatos: [{ id, selecionado }] }` na ordem nova e recusa ids que faltam ou sobram.

**D11 · Fluxo na aba Plano.** No modo resumo, "Gerar plano" vira duas etapas:
- **"Extrair fatos"** chama `POST /api/projetos/:id/fatos/extrair` e enfileira o `extrair_fatos`;
- **"Gerar episódios"** enfileira o `gerar_enredo` de sempre, que no modo resumo usa os fatos.

Extrair de novo pede confirmação e substitui só os fatos destravados. O nível fica no PUT do projeto, e a remarcação acontece no servidor (requisito "Nível de resumo").

## Riscos

- **Falso positivo na conferência:** nomes derivados ("egípcios" no texto e "Egito" na fala) e palavras com maiúscula no meio da frase. O custo é uma tentativa a mais e um aviso, nunca um bloqueio.
- **Importância subjetiva:** o modelo local pode marcar quase tudo como essencial. O usuário ajusta na lista, e o teste real com a bíblia vai dizer se o prompt precisa de exemplos.
- **Contexto do modelo:** as páginas como fonte, mais os fatos, ficam abaixo de 12.000 caracteres por bloco na maioria dos casos. Acima disso, vale o `num_ctx` que já existe.

## Verificação na tela (5.1)

Feita com `biblia-sagrada.pdf`, páginas 3 a 5 do arquivo (as páginas 1 e 2 são capa e índice; o Gênesis capítulos 1 a 3 começa na 3), modelo `qwen3.5:9b`, 5 min por episódio.

- **Wizard:** Integral, Resumo fiel (marcado) e Inspiração; o nível aparece só no Resumo fiel.
- **Extração:** 52 fatos em ~72 s, todos com página e importância.
- **Estimativa:** Equilibrado 52 fatos ≈ 5 episódios (21,7 min); Essencial 36 ≈ 3; tirando um fato, 35 ≈ 3 (14,6 min). "Gerar episódios" criou 3 episódios (12, 12 e 11 fatos), e o fato tirado não entrou nos blocos.
- **25 s por fato:** o episódio 1 (12 fatos) saiu com 20 cenas e 178 s, ~15 s por fato. A estimativa ficou ~40% acima do real; fica como está (é estimativa e erra para mais episódios curtos, não para cortes).
- **Narração:** 1032 caracteres narrados contra 7705 do trecho-fonte (~13%), com outras palavras e 0 termos sem fonte.
- **Ressalva:** o modelo narrou um fato tirado ("A terra estava informe e vazia"), vindo do trecho-fonte que acompanha o prompt. A conferência invertida não pega isso (não é nome nem número novo). Fica como limitação conhecida do modelo pequeno.

Bugs achados e corrigidos na verificação:
- Criar a série no Resumo fiel gerava o enredo na hora (o job falhava com "Não há fatos marcados"): agora a criação extrai os fatos e abre o Plano.
- Trocar o nível dava "Dados inválidos": o PUT do projeto valida o projeto inteiro e o Plano mandava só `nivel_resumo`. O corpo completo sai de `frontend/src/corpo_projeto.ts`, usado também pela troca do narrador (que deixava de fora o modo do documento, o nível e o visual).
- Cenas do narrador sem fala passavam no modo resumo (2 de 23 cenas com fala): o resumo recusa narrador vazio e pede de novo uma vez; se ainda vier vazio, a cena narra a própria descrição; nova tentativa fora do esquema fica com a primeira resposta válida.

