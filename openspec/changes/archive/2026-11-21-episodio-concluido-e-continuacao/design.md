## Context

`listar_episodios` (`backend/rotas/episodios.ts`) só conhece pendente, andamento, pronto e erro. O vídeo final por episódio é `video_final_ep<n>.mp4` (ou `video_final.mp4` com um episódio só), e `estado_final` (`backend/modulos/montagem.ts`) já sabe se ele existe e se está desatualizado (mais velho que algum `video.mp4`/`audio.wav` das cenas). A rota de gerar o episódio `n` exige só que o `n − 1` tenha cenas. `montar_prompt_bloco` (`backend/modulos/enredo.ts`) recebe o enredo geral, o cast, o resumo do episódio anterior e as 3 últimas falas; não há memória acumulada. `gerar_plano` apaga tudo; o `PUT /plano` proíbe mudar a lista depois da aprovação. Os personagens e as fichas sobrevivem entre episódios (o cast só cresce).

## Decisions

**D1 · Migration 025.** `episodios` ganha `concluido_em INTEGER` e `memoria TEXT`, nulas. Nenhum episódio existente fica concluído: o usuário conclui os já prontos pela tela.

**D2 · Concluir exige o vídeo final em dia.** A rota usa `estado_final` com `arquivo_final(n, multi)` e as cenas do episódio. Reabrir só é aceito enquanto o episódio seguinte não tem cenas, para a memória que guiou o seguinte não ficar inconsistente com um anterior reaberto e mudado. Editar um episódio concluído continua permitido (a `episodio-editavel` não bloqueia): o vídeo final fica desatualizado e a listagem mostra isso; a conclusão não é desfeita automaticamente.

**D3 · Ordem pela conclusão.** A regra "anterior com cenas" vira "anterior concluído". Gerar de novo o episódio `n` apaga as cenas de `>= n` (como hoje) e também `concluido_em` e `memoria` desses episódios, na mesma transação.

**D4 · Memória como texto livre.** Job Ollama `memoria_episodio` com resposta JSON `{ "ok": true, "memoria": "..." }` (até 2.000 caracteres), prioridade interativa, enfileirado pela conclusão. O prompt pede três partes curtas: o que aconteceu, como ficaram os personagens, o que ficou em aberto. Entram o resumo do episódio, as memórias anteriores (para não repetir) e as cenas do episódio (`falante: fala — descrição`), cortadas em 12.000 caracteres. Descartado guardar fatos estruturados (lista de eventos, estados por personagem): mais rígido, mais tokens e mais erros de validação num modelo local; o texto livre é editável pelo usuário.

**D5 · Memória no prompt do bloco.** Uma função `memoria_ate(banco, projeto_id, n)` junta as memórias dos episódios concluídos `< n`, em ordem, cada uma com "Episódio k:". Acima de 8.000 caracteres corta primeiro as mais antigas, mantendo inteira a do `n − 1`. O resumo do episódio anterior continua no prompt, como hoje.

**D6 · Replanejar só o que não foi gerado.** Job `replanejar_plano` (referência `enredo:<id>:replanejar`, para a etapa roteiro mostrar andamento e erro pela regra que já existe) com o mesmo esquema de episódios do plano (`titulo`, `resumo`, `momentos` de 2 a 8). Numa transação, apaga os episódios sem cenas e insere os novos a partir de `k + 1`, onde `k` é o último episódio com cenas; o total fica limitado a 20. A aprovação continua valendo. Descartado replanejar automaticamente ao concluir: gasta GPU sem o usuário pedir e muda o plano que ele pode querer manter.

**D7 · Edição do plano depois da aprovação.** O `PUT /plano` passa a aceitar lista diferente sem documento quando os episódios com cenas mantêm número e posição (prefixo igual); só os episódios sem cenas podem entrar, sair ou ser renumerados. Na tela, `plano_roteiro.vue` mostra "Remover" só nos episódios sem cenas e "Acrescentar episódio" sem documento.

**D8 · Tela.** Os botões de concluir, reabrir e a memória ficam no card do episódio da etapa Roteiro, que já mostra estado e botões de gerar. O "Gerar este episódio" usa `concluido` do episódio anterior. O vídeo final vem da própria listagem (`final`), sem outra chamada.

## Risks / Trade-offs

- Exigir o vídeo final para concluir obriga a exportar cada episódio antes de seguir, o que é a intenção (o usuário valida o resultado), mas torna a ida do episódio 1 ao 2 mais lenta.
- A memória é um resumo do modelo local e pode errar um detalhe; por isso é visível e editável, e a do episódio anterior nunca é cortada.
- Replanejar descarta os episódios sem cenas, inclusive edições manuais feitas neles; o diálogo avisa antes.
