# Design: formatos

## Contexto
A série (`projetos`) não tem formato; o roteiro (`backend/roteiro/enredo.ts`: `montar_prompt_plano`, `montar_prompt_bloco`) usa papel fixo de "roteirista de vídeos animados", português fixo, 15 caracteres/s e no máximo 85 caracteres por fala. As fichas de referência (`FichaVideo`, `FichaCanal` em `compartilhado/contratos/referencias.ts`) só são lidas pela Biblioteca de referências (`/descobrir/biblioteca`), que também recebe as referências estudadas pelo Radar. Todo job de IA lê o modelo em `modelo_do_sistema` (`backend/ollama/modelo_sistema.ts`); a série não tem modelo. O banco evolui por migração numerada que preserva os dados (`002_projetos_sem_modelo.sql` foi a primeira). O canal tem `idioma`, `publico` e `feito_para_criancas`, que nenhum prompt usa.

## Decisões

### D1. Biblioteca global e prontos em código
Tabela `formatos` (id, nome, descricao, origem `referencias` | `zero` | `copia`, `referencias_ids` JSON, `dados` JSON, `origem_campos` JSON, criado_em, atualizado_em). Os três prontos ficam em `backend/formatos/prontos.ts` com ids fixos (`pronto:ficcao`, `pronto:documental`, `pronto:lista`), aparecem na mesma listagem, não se editam nem se apagam; "Duplicar" cria uma linha com origem `copia`.
Descartado: biblioteca por canal (o usuário quer reaproveitar entre canais); prontos semeados no banco (viram dados editáveis).

### D2. Conteúdo (`dados`, zod `.strict()`)
- `forma`: `gancho` (texto, até 200), `promessa_s` (5-60), `fechamento` (texto, até 200), `ppm` (100-200), `duracao_min` (3-10).
- `corpo`: `tipo` `livre` | `lista` | `cronologia` | `misterio`, `orientacao` (texto, até 300).
- `falas`: `dialogo` | `so_narrador`.
- `tom` (até 200) e `licoes` (até 5 textos de até 160).
- `estilo_cena`: `proporcao_grafico` (0-0,5), `proporcao_video_ia` (0-0,3), `graficos` (subconjunto de `cartela`, `numero`, `citacao`, `lista`), `clima_musica` (até 160), `efeitos` `nenhum` | `poucos` | `frequentes`. Guardado e editável; nada o lê nesta change.
`origem_campos` mapeia o caminho do campo (`forma.ppm`) para `pronto` | `medido` | `ia` | `voce`; editar um campo grava `voce`.

### D3. Prontos
| | Ficção com personagens | Documental narrado | Lista/Top N |
|---|---|---|---|
| falas | dialogo | so_narrador | so_narrador |
| corpo | livre | cronologia | lista |
| ppm / duração | 150 / 5 | 155 / 8 | 160 / 8 |
| gancho | cena concreta que abre no meio da ação | fato chocante em uma frase | promessa do item número 1 |
| estilo_cena | gráfico 0, vídeo IA 0,15, cartela, efeitos frequentes | gráfico 0,2, vídeo IA 0,1, cartela/número/citação, poucos | gráfico 0,3, vídeo IA 0,1, cartela/número/lista, poucos |
`promessa_s` 25 nos três; fechamento, tom e clima de música em texto curto. Valores iniciais, ajustáveis no `prontos.ts`.

### D4. Formato a partir de referências
`POST /api/formatos/gerar` com 1 a 3 ids de referência da Biblioteca que tenham ficha (canal com `ficha_canal`, ou vídeo com `ficha`; cadastradas à mão ou vindas do Radar, sem distinção); sem ficha → 400. Enfileira o job `gerar_formato` (recurso Ollama), que lê o modelo com `modelo_do_sistema(banco)` na entrada, como `job_resumir_canal.ts`; sem modelo gravado, termina no erro padrão da spec `ferramentas-ollama`. Medido sem IA: `ppm` = média das `palavras_por_minuto`, `duracao_min` = média de `duracao_s` arredondada e limitada a 3-10, `promessa_s` = média do `primeira_virada.tempo_s` das fichas de vídeo (limitada). O resto vem do Ollama a partir de padrão, variações, lições, estrutura, gancho, tom, transições, texto na tela e `trilha_percentual`, num JSON validado pelo mesmo zod (uma nova tentativa com o erro; falhando de novo, o job termina em erro). O formato é gravado com origem `referencias` e `origem_campos` `medido`/`ia`.
Descartado: média simples sem IA (não gera texto de gancho/tom); análise de música por áudio (fora do escopo; a IA infere o clima); modelo escolhido por formato ou por série (contraria a modelo-padrao).

### D5. Cópia na série
`projetos.formato` (JSON com `dados` + `origem_campos`, NOT NULL) e `projetos.formato_origem_id` (texto, nulo quando a origem foi apagada). Criar série exige `formato_id`; o servidor copia os dados. `PUT` do projeto aceita `formato` (dados completos) ou `recarregar_formato_id`. Sai `max_min_episodio`; quem o lia (`ler_max_min_episodio` em `backend/roteiro/enredo.ts`, `replanejar_plano.ts`, `backend/documento/fatos_documento.ts`) passa a ler `formato.dados.forma.duracao_min` por um único helper `ler_formato(projeto)`.

### D6. Roteiro
Um bloco de texto "Formato da série" (função pura `bloco_formato(formato, contexto)`) entra em `montar_prompt_plano` e `montar_prompt_bloco`:
- forma (gancho, promessa até `promessa_s`, fechamento) só no primeiro/último episódio e bloco onde se aplica;
- corpo com `orientacao` só sem documento ou com `modo_documento = inspiracao`;
- `so_narrador`: toda fala com `falante = narrador`; o servidor corrige falante diferente para narrador antes de gravar;
- ritmo: máximo de palavras por fala = `round(ppm / 60 × duracao_s)`, no lugar dos 15 caracteres/s e 85 caracteres.
Papel do prompt passa a ser "roteirista de vídeos" (sem "animados").

### D7. Idioma e público
Decisão da verificação no Chrome (6.1): com a linha de idioma só no meio do prompt, o modelo escreveu em pt-BR num canal `en`, puxado pelo enredo e pelos momentos em português. Em canal `en`, a última linha dos prompts do plano, do lote e do bloco repete o idioma (`lembrete_idioma` em `backend/roteiro/bloco_formato.ts`) e diz que as chaves do JSON seguem em português.
Instruções do prompt continuam em pt-BR; o prompt pede `texto_fala`, `descricao` e títulos no idioma do canal (`pt` → português do Brasil, `en` → inglês), `prompt_visual` em inglês e `*_pt` em português (como hoje). `publico` entra como linha do prompt; `feito_para_criancas` acrescenta regras fixas (sem violência gráfica, sem medo intenso, linguagem simples).

### D8. Telas
- **Formatos** (rail, depois de Descobrir, em `frontend/src/componentes/barra_lateral.tsx`; rota `/formatos` em `frontend/src/router.tsx`): lista com prontos e da biblioteca; "Novo" com três caminhos (duplicar pronto, de referências com seletor de 1-3 referências com ficha, ou aviso com link para `/descobrir/biblioteca` quando não há nenhuma, do zero com os valores de Ficção); editor por seções (Forma, Corpo, Falas, Tom e lições, Estilo de cena com o selo "usado a partir da tipos-de-cena"), selo de origem em cada campo; apagar com confirmação dizendo que as séries não mudam.
- **Assistente de nova série:** passo 1 "Formato" (cards com nome, falas, corpo, ppm e duração; link "Gerenciar formatos"), depois Ideia e Técnica; o campo de minutos sai do passo Técnica, que continua sem seletor de modelo do Ollama.
- **Aba Configurações:** sem campo de modelo do Ollama (modelo-padrao); seção Formato com o mesmo editor sobre a cópia e "Recarregar de um formato" (confirmação). Mudar `duracao_min` com documento mantém o diálogo de regerar que hoje vale para os minutos.

### D9. Migração `003_formatos.sql`, sem editar a 001
Arquivo novo `banco/migrations/003_formatos.sql`, com a marca `-- gangoy:sem-fk` (spec `banco-migracoes`): cria `formatos`; recria `projetos` com `formato TEXT NOT NULL` (sem valor padrão), `formato_origem_id TEXT` e sem `max_min_episodio`, copiando as linhas e recriando os índices `idx_projetos_alias`, `idx_projetos_canal` e `idx_projetos_criado_em`. Cada série existente recebe o JSON do pronto Ficção (literal no SQL), com `forma.duracao_min` = `max_min_episodio` antigo por `json_set`, origem `voce` nesse campo e `pronto` nos demais, e `formato_origem_id` `pronto:ficcao` (Ficção reproduz o roteiro de hoje: diálogo, corpo livre). Um teste compara o literal do SQL com `prontos.ts`, para os dois não divergirem.
Descartado: editar a `001_esquema.sql` (o banco em uso seria guardado de lado e as séries, perdidas); `ALTER TABLE ADD COLUMN formato NOT NULL DEFAULT ...` (deixa um valor padrão permanente, e série criada sem formato passaria no banco).

## Riscos
- Fichas com poucos vídeos geram formato fraco → o editor mostra a origem de cada campo para revisão.
- Prompt maior no Ollama local → o bloco de formato tem teto de ~800 caracteres; lições cortadas em 5.
- Literal do pronto Ficção duplicado na migração → teste de igualdade com `prontos.ts`; mudar o pronto depois não reescreve a 003 (o teste passa a comparar só a forma do JSON validada pelo zod, se isso acontecer).
- `so_narrador` em série com personagens de documento → as sementes continuam (aparecem na imagem), só não falam.

## Decisões fixadas ao escrever as specs
- Gancho e promessa entram no primeiro bloco de cada episódio; o fechamento, no último; o plano recebe a forma inteira.
- Fala longa: divide acima de `round(ppm/60 × maior duração da faixa)` palavras; piso da duração da cena = `ceil(palavras × 60 / ppm) + 1` s (substitui os 15 caracteres/s e os 85 caracteres em `episodios`).
- Bloco de formato com teto fixo de 800 caracteres.
- Prontos têm origem `pronto`; `PUT` e `DELETE` neles respondem 409.
- `formato_origem_id` sem chave estrangeira (pode apontar para um pronto); zerado quando o formato de origem é apagado.
- Caminho da duração na série: `formato.dados.forma.duracao_min`; `episodios`, `documento-historia` e `resumo-fiel-documento` passam a lê-lo.
- Item Formatos do rail logo depois de "Descobrir" (abas Radar e Biblioteca).
- Série existente migrada: formato de Ficção com a duração antiga; o usuário troca em Configurações › "Recarregar de um formato".
- Apagar uma referência não apaga formato: `referencias_ids` é só registro de origem, sem chave estrangeira.
