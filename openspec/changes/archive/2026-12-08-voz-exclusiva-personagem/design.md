# Design

## Context

- `escolher_voz` (`backend/modulos/voz.ts`) é pura e é chamada por `gravar_cast` (`enredo.ts`, em três momentos: elenco, plano e episódio novo) e por `migrar_vozes_antigas.ts`. Ela nunca devolve nulo com o banco cheio.
- `resolver_voz` cai no narrador para personagem sem voz; `rotas/cenas.ts` repete esse fallback.
- A coluna `personagens.voz` já aceita nulo, e os contratos também.
- Os disparos de áudio e vídeo passam por `enfileirar_voz_cena`, `enfileirar_video_cena` e `enfileirar_plano_midia`; a exportação tem rota própria. `servico_estado_projeto.ts` já calcula motivos de bloqueio da etapa de montagem.

## Goals / Non-Goals

**Goals:** voz exclusiva por personagem dentro do projeto, sempre do mesmo gênero e faixa; personagem sem voz em vez de voz errada; áudio, vídeo e exportação bloqueados no backend e na tela até todos terem voz.

**Non-Goals:** gerar vozes automaticamente; exclusividade entre projetos diferentes; checar gênero e faixa na escolha manual.

## Decisions

- **D1 · Uma função pura de pendências.** `pendencias_voz(personagens, modo)` em `voz.ts` devolve os nomes dos personagens sem voz. As rotas e o estado do projeto usam a mesma função, para backend e tela nunca divergirem. *Alternativa descartada:* checar no job `sintetizar_voz`, que só falharia depois de enfileirar.
- **D2 · Bloqueio no enfileiramento.** O 409 sai de `enfileirar_voz_cena`, `enfileirar_video_cena`, `enfileirar_plano_midia` e da rota de exportação, por um `assegurar_vozes(projeto)` que lança `ErroOperacional` com os nomes. O `resolver_voz` também lança, como última defesa (cena gerada por outro caminho).
- **D3 · Escolha manual só checa exclusividade.** Gênero e faixa não são impostos na troca manual: o seletor já lista primeiro as vozes do gênero, e o editor pode ter um motivo (voz de criança dublada por adulta). A exclusividade é imposta, incluindo o narrador.
- **D4 · Ordem do catálogo, sem rodízio.** A primeira candidata livre na ordem do catálogo (padrão primeiro, depois as criadas por data) é simples e previsível; o rodízio `k mod n` existia só para repetir vozes, o que agora é proibido.
- **D5 · Ajuste no boot, depois da troca das vozes antigas.** `ajustar_vozes_exclusivas(banco)` roda logo após `migrar_vozes_antigas`, numa transação, por projeto e na ordem de criação dos personagens (`criado_em`, depois id): quem nasceu primeiro mantém a voz. É idempotente: num projeto já ajustado nada muda. Personagem cuja voz muda tem as cenas desatualizadas pela assinatura, como em qualquer troca de voz.
- **D6 · Criar voz pelo cartão.** O cartão abre o `criar_voz.vue` com gênero e faixa preenchidos (props novas) e, no `salva`, atribui a voz ao personagem pela rota de troca já existente.

## Risks / Trade-offs

- Com só duas vozes padrão por gênero e faixa, projetos com elenco maior terão vários personagens sem voz e ficarão bloqueados até o editor criar vozes. É o comportamento pedido; o alerta e o botão "Criar voz" no cartão encurtam o caminho.
- O ajuste no boot muda vozes de projetos existentes (no banco atual, os 18 personagens com `padrao-narrador_m`). Antes de rodar no workspace real, fazer uma cópia do `gangoy.sqlite`.
