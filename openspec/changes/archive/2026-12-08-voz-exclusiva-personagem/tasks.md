# Tasks

Cada tarefa mexe em no máximo 5 arquivos de código. A ordem é: teste primeiro, implementação mínima e suíte verde ao fim de cada tarefa.

## 1. Regra da voz exclusiva (backend)

- [x] 1.1 `voz.ts`: `escolher_voz` passa à regra nova (mesmo gênero e faixa, fora as usadas no projeto, o narrador e as vozes padrão de narrador; primeira livre na ordem; senão nulo) e nasce `pendencias_voz`.
  - Testes em `testes/voz_round_robin.test.ts` e `testes/voz_provedor_id.test.ts` (reescritos para a regra nova).
  - Cobre: Voz exclusiva e adequada do personagem (todos os cenários).
- [x] 1.2 `enredo.ts` (`gravar_cast`): `em_uso` passa a incluir a voz do narrador; personagem sem candidata fica sem voz.
  - Testes em `testes/enredo_cast.test.ts`, `testes/enredo_elenco.test.ts` e `testes/enredo_faixa_etaria.test.ts`.
  - Cobre: Voz automática do personagem pelo VoxCPM2.
- [x] 1.3 `resolver_voz` em `voz.ts` e o fallback repetido em `rotas/cenas.ts`: personagem sem voz lança "<nome> está sem voz", sem cair no narrador.
  - Testes em `testes/voz_resolver.test.ts` e `testes/assinatura_cena.test.ts`.
  - Cobre: Resolução da voz da cena.

## 2. Exclusividade na troca manual (backend)

- [x] 2.1 `personagens.ts` (`atualizar_voz_personagem` e `editar_personagem`) e a troca do narrador em `projetos.ts`: 409 citando o dono quando a voz já é usada no projeto.
  - Testes em `testes/personagens.test.ts`, `testes/personagens_editar.test.ts` e no teste da troca do narrador.
  - Cobre: Atualização da voz do personagem.

## 3. Bloqueio de áudio, vídeo e exportação (backend)

- [x] 3.1 `assegurar_vozes(projeto)` chamado em `enfileirar_midia.ts`, `enfileirar_video.ts`, `plano_midia_cena.ts` e `rotas/exportar.ts`; `servico_estado_projeto.ts` passa a expor `personagens_sem_voz`.
  - Testes em `testes/rotas_voz.test.ts`, `testes/rotas_video.test.ts`, `testes/rotas_episodio_midia.test.ts` e `testes/rotas_exportar.test.ts`.
  - Cobre: Bloqueio de áudio e vídeo sem voz.

## 4. Ajuste dos projetos existentes

- [x] 4.1 Módulo `ajustar_vozes_exclusivas.ts`, chamado em `servidor.ts` depois de `migrar_vozes_antigas`.
  - Teste novo `testes/ajustar_vozes_exclusivas.test.ts` (inclui idempotência).
  - Cobre: Ajuste das vozes dos projetos existentes.

## 5. Tela

- [x] 5.1 Alerta de personagem sem voz no episódio (componente novo `aviso_sem_voz.vue` em `cabecalho_episodio.vue`) e botões de áudio, vídeo, episódio inteiro e exportar desativados com o motivo (`cabecalho_episodio.vue`, `editar_episodio.vue`, `card_cena_edicao.vue`, `final_episodio.vue`).
  - Testes de tela `ui/aviso_sem_voz` e `ui/cabecalho_episodio`.
  - Cobre: Alerta de personagem sem voz (Alerta no episódio); Áudio e vídeo bloqueados sem voz.
- [x] 5.2 `card_personagem.vue`: chip "Sem voz" e botão "Criar voz" com gênero e faixa preenchidos (props novas em `criar_voz.vue`), atribuindo a voz salva.
  - Testes `ui/card_personagem` e `ui/criar_voz`.
  - Cobre: Criar voz pelo cartão.
- [x] 5.3 `seletor_voz.vue`: vozes usadas por outro personagem ou pelo narrador do projeto aparecem desativadas com "em uso por <nome>".
  - Teste `ui/seletor_voz`.
  - Cobre: Voz em uso indisponível no seletor.

## 6. Verificação

- [x] 6.1 Suíte completa e typecheck verdes; cópia do `gangoy.sqlite` antes de subir o app; conferir na tela o alerta, os botões bloqueados, criar a voz pelo cartão e a liberação do áudio.
