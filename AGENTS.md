# AGENTS.md (regras comuns: opencode, Claude Code e dsh)

Fonte única de regras do projeto. O opencode e o dsh leem este arquivo direto; o `CLAUDE.md` o importa com `@AGENTS.md`. O que é de um agente só fica no próprio arquivo dele (`CLAUDE.md`, `opencode.json`).

## Idioma
**Responda sempre em português do Brasil**, com acentuação e ortografia corretas (nunca troque "ç", "ã", "é" por letras sem acento), em respostas, perguntas, resumos e artefatos do OpenSpec.
- Comentários e identificadores novos seguem o idioma do arquivo (majoritariamente português).
- Não traduza identificadores de código, comandos de terminal, nomes de ferramentas nem mensagens de erro literais. Termos técnicos consagrados (commit, branch, mock, deploy) ficam em inglês.

## Ollama local, contexto e subagentes
O modelo roda no Ollama local, com a GPU quase toda ocupada pelo modelo e pelo KV cache.
- **Um subagente por vez, sempre**, sem pedir outro modelo nem outra janela de contexto (dois ao mesmo tempo dobram a espera e podem recarregar o modelo).
- **Não passe da janela de contexto:** o Ollama descarta o começo da conversa sem erro. Localize com `grep` e `glob`, leia só os trechos necessários, filtre saídas longas com `head` e `tail` e nunca leia um arquivo grande inteiro.
- **Altere com edições pontuais e crie arquivos grandes em partes** (módulos de até uns 300 linhas), conferindo se cada parte ficou completa. A resposta tem limite de tokens (inclui o raciocínio) e o Ollama só devolve a chamada de ferramenta depois de gerá-la inteira: arquivo grande deixa a conexão muda e dá "socket closed".
- **Se algo ficar lento ou travar,** confira `ollama ps` (`100% GPU`) antes de culpar o código.
- **Não invente:** use o Context7 para API de framework que você não conhece bem; não afirme nada sobre o código ou uma API sem verificar, e se não encontrar, diga que não encontrou. Um passo de cada vez, confirmando o resultado antes de seguir.
- **Delegue ao subagente somente leitura** (`explore` no opencode, `Explore` no Claude Code) **o que gera muito texto** do qual você precisa apenas do resultado (buscar em muitos arquivos, ler documentos longos, investigar um erro, analisar saída grande de testes). Se bastar ler um ou dois arquivos pequenos, faça você mesmo. O seu contexto guarda o objetivo, as decisões e o estado, não a exploração.
- **Em `apply`, execute cada tarefa bem delimitada num subagente de uso geral** (`general` no opencode, `general-purpose` no Claude Code; um por vez, mesmo modelo local): ele abre um contexto limpo, implementa com o teste primeiro e devolve um resumo de até 15 linhas. A sessão principal só coordena: prompt autocontido, revisão do diff e re-rodo do teste antes de marcar a tarefa como concluída.
- **Pedido autocontido** (objetivo, onde procurar, o que não fazer, formato), porque o subagente não vê a conversa; peça até 15 linhas, com `arquivo:linha` e uma conclusão. Confira por amostra um ou dois caminhos citados e grave em `design.md` ou `tasks.md` da change o que precisa sobreviver. Decidir e perguntar ao usuário é com você; marcar a tarefa como concluída só depois de revisar o diff e re-rodar o teste.

## Desenvolvimento com OpenSpec
Funcionalidade nova ou grande (lógica nova em mais de 1 arquivo, ou mais de 3 tarefas) segue o OpenSpec, com artefatos em `openspec/changes/<nome>/` (proposal, specs, design, tasks). Correção pequena não precisa: corrija e teste.
- **Roteiro:** a ordem das changes da reconstrução fica em `openspec/roteiro.md`. Antes de propor, confira ali qual é a próxima; ao propor, arquivar ou reordenar, atualize o arquivo.
- Fluxo: `propose` (planejar) → `apply` (implementar) → `archive` (arquivar). `explore` é para pensar antes de planejar; `update` e `sync` ajustam a change e as specs.
- Como chamar: Claude Code `/opsx:propose`; opencode `/opsx-propose`; dsh pela skill `openspec-propose`. Os demais seguem o mesmo padrão (`apply`, `archive`, `explore`, `update`, `sync`).
- No opencode, rode os comandos `/opsx-*` no agente `build`: o agente `plan` só grava em `~/.opencode/plan/`, nunca em `openspec/`. Se o plano já estiver lá, **mova-o** com `mv` (nunca reescreva o conteúdo) para `openspec/changes/<nome>/` e confira que `~/.opencode/plan/` ficou sem os arquivos.
- Não escreva código antes de o usuário aprovar o planejamento: `propose` só cria artefatos e para.
- As regras específicas deste projeto (tamanho de tarefa, teste primeiro, resumo por tarefa) estão em `openspec/config.yaml` e já entram nos artefatos e no `apply`.
- Ao receber "continuar" ou uma ordem de executar, aja na mesma resposta (chame a ferramenta). Nunca encerre o turno só descrevendo o que vai fazer.

## Estrutura do código (vale para toda change)
- A spec `openspec/specs/estrutura-codigo/spec.md` diz onde fica cada parte, e `testes/estrutura/estrutura_codigo.test.ts` a confere: pasta nova na raiz, pasta nova em `backend/` ou `compartilhado/`, ou import fora do lugar faz a suíte falhar.
- Código usado por mais de um lado (frontend, backend, Electron, vídeo do Remotion) fica em `compartilhado/`; ele não importa `backend/`, `frontend/` nem `electron/`.
- Ao propor uma change que cria pasta ou move código entre lados, inclua o delta de `estrutura-codigo` e o ajuste do teste. Não crie pasta na raiz sem isso.

## Testes visuais (obrigatório)
- **Testes em tela serão feitos usando o Chrome** (Claude in Chrome, a extensão no Chrome do usuário). Não dê a verificação visual por feita só pela API ou pelos testes automatizados.
- O navegador interno (o painel de navegador do app) só entra quando não for possível usar o Chrome; nesse caso, avise o usuário que a verificação foi feita nele.

## Mapa do código (Graphify)
Só vale se existir `graphify-out/graph.json` no projeto (grafo local, sem custo de LLM).
- Estrutura (onde fica X, quem chama Y, impacto de mudar Z): `graphify query "<pergunta>" --budget 1500`, `graphify path "A" "B"`, `graphify explain "X"`, `graphify affected "X"`. Nomes exatos, rotas e configuração: `grep`.
- Depois de alterar código, rode `graphify update .`. Não leia `GRAPH_REPORT.md` inteiro.
- Se o grafo não existir, não o crie: sugira `graphify extract . --code-only` e `graphify cluster-only .`.
