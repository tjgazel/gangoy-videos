# Design

## Context

- **Plano:** gerado uma vez para o projeto todo (`gerar_plano`), com o elenco completo e 2 a 8 momentos por episódio, gravados em `episodios.blocos`.
- **Bloco:** `montar_prompt_bloco` recebe o resumo do episódio, o momento do bloco e só as 3 últimas falas (`ler_falas_recentes`). Não sabe os outros momentos nem o que já foi escrito.
- **Fichas:** só personagens (tabela `personagens`, `UNIQUE(projeto_id, nome)`); a cena guarda `presentes` (até 4 nomes), e `prompt_cena.ts` põe a `descricao_visual_en` dos presentes no positivo, cortando pelo fim acima de 1.200 caracteres.
- **Negativo:** `NEGATIVO_PADRAO` fixo em `prompt_cena.ts`; entra na assinatura da imagem.

## Decisions

**D1 · Objetos e cenários na tabela `personagens`, com `tipo`.**
- A migration 029 faz `ALTER TABLE personagens ADD COLUMN tipo TEXT NOT NULL DEFAULT 'personagem' CHECK (tipo IN ('personagem','objeto','cenario'))` e `ALTER TABLE cenas ADD COLUMN cenario TEXT`.
- O `UNIQUE(projeto_id, nome)` já impede nome repetido entre tipos (o 409 existente vale).
- Objetos e cenários ficam com `genero` e `voz` nulos e fora do rodízio de vozes.
- `listar_personagens` devolve todos com `tipo`; quem só quer personagens (vozes, falantes, elenco do prompt) filtra por `tipo = 'personagem'`.
- **Descartado:** tabela nova `fichas`, porque duplicaria seed, origem, ficha bilíngue, rotas e card.

**D2 · Fichas no plano e nos blocos.**
- O esquema do plano ganha `objetos` e `cenarios` opcionais: `[{ nome, descricao_visual, descricao_visual_en }]`. O prompt pede só os recorrentes (2 ou mais cenas) ou importantes para o enredo. `gravar_cast` passa a gravar os três tipos, só acrescentando.
- A resposta do bloco ganha `objetos` e `cenarios` novos (mesmo formato) e, em cada cena, `cenario` (string opcional). `presentes` aceita até 6 nomes; ao gravar, ficam no máximo 4 personagens e 2 objetos que existam nas fichas; `cenario` só fica se for ficha de tipo `cenario`.
- Projetos com plano já gerado (como o do Léo) ganham fichas pelos blocos; não é preciso replanejar.

**D3 · Prompt do bloco com momentos e cenas escritas.**
- Lista numerada dos blocos do episódio, com "← esta parte" no atual, e a frase "as partes seguintes serão escritas depois; não conte o que acontece nelas".
- "Cenas já escritas neste episódio": uma linha por cena, `N. descrição — falante: "fala"`, das mais recentes para trás até 6.000 caracteres e depois em ordem; a última cena fica inteira.
- No bloco 1 continuam as últimas falas do episódio anterior (comportamento atual).
- Regra: "não repita acontecimentos das cenas já escritas".
- O `num_ctx` já cresce com o tamanho do prompt (`8192 + chars/3`, teto 32768); 6.000 caracteres cabem.

**D4 · Regras de contato e de ser vivo.** Uma constante `REGRA_OBJETOS` entra no prompt do plano e no do bloco:
- descrever mãos e contato no `prompt_visual` quando um personagem segura, carrega ou toca um objeto (com exemplo em inglês);
- um ser que nasce, fala ou age por conta própria é personagem; o objeto de onde ele sai continua objeto.

**D5 · Prompt da imagem.**
- Ordem: `prompt_visual`, fichas dos personagens presentes, fichas dos objetos presentes, ficha do cenário (`Nome: ficha`). O corte de 1.200 caracteres continua pelo fim, então o cenário é o primeiro a sair.
- `NEGATIVO_PADRAO` ganha "floating objects". Como o negativo entra na assinatura, todas as imagens existentes passam a desatualizadas; nada é refeito sozinho.
- **Descartado:** negativo diferente só para cenas com objetos, porque complica a assinatura por pouco ganho.

**D6 · Tela.** `etapa_personagens.vue` filtra a lista por tipo em três seções. `card_personagem.vue` esconde gênero e voz quando o tipo não é `personagem`. Cada seção tem "Adicionar", que envia o tipo. A rota de criação aceita `tipo` (padrão `personagem`).

**D7 · Verificação.** Gerar de novo o episódio 1 do Léo com "Gerar de novo este episódio" e as mídias; depois gerar 3 cenas (andando, fala do Léo, Léo com o ovo) com o LTX e com o Wan 2.2 5B, que já estão instalados, e mostrar os quadros lado a lado.

## Risks / Trade-offs

- **Modelo local ignora a regra:** o gemma pode ainda adiantar momentos; a validação do bloco não detecta repetição. A verificação na tela confere; se falhar, uma próxima change pode recusar respostas que repetem falas já gravadas.
- **Prompt da imagem cheio:** com 4 personagens, 2 objetos e cenário, o corte em 1.200 caracteres tira o cenário primeiro.
- **Todas as imagens desatualizadas:** pela mudança do negativo, inclusive no Gênesis.
- **Nome igual entre tipos:** um objeto não pode ter o nome de um personagem (por exemplo "Dragão" ovo e "Dragão" personagem); o roteiro deve usar "Ovo do dragão" e "Dragão".
