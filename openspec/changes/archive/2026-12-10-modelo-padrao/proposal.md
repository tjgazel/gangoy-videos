# Proposal: modelo-padrao

## Why

Hoje cada série guarda o seu modelo do Ollama, e os jobs fora de série (radar, estudo de referências) escolhem o modelo por três regras de reserva diferentes. Com uma placa de 16 GB, cada troca faz o Ollama descarregar um modelo e carregar outro, o que custa minutos e disputa a VRAM com o ComfyUI e a voz. O app passa a ter um modelo de IA só, com visão, escolhido uma vez na tela Sistema.

## What Changes

- Novo: a tela Sistema ganha a seção "Modelo de IA", que lista só os modelos instalados com visão, com o tamanho de cada um e um aviso quando o modelo não cabe na VRAM da placa. Na primeira vez o campo vem com uma sugestão (o menor modelo com visão que cabe), que só vale depois de o usuário salvar.
- Novo: todos os jobs de IA (enredo, plano, cenas, memória, reescrita, tradução, fatos do documento, estudo de vídeo, ficha do canal, termos, triagem e parecer do radar, prévia de voz) usam o modelo do sistema.
- Novo: sem modelo escolhido, o job de IA termina com o erro "Nenhum modelo de IA foi escolhido." e a sugestão "Escolha o modelo de IA em Sistema.", mostrada com um link para a tela Sistema. Não há escolha automática.
- **BREAKING**: sai o campo `modelo` do projeto (API, contrato e coluna `projetos.modelo`), o seletor de modelo do passo Técnica da nova série, o campo "Modelo do Ollama" da aba Configurações e o modelo no card da série.
- **BREAKING**: saem as configurações `ollama_modelo_texto` e `ollama_modelo_visao` e as regras de reserva (modelo do projeto mais recente, primeiro modelo com visão instalado).
- **BREAKING**: `GET /api/ollama/modelos` passa a devolver só os modelos com visão, com `cabe_na_vram`, o modelo escolhido e a sugestão.
- Sai o campo "Modelo para traduzir" do "Criar voz" e o `modelo` do corpo da prévia de voz.
- A política de `keep_alive` não muda.

Fora do escopo: baixar ou apagar modelos do Ollama pelo app; modelo diferente por tipo de job ou por série; pré-carregar o modelo ao abrir o app; mudar `num_ctx`, prompts ou a política de `keep_alive`; ajustar os deltas das changes `formatos` e `tipos-de-cena` (ficam para o ajuste já previsto no roteiro).

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `ferramentas-ollama`: a lista de modelos passa a trazer só os com visão, com tamanho, aviso de VRAM, escolhido e sugestão; entram o modelo de IA do sistema (ler e gravar), o uso dele por todos os jobs, o erro sem modelo e a seção na tela Sistema.
- `projetos`: o projeto deixa de ter `modelo`; enviar o campo é rejeitado.
- `esquema-banco`: `projetos.modelo` entra nas colunas removidas, pela migração `002_projetos_sem_modelo.sql`, que preserva os dados do banco em uso.
- `telas-projeto`: o card da série e o passo Técnica ficam sem modelo; o "Criar voz" fica sem "Modelo para traduzir".
- `painel-projeto`: "Avançado" da aba Configurações fica sem o modelo do Ollama.
- `radar-nichos`: a triagem sem modelo escolhido termina com o erro do modelo do sistema.
- `prompts-bilingues`: a tradução sob pedido usa o modelo do sistema, não o do projeto.
- `cliente-api`: a função de modelos devolve o formato novo e entra a função de gravar o modelo do sistema.

## Impact

- Backend: `backend/ollama/` (serviço, rotas e o módulo novo do modelo do sistema), `backend/projetos/`, `backend/roteiro/`, `backend/documento/`, `backend/traducao/`, `backend/referencias/`, `backend/radar/`, `backend/voz/rotas_vozes_locais.ts`, `banco/migrations/001_esquema.sql`, `compartilhado/contratos/`.
- Frontend: `telas/sistema.tsx` e componente novo da seção, `api.ts`, `telas/novo_projeto.tsx`, `componentes/serie/nova/passo_tecnica.tsx`, `componentes/serie/configuracoes/`, `componentes/serie/avancado_configuracoes.tsx`, `componentes/canal/card_serie.tsx`, `componentes/voz/` e os pontos que mostram a sugestão de erro de um job.
- Testes: cerca de 76 arquivos criam projeto com `modelo:` e precisam perder o campo.
- Banco: sem migração; quem tem banco antigo recria (reconstrução sem compatibilidade).
- Changes planejadas `formatos` e `tipos-de-cena`: os deltas delas de `telas-projeto` e `painel-projeto` ainda citam o modelo do Ollama e precisam ser ajustados depois desta.
