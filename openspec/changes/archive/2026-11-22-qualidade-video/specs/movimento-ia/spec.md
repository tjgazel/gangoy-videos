# Spec Delta

## ADDED Requirements

### Requirement: Parâmetros do LTX
O grafo LTX SHALL usar a resolução da configuração `movimento_ltx_resolucao`, entre `832x480`, `960x544` e `1216x704`, com padrão `960x544`. O prompt negativo dos workflows de movimento SHALL ser o `NEGATIVO_MOVIMENTO`, próprio para vídeo (tremor, deformação, quadros borrados, texto), e não o negativo do SDXL. Passos, cfg e sampler continuam os atuais.

#### Scenario: Resolução da configuração (teste automatizado)
- **WHEN** a configuração está em `1216x704` e o workflow LTX é montado
- **THEN** `LTXVImgToVideo` recebe `width` 1216 e `height` 704; sem a configuração, recebe 960 e 544

#### Scenario: Negativo de vídeo (teste automatizado)
- **WHEN** o vídeo de uma cena é enfileirado
- **THEN** o negativo do job é o `NEGATIVO_MOVIMENTO` e não o negativo da imagem

### Requirement: Prompt de movimento por cena
O positivo do vídeo SHALL ser o `prompt_movimento` da cena seguido do `prompt_visual`. Sem `prompt_movimento`, SHALL ser usado o sufixo atual (`subtle natural motion, gentle camera movement`). O `prompt_movimento` SHALL entrar na assinatura do vídeo.

#### Scenario: Movimento da cena no positivo (teste automatizado)
- **WHEN** a cena tem `prompt_movimento` "the girl turns her head, slow camera push-in"
- **THEN** o positivo do job de vídeo começa por esse texto e não contém o sufixo fixo

#### Scenario: Movimento editado desatualiza o vídeo (teste automatizado)
- **WHEN** o `prompt_movimento` de uma cena com vídeo gerado muda
- **THEN** a listagem marca o vídeo da cena como desatualizado e a imagem não
