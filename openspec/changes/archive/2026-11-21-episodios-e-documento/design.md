# Design

## Context

Pontos do código atual que esta change toca:

- **Enredo:** é gerado numa chamada só, em `backend/modulos/enredo.ts` (`montar_prompt` em `:43-92`,
  gravação transacional em `:327-381`). O JSON da resposta é validado por
  `backend/contratos/esquema_enredo.ts`, com schemas `.strict()`. O teto de cenas vem de
  `config.enredo_max_cenas` (padrão 30, máximo 120).
- **Banco:** `projetos.num_cenas` tem `CHECK BETWEEN 1 AND 30` (`003_projetos.sql:12`). `cenas`
  tem `UNIQUE(projeto_id, ordem)`, e a mídia de cada cena fica em `cena_<ordem>/`
  (`backend/caminhos.ts:20`).
- **Exportação:** costura `1..num_cenas` num `video_final.mp4` (`job_exportar.ts:86-174`), com a
  referência `export:<id>:final`. A Montagem mostra esse nome fixo
  (`montagem_final.vue:43`), e a pipeline confere um único final
  (`servico_estado_projeto.ts:137-140`).
- **Rotas e limites:** nenhuma rota recebe arquivo, e `express.json` usa o limite padrão de 100 kb.
- **Ollama:** o pedido não manda `options.num_ctx`
  (`servico_ollama.ts:26-37`).
- **PUT do projeto:** recebe o corpo inteiro. Campo omitido volta ao default
  (`projetos.ts:122-157`), exceto os poucos que a função preserva.

## Goals / Non-Goals

**Goals:** histórias longas em episódios dentro do limite de saída do modelo local; documento
escrito como fonte fiel; compatibilidade total com projetos de um episódio só.

**Non-Goals:** ver "Fora do escopo" no proposal.

## Decisions

**D1. Tabela `episodios` e `cenas.episodio`; a `ordem` continua global.**
- Tabela `episodios(projeto_id, numero, titulo, resumo, texto_fonte)`, com chave
  `(projeto_id, numero)` e `ON DELETE CASCADE`.
- A cena ganha `episodio INTEGER NOT NULL DEFAULT 1`.
- A `ordem` continua de 1 a N no projeto todo, e as pastas `cena_<ordem>` não mudam.
- Projetos antigos ficam com tudo no episódio 1 e sem linha em `episodios`. A tela mostra
  "Episódio 1" sem título.

Alternativas descartadas:
- *Episódio só como projeção, sem tabela (D-1 da change antiga):* agora o episódio tem dados
  próprios (título, resumo e trecho do documento), que a fase 2 e a tela precisam.
- *`ordem` por episódio, com pastas `ep_<n>/cena_<m>`:* mudaria caminhos, rotas de mídia, voz,
  render, exportação e pipeline de uma vez.

**D2. Enredo em duas fases, com jobs em cadeia.**
- **Fase 1, job `gerar_enredo` (referência `enredo:<id>:final`):**
  - o modelo devolve `enredo`, `personagens[]` e `episodios[{titulo, resumo}]`;
  - numa transação, o app grava o enredo, substitui os episódios, apaga todas as cenas,
    sincroniza o cast como hoje e zera `num_cenas`;
  - no fim, enfileira o episódio 1.
- **Fase 2, job `gerar_cenas_episodio` (referência `enredo:<id>:ep_<n>`):**
  - o prompt leva o enredo, o resumo do episódio, o resumo do anterior, o cast e o limite de
    minutos;
  - o app grava as cenas com `episodio = n` e `ordem` a partir de `max(ordem) + 1`, e soma o total
    em `num_cenas`;
  - ao concluir, enfileira o episódio `n + 1`.
- **Erro num episódio:** a cadeia para ali.
- **Gerar de novo a partir do episódio N:** `POST /api/projetos/:id/gerar-enredo/episodio/:n` apaga
  as cenas dos episódios a partir de N e reinicia a cadeia em N. A `ordem` continua contígua.

Alternativas descartadas:
- *Um JSON só:* não cabe no limite de saída (episódio de 3 min tem 30 a 60 cenas).
- *Enfileirar todos os episódios de uma vez:* com a `ordem` vinda de `max + 1`, a ordem dos
  episódios dependeria da ordem de execução e não aguentaria um erro no meio.

**D3. Limites.**
- `enredo_max_cenas` passa a valer por chamada da fase 2, com o mesmo padrão 30.
- A soma das `duracao_s` de um episódio não pode passar de `max_min_episodio × 60`. O servidor
  recusa o episódio com erro em pt-BR, porque o modelo erra a conta.
- O padrão de `max_min_episodio` é 3: com 30 cenas de 6 s, cabem 3 min. O máximo é 30.
- Na fase 1, o número de episódios vai de 1 a 20.
- **Duração das cenas e falas (medido na verificação):**
  - O Kokoro fala cerca de 15 caracteres por segundo, então 6 s comportam uns 85 caracteres.
  - Falas tiradas de documento passam disso (o modelo gerou falas de 127 caracteres e pediu 8 s).
  - Por isso a fase 2 normaliza a resposta antes de validar: a duração fica entre 3 e 6 s e nunca abaixo do tempo da fala, e a `texto_fala` ausente vira "".
  - O prompt pede falas de até 85 caracteres e manda dividir as maiores em cenas seguidas.
  - O modelo nem sempre respeita os 85 caracteres (devolveu 91 duas vezes seguidas). Por isso o servidor divide a fala longa em cenas seguidas, cortando no fim de frase ou na vírgula, e descarta campos desconhecidos.
  - Com qualquer outro erro de validação, o app pede de novo ao modelo uma vez, com os erros no prompt.
  - Aumentar o máximo de 6 s ficou descartado: exigiria recriar a tabela `cenas`, e cenas longas com imagem fixa ficam lentas.

**D4. Migration 015 recria `projetos`.**
- O teto de 30 sai de `num_cenas`, que passa a ter só `>= 0`.
- Entram as colunas `max_min_episodio` (padrão 3, de 1 a 30), `documento_historia` e
  `documento_nome`.
- O arquivo começa com `-- gangoy:sem-fk`. Com essa marca, o executor roda
  `PRAGMA foreign_keys=OFF` antes do `BEGIN` e `PRAGMA foreign_key_check` antes do `COMMIT`
  (qualquer violação dá `ROLLBACK`), e religa as chaves no fim.
- Sem a marca, um `DROP TABLE projetos` com as chaves ligadas apagaria as cenas e os personagens
  pelo `CASCADE`.

A migration 016 cria `episodios` e `cenas.episodio`. As duas entram no §3 do roadmap.

**D5. Documento: upload cru, extração no Node.**
- Rota `POST /api/projetos/:id/documento?nome=<arquivo>`, com
  `express.raw({ type: '*/*', limit: '20mb' })`.
- Extração:
  - `.txt` e `.md` são lidos como UTF-8;
  - `.pdf` usa o `extractText` do `unpdf`, nova dependência em JS puro, sem download na máquina
    do usuário.
- O texto é normalizado (quebras de linha e espaços) e limitado a 60.000 caracteres. Acima disso,
  a resposta é 422 com sugestão de dividir o documento. PDF sem texto também dá 422 ("PDF sem
  texto selecionável").
- Respostas:
  - sucesso: `200 { nome, caracteres }`;
  - `DELETE` na mesma rota remove o documento.
- O documento não entra no PUT. O PUT preserva `documento_*` e trata `max_min_episodio` ausente
  como "manter o atual".

Alternativas descartadas:
- *`pypdf` no Python embutido:* exigiria `pip` na máquina do usuário.
- *Base64 no JSON:* aumenta o tamanho em 33% e esbarra no limite de 100 kb.

**D6. Com documento, quem divide os episódios é o servidor, não o modelo.**
- O texto é cortado em partes por parágrafo, cada parte com no máximo
  `max_min_episodio × 60 × 10` caracteres (10 caracteres por segundo: a fala anda a ~15, e a folga cobre cenas sem fala). Cada parte
  vira um episódio, e o trecho fica em `episodios.texto_fonte`.
- A fase 1 recebe o documento inteiro e devolve só o enredo-resumo, o cast e um título por parte.
  O número de episódios é fixo.
- A fase 2 recebe só o trecho do episódio. O prompt manda segmentar o texto em cenas, usar as falas
  do texto e não inventar fatos nem personagens.
- Com descrição vazia, vale só o documento. Com descrição, ela entra como instrução extra.

Alternativa descartada: *o modelo escolhe os cortes.* Ele precisaria devolver o texto inteiro ou
os pontos de corte, e erra com documentos longos.

**D7. `num_ctx` por chamada.** O pedido ao Ollama ganha `options.num_ctx`, calculado como
`min(32768, 4096 + caracteres_do_prompt / 3)` e arredondado para o múltiplo de 1024 acima. Sem
documento, a chamada fica como hoje.

**D8. Exportação e pipeline por episódio.**
- O job `exportar` recebe `episodio` e costura só as cenas dele.
- Arquivo de saída:
  - com mais de um episódio, `video_final_ep<n>.mp4` e um `.json` de metadados;
  - com um episódio só, continua `video_final.mp4`.
- Referência do job: `export:<id>:ep_<n>`, ou `export:<id>:final` quando há um episódio só.
- A rota `POST /api/exportar/:id` aceita `{ episodio? }`. Sem o campo, exporta o episódio 1 quando
  ele é o único; com vários episódios, devolve 422.
- `GET /api/projetos/:id/montagem` devolve `episodios[{ numero, titulo, final }]`.
- A etapa `montagem` tem `total` igual ao número de episódios e `feitas` igual aos finais
  atualizados.

## Risks / Trade-offs

- **Cadeia longa (20 episódios × ~1 min por chamada):** o dock mostra cada episódio como um job.
  Um erro para a cadeia, e a tela oferece "Gerar de novo a partir do episódio N".
- **`num_ctx` alto ocupa mais VRAM no Ollama.** O teto de 32k e o limite de 60k caracteres seguram
  isso. Documento maior é recusado no upload, não truncado.
- **Divisão por caracteres** pode cortar uma cena no meio de um parágrafo longo. O corte só
  acontece entre parágrafos, e um parágrafo maior que o limite vira uma parte sozinho.
- **Recriar `projetos`** é a migration mais arriscada até aqui. O teste aplica a 015 sobre um banco
  com projetos, cenas e personagens e confere que nada sumiu e que o `foreign_key_check` passa.

**D9. Revisão na verificação (decisão do usuário, 2026-11-20).**
- `max_min_episodio` passa a ser a duração alvo, de 3 a 10 min, com padrão 5 e tolerância de ±1 min. O episódio de 1 min não faz sentido para o produto.
- **Blocos:** cada episódio é gerado em blocos de cerca de 1,5 min, um job `gerar_cenas_episodio` por bloco, com a referência `enredo:<id>:ep_<n>_b<k>`. É a fila que encadeia os blocos, e cada chamada fica com até cerca de 20 cenas.
  - Sem documento, a fase 1 devolve `momentos` por episódio, `ceil(alvo × 60 / 90)` deles, que viram os blocos.
  - Com documento, o trecho do episódio é cortado entre parágrafos em blocos de até 900 caracteres.
  - Os blocos ficam em `episodios.blocos` (JSON, migration 017).
- **Duração:**
  - cada bloco tem o limite de `(alvo + 1) × 60 / blocos` s e usa o encaixe da D3;
  - depois do último bloco, um episódio abaixo de `(alvo − 1) × 60` s tem as cenas alongadas até 6 s e é aceito mesmo assim;
  - com documento, uma última parte curta é juntada à anterior quando couber.
- **Migration 017:** acrescenta `episodios.blocos` e leva para 5 os valores de `max_min_episodio` fora de 3 a 10.
