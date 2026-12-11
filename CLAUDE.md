# CLAUDE.md (Claude Code, projeto com Ollama local)

As regras comuns (idioma, Ollama e GPU local, contexto, subagentes, OpenSpec, Graphify) ficam no `AGENTS.md`, que o opencode e o dsh leem direto:

@AGENTS.md

## Específico do Claude Code
- **Fluxo único:** o OpenSpec é o fluxo de desenvolvimento deste projeto. Não use plugins de fluxo ou de plano (como o superpowers) e não crie arquivos em `docs/superpowers/`.
- **Memória:** o claude-mem fica ligado aqui, para compartilhar a memória com o opencode e o dsh; a memória nativa do Claude Code continua valendo.
- **Comandos e skills:** `/opsx:propose`, `/opsx:apply`, `/opsx:archive`, `/opsx:explore`, `/opsx:update` e `/opsx:sync` (em `.claude/commands/opsx/`), com as skills `openspec-*` em `.claude/skills/`.
- **Subagentes em paralelo:** o limite de 1 por vez do `AGENTS.md` vale só para agentes que rodam no Ollama local (opencode, dsh). O Claude Code roda na nuvem da Anthropic e não usa a GPU daqui: rode subagentes em paralelo sempre que as tarefas não tocarem os mesmos arquivos.
- **Modelos dos subagentes (pedido do usuário):** Fable para planejar (propose, design) e decisões difíceis, havendo cota; Opus como segunda opção nesses casos; Sonnet para tarefas médias e difíceis de implementação; Haiku para as simples (buscas, leituras, edições mecânicas). Pense antes de agir: decisões de ordem e escopo se conferem no `openspec/roteiro.md` antes de propor.
