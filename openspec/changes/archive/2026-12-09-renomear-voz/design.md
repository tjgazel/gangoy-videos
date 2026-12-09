# Design

## Context

A tabela `vozes_locais` já guarda `nome`; o catálogo e o seletor leem o nome dela. A voz padrão é semeada uma vez por chave (`CHAVE_VOZES_PADRAO_SEMEADAS`) e "Restaurar" só recria ids ausentes, então um UPDATE do nome não é desfeito por nenhum dos dois. Hoje não há nomes repetidos no banco do workspace.

## Decisions

- **D1 · PATCH só com `nome`.** A rota aceita só `{ nome }` e ignora outros campos. *Descartado:* PATCH genérico (descrição, semente), porque mudar a semente muda o som de uma voz em uso sem desatualizar as cenas.
- **D2 · Uma função de nome para todos os caminhos.** `validar_comuns` já faz o trim e o 400 de vazio; uma `assegurar_nome_livre(nome, id_ignorado?)` faz a checagem de unicidade (`lower(trim(nome))`) e lança 409. Criar, clonar e renomear chamam as duas, para as mensagens não divergirem. Na clonagem, a checagem vem antes de copiar o áudio, para não deixar arquivo órfão.
- **D3 · Checagem no código, sem índice único.** *Descartado:* índice `UNIQUE` em `lower(trim(nome))` por migração: ele devolveria erro de SQLite em vez de 409 em pt-BR e falharia a migração se um workspace antigo tivesse repetições.
- **D4 · Padrão recriada com nome ocupado ganha sufixo.** Semeadura e "Restaurar" não podem falhar por causa de um nome que o usuário escolheu; usam "<nome> (padrão)" (e "(padrão 2)" etc., se também ocupado).
- **D5 · Edição inline no painel.** O lápis troca a linha por um `v-text-field` com Salvar/Cancelar (Enter salva, Esc cancela), em vez de outro diálogo sobre o diálogo. Uma linha em edição por vez.
- **D6 · Sem desatualizar cenas.** O nome não entra na assinatura de voz da cena (que usa o id), então renomear não marca áudio como desatualizado.
