> **Arquivada sem aplicar specs (2026-11-21).** O conteúdo foi entregue pelas changes que vieram depois, entre elas `episodios-e-documento` e `elenco-vozes-e-imagens`, cujas specs já estão em `openspec/specs/`. As tarefas abaixo não foram executadas nesta change, e os deltas daqui ficaram desatualizados.

> **SUBSTITUÍDA** (2026-11-20): C1–C5 → `projetos-e-cast`; C0 e C6 → futura `episodios-e-documento`; tarefa 0.1 → `estabilizar-base`. Não aplicar.

# Proposal

## Why

Hoje o formulário pede ao usuário coisas que só o modelo pode decidir — modelo Ollama
em texto livre, número de cenas, duração por cena — e o cast é uma gaiola: o modelo não
pode inventar personagem fora da lista (`enredo.ts:169-181`). Não há como alimentar um
documento já escrito, nem dividir uma história longa em episódios curtos. E a tela de
detalhe tem um bug ativo (`fetch('http://127.0.1:…')`, `detalhe_projeto.vue:272`). O
projeto deve definir só o que o usuário sabe; a estrutura da história é do modelo.

## What Changes

- **Bug do detalhe (frontend)**: `obter_estado_voz(id)` no lugar do fetch errado; tipo
  `EstadoVoz | null`.
- **Nível episódio (C0)**: `max_min_episodio` por projeto (default 5); o modelo distribui
  a história em episódios de ≤ X min; cada episódio exporta um `.mp4` próprio.
- **Modelo Ollama como `v-select`** (C1).
- **Número de cenas dinâmico** (C2): o modelo decide; `num_cenas = Σ cenas`.
- **Duração por cena 3-6 s** (C3): o modelo decide; nova coluna `duracao_s`.
- **Personagens = semente** (C4): o modelo descreve (nome/visual/gênero); só ADICIONA
  em re-geração (nunca sobrescreve); renomear preserva o seed; personagem novo já ganha
  voz por round-robin que respeita o gênero.
- **Descrição vira lore** (C5): `v-textarea` no lugar do campo de 200 chars.
- **Documento com história escrita** (C6): upload (PDF/texto); o modelo SEGMENTA sem
  alterar personagens nem enredo; descrição vazia → usa o documento inteiro.

## Fora do escopo

- Os riscos adiados (concat CRLF `job_exportar.ts:119`, transação em `enredo.ts:184-206`,
  rollback otimista `voz_projeto.vue:349/365`, download `instalar_ferramentas.ts:219`,
  erro de listen `servidor.ts:694-697`), e o multi-workspace (change `migrar-workspace`).
