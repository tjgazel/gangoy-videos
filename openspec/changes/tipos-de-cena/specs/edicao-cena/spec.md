## MODIFIED Requirements

### Requirement: Edição de cena
`PATCH /api/projetos/:id/cenas/:ordem` SHALL atualizar qualquer subconjunto de `texto_fala` (até 600 caracteres; vazio vira cena sem fala), `falante` (`narrador` ou nome de personagem do projeto), `prompt_visual` e `prompt_visual_pt` (até 400), `prompt_movimento` e `prompt_movimento_pt` (até 200; vazio vira nulo), `descricao`, `duracao_s` (dentro da faixa do visual do projeto), `tipo` (`grafico`, `imagem` ou `video_ia`), `grafico` (pelos modelos da spec `graficos-cena`) e `efeito_en` e `efeito_pt` (vazio vira nulo) e devolver a cena. Chave desconhecida ou valor inválido SHALL dar 400, assim como `tipo` `grafico` sem gráfico válido e `video_ia` num visual que não permite vídeo IA; projeto ou cena inexistente, 404. A mídia da cena SHALL ficar como está.

#### Scenario: Corrigir a fala (teste automatizado)
- **WHEN** o cliente envia `texto_fala` novo para a cena 3
- **THEN** a resposta e a listagem de cenas trazem o texto novo, e o `audio.wav` da cena continua no disco

#### Scenario: Falante inexistente (teste automatizado)
- **WHEN** o cliente envia `falante` "Zé" num projeto sem esse personagem
- **THEN** a resposta é 400 citando `falante`, e a cena não muda

#### Scenario: Prompt de movimento editado (teste automatizado)
- **WHEN** o cliente envia `prompt_movimento_pt` "a câmera se aproxima devagar" para a cena 2
- **THEN** a resposta e a listagem trazem o texto novo, e o `prompt_movimento` continua como estava

#### Scenario: Duração fora da faixa (teste automatizado)
- **WHEN** o cliente envia `duracao_s: 10` num projeto em `realista`
- **THEN** a resposta é 400 citando a faixa de 3 a 6; num projeto em `livro_ilustrado`, 10 é aceito

#### Scenario: Trocar o tipo da cena (teste automatizado)
- **WHEN** o cliente envia `tipo: "grafico"` com uma `cartela` válida para a cena 4, que tem imagem
- **THEN** a cena volta com o tipo e o gráfico novos, e `imagem.png` continua no disco; `tipo: "grafico"` sem `grafico` dá 400

#### Scenario: Vídeo IA num visual sem vídeo (teste automatizado)
- **WHEN** o cliente envia `tipo: "video_ia"` num projeto `livro_ilustrado`
- **THEN** a resposta é 400 citando `tipo`, e a cena não muda

### Requirement: Assinatura e estado desatualizado
Ao concluir, os jobs de voz, imagem, vídeo, efeito e música SHALL gravar a assinatura (hash) das entradas que usaram: voz = texto falado e voz resolvida; imagem = prompt positivo, negativo, seed, marca do motor de imagem e assinatura de cada referência usada, na ordem (requisito "Motor e referências na assinatura da imagem"); vídeo = assinatura da imagem, duração e prompt de movimento; efeito = texto, duração, seed e, quando houver, assinatura do vídeo; música = clima, duração e seed do bloco. Os estados de voz, de render, de efeito e de música SHALL trazer `desatualizada: true` quando o arquivo existe e a assinatura atual difere da gravada. Assinatura gravada nula (mídia antiga) SHALL contar como em dia.

#### Scenario: Fala editada desatualiza a voz (teste automatizado)
- **WHEN** a cena 2 tem voz sintetizada e o cliente edita o `texto_fala`
- **THEN** o estado de voz traz a cena 2 com `desatualizada: true`; sintetizar de novo volta a `false`

#### Scenario: Ficha editada desatualiza a imagem (teste automatizado)
- **WHEN** a Lia está presente na cena 4, que tem imagem, e a `descricao_visual` da Lia muda
- **THEN** o estado de render traz a imagem da cena 4 desatualizada, e as cenas sem a Lia não

#### Scenario: Mídia antiga (teste automatizado)
- **WHEN** uma cena tem `audio.wav` e assinatura de voz nula
- **THEN** o estado traz `desatualizada: false`

#### Scenario: Efeito editado (teste automatizado)
- **WHEN** a cena 3 tem `efeito.flac` e o cliente muda o `efeito_en`
- **THEN** o estado traz o efeito da cena 3 desatualizado, e a voz e a imagem em dia

#### Scenario: Gráfico fora das referências (teste automatizado)
- **WHEN** a "Ana" está presente nas cenas 2 (`imagem`, com imagem em dia) e 4 (`grafico`), e a referência da Ana é aprovada
- **THEN** o estado de render traz a imagem da cena 2 desatualizada, e a cena 4 continua pronta, com `referencias` e `sem_referencia` vazios

### Requirement: Gerar o pendente do episódio
`POST /api/projetos/:id/episodios/:n/midia` SHALL enfileirar, para as cenas do episódio `n`, a voz das falas sem áudio ou desatualizadas, a imagem das cenas `imagem` e `video_ia` sem imagem ou desatualizadas, o efeito das cenas com `efeito_en` sem efeito ou desatualizado e a música dos blocos sem faixa ou desatualizados. O vídeo de uma cena `video_ia` SHALL ser enfileirado depois que a imagem dela concluir, e já de saída quando só o vídeo estiver faltando ou desatualizado; com a voz da mesma cena ainda na fila (pendente ou executando), o vídeo SHALL esperar essa voz concluir, porque a duração do clipe vem do `audio.wav`, e SHALL NOT ser enfileirado se ela for cancelada; o efeito de uma cena `video_ia` espera o vídeo, e a música espera a última voz do episódio. O corpo opcional `tipos` (subconjunto de `voz`, `imagem`, `video`, `efeito` e `musica`) SHALL limitar o que entra; sem ele, entram todos. Com `tipos` sem `video`, a imagem concluída não encadeia o vídeo. Sem o kit `base`, efeito e música SHALL ficar de fora. A resposta SHALL ser 202 com os jobs; sem nada a fazer, 200 com lista vazia; `tipos` inválido, 400.

#### Scenario: Só o que mudou (teste automatizado)
- **WHEN** no episódio 1 só a cena 2 teve a fala editada e a cena 3, `video_ia`, não tem imagem
- **THEN** são criados o job de voz da cena 2 e o de imagem da cena 3; ao concluir a imagem, entra o vídeo da cena 3

#### Scenario: Só as vozes (teste automatizado)
- **WHEN** o cliente pede a mídia do episódio 1 com `tipos: ["voz"]`, e a cena 2 está sem voz e a cena 3 sem imagem
- **THEN** só o job de voz da cena 2 é criado

#### Scenario: Só as imagens, sem encadear o vídeo (teste automatizado)
- **WHEN** o cliente pede `tipos: ["imagem"]` e a cena 3, `video_ia`, está sem imagem
- **THEN** o job de imagem da cena 3 é criado e, ao concluir, nenhum vídeo é enfileirado

#### Scenario: Cena de imagem não ganha vídeo (teste automatizado)
- **WHEN** a cena 4, do tipo `imagem`, conclui a imagem
- **THEN** nenhum job de vídeo é enfileirado para ela

#### Scenario: Vídeo espera a voz da cena (teste automatizado)
- **WHEN** a cena 3, `video_ia`, tem imagem em dia, vídeo ausente e a voz desatualizada, e o pendente do episódio é pedido
- **THEN** o job de voz da cena 3 é criado e o vídeo fica fora da resposta; ao concluir a voz, entra o `render_movimento` da cena 3

#### Scenario: Tipo inválido (teste automatizado)
- **WHEN** o cliente manda `tipos: ["audio"]`
- **THEN** a resposta é 400 e nenhum job é criado

### Requirement: Gerar a cena
`POST /api/projetos/:id/cenas/:ordem/midia` SHALL enfileirar, só para aquela cena, o que falta ou está desatualizado conforme o tipo: a voz da fala, a imagem (`imagem` e `video_ia`), o vídeo (`video_ia`, encadeado depois da imagem, ou já de saída quando só o vídeo falta, sempre depois da voz da cena que estiver na fila) e o efeito (quando a cena tem `efeito_en` e o kit `base` está instalado). Com `{ "refazer": true }`, SHALL refazer tudo isso mesmo em dia. Sem nada a fazer e sem `refazer`, SHALL responder 200 com lista vazia. Valem as mesmas recusas do render (409 sem inglês, 422 sem checkpoint).

#### Scenario: Só a voz da fala editada (teste automatizado)
- **WHEN** a cena 3 tem tudo gerado e só a fala foi editada
- **THEN** só o job de voz da cena 3 é criado

#### Scenario: Refazer tudo (teste automatizado)
- **WHEN** a cena `video_ia` está em dia e o cliente pede `refazer: true`
- **THEN** são criados os jobs de voz e de imagem, e o vídeo entra quando a imagem concluir

#### Scenario: Refazer um gráfico (teste automatizado)
- **WHEN** a cena `grafico` com efeito está em dia e o cliente pede `refazer: true`
- **THEN** são criados só os jobs de voz e de efeito
