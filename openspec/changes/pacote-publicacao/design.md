# Design: pacote-publicacao

## Contexto
O roteiro tem duas fases: o plano da série (`gerar_plano` em `backend/roteiro/enredo.ts`: enredo, elenco e, por episódio, título, resumo e momentos) e, com o plano aprovado, as cenas de cada episódio em blocos (`gerar_cenas_bloco`, prompt de `montar_prompt_bloco`). O título do episódio é `episodios.titulo`, escrito pelo plano e editável na aba Plano (`PUT /api/projetos/:id/plano`). Hoje `POST /plano/aprovar` enfileira o bloco 1 do episódio 1 e `POST /gerar-enredo/episodio/:n` enfileira o bloco 1 do episódio `n`. O formato da série (`projetos.formato`) já traz `forma.gancho` e `forma.promessa_s`, que entram no primeiro bloco por `backend/roteiro/bloco_formato.ts`. As referências estudadas guardam o título e as views de cada vídeo (`referencias_videos`) e a ficha com `gancho` e `primeira_virada`; ligam-se ao canal por `canal_referencias` e ao formato por `formatos.referencias_ids`. O canal tem a marca (`cor_principal`, `cor_destaque`, `fonte_titulos`, logo). A imagem da cena sai do ComfyUI por `montar_workflow_imagem` (`backend/comfyui/workflow_comfyui.ts`); o vídeo, do Remotion (`backend/montagem/renderizador_remotion.ts`, composição em `compartilhado/video/`, com as fontes dos títulos já carregadas em `fontes.ts`). Todo job de IA lê o modelo em `modelo_do_sistema`.

## Decisões

### D1. O pacote é do episódio e vem entre o plano e as cenas
O "roteiro" que o pacote antecede são as cenas do episódio (fase 2). O plano da série continua antes: é dele que saem o resumo e os momentos de que o pacote precisa. Só os blocos recebem o título e a promessa.
Descartado: pacote antes do plano (não há episódios ainda; com documento, o conteúdo de cada episódio só existe depois da divisão); regerar os momentos do episódio a partir do pacote (mais um job e outra aprovação; fica como pergunta em aberto 1 da proposal).

### D2. Tabela `pacotes`, uma linha por episódio
`banco/migrations/004_pacotes.sql` só cria a tabela (nenhuma existente é recriada; não precisa da marca `-- gangoy:sem-fk`):
`projeto_id`, `numero` (chave primária; chave estrangeira composta para `episodios` com `ON DELETE CASCADE`), `titulos` (JSON, até 5), `titulo` (nulo até escolher), `promessa`, `capa_conceito`, `capa_texto`, `capa_prompt` (inglês), `capa_variacao` (inteiro, semente), `capa_assinatura` (nulo sem capa gerada), `aprovado_em` (nulo até aprovar), `assinatura_roteiro` (nulo sem cenas escritas), `descricao`, `tags` (JSON), `criado_em`, `atualizado_em`.
Como o plano novo, a edição da lista e o replanejamento apagam episódios, os pacotes deles somem em cascata: o pacote nasce do resumo, e resumo novo pede pacote novo.
Descartado: colunas em `episodios` (a tabela teria de ser recriada e `tipos-de-cena` também mexe no esquema); pacote em JSON único (assinaturas e aprovação ficam mais difíceis de consultar).

### D3. Geração (`gerar_pacote`) e exemplos das referências
`POST /api/projetos/:id/episodios/:n/pacote/gerar` (`instrucao` opcional) exige plano aprovado e enfileira `gerar_pacote` (Ollama, referência `pacote:<projeto_id>:ep_<n>`). O job lê o modelo com `modelo_do_sistema`, monta um prompt (função pura `montar_prompt_pacote`) com: série, enredo cortado em 1.500 caracteres, resumo e momentos do episódio, títulos dos episódios anteriores, gancho, tom e `promessa_s` do formato, idioma e público do canal e os exemplos. Pede um JSON validado pelo zod, com uma nova tentativa (`pedir_json_validado` de `backend/radar/pedir_json.ts`): `titulos` (exatamente 5, de 10 a 70 caracteres, diferentes entre si), `promessa` (até 200), `capa.conceito` (até 300, em português), `capa.texto` (até 28 caracteres, idioma do canal) e `capa.prompt` (inglês, até 600, sem texto na imagem). Grava o pacote como rascunho: `titulo` nulo e `aprovado_em` nulo.
Exemplos (função pura `exemplos_das_referencias`): referências ligadas ao canal da série e as do formato de origem (`formato_origem_id` → `formatos.referencias_ids`), sem repetir; até 8 títulos de vídeo, os de mais views, e até 3 textos de `gancho` das fichas. Entram no prompt como "exemplos de estilo, não copie" e na resposta do `GET` do pacote, para a tela. Sem referências, o prompt segue sem o bloco.
Gerar de novo sobre um pacote aprovado desfaz a aprovação (a tela pede confirmação); a descrição, as tags e a imagem de fundo da capa ficam.
Geração automática só no episódio 1, ao aprovar o plano; nos demais, pela tela do episódio (pergunta em aberto 3).
Descartado: análise à parte dos padrões de título das referências (uma tabela e um job a mais; os exemplos no prompt bastam); título em duas fases (ângulo, depois título); gerar o pacote de todos os episódios ao aprovar o plano (dezenas de jobs que um replanejamento joga fora).

### D4. Aprovação e trava das cenas
`POST .../pacote/aprovar` exige `titulo` (1 a 100 caracteres, o limite do YouTube), `promessa`, `capa_conceito` e `capa_texto` preenchidos (senão 422), grava `aprovado_em` e copia o título para `episodios.titulo`. Se o episódio não tem cenas, o plano está aprovado e o anterior está concluído (ou é o 1), enfileira o bloco 1 (`enfileirar_episodio`) e devolve o job. A imagem da capa não é exigida (pergunta em aberto 2).
`POST /plano/aprovar` passa a enfileirar `gerar_pacote` do episódio 1; `POST /gerar-enredo/episodio/:n` responde 409 sem pacote aprovado, antes de apagar qualquer cena.
`PUT .../pacote` edita qualquer campo a qualquer momento e não desfaz a aprovação (a edição do usuário é a decisão dele); `titulo` nulo num pacote aprovado é recusado.
Descartado: trava de edição com "reabrir pacote" (mais uma rota e um estado, e o título do YouTube muda mesmo depois de publicado); bloquear a aprovação sem a imagem da capa.

### D5. Um título só
Com pacote aprovado, `episodios.titulo` e `pacotes.titulo` são iguais: aprovar e `PUT .../pacote` escrevem no episódio; `PUT /plano` que muda o título de um episódio com pacote aprovado escreve também no pacote (e põe o título na lista de variações, se não estiver). Quem já lê `episodios.titulo` (prompts, memória, telas, nome do arquivo final) não muda.
Descartado: listar o "título efetivo" calculado em cada leitura (todo consumidor teria de saber do pacote).

### D6. O roteiro recebe o pacote
Função pura `bloco_pacote({ titulo, promessa }, posicao, promessa_s)` em `backend/roteiro/bloco_pacote.ts`, até 400 caracteres, logo depois do bloco "Formato da série" em `montar_prompt_bloco`: título e promessa em todo bloco; no primeiro, "apresente a promessa até `promessa_s` s, sem entregar a resposta"; nos do meio, "não se desvie da promessa"; no último, "entregue o que foi prometido". `gerar_cenas_bloco` lê o pacote aprovado (falha com erro em pt-BR se não houver) e, ao gravar o bloco 1, grava `assinatura_roteiro` = hash de título + promessa. O `GET` do pacote devolve `roteiro_desatualizado` quando a assinatura gravada difere da atual; a tela oferece "Gerar de novo este episódio".
A linha "Promessa do vídeo: apresentada até N s" do bloco de formato continua (é a regra de tempo); o bloco do pacote dá o conteúdo.
Descartado: pôr o pacote dentro do teto de 800 caracteres do bloco de formato (cortaria lições); checar por IA se as cenas cumprem a promessa (checagens-e-revisao).

### D7. Capa: fundo no ComfyUI, texto no Remotion
- `render_capa` (recurso ComfyUI, como `render_imagem`): prompt = `capa_prompt` + estilo do visual da série (`estilo_do_visual`) + sufixo fixo pedindo espaço livre e nenhuma letra; negativo padrão com `text, letters, watermark`; 1280×720; semente derivada de `capa_variacao`. Grava `projetos/<alias>/episodio_<n>/capa_fundo.png` e, em seguida, compõe.
- `compor_capa` (sem GPU, como `exportar`): composição `Capa` em `compartilhado/video/capa.tsx` (fundo, degradê na cor principal para o texto ler, texto na fonte dos títulos em maiúsculas com a última palavra na cor de destaque, logo no canto quando existe), renderizada por `renderStill` do Remotion em JPEG de qualidade 90 → `capa.jpg` (a capa do YouTube aceita até 2 MB). Grava `capa_assinatura` = hash de prompt, variação, texto e marca.
- `POST .../pacote/capa` com `modo` `imagem` (gera fundo e compõe; `nova_versao` soma 1 em `capa_variacao`) ou `texto` (só compõe; 409 sem fundo). `GET` devolve `capa: { existe, desatualizada }`.
- Um layout só. A prévia na tela é o próprio `capa.jpg`, pela rota de mídia.
Antes de implementar, conferir no Context7 a assinatura atual de `renderStill` (`@remotion/renderer`).
Descartado: texto desenhado pelo modelo de imagem (erra letras e acentos e não segue a fonte do canal); compor com ffmpeg `drawtext` (fonte e quebra de linha frágeis no Windows); canvas no frontend (a capa dependeria da tela aberta e não serviria à esteira); vários layouts (sem dado para escolher; vem com o treinador).

### D8. Descrição e tags
`POST .../pacote/descricao` exige cenas no episódio (409) e enfileira `gerar_descricao` (Ollama, modelo do sistema, uma nova tentativa): título, promessa, resumo e as falas do episódio cortadas em 6.000 caracteres; saída `descricao` (até 1.500 caracteres, idioma do canal, a abertura, as duas primeiras linhas, apresentando a promessa sem repetir a mesma frase; parágrafos repetidos em sequência são removidos) e `tags` (5 a 15). O servidor apara as tags (função pura `aparar_tags`: sem `#`, sem repetidas, cada uma até 30 caracteres, soma até 500 contando as vírgulas, o limite do YouTube).
Descartado: capítulos com tempo (o tempo real só existe depois da narração; fica para a esteira); hashtags e links fixos do canal (configuração de canal que ainda não existe).

### D9. Código e tela
Pasta nova `backend/pacote/` (`pacotes.ts`, `rotas_pacote.ts`, `prompt_pacote.ts`, `exemplos_referencias.ts`, `job_gerar_pacote.ts`, `job_gerar_descricao.ts`, `tags_pacote.ts`, `capa_pacote.ts`, `job_capa.ts`), com delta de `estrutura-codigo`, ajuste do teste de estrutura e `testes/backend/pacote/`. O render da imagem parada fica em `backend/montagem/renderizador_capa.ts`, ao lado do renderizador do vídeo, com o mesmo bundle e o mesmo navegador. Contrato em `compartilhado/contratos/pacote.ts`.
Tela: seção "Pacote" em `frontend/src/componentes/episodio/pacote/`, no topo de `/projetos/:id/episodios/:n`. Rascunho aberto; aprovado, recolhido num resumo (título, promessa e miniatura da capa) com "Editar". A descrição e as tags aparecem na mesma seção quando o episódio tem cenas, com "Copiar".
Descartado: aba própria "Pacote" na série (o pacote é do episódio e trava o passo seguinte dele); pôr em `backend/roteiro/` (a capa e a descrição não são roteiro).

## Riscos
- Título caça-clique que o episódio não cumpre → o prompt pede títulos fiéis ao resumo; a promessa aprovada vai a todos os blocos; a checagem automática vem na checagens-e-revisao.
- Modelo local devolve títulos repetidos ou longos → zod com limites e uma nova tentativa com o motivo; falhando, o job termina em erro e a tela oferece gerar de novo ou escrever à mão.
- Texto da capa ilegível sobre o fundo → degradê fixo atrás do texto e limite de 28 caracteres; "Outra versão" troca o fundo.
- Aprovar o plano deixa de escrever as cenas do episódio 1 → a tela do episódio mostra o pacote em geração e o botão "Aprovar e escrever o roteiro" diz o que vem depois.
- Séries em uso com episódios pendentes ficam sem pacote → "Gerar este episódio" mostra o motivo e a seção Pacote oferece "Gerar pacote"; episódios que já têm cenas não são afetados.
- Descrição velha depois de regerar as cenas → sem assinatura nesta change; a tela mostra a data da geração e "Gerar de novo".
- Outra sessão está mexendo em `backend/roteiro/enredo.ts` e em `openspec/specs/episodios/spec.md` → os deltas de `episodios` tocam só "Aprovação do plano de episódios" e "Gerar de novo a partir de um episódio"; antes do `apply`, conferir se esses dois requisitos mudaram na spec principal e recopiar.

## Decisões fixadas ao escrever as specs
- Estado do pacote na API: `sem` (não existe), `rascunho` ou `aprovado`.
- `GET` de episódio sem pacote responde 200 com `pacote` nulo (e os exemplos), não 404.
- Job de pacote ou de capa ativo para o mesmo episódio → 409 no pedido repetido.
- A capa fica desatualizada quando o texto, o prompt ou a marca do canal mudam depois da composição.
