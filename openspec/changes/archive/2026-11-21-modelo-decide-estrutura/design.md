# Design

## Context

Hierarquia atual: 1 projeto = 1 vídeo (`f2-render-export/proposal.md:20`, `num_cenas`
1-120). Cena = clipe 3-6 s (`workflow_comfyui.ts:103`). Prompt do enredo em
`enredo.ts:36-50`; validação do `falante` que trava o cast em `enredo.ts:169-181`;
DELETE+INSERT sem transação em `enredo.ts:184-208`. Banco de vozes sem gênero
(`VozTts = {id, nome}`, `servico_tts.ts:10`); os IDs já codificam gênero no 2º caractere
(`pf_dora` = f). Formulário: modelo em texto livre (`novo_projeto.vue:52`), descrição
200 chars (`:39`), número de cenas (`:86`) e duração (`:72`, max 30 vs schema max 6).

## Goals / Non-Goals

**Goals:** o projeto define só o que o usuário sabe; o modelo decide episódios, cenas,
durações e o cast; o usuário pode editar o cast depois e alimentar um documento.

**Non-Goals:** riscos adiados (ver proposal), multi-workspace.

## Decisions

### D-1: Episódio como projeção, não nova tabela
**Decisão**: `cenas` ganha a coluna `episodio` (inteiro, 1-based). Um episódio é o
conjunto de cenas com o mesmo valor — projeção, sem tabela própria (o episódio não tem
atributo próprio além das cenas e da soma das suas durações). `num_cenas = Σ cenas`.

| Alternativa | Descartada porque |
|---|---|
| Tabela `episodios` à parte | Exigiria CRUD + join; o episódio não tem dado próprio |
| Renomear "cena" para "episódio" | Apagaria a unidade de edição (clipe 3-6 s) que já existe |

### D-2: Distribuição por `max_min_episodio`
**Decisão**: `max_min_episodio` (inteiro ≥ 1, default 5) vive no projeto. O prompt
instrui o modelo a dividir a história em episódios de modo que nenhum passe de X min
(soma das `duracao_s` das cenas ≤ X×60). O modelo decide o número de episódios.

### D-3: Documento é substituição (II), segmentado
**Decisão**: novo campo `documento_historia` (string, texto já extraído). Com documento
presente, o prompt manda o modelo SEGMENTAR a história em episódios sem alterar
personagens nem enredo; personagens vêm do documento. Descrição vazia → usa o documento
inteiro. Upload aceita `.txt`/`.md` (lidos diretos) e `.pdf` (extração via Python
embutido); o app guarda o texto extraído, não o arquivo.

| Alternativa | Descartada porque |
|---|---|
| Documento como "base" (i), modelo inventa | O usuário escolheu II: fiel ao que escreveu |
| Seleção estruturada de capítulo/versículo | O usuário escolheu instrução livre na descrição |

### D-4: Personagens são semente; o modelo descreve
**Decisão**: o JSON do enredo ganha `personagens: [{nome, descricao_visual, genero}]`
com todos que falam (sementes + novos). O sync pós-geração SOMENTE adiciona os
`falante`s novos (por `nome`); os existentes nunca são sobrescritos — a edição do
usuário sobrevive a re-gerações. Renomear preserva o seed (o UPDATE de nome não
recalcula a coluna `seed`; a aparência fica fixa). Personagem novo já recebe voz.

### D-5: Voz por gênero, derivada do id
**Decisão**: a voz nova sai de um round-robin sobre o banco de vozes filtrado pelo
gênero do personagem. O gênero da voz vem do 2º caractere do id (`f`/`m`, ex.
`pf_dora` = feminina); motor ausente (banco vazio) → o personagem nasce sem voz.

| Alternativa | Descartada porque |
|---|---|
| Campo `genero` no `VozTts` via bridge | Exigiria estender o Python; o id já codifica |
| Sempre a voz do narrador | O usuário pediu voz condizente ao gênero |

### D-6: Duração por cena e cast são decisão do modelo
**Decisão**: o prompt devolve `duracao_s` (3-6) por cena e o número de cenas por
episódio. `cenas` ganha a coluna `duracao_s` (3-6, default 5). O render lê a duração da
cena, não `projeto.duracao_cena_s`. Saem do formulário: número de cenas, duração e
modelo (vira `v-select`); a descrição vira `v-textarea` de lore.

| Alternativa | Descartada porque |
|---|---|
| Manter os campos no formulário | O usuário já decidiu que estrutura é do modelo |
| `duracao_s` fixa no projeto | Perderia a variação por cena que o modelo escolhe |
