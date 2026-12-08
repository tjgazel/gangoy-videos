# painel-projeto Specification

## Purpose
Painel de um projeto aberto: kanban de episódios pelos passos de cada episódio e as abas de personagens, plano da história, vídeos finais e configurações, na largura toda da tela.

## Requirements

### Requirement: Painel com abas
`/projetos/:id` SHALL abrir o painel do projeto, com o título, um resumo (documento ou ideia, número de episódios, minutos por episódio) e as abas Episódios (`/episodios`), Personagens (`/personagens`), Plano da história (`/plano`), Vídeos finais (`/videos`) e Configurações (`/configuracoes`). Sem plano gravado ou com o plano não aprovado, SHALL abrir em Plano da história; senão, em Episódios. O layout SHALL ocupar a largura toda.

#### Scenario: Abre no kanban com o plano aprovado (teste automatizado)
- **WHEN** o usuário abre `/projetos/:id` de um projeto com o plano aprovado
- **THEN** a rota vira `/projetos/:id/episodios` e a aba Episódios fica ativa

#### Scenario: Abre no plano antes da aprovação (teste automatizado)
- **WHEN** o projeto tem o plano gravado e não aprovado
- **THEN** a rota vira `/projetos/:id/plano`

#### Scenario: Rotas antigas (teste automatizado)
- **WHEN** o usuário abre `/projetos/:id/roteiro`, `/cenas`, `/voz`, `/render` ou `/montagem`
- **THEN** é levado ao painel: `/plano` para roteiro, `/videos` para montagem e `/episodios` para as demais

### Requirement: Kanban de episódios
A aba Episódios SHALL mostrar as colunas Planejado, Cenas, Mídia, Vídeo, Final e Concluído, com o total de cada uma. Cada episódio SHALL ficar na primeira coluna cujo passo não está completo: sem cenas → Planejado; cenas sendo escritas, pela metade ou com erro → Cenas; voz ou imagem faltando ou desatualizada → Mídia; vídeo de cena → Vídeo; vídeo final ausente ou desatualizado → Final; concluído → Concluído. O kanban não edita nada.

#### Scenario: Coluna pelo estado (teste automatizado)
- **WHEN** o episódio 1 tem 66 cenas, todas com voz e nenhuma com imagem, e o 2 não tem cenas
- **THEN** o card 1 fica em Mídia e o 2 em Planejado

#### Scenario: Escrita das cenas com erro (teste automatizado)
- **WHEN** o episódio 1 tem estado `erro` na listagem e nenhuma cena
- **THEN** o card fica em Cenas, com o selo "Erro"

#### Scenario: Concluído (teste automatizado)
- **WHEN** o episódio tem `concluido: true`
- **THEN** o card fica em Concluído, mesmo com mídia desatualizada

### Requirement: Card de episódio no kanban
O card SHALL mostrar o número e o título, as páginas do documento quando houver, a contagem de cenas e a duração, o progresso do passo atual (em Mídia, "voz 12/66 · imagem 0/66"), o selo "Gerando" com job ativo do episódio e "Erro" com a mensagem do último job com erro. O próximo episódio a trabalhar SHALL ter destaque. Clicar no card SHALL abrir `/projetos/:id/episodios/:n`. A coluna Planejado SHALL mostrar os 5 primeiros e "+N", que expande a lista.

#### Scenario: Erro no card (teste automatizado)
- **WHEN** o último job do episódio 1 terminou em erro com "acima do teto"
- **THEN** o card mostra "Erro" e a mensagem, e clicar nele abre `/projetos/:id/episodios/1`

#### Scenario: Planejado recolhido (teste automatizado)
- **WHEN** 46 episódios estão em Planejado
- **THEN** a coluna mostra 5 cards e "+41"; clicar em "+41" mostra todos

### Requirement: Kanban fluido
As colunas SHALL dividir a largura disponível, com largura mínima de 220 px; sem espaço, o kanban SHALL rolar na horizontal e, abaixo de 600 px de largura, as colunas SHALL ficar empilhadas.

#### Scenario: Tela larga (verificação na tela)
- **WHEN** o usuário abre a aba Episódios numa tela de 1920 px
- **THEN** as 6 colunas aparecem lado a lado, ocupando a largura toda

### Requirement: Aba Configurações
A aba SHALL reunir, num formulário com "Salvar", à vista: o título, a ideia, o visual (cards), o modo de voz, a voz do narrador (`seletor_voz`) e a duração média do episódio. Em "Avançado", recolhido: o modelo do Ollama, o estilo, o checkpoint (só os instalados; sem nenhum, aviso com link para Sistema), o modo de vídeo e, com LTX ou Wan, o estado dos pesos. O documento e as páginas SHALL aparecer só para leitura. Uma ideia diferente SHALL pedir confirmação de que o plano e as cenas serão gerados de novo e, confirmada, gerar o enredo.

#### Scenario: Salvar o modo de vídeo (teste automatizado)
- **WHEN** o usuário abre "Avançado", troca o modo de vídeo para LTX e salva
- **THEN** o projeto é gravado com `modo_video` `movimento` e `visual` `personalizado`

#### Scenario: Ideia nova (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** o projeto é gravado com a ideia nova e a geração do enredo é chamada

#### Scenario: Avançado recolhido (teste automatizado)
- **WHEN** o usuário abre a aba
- **THEN** vê os cards de visual e não vê os campos de checkpoint, estilo e modo de vídeo até abrir "Avançado"

### Requirement: Aba Plano da história
A aba SHALL ter o que hoje está no Roteiro sobre o plano:
- o progresso enquanto o job de enredo roda, e o erro com "Gerar de novo";
- o resumo geral e os episódios editáveis (`plano_roteiro`);
- "Aprovar e gerar o episódio 1" e "Gerar o plano de novo", com o campo de ajuste;
- sem documento, "Replanejar os próximos episódios", nas mesmas condições de hoje.

#### Scenario: Aprovar (teste automatizado)
- **WHEN** o plano não está aprovado e o usuário clica em "Aprovar e gerar o episódio 1"
- **THEN** as edições pendentes são salvas, a aprovação é chamada e a tela vai para a aba Episódios

#### Scenario: Erro do enredo (teste automatizado)
- **WHEN** o último job de enredo do projeto terminou em erro
- **THEN** a aba mostra a mensagem e a sugestão, e "Gerar de novo" chama a geração do enredo

### Requirement: Aba Vídeos finais
A aba SHALL listar os episódios com vídeo final exportado, cada um com o player, o aviso de desatualizado, os arquivos de legenda e áudio gravados ao lado (`.srt`, `.vtt`, `.m4a`) e "Abrir pasta" no Electron. Sem nenhum vídeo final, SHALL dizer que o vídeo é exportado na tela do episódio.

#### Scenario: Dois finais (teste automatizado)
- **WHEN** os episódios 1 e 2 têm vídeo final e o 2 está desatualizado
- **THEN** a aba mostra os dois players, e só o 2 traz o aviso de desatualizado

### Requirement: Descrição do checkpoint e do estilo
Na aba Configurações, abaixo do checkpoint e do estilo escolhidos, SHALL aparecer a descrição do efeito vinda do catálogo e, no estilo, a licença. "Sem estilo" SHALL dizer que a imagem usa só o checkpoint. Uma LoRA fora do catálogo SHALL aparecer como "LoRA adicionada por você, sem descrição". Trocar a escolha SHALL trocar a descrição na hora, antes de salvar.

#### Scenario: Descrição muda com a escolha (teste automatizado)
- **WHEN** o usuário troca o checkpoint de "Stable Diffusion XL Base 1.0" para "RealVisXL V5"
- **THEN** o texto abaixo do campo passa a ser a descrição do RealVisXL

#### Scenario: LoRA do usuário (teste automatizado)
- **WHEN** a lista de estilos traz `meu_estilo.safetensors`, que não está no catálogo
- **THEN** ao escolhê-lo, aparece "LoRA adicionada por você, sem descrição"

### Requirement: Duração do episódio editável
A aba Configurações SHALL ter "Duração média do episódio (minutos)", de 3 a 10. Com documento, salvar um valor diferente SHALL pedir confirmação de que a divisão do documento em episódios muda e que o plano e as cenas serão gerados de novo; confirmado, SHALL gravar e gerar o enredo. Sem documento, SHALL gravar e avisar que vale para os episódios ainda não gerados.

#### Scenario: Sem documento (teste automatizado)
- **WHEN** o usuário muda a duração de 5 para 8 num projeto sem documento e salva
- **THEN** o projeto é gravado com `max_min_episodio` 8, sem gerar o enredo, e aparece o aviso dos episódios ainda não gerados

#### Scenario: Com documento (teste automatizado)
- **WHEN** o usuário muda a duração num projeto com documento, salva e confirma
- **THEN** o projeto é gravado com a duração nova e a geração do enredo é chamada; cancelar não grava nada
