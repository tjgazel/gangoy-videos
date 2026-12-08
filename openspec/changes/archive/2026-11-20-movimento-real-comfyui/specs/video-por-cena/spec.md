# Spec Delta

## MODIFIED Requirements

### Requirement: Geração dos vídeos pendentes
O sistema SHALL enfileirar o vídeo apenas das cenas que têm `imagem.png` e não têm `video.mp4`,
e SHALL permitir gerar ou refazer o vídeo de uma cena específica que tenha imagem, nos dois
modos do projeto: `ken_burns` enfileira `render_video` e `movimento` enfileira
`render_movimento`, ambos com referência `video:<projeto_id>:cena_<n>`.

#### Scenario: Só cenas pendentes (teste automatizado)
- **WHEN** um projeto de 4 cenas tem imagem nas cenas 1, 2 e 3 e vídeo só na 1, e o usuário
  pede "Gerar vídeos pendentes"
- **THEN** a resposta é 202 com dois jobs, de referências `video:<id>:cena_2` e `video:<id>:cena_3`

#### Scenario: Nada pendente (teste automatizado)
- **WHEN** nenhuma cena tem imagem sem vídeo
- **THEN** a resposta é 202 com lista de jobs vazia e nenhum job é criado

#### Scenario: Modo movimento ainda indisponível (teste automatizado)
- **WHEN** o projeto está com `modo_video: "movimento"`, o pacote do modelo está instalado e o
  vídeo de uma cena é pedido
- **THEN** a resposta não é mais 422 de "em breve": o modo está disponível e segue o cenário abaixo

#### Scenario: Modo movimento com pesos instalados (teste automatizado)
- **WHEN** o projeto está com `modo_video: "movimento"`, o pacote do modelo está instalado e o
  vídeo de uma cena é pedido
- **THEN** a resposta é 202 com um job `render_movimento` de referência `video:<id>:cena_<n>`
