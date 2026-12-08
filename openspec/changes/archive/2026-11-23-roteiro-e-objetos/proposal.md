# Proposal

## Why

O episódio 1 de "As aventuras de Léo e o Dragão" saiu com três problemas que nascem antes do vídeo:
- **História repetida:** o bloco do momento 1 ("Léo caminha pela praia") contou o episódio inteiro, e o bloco do momento 2 contou o achado do ovo de novo, com as mesmas falas. O prompt do bloco recebe o resumo do episódio inteiro e só as 3 últimas falas, sem saber o que já aconteceu nem o que fica para depois.
- **Objeto que muda:** o ovo é azul na cena 4 e laranja nas cenas 8 e 17. Personagens têm ficha visual fixa; objetos e lugares não.
- **Ação errada na imagem:** na cena 8 o ovo aparece flutuando ao lado do Léo, em vez de nas mãos dele; o vídeo só anima o que a imagem já trazia.

## What Changes

- **Roteiro por bloco:** o prompt do bloco recebe a lista dos momentos do episódio com o atual marcado e a descrição curta de todas as cenas já escritas no episódio, com a regra de não repetir acontecimentos nem adiantar os momentos seguintes.
- **Fichas de objetos e cenários:** o plano da história passa a listar os objetos e lugares recorrentes (que aparecem em 2 ou mais cenas, ou que são importantes para o enredo), com descrição visual fixa em português e inglês. Os blocos podem acrescentar fichas novas. A ficha entra no prompt da imagem quando o objeto ou o lugar aparece na cena.
- **Ser vivo é personagem:** um ser que nasce ou passa a agir (o dragão que sai do ovo) ganha ficha de personagem; o ovo continua como objeto.
- **Contato na imagem:** o roteiro descreve o contato com o objeto de forma concreta ("holding the egg with both hands against his chest"), e "floating objects" entra no prompt negativo.
- **Tela:** a etapa Personagens ganha as seções "Objetos" e "Cenários", com cards editáveis (sem gênero nem voz).
- **Backend:** coluna `tipo` nas fichas (`personagens`) e `cenario` na cena (migration 029).

## Capabilities

### New Capabilities
- Nenhuma.

### Modified Capabilities
- `episodios`: o prompt do bloco leva os momentos e as cenas já escritas, com a regra de não repetir nem adiantar.
- `enredo-cenas`: o plano e os blocos devolvem objetos e cenários; a cena grava o cenário e os objetos presentes; regra de contato e de ser vivo.
- `personagens`: fichas de tipo objeto e cenário.
- `render-comfyui`: o prompt da imagem leva as fichas de objetos e do cenário, e o negativo ganha "floating objects".
- `telas-projeto`: a etapa Personagens mostra e edita objetos e cenários.

## Impact

- **Backend:** migration 029; `personagens.ts`; `enredo.ts` e `esquema_enredo.ts` (plano, bloco, gravação); `prompt_cena.ts`; rotas de personagens; contrato do personagem.
- **Frontend:** `etapa_personagens.vue`, `card_personagem.vue` e `api.ts`.
- **Imagens existentes:** como o prompt negativo muda, todas as imagens aparecem como desatualizadas; nada é refeito sozinho.
- **Fora do escopo:**
  - conferência automática da imagem por um modelo de visão;
  - aparência por fases de um personagem (filhote, adulto);
  - sincronia labial e continuidade de quadro entre clipes;
  - trocar o modelo de vídeo padrão (a verificação só compara LTX e Wan 2.2 5B).
