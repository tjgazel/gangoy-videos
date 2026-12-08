# Proposal

## Why

Hoje um projeto é um vídeo só, com no máximo 30 cenas (`CHECK` em `003_projetos.sql`), e o enredo
sai de uma única chamada ao Ollama. Não dá para contar uma história longa em episódios curtos nem
partir de uma história que o usuário já escreveu. Esta change entrega as fatias C0 (episódios) e C6
(documento) da antiga `modelo-decide-estrutura` (change 10 do roadmap).

## What Changes

- **Máx. minutos por episódio** no projeto (`max_min_episodio`, de 1 a 30, padrão 3), no passo
  Técnica do wizard.
- **Enredo em duas fases**:
  1. o job de enredo pede ao modelo o enredo, o cast e a lista de episódios (título e resumo);
  2. um job por episódio, em sequência, gera as cenas daquele episódio.

  Cada chamada cabe no limite de saída do modelo local. O roteiro permite gerar de novo a partir
  de um episódio.
- **Episódio nas cenas:** a cena ganha `episodio`, e a `ordem` continua global. As etapas Roteiro,
  Cenas, Render e Voz agrupam as cenas por episódio.
- **Exportação por episódio:** um mp4 por episódio, cada um com o próprio botão e player na
  Montagem. Projeto com um episódio só continua gerando `video_final.mp4`.
- **Documento com a história:**
  - upload de `.txt`, `.md` ou `.pdf` (o PDF é lido pelo `unpdf`, no Node);
  - o app guarda só o texto extraído;
  - com documento, o servidor divide o texto em episódios, e o modelo só segmenta cada parte em
    cenas, sem mudar o enredo nem os personagens.
- **Banco:**
  - migration `015`: recria `projetos` sem o teto de 30 em `num_cenas` e com os campos novos;
  - migration `016`: coluna `episodio` nas cenas e tabela `episodios`.

  O executor de migrations ganha um modo com as chaves estrangeiras desligadas, para recriar uma
  tabela sem disparar o `ON DELETE CASCADE`.

## Capabilities

### New Capabilities
- `episodios`: plano de episódios do projeto, geração das cenas por episódio e regeração a partir
  de um episódio.
- `documento-historia`: upload, extração e uso do texto de uma história já escrita.

### Modified Capabilities
- `enredo-cenas`: o enredo passa a ter duas fases, e o teto de cenas passa a valer por episódio.
- `projetos`: campo `max_min_episodio` e preservação dos campos novos no PUT.
- `export-video`: exportação por episódio.
- `pipeline-producao`: a montagem passa a contar um vídeo final por episódio.
- `telas-projeto`: wizard (minutos por episódio e upload) e agrupamento por episódio nas etapas.
- `banco-migracoes`: modo sem chaves estrangeiras para recriar tabelas.
- `cliente-api`: funções de documento e de regerar a partir de um episódio.

## Fora do escopo

- Regerar um episódio do meio sem refazer os seguintes. A `ordem` global e as pastas `cena_<ordem>`
  impedem isso; a regeração vale "a partir do episódio N".
- Vídeo único com todos os episódios juntos.
- OCR de PDF escaneado: só PDF com texto selecionável.
- Edição manual da lista de episódios (título e resumo) pela tela.
- A change `migrar-workspace` (change 11).
