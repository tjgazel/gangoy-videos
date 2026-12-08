# Design

## Context

- **Ken Burns:** `ken_burns.ts:64-69` já amplia a imagem 2x com lanczos antes do `zoompan`. Mesmo assim, o `zoompan` arredonda `x`, `y` e o recorte para pixels inteiros da entrada, e em zoom lento isso aparece como tremor.
- **LTX:** `workflow_movimento.ts` fixa 832x480, 8 passos, cfg 1 e `euler`, que são os valores do checkpoint distilled 0.9.6. O negativo é o `NEGATIVO_PADRAO` do SDXL (`enfileirar_video.ts:50`), e o positivo é o prompt da imagem mais um sufixo fixo (`SUFIXO_MOVIMENTO`).
- **Português no prompt:** o ComfyUI recebe português por três caminhos:
  - as fichas (`descricao_visual`), que o `enredo.ts` e o `reescrever_cena.ts` pedem sem exigir inglês;
  - o fallback `prompt_visual || descricao` em `prompt_cena.ts:125`;
  - as edições manuais.
- **GPU do ComfyUI:** ele sobe com `--cuda-device <gpu>` (`servico_comfyui.ts:276-280`), então só enxerga uma GPU.
- **Vozes no modo narrado:** `resolver_voz` (`voz.ts`) usa o narrador no modo `narrado`. Por isso, os seletores de personagem de `editar_episodio.vue:107-117` não têm efeito nesse modo.

## Decisions

**D1 · Ampliação 4x.** O fator passa a ser uma constante, `FATOR_AMPLIACAO = 4`. Com 4x, o passo mínimo do recorte cai para 1/4 de pixel da saída, o que basta para zooms de até 15% (`ZOOM_MAXIMO`).
- Descartado 8x: em 1080p daria 15360x8640, um frame de ~400 MB em memória por quadro do filtro.
- Descartado trocar o `zoompan` por `scale` + `crop` com expressão por quadro: o ganho é igual e a mudança é maior.

**D2 · LTX.**
- **Resolução:** vem da configuração central `movimento_ltx_resolucao`, com padrão `960x544` (múltiplos de 32). As opções ficam na configuração do movimento.
- **Passos, cfg e sampler:** continuam os atuais, que são os do modelo distilled.
- **Negativo:** `NEGATIVO_MOVIMENTO` fica em `workflow_movimento.ts` e vale também para o Wan.
- **Positivo:** `prompt_movimento` da cena, depois `prompt_visual`, depois as fichas. O LTX segue melhor quando a ação vem no começo.
- **Descartado:** subir passos ou cfg. O distilled piora fora de 8 passos e cfg 1.

**D3 · Pares e `prompt_movimento`.**
- Os campos atuais mantêm o idioma que já têm: `prompt_visual` já é inglês, e `descricao_visual` é português. A migration 026 acrescenta o outro lado de cada par (`cenas.prompt_visual_pt`, `cenas.prompt_movimento` e `prompt_movimento_pt`, `personagens.descricao_visual_en`) e um hash por par (`cenas.sinc_visual`, `cenas.sinc_movimento`, `personagens.sinc_visual`), todos nulos. Assim, nenhum dado existente muda de coluna.
- O hash é `sha256(pt + "\0" + en)`. A listagem compara esse hash com o guardado para dizer se o par está desatualizado.
- Só o lado inglês entra no prompt do ComfyUI e nas assinaturas de imagem e de vídeo. Editar o português não desatualiza a mídia.
- O `prompt_movimento` entra em `listar_cenas`, no PATCH e na `assinatura_video`.
- O prompt do bloco pede o campo em inglês, mas ele é opcional no esquema. Isso evita perder blocos inteiros num modelo local que esquece o campo.
- Sem o campo, usa-se o `SUFIXO_MOVIMENTO`.

**D4 · Sincronização sob pedido, não em tempo real.** Cada tradução é uma chamada ao Ollama local que leva segundos e disputa a GPU com o render. Traduzir a cada tecla encheria a fila e atrasaria imagem e vídeo. Por isso, a sincronização é um botão por par. Ela roda como job interativo (`traduzir_campo`), pela fila, que respeita as regras de GPU e de `keep_alive`. O job lê o lado de origem já salvo e grava o destino direto na linha, como a reescrita grava a sugestão; os jobs não têm coluna de resultado. Descartado: rota síncrona que chama o Ollama fora da fila, porque furaria o agendamento da GPU.

**D5 · `ingles.ts`.**
- `parece_portugues`: heurística pura, com dois ou mais marcadores, ignorando os nomes dos personagens. Isso evita falso positivo em "João".
- `garantir_ingles`: traduz pelo modelo do projeto, com `chamar_ollama_json` e duas tentativas.
- O mesmo módulo serve:
  - à geração de cenas e de personagens em `enredo.ts`;
  - à reescrita;
  - ao job `traduzir_prompts`.
- **Descartado:** uma biblioteca de detecção de idioma. Seria uma dependência nova e pesada para textos curtos, e erra em listas de atributos ("red hair, green coat").

**D6 · Barreira e projetos antigos.**
- Gerar e reescrever produzem os dois lados. O lado inglês passa por `garantir_ingles` antes de gravar, e a edição manual é gravada como o usuário escreveu.
- As rotas de render de imagem, vídeo e mídia do episódio respondem 409 com "Preencha o prompt em inglês" quando falta o inglês da cena ou de um presente com ficha, ou quando ele parece português.
- `enviar_prompt` é a última barreira.
- O job `traduzir_prompts` só preenche os lados vazios dos projetos antigos, sem sobrescrever nada.
- **Descartado:** traduzir na hora de montar o prompt. `prompt_da_cena` é síncrono e roda no enfileiramento.

**D7 · Sem encoder em outra GPU.** Avaliado e descartado na aplicação: o nó ComfyUI-MultiGPU (arquivado, sem manutenção) carrega `libcudart.so` no Windows e, com um patch para isso, o ComfyUI aborta ao copiar a saída do encoder T5 entre as GPUs. O LTX segue numa GPU só.

**D8 · Vozes no modo narrado.** `donos_voz` devolve só o narrador quando `modo_voz === 'narrado'`, e o narrador aparece sempre, mesmo sem cena narrada.

## Risks / Trade-offs

- **Imagens marcadas como desatualizadas:** tirar o fallback para a descrição e trocar a ficha pelo lado inglês muda o positivo, então as imagens dos projetos antigos ficam desatualizadas e pedem render de novo. Isso é intencional, porque o prompt antigo estava em português.
- **Mais saída do modelo:** gerar os dois lados aumenta a saída por bloco em cerca de 30%. Se o bloco passar do limite de saída, o lado português vira opcional no esquema, e o `traduzir_prompts` completa depois.
- **Erros da heurística:** um texto em inglês pode ser bloqueado por engano (falso positivo). A mensagem de 409 aponta o campo, e o usuário pode reescrevê-lo.
- **VRAM em 1216x704:** pode faltar VRAM com o Ollama ocupando a GPU. O fallback para Ken Burns já existe, e o padrão fica em 960x544.
- **Custo do 4x:** a ampliação 4x deixa o Ken Burns mais lento. O tempo é conferido na verificação.
