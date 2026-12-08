# Spec Delta

## MODIFIED Requirements

### Requirement: Gerar o pendente do episódio
`POST /api/projetos/:id/episodios/:n/midia` SHALL enfileirar, para as cenas do episódio `n`, a voz das falas sem áudio ou desatualizadas e a imagem das cenas sem imagem ou desatualizadas; o vídeo de uma cena SHALL ser enfileirado depois que a imagem dela concluir, e já de saída quando só o vídeo estiver faltando ou desatualizado. O corpo opcional `tipos` (subconjunto de `voz`, `imagem` e `video`) SHALL limitar o que entra; sem ele, entram os três. Com `tipos` sem `video`, a imagem concluída não encadeia o vídeo. A resposta SHALL ser 202 com os jobs; sem nada a fazer, 200 com lista vazia; `tipos` inválido, 400.

#### Scenario: Só o que mudou (teste automatizado)
- **WHEN** no episódio 1 só a cena 2 teve a fala editada e a cena 3 não tem imagem
- **THEN** são criados o job de voz da cena 2 e o de imagem da cena 3; ao concluir a imagem, entra o vídeo da cena 3

#### Scenario: Só as vozes (teste automatizado)
- **WHEN** o cliente pede a mídia do episódio 1 com `tipos: ["voz"]`, e a cena 2 está sem voz e a cena 3 sem imagem
- **THEN** só o job de voz da cena 2 é criado

#### Scenario: Só as imagens, sem encadear o vídeo (teste automatizado)
- **WHEN** o cliente pede `tipos: ["imagem"]` e a cena 3 está sem imagem
- **THEN** o job de imagem da cena 3 é criado e, ao concluir, nenhum vídeo é enfileirado

#### Scenario: Tipo inválido (teste automatizado)
- **WHEN** o cliente manda `tipos: ["audio"]`
- **THEN** a resposta é 400 e nenhum job é criado
