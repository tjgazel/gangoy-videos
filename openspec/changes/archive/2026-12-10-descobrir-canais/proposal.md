# Proposal: descobrir-canais

## Why
O app começa hoje pelo meio: a biblioteca de referências só aceita um link que o usuário já conhece. Falta a porta de entrada do fluxo (item 4 de `openspec/roteiro.md`): partir de um nicho, achar os canais que crescem nele, saber se o nicho vale a pena e levar os escolhidos direto para o estudo de referências, que alimenta a change `formatos`.

## What Changes
- **Radar de nichos** (aba nova "Radar" em Descobrir): temas globais com palavras-chave, exclusões, idiomas (pt, en) e canal do app opcional. A IA local sugere os termos de busca, o usuário revisa e vê o custo de cota antes de rodar. A busca só roda quando o usuário pede.
- **Busca pela YouTube Data API** com API key (metadados e estatísticas), com **yt-dlp de fallback** quando falta a chave ou o saldo do dia (candidatos com o selo "dados parciais").
- **Ranking por idioma** pela nota "cresce agora" (views recentes, views por inscrito, idade do canal, cadência), com salvar, descartar e filtros.
- **Triagem "é dark?"** pela visão local, olhando as thumbnails: automática nos 15 melhores de cada idioma depois da busca, botão "Avaliar" nos demais.
- **Avaliação do nicho:** painel de números do tema, parecer da IA local (selo "opinião da IA"), evolução entre as buscas do mesmo tema e comparação de temas lado a lado.
- **"Estudar"** num candidato cadastra a referência, estuda com a pré-seleção automática (3 fora da curva + 2 recentes) e, se o tema tem canal, vincula a referência a ele.
- **Configurações:** o cartão YouTube ganha a API key (segredo), o botão "Testar chave" e o modal "Como conseguir as credenciais", com links que abrem no navegador externo.
- **Descobrir** passa a ter as abas Radar e Biblioteca (a tela de referências atual).
- Banco de teste recriado (tabelas novas em `001_esquema.sql`).

Fora do escopo: busca periódica ou em segundo plano, conexão OAuth da conta e publicação, Analytics do próprio canal (treinador), leitura de comentários, download de vídeo dentro do radar (continua só no estudo), Google Trends e estimativa de receita, idiomas além de pt e en, pedido de aumento de cota.

## Capabilities

### New Capabilities
- `radar-nichos`: temas, termos de busca, cota, busca de canais (API e fallback), nota e ranking, triagem dark, avaliação do nicho (painel, parecer, evolução, comparação), candidato que vira referência e a tela Radar.

### Modified Capabilities
- `estudo-referencias`: cadastro com estudo automático depois da listagem; a biblioteca vira a aba "Biblioteca" de Descobrir.
- `configuracao-provedores`: API key do YouTube, teste da chave e modal das credenciais.
- `esquema-banco`: tabelas `temas`, `buscas` e `candidatos`.
- `estrutura-codigo`: pasta `backend/radar/` na lista de funcionalidades (e `linha_do_tempo`, que faltava na spec).

## Impact
- Banco: `001_esquema.sql` (três tabelas novas).
- Backend: `backend/radar/` (novo: repositório, cliente da API, cota, pontuação, painel, quatro jobs e rotas), `backend/referencias/` (busca por yt-dlp e estudo automático), `backend/provedores/` (campo e teste da chave), `backend/fila/manipuladores_jobs.ts`, `backend/nucleo/servidor.ts`.
- Contratos: `radar.ts` (novo), `referencias.ts`, `provedores.ts`.
- Frontend: tela Descobrir com abas, componentes do radar, cartão do YouTube em Configurações.
- Rede: primeira chamada do app a uma API externa (`www.googleapis.com/youtube/v3`) e download de thumbnails (`i.ytimg.com`); nenhum dado do usuário é enviado além dos termos de busca.
- A change `formatos` não muda: continua lendo só referências com ficha.
