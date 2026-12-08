## Why

Hoje o documento é guardado como um texto único, com limite de 60 mil caracteres, e entra inteiro num só pedido ao modelo para montar o plano. Não dá para anexar um livro grande, como a Bíblia, e usar só um trecho ("Gênesis, páginas 5 a 52"), e a numeração de páginas que o usuário vê no rodapé não é a que o app conhece. Também não há como dizer se a IA deve seguir o texto à risca ou usá-lo como inspiração.

## What Changes

- O PDF passa a ser guardado página por página (tabela nova `documento_paginas`), com o rótulo de cada página quando o PDF tem numeração própria.
- **Numeração do PDF:** quando o PDF tem rótulos de página (os números que o leitor de PDF mostra, em geral iguais aos do rodapé), o intervalo é lido nessa numeração; sem rótulos, vale a posição da página no arquivo.
- **Análise prévia:** rota nova `POST /api/documentos/analisar`, que lê o arquivo sem gravar nada e devolve o total de páginas, o tipo de numeração, os rótulos, o começo de cada página e o tamanho de cada uma.
- **Wizard:** ao escolher um PDF, mostra o total de páginas e a numeração usada; com "Da página" e "Até a página" preenchidos, mostra o começo da página inicial e da final, o tamanho do recorte e quantos episódios ele deve render. Com qualquer documento, mostra o interruptor "Seguir a história à risca".
- O envio do documento aceita `pagina_inicio` e `pagina_fim`; o app recorta as páginas e grava o recorte em `documento_historia`.
- **Leitura aos poucos:** com documento, o plano deixa de mandar o recorte inteiro num pedido só. O recorte é dividido em episódios (como hoje, por tamanho e entre parágrafos), e o modelo lê os episódios em lotes de até 12 mil caracteres, levando um resumo acumulado de um lote para o outro. Cada episódio guarda o próprio trecho e o intervalo de páginas de onde veio.
- **Limites:** arquivo de até 50 MB, documento inteiro de até 6 milhões de caracteres e recorte de até 1 milhão (no lugar dos 60 mil). Com documento, o projeto pode ter até 300 episódios; sem documento, continua o teto de 20.
- O projeto ganha `seguir_documento` (padrão: ligado). Ligado, os prompts continuam fiéis ao texto; desligado, a IA usa o documento como base e pode adaptar, resumir e criar cenas e falas.
- O card do episódio mostra as páginas de origem ("Páginas 17–23").

Fora do escopo: gerar as cenas só do episódio 1 e esperar a aprovação do usuário (a cadeia continua gerando todos os episódios até a change `resumo-geral-aprovado`); retomar a leitura do ponto em que falhou (uma falha recomeça a leitura); trocar o intervalo sem reenviar o arquivo; PDF escaneado (continua recusado); e o uso de `seguir_documento` no replanejamento de episódios.

## Capabilities

### New Capabilities
<!-- nenhuma -->

### Modified Capabilities
- `documento-historia`: páginas e rótulos, análise prévia, recorte, limites, leitura aos poucos e prompts conforme `seguir_documento`.
- `episodios`: teto de episódios com documento e intervalo de páginas por episódio.
- `projetos`: o campo `seguir_documento` e os dados de páginas na leitura do projeto.
- `telas-projeto`: prévia do PDF e campos no wizard, e as páginas no card do episódio.

## Impact

- Banco: migration `020_documento_paginas` (tabela nova e colunas em `projetos` e `episodios`).
- Backend: `backend/modulos/documento.ts`, `backend/rotas/documento.ts`, `backend/modulos/enredo.ts` (plano com documento), `backend/modulos/projetos.ts`, `backend/rotas/episodios.ts`, contratos de projeto.
- Frontend: `passo_ideia.vue`, `novo_projeto.vue`, `etapa_roteiro.vue` e `api.ts`.
- Tempo: o plano de um recorte grande vira vários pedidos ao modelo (por exemplo, 13 lotes para 150 mil caracteres), e a cadeia de cenas continua gerando todos os episódios.
