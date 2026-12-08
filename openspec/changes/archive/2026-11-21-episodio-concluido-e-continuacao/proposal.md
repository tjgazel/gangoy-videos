## Why

Hoje o episódio seguinte pode ser gerado assim que o anterior tem cenas, mesmo que o anterior ainda esteja sendo corrigido, e o modelo escreve o novo episódio lembrando só do resumo do episódio anterior e das 3 últimas falas. Numa novela longa, o que aconteceu no episódio 2 some no episódio 6. E numa história livre o plano fica preso aos episódios planejados no começo, sem ajustar o rumo ao que de fato foi ao ar.

## What Changes

- **Concluir o episódio:** o usuário marca o episódio como concluído, o que só é aceito com o vídeo final do episódio exportado e em dia. Dá para reabrir, enquanto o seguinte não tiver cenas.
- **Um depois do outro:** o episódio `n` só pode ser gerado com o episódio `n − 1` concluído. Gerar de novo um episódio desfaz a conclusão dele e dos seguintes.
- **Memória da história:** ao concluir, um job do Ollama escreve a memória do episódio (o que aconteceu, como ficaram os personagens, o que ficou em aberto), gravada no banco. O usuário pode ler e corrigir essa memória. Os episódios seguintes recebem no prompt a memória de todos os concluídos.
- **Replanejar os próximos:** numa história sem documento, depois de concluir um episódio, o usuário pode pedir à IA para replanejar os episódios ainda não gerados, com uma instrução opcional. A quantidade pode mudar, como numa novela. Depois da aprovação, o plano passa a aceitar acrescentar e remover episódios que ainda não têm cenas.

## Capabilities

### New Capabilities
- (nenhuma)

### Modified Capabilities
- `episodios`: conclusão do episódio, memória da história, replanejamento, ordem de geração, listagem, edição do plano e prompt do bloco.
- `telas-projeto`: concluir, reabrir, memória e replanejar na etapa Roteiro.

## Fora do escopo

- Projetos com documento continuam com a lista de episódios fixa (as partes do texto): têm conclusão e memória, mas não replanejamento.
- Concluir vários episódios de uma vez, publicar o vídeo ou enviá-lo ao YouTube.
- Prompts em inglês, fichas em inglês e qualidade do vídeo: change `qualidade-video`.

## Impact

- Banco: migration 025 (`episodios.concluido_em` e `episodios.memoria`).
- Backend: rotas de episódio (concluir, reabrir, memória, replanejar), regra de geração, jobs Ollama `memoria_episodio` e `replanejar_plano`, prompt do bloco.
- Frontend: etapa Roteiro e API do cliente.
