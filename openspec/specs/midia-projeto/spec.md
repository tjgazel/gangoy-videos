# midia-projeto Specification

## Purpose
Entrega segura, ao frontend, dos arquivos de mídia gerados no workspace de um projeto
(imagem, vídeo e áudio por cena e vídeo final), e a prévia desses arquivos na interface.

## Requirements

### Requirement: Rota de mídia restrita à pasta do projeto
`GET /api/midia/:projeto_id/*caminho` SHALL servir o arquivo `caminho`, relativo à pasta do
projeto no workspace. A rota SHALL recusar com `400` caminho absoluto, segmento `..`, barra
invertida ou byte nulo, e qualquer caminho cujo resolvido saia da pasta do projeto. Projeto
inexistente ou arquivo ausente SHALL responder `404`. Todo erro SHALL usar o corpo padrão
`{ erro, sugestao? }` em pt-BR.

#### Scenario: Travessia de diretório bloqueada (teste automatizado)
- **WHEN** o caminho é `../outro/cena_1/imagem.png`, `%2e%2e/x.png`, `C:/x.png`, `/etc/x.png`
  ou `cena_1\..\..\x.png`
- **THEN** a resposta é `400` e nenhum byte de fora da pasta do projeto é lido

#### Scenario: Projeto ou arquivo ausente (teste automatizado)
- **WHEN** o projeto não existe ou `cena_9/imagem.png` não existe na pasta do projeto
- **THEN** a resposta é `404` com `erro` em pt-BR

### Requirement: Tipos de mídia servidos
A rota de mídia SHALL aceitar só as extensões `png`, `jpg`, `jpeg`, `webp`, `mp4`, `wav` e
`mp3` (outras: `415`), SHALL responder com o `Content-Type` da extensão e
`Cache-Control: no-cache`, e SHALL atender pedidos parciais com `Range`.

#### Scenario: Imagem da cena servida (teste automatizado)
- **WHEN** existe `cena_1/imagem.png` na pasta do projeto e o cliente pede `cena_1/imagem.png`
- **THEN** a resposta é `200` com `Content-Type: image/png` e os bytes do arquivo

#### Scenario: Extensão fora da lista branca (teste automatizado)
- **WHEN** o caminho aponta para `gangoy.sqlite` ou `cena_1/prompt.json`
- **THEN** a resposta é `415`

#### Scenario: Pedido parcial com Range (teste automatizado)
- **WHEN** o cliente pede um `.mp4` com `Range: bytes=0-99`
- **THEN** a resposta é `206` com `Content-Range` e exatamente 100 bytes

### Requirement: Prévia de mídia no frontend
O componente de prévia SHALL mostrar imagem, vídeo ou áudio conforme a extensão, a partir
da rota de mídia, com placeholder enquanto não houver arquivo, estado de erro com texto em
pt-BR quando o carregamento falhar, e um parâmetro de versão derivado de `atualizado_em`
na URL, para que um arquivo re-gerado apareça sem recarregar a página.

#### Scenario: Placeholder, imagem e erro (teste automatizado)
- **WHEN** o componente recebe caminho nulo, depois um `.png` com `atualizado_em`, depois um
  evento de erro do elemento
- **THEN** mostra o placeholder, depois `<img>` com `src` terminando em `?v=<atualizado_em>`,
  depois a mensagem de erro

#### Scenario: Nova versão troca a URL (teste automatizado)
- **WHEN** `atualizado_em` muda para o mesmo caminho
- **THEN** o `src` muda e o navegador busca o arquivo novo
