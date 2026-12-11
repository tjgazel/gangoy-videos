# Tasks

Em cada tarefa: teste primeiro, depois a implementação mínima. Cenários citados pelo nome do requisito na spec delta.

## 1. Contrato e medição do narrador

- [x] 1.1 Criar `compartilhado/contratos/narrador.ts` (`PerfilNarrador`, `PerfilNarradorCanal`, `SotaqueNarrador`, `LIMITES_NARRADOR`, `genero_pela_altura`, `sotaque_do_idioma`, `faixa_alvo`), acrescentar `narrador` a `FichaVideo` e `FichaCanal` em `referencias.ts` e exportar no `index.ts` (design D1, D6). Cobre "Gênero, idade e sotaque do narrador" (limiares, sotaque presumido) e "Altura alvo do perfil" (faixa alvo calculada, sem altura). Verificar: `testes/backend/voz/contrato_narrador.test.ts` passa.
- [x] 1.2 `ferramentas/tts/medir_voz.py` devolve `f0_variacao_st` e `backend/voz/medidor_voz.ts` aceita o campo opcional em `validar_medidas` (design D2). Verificar: `testes/backend/voz/medidor_voz.test.ts` com e sem o campo passa.
- [x] 1.3 Criar `backend/referencias/medir_narrador.ts`: escolha dos trechos, extração com ffmpeg para `tmp/<video>/narrador/`, medição por trecho e resumo puro (design D2). Cobre "Medição só de trechos de fala, sem guardar áudio" (trechos escolhidos) e "Gênero, idade e sotaque do narrador" (duas vozes no vídeo). Verificar: `testes/backend/referencias/medir_narrador.test.ts` passa com ffmpeg e medidor falsos.

## 2. Estudo com o perfil do narrador

- [x] 2.1 `job_estudar_video.ts` chama `medir_narrador`, calcula `ppm_fala`, pede `tom_narrador` no prompt e grava `ficha.narrador`; `deps_estudar_video_padrao` e `servidor.ts` passam o medidor (design D2, D3). Cobre "Perfil do narrador na ficha do vídeo" (três cenários) e "Medição só de trechos de fala" (nenhum áudio fica). Verificar: `testes/backend/referencias/job_estudar_video.test.ts` passa.
- [x] 2.2 Criar `backend/referencias/perfil_narrador.ts` (`resumir_narrador`) e gravar `FichaCanal.narrador` em `job_resumir_canal.ts` (design D4). Cobre "Perfil do narrador na ficha do canal". Verificar: `perfil_narrador.test.ts` e `job_resumir_canal.test.ts` passam.
- [x] 2.3 `refazer: true` em `POST /api/referencias/:id/estudar` (`rotas_referencias.ts`, `cadastro_referencia.ts`) (design D9). Cobre "Estudar de novo" (refazer pela API). Verificar: `testes/backend/referencias/rotas_referencias.test.ts` passa.
- [x] 2.4 Mostrar o narrador em `ficha_video.tsx` e `ficha_canal.tsx` (rótulos em `formatacao.ts`). Cobre "Narrador nas fichas da Biblioteca" (ficha com narrador, ficha antiga). Verificar: teste em `testes/ui/referencias/` passa.
- [x] 2.5 Botão "Estudar de novo" no `cartao_referencia.tsx`, com `estudar_referencia(id, { refazer })` em `api.ts` e em `use_referencias.ts`. Cobre "Estudar de novo" (botão na Biblioteca). Verificar: teste em `testes/ui/referencias/` e `testes/frontend/cliente_api.test.ts` passam.

## 3. Checagem com alvo e timbres a evitar

- [x] 3.1 `PedidoChecagem.faixa_f0` e `PedidoChecagem.evitar` em `backend/voz/checagem_voz.ts` (`avaliar_altura` com alvo, `semelhanca_do_pedido` somando os timbres a evitar) (design D6). Cobre "Altura alvo do perfil" (fora do alvo) e "Timbres a evitar" (três cenários). Verificar: `testes/backend/voz/checagem_voz.test.ts` passa, com os cenários antigos intactos.
- [x] 3.2 `buscar_variacao_voz.ts` repassa `faixa_f0` e `evitar`, usa a faixa do pedido no sentido da falha e troca `personagem_id` por `chave_semente`; ajustar `job_criar_voz_personagem.ts` (design D6). Cobre "Busca da variação do narrador" (altura alvo na busca). Verificar: `buscar_variacao_voz.test.ts` e `job_criar_voz_personagem.test.ts` passam.

## 4. Voz do narrador no backend

- [x] 4.1 Sotaque em `moldura` (`descrever_voz.ts`) e novo `backend/voz/descrever_voz_narrador.ts` (design D7). Cobre "Descrição da voz pelo perfil" (três cenários). Verificar: `descrever_voz.test.ts` e `descrever_voz_narrador.test.ts` passam.
- [x] 4.2 Exportar `ids_das_referencias` de `backend/pacote/exemplos_referencias.ts` e criar `backend/voz/perfil_narrador_serie.ts` (perfis das referências da série, timbres a evitar, vozes de narrador das outras séries do canal) (design D8). Cobre "Perfis disponíveis para a série". Verificar: `testes/backend/voz/perfil_narrador_serie.test.ts` passa.
- [x] 4.3 Criar `backend/voz/job_criar_voz_narrador.ts` e incluir `criar_voz_narrador` em `NOMES_VOZ` (`agendador_gpu.ts`) (design D5, D6, D8). Cobre "Voz desenhada, nunca clonada", "Busca da variação do narrador" (parecida reprovada, nenhuma aprovada) e "Voz salva e troca do narrador". Verificar: `job_criar_voz_narrador.test.ts` e `testes/backend/fila/escolher_gpu.test.ts` passam.
- [x] 4.4 Criar `backend/voz/rotas_voz_narrador.ts` com `GET /api/projetos/:id/narradores-referencias` e `POST /api/projetos/:id/voz-narrador`; registrar rotas e manipulador em `servidor.ts` (design D8). Cobre "Pedido da voz do narrador" e o teste de estrutura (`rotas_*`). Verificar: `testes/backend/voz/rotas_voz_narrador.test.ts` e `testes/estrutura/estrutura_codigo.test.ts` passam.
- [x] 4.5 `POST /api/projetos/:id/voz-narrador/copiar` em `rotas_voz_narrador.ts`, copiando descrição, semente e medidas para uma voz da série (design D8). Cobre "Mesma voz em outra série do canal". Verificar: `rotas_voz_narrador.test.ts` passa.

## 5. Tela

- [x] 5.1 Funções em `frontend/src/api.ts` (perfis, pedir voz, copiar) e hook `frontend/src/componentes/voz/use_voz_narrador.ts` (carrega perfis, acompanha o job por `voz_narrador:<projeto_id>` com `use_jobs_de`, recarrega projeto e vozes ao terminar). Verificar: `testes/frontend/cliente_api.test.ts` e o teste do hook em `testes/ui/voz/` passam.
- [x] 5.2 Criar `frontend/src/componentes/voz/dialogo_voz_narrador.tsx` (perfil, correção de gênero, idade e sotaque, aviso de áudio narrado, "Gerar", "Gerando voz…") e o botão "Criar voz pelas referências" em `voz_config.tsx`. Cobre "Criar voz pelas referências na tela" (botão, gerar, gênero obrigatório). Verificar: teste em `testes/ui/voz/` passa.
- [x] 5.3 Lista "Vozes do canal" com "Usar nesta série" no diálogo. Cobre "Mesma voz em outra série do canal" pela tela. Verificar: teste em `testes/ui/voz/` passa.

## 6. Calibração e verificação

- [x] 6.1 Calibração com o motor real (design D11): estudar de novo um canal `pt` com trilha e um `en`, gerar a voz de cada um e registrar em `design.md` gênero e altura medidos, tentativas, altura e semelhança da voz aprovada e o resultado de ouvido dos sotaques `britanico` e `europeu`; ajustar `LIMITES_NARRADOR` e os testes se preciso. Verificar: resultado gravado em `design.md` e `npm test` passando.
- [x] 6.2 Suíte completa e conferência dos cenários: `npm test`, `npm run typecheck`, `npx openspec validate vozes-das-referencias --strict` e `graphify update .`; conferir que cada cenário "(teste automatizado)" das três specs delta tem teste. Verificar: os quatro comandos sem erro.
- [x] 6.3 Verificação na tela, no Chrome (Claude in Chrome): "Perfil plausível na tela", "Voz do narrador na tela" e "Usar a voz em outra série". Verificar: os três cenários conferidos e anotados no resumo; sem Chrome, usar o navegador interno e avisar.
  - Resultado (2026-12-11, Chrome, app real): "Perfil plausível na tela": a ficha do canal "Amazônia Indecifrável", estudada de novo, mostrou o narrador (masculino, adulto presumido, 109,8 Hz, 122,6 ppm, sotaque brasileiro presumido), coerente com a ficha descrita. "Voz do narrador na tela": o diálogo "Criar voz pelas referências" mostrou o perfil; "Gerar" virou "Gerando voz…"; a voz foi aprovada na 5ª tentativa (110,7 Hz, semelhança 0,41–0,52 com as referências), o diálogo fechou e a série passou a usar "Narrador · Série Narrador Um". "Usar a voz em outra série": na 2ª série, "Vozes do canal" listou a voz; "Usar nesta série" criou "Narrador · Série Narrador Dois" (mesma descrição e semente). Problemas achados e corrigidos com teste: o diálogo não fechava depois da cópia; o tom do narrador vinha cortado e com números de um vídeo; a entonação calma aparecia como "Expressiva"; a descrição terminava em vírgula e misturava entonações. Calibração só em `pt` (decisão do usuário).

## Workflow follow-up

- Open Questions do `design.md` (1 a 7) decididas pelo usuário em 2026-12-11, todas pela opção recomendada; nada muda nas tarefas.
- No arquivamento, atualizar `openspec/roteiro.md`: a vozes-das-referencias como feita e a pendência "Sotaque das vozes `en`" com o texto de D10.
