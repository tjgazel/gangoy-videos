# Tasks

Cada tarefa tem no máximo 5 arquivos de código, contando os testes removidos junto com o código. A ordem é: teste primeiro, implementação mínima e suíte verde ao fim de cada tarefa.

## 1. Vozes padrão

- [x] 1.1 Criar `compartilhado/contratos/vozes_padrao.ts` com as 14 vozes:
  - campos: chave, nome, descrição, semente escolhida pelo usuário, gênero e faixa;
  - id `padrao-<chave>`; os narradores são da faixa adulto.
  - Teste `testes/vozes_padrao_lista.test.ts`: contagem 4/4/4/2, metade de cada gênero, ids únicos.
  - Cobre: Vozes padrão (lista).
- [x] 1.2 Em `vozes_locais.ts`, criar `semear_padrao()` e `restaurar_padrao()`:
  - configuração `vozes_padrao_semeadas` (JSON com as chaves) e `aviso_vozes_padrao`;
  - `listar` passa a devolver `padrao` pelo prefixo do id.
  - Testes em `testes/vozes_padrao.test.ts`.
  - Cobre os cenários Primeira inicialização, Apagada não volta sozinha, Chave nova numa versão futura e Restaurar.
- [x] 1.3 Rotas e inicialização:
  - `GET /api/vozes-locais/padrao` (`{ faltam, aviso }`), `POST /api/vozes-locais/padrao/restaurar` e `PUT /api/vozes-locais/padrao/aviso` (visto), em `rotas/vozes_locais.ts`;
  - chamar `semear_padrao` no boot (`servidor.ts`);
  - expor `padrao` no item do catálogo (`provedor_voxcpm.ts`).
  - Testes em `testes/rotas_vozes_padrao.test.ts`.
  - Cobre o cenário Aviso único.

## 2. Núcleo da voz só com o VoxCPM2

- [x] 2.1 `voz.ts`:
  - `PROVEDORES_VOZ = ['voxcpm']` e `separar_provedor` recusa id sem `voxcpm/`;
  - `id_para_assinatura` passa a ser a identidade;
  - `escolher_voz` recebe `{ id, genero, faixa_etaria }[]`;
  - saem `genero_da_voz` e o uso de `faixa_da_voz`.
  - Reescrever `voz_round_robin`, `voz_provedor_id` e `voz_rodizio_faixa` (os dois últimos fundidos) com ids `voxcpm/`.
  - Cobre: Rodízio de vozes por gênero e faixa; Resolução da voz da cena; Prefixo recusado.
- [x] 2.2 Elenco automático:
  - `enredo.ts`: `ler_ids_vozes` vira uma leitura de `vozes_locais` na ordem do design, e `gravar_cast` deixa de usar `provedor_elenco`;
  - `compartilhado/contratos/projeto.ts`, `contratos/esquema_projeto.ts` e `projetos.ts`: saem `provedor_elenco` e o default `pf_dora`; o narrador padrão passa a ser `voxcpm/padrao-narrador_f`.
  - Ajustar `enredo_voz_provedor` e `auxiliar_enredo`.
  - Cobre: Voz automática do personagem pelo VoxCPM2; Narrador padrão.
- [x] 2.3 Criar `backend/modulos/migrar_vozes_antigas.ts` e chamá-lo no boot depois de `semear_padrao`.
  - Teste `testes/migrar_vozes_antigas.test.ts`: projeto com `pf_dora`, `kokoro/pm_alex@tom+3` e `eleven/abc123`, assinatura desatualizada e idempotência.
  - Cobre: Troca das vozes antigas.

## 3. Remoção no backend

- [x] 3.1 Síntese:
  - `servico_tts.ts` fica só com o ramo `voxcpm`;
  - `config.ts` perde `script_tts` e os campos `elevenlabs_*`;
  - apagar `vozes_derivadas.ts`, `ferramentas/tts/sintetizar.py` e `testes/pytest/test_sintetizar.py`.
  - Ajustar `testes/servico_tts*` e apagar `vozes_idade`.
  - Cobre: Síntese da cena pelo VoxCPM2; Gênero salvo na voz.
- [x] 3.2 ElevenLabs:
  - apagar `modulos/elevenlabs.ts` e `testes/elevenlabs_adapter.test.ts`;
  - tirar `ConfigEleven` de `modulos/provedores.ts`;
  - tirar a rota de teste de `rotas/provedores.ts` e o ElevenLabs de `compartilhado/contratos/provedores.ts`;
  - ajustar `rotas_provedores`, `provedores` e `provedores_origem_voz`.
  - Cobre: Credenciais cifradas (cenários do YouTube).
- [x] 3.3 Consumo:
  - migration `038_remover_consumo_eleven.sql`, que apaga as tabelas de consumo e as linhas `elevenlabs`;
  - apagar `consumo_voz.ts`;
  - `projetos.ts` perde o DELETE de `consumo_voz`;
  - `job_sintetizar_voz.ts` perde o consumo e o ramo `eleven`, e a pronúncia sempre repete.
  - Teste da migration em `testes/migration_038.test.ts`; apagar `voz_custo`.
  - Cobre: Chave antiga do ElevenLabs apagada; Nova tentativa automática da voz local.
- [x] 3.4 Rotas de voz:
  - `rotas/voz.ts`: saem a rota de custo, o consumo da prévia e a trava de custo; o catálogo fica só com o VoxCPM2; a prévia deixa de passar `pesos_padrao`;
  - `rotas/cenas.ts`: sai a trava de custo do lote;
  - `compartilhado/contratos/voz.ts`: `confirmar_custo` com `.strip()`.
  - Apagar `rotas_voz_previa_consumo` e `rotas_episodio_midia_custo`.
  - Cobre: Catálogo de vozes do VoxCPM2; Prévia da voz.
- [x] 3.5 Ferramenta Kokoro:
  - `ferramentas.ts`: tirar `kokoro` do tipo, de verificar, de instalar e da sonda;
  - apagar `instalar_kokoro.ts`;
  - `versoes_ferramentas.ts` e a fiação restante em `servidor.ts`.
  - Apagar `ferramentas_kokoro`.
  - Cobre: Kokoro fora do painel.

## 4. Frontend

- [x] 4.1 Custo:
  - `api.ts` perde `custo_voz`, `confirmar_custo`, o tipo `CustoVoz` e `testar_conexao_eleven`, e `ProvedorVoz` vira só `voxcpm`;
  - apagar `custo_voz.vue` e o teste `ui/custo_voz`;
  - `cabecalho_episodio.vue` e `aba_configuracoes.vue` perdem o cartão e o diálogo.
  - Cobre: remoção de Custo da voz visível.
- [x] 4.2 Teste cego:
  - apagar `teste_cego_voz.vue` e `ui/teste_cego_voz`;
  - `sinal_previas.ts`: remover, se não tiver outros usos;
  - `card_personagem.vue` e `voz_config.vue`: sem "Testar vozes" e sem o texto do Kokoro.
  - Cobre: remoção de Teste cego de vozes.
- [x] 4.3 Configurações: `cartao_provedor.vue` e `telas/configuracoes.vue` ficam sem o cartão ElevenLabs; ajustar `ui/cartao_provedor`.
  - Cobre: Página Configurações.
- [x] 4.4 Seletor:
  - `ordem_vozes.ts`: ordem padrão primeiro, depois as do usuário;
  - etiquetas "Padrão", "Design", "Clonada" e a faixa;
  - `seletor_voz.vue` sem chip de provedor e sem `pf_dora`, e `previa_voz.ts`.
  - Ajustar `ui/seletor_voz_provedor`.
  - Cobre: Lista de vozes por gênero e idioma; Etiqueta da voz no seletor; Prévia de voz no seletor; Dono da voz e aviso de troca.
- [x] 4.5 Aviso e restauração:
  - em `voz_config.vue`, o aviso de vozes padrão e o botão "Restaurar vozes padrão";
  - funções novas em `api.ts`;
  - teste `ui/vozes_padrao_aviso`.
  - Cobre: Aviso e restauração das vozes padrão.

- [x] 4.6 Excluir voz pelo seletor (a tela nunca teve exclusão, achado na verificação):
  - `seletor_voz.vue` com a prop `excluir`: lixeira por opção, confirmação, `excluir_voz_local` e o evento `vozes-alteradas`;
  - `voz_config.vue` liga a exclusão no narrador e nos personagens e recarrega o estado das vozes padrão.
  - Teste `ui/seletor_voz_excluir`.
  - Cobre: Excluir voz no seletor.

- [x] 4.7 Três variações no "Criar voz" (pedido na verificação: a escolha de variações fica no app):
  - `criar_voz.vue`: "Gerar 3 variações" e "Outras variações", rádio A/B/C com player e semente, e o salvar usa a escolhida;
  - teste `ui/criar_voz` reescrito.
  - Cobre: Variações no Criar voz.

- [x] 4.8 Qualidade da voz: 25 passos de inferência (teste de escuta na verificação: com 10 passos várias sementes saem robóticas; com 25, a maioria fica natural):
  - `ferramentas/tts/voxcpm_motor.py` passa a usar `inference_timesteps=25` (o `cfg_value` continua 2.0);
  - os scripts de candidatas do POC usam o mesmo valor, para a escuta valer para o app.
  - Cobre: Qualidade da voz desenhada.

- [x] 4.9 Volume igual entre as falas:
  - `provedor_voxcpm.ts`: o passo do ffmpeg aplica `loudnorm` além de converter para mono 24 kHz;
  - a rota de prévia (`POST /api/vozes-locais/previa`) passa pelo mesmo ffmpeg, porque hoje devolve o WAV bruto do motor;
  - testes do provedor e da rota conferem o filtro nos argumentos.
  - Cobre: Qualidade da voz desenhada.

- [x] 4.10 Descrição da voz traduzida para o inglês (teste de escuta: em inglês o modelo acerta idade e gênero):
  - a prévia traduz a descrição com `garantir_ingles` (Ollama local) quando ela parece português e devolve `descricao_modelo`;
  - o "Criar voz" mostra a versão em inglês, usa-a nas variações B e C e salva a voz com ela, para o som não mudar depois;
  - testes da rota e da tela.
  - Cobre: Qualidade da voz desenhada.

- [x] 4.11 Vozes na tela Sistema (pedido na verificação: criar e apagar voz sem abrir um projeto):
  - no cartão do VoxCPM2 em `painel_ferramentas.vue`, quando ele está pronto, os botões "Criar voz" e "Gerenciar vozes";
  - "Criar voz" abre o mesmo `criar_voz.vue`;
  - "Gerenciar vozes" abre um modal com todas as vozes (padrão primeiro, depois as criadas), cada uma com etiqueta de gênero e faixa, ouvir e excluir (confirmação; voz em uso mostra o erro com os projetos), e o botão "Restaurar vozes padrão" quando faltar alguma;
  - `criar_voz.vue` fora de um projeto: campo "Modelo para traduzir" com os modelos instalados no Ollama (`GET /api/ollama/modelos`), já com o primeiro; dentro de um projeto continua com o modelo do projeto, sem o campo;
  - "GPU da voz" (`seletor_gpu_voz.vue`) passa para dentro do cartão do VoxCPM2 e "GPU do ComfyUI" (`seletor_gpu_comfyui.vue`) para dentro do cartão do ComfyUI; saem as seções soltas da tela Sistema;
  - testes de tela do modal, do campo de modelo e dos seletores dentro dos cartões.
  - Cobre: Vozes na tela Sistema; GPU no cartão da ferramenta.

- [x] 4.12 Resolução do LTX no cartão do LTX-Video (pedido na verificação):
  - `pacote_movimento.vue` ganha uma área extra (slot) e `secao_modelos.vue` põe ali o `seletor_resolucao_ltx.vue`; sai a seção solta da tela Sistema;
  - junta antes a branch da sessão que organizou Modelos e Estilos (c988c50), que mexia em `secao_modelos.vue`;
  - teste `ui/pacote_movimento`.
  - Cobre: GPU no cartão da ferramenta (configuração no cartão).

## 5. Limpeza e verificação

- [x] 5.1 Limpeza:
  - tirar `ELEVENLABS_API_KEY` do `vitest.config.ts`;
  - tirar o ícone do Kokoro de `painel_ferramentas.vue`;
  - comentários que citam o Kokoro.
  - `grep -rniE "kokoro|eleven|pf_dora"` em `backend`, `frontend/src`, `compartilhado` e `testes` só pode achar comentários de histórico, a migração das vozes antigas e testes que conferem a recusa de ids antigos (ou usam um id antigo como dado opaco).
  - Suíte completa e typecheck verdes.
- [x] 5.2 Verificação na tela, com uma cópia do `gangoy.sqlite` feita antes:
  - o projeto antigo abre com as vozes trocadas e as cenas desatualizadas;
  - o seletor mostra as 14 "Padrão" e as prévias tocam;
  - apagar e restaurar uma voz funciona;
  - Configurações aparece sem ElevenLabs;
  - Ferramentas aparece sem Kokoro;
  - uma cena gerada de novo sai com a voz padrão.
