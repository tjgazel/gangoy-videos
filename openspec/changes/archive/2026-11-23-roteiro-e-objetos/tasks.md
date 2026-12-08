# Tasks

> Uma tarefa por vez, teste primeiro, sem Ollama, ComfyUI, rede nem banco real nos testes. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. CRLF: `backend/modulos/enredo.ts`, `backend/servidor.ts`, `frontend/src/api.ts`, `frontend/src/componentes/projeto/card_personagem.vue`. `enredo.ts` é grande: localize com grep e leia trechos.

## 1. Backend

- [x] 1.1 Tipo nas fichas e cenário na cena
  - Extra: `backend/contratos/esquema_personagem.ts` (esquema estrito da criação); fixtures com `tipo` em `testes/enredo.test.ts`, `enredo_f3.test.ts`, `enredo_prompt.test.ts` e `ui/etapa_personagens.test.ts`. `listar_personagens` devolve os três tipos; `so_personagens` filtra.
  - Modelo: sonnet
  - Cobre: personagens, Fichas de objetos e cenários ("Fichas antigas viram personagem", "Criar objeto pela API", "Nome repetido entre tipos"); design D1
  - Arquivos: `banco/migrations/029_fichas_tipo.sql` (novo), `backend/modulos/personagens.ts`, `compartilhado/contratos/personagem.ts`, `backend/servidor.ts` (POST aceita `tipo`), `testes/fichas_tipo.test.ts` (novo)
  - Teste primeiro: os três cenários; objeto sem gênero nem voz e fora do rodízio.
  - Feito quando: o teste e a suíte de personagens verdes

- [x] 1.2 Objetos e cenários no plano
  - Nota: só o plano sem documento lê objetos e cenários; com documento, as fichas vêm dos blocos (1.4).
  - Modelo: sonnet
  - Cobre: enredo-cenas, Elenco completo no plano (os dois cenários); Contato com objetos e seres vivos ("Regras no prompt", parte do plano); design D2 e D4
  - Arquivos: `backend/modulos/enredo.ts` (prompt do plano, `REGRA_OBJETOS`, `gravar_cast` e o elenco dos prompts com `so_personagens`), `backend/contratos/esquema_enredo.ts`, `backend/modulos/servico_estado_projeto.ts` (contar só personagens), `testes/enredo_plano_objetos.test.ts` (novo)
  - Teste primeiro: os cenários com o Ollama fake; o rodízio de vozes, o elenco do prompt e a contagem da etapa usam só o tipo `personagem`.
  - Feito quando: o teste e a suíte de enredo verdes

- [x] 1.3 Prompt do bloco com momentos e cenas escritas
  - Extra: `testes/enredo_episodio.test.ts` (a lista de momentos agora cita o momento 2 no bloco 1; o teste confere a marca "← esta parte").
  - Modelo: sonnet
  - Cobre: episodios, Prompt do bloco (os cinco cenários automatizados); enredo-cenas, Contato com objetos e seres vivos ("Regras no prompt", parte do bloco); design D3 e D4
  - Arquivos: `backend/modulos/enredo.ts` (`montar_prompt_bloco`, `gerar_cenas_bloco`, leitura das cenas escritas), `testes/enredo_bloco_contexto.test.ts` (novo)
  - Teste primeiro: os cenários; os testes existentes do prompt do bloco continuam verdes.
  - Feito quando: o teste e a suíte de enredo verdes

- [x] 1.4 Objetos e cenário na resposta do bloco
  - Extra: `chave_nome` passou a ignorar acentos ("Leo" casa com a ficha "Léo", sem criar duplicata).
  - Modelo: sonnet
  - Cobre: enredo-cenas, Personagens novos e presentes na fase 2 (os dois cenários); design D2
  - Arquivos: `backend/modulos/enredo.ts` (normalização, `presentes_da_cena`, gravação de `cenario`), `backend/contratos/esquema_enredo.ts`, `testes/enredo_bloco_objetos.test.ts` (novo)
  - Teste primeiro: os cenários; até 4 personagens e 2 objetos; cenário inexistente grava nulo.
  - Feito quando: o teste e a suíte de enredo verdes

- [x] 1.5 Fichas de objetos e cenário no prompt da imagem
  - Modelo: sonnet
  - Cobre: render-comfyui, Prompt composto por cena (os quatro cenários); design D5
  - Arquivos: `backend/modulos/prompt_cena.ts`, `testes/prompt_cena.test.ts`
  - Teste primeiro: "Objeto e cenário no prompt"; os cenários antigos continuam verdes; o negativo contém "floating objects".
  - Feito quando: o teste e a suíte de render verdes

## 2. Frontend

- [x] 2.1 Seções de objetos e cenários na etapa Personagens
  - Extra: `testes/ui/etapas_lista.test.ts` (preenche `store.fichas`).
  - Modelo: sonnet
  - Cobre: telas-projeto, Etapa Personagens editável (os três cenários automatizados); design D6
  - Arquivos: `frontend/src/api.ts`, `frontend/src/stores/projeto_atual.ts` (guarda todas as fichas em `fichas` e mantém `personagens` só com o tipo personagem, para vozes e falantes), `frontend/src/telas/projeto/etapa_personagens.vue`, `frontend/src/componentes/projeto/card_personagem.vue`, `testes/ui/etapa_personagens.test.ts`
  - Teste primeiro: "Objetos e cenários na etapa"; um objeto não aparece em `projeto_atual.personagens`; os testes existentes continuam verdes.
  - Feito quando: o teste verde e o typecheck limpo

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Comparação LTX x Wan 2.2 5B nas cenas 2, 3 e 4 (em `comparacao-video/`): LTX ~20 s por clipe e quase parado; Wan ~7 min por clipe na RTX 5060 Ti, com mais movimento. Os 26 vídeos restantes foram cancelados a pedido do usuário; o projeto ficou com RealVisXL e Wan, como o usuário configurou.
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela ("Episódio sem repetição", "Ovo nas mãos", "Edição sobrevive à re-geração"); design D7
  - Passos:
    - `npx vitest run`, `npm run typecheck` e `graphify update .`;
    - backup do banco e reinício do `npm run dev`;
    - no Chrome, em "As aventuras de Léo e o Dragão": "Gerar de novo este episódio" no episódio 1, conferir que o achado do ovo acontece uma vez só e que o Ovo aparece em Objetos;
    - gerar as mídias e conferir a cena do ovo nas mãos;
    - gerar 3 cenas com LTX e com Wan 2.2 5B (já instalados, sem download) e mostrar os quadros lado a lado ao usuário.
  - Feito quando: suíte e typecheck verdes e os cenários conferidos
  - Achado na tela e corrigido: ao gerar o episódio de novo, as cenas novas herdavam imagem, vídeo e voz das antigas com a mesma ordem e apareciam "Pronta". `servico_estado_projeto.ts` passou a tratar como desatualizado o arquivo mais antigo que a criação da cena (com assinatura nula); teste em `testes/estado_midia_cena_nova.test.ts`.
  - Roteiro novo do episódio 1: 30 cenas, o ovo achado uma vez (cena 8), levado para a cabana e chocando; fichas "Ovo misterioso" (objeto), "Praia da Aldeia" e "Cabana do Léo" (cenários); todas as cenas com cenário. A primeira tentativa parou no bloco 3 com 91 s (limite de 90 s por bloco, regra anterior a esta change).

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
