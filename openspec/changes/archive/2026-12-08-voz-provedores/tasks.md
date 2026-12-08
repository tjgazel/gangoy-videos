# Tasks

> Uma tarefa por vez, teste primeiro, sem Kokoro, ElevenLabs, ffmpeg, Ollama, rede nem banco real nos testes. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. CRLF: `backend/modulos/enredo.ts`, `backend/servidor.ts`, `frontend/src/api.ts`, `frontend/src/componentes/projeto/card_personagem.vue`. `enredo.ts` é grande: localize com grep e leia trechos.

## 1. Backend

- [x] 1.1 Id qualificado e normalização
  - Modelo: sonnet
  - Cobre: voz-tts, Lista de vozes disponíveis ("Id legado"), Resolução de voz por projeto e cena ("Id ElevenLabs preservado"); design D1
  - Arquivos: `backend/modulos/voz.ts`, `testes/voz_provedor_id.test.ts` (novo)
  - Teste primeiro: `kokoro/pf_dora` e `eleven/abc123` separam provedor e id nativo; `pf_dora` legado vira Kokoro; `kokoro/pf_dora:60+if_sara:40` mantém a mistura; `id_para_assinatura` remove só o prefixo Kokoro.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.2 Catálogo unificado
  - Depende: 1.1
  - Modelo: sonnet
  - Cobre: voz-tts, Lista de vozes disponíveis (os cinco cenários); design D2
  - Arquivos: `backend/modulos/provedores_voz.ts` (novo), `backend/modulos/servico_tts.ts`, `backend/rotas/voz.ts`, `testes/voz_catalogo_provedores.test.ts` (novo), `testes/rotas_voz.test.ts` (ajustar as expectativas de `GET /api/vozes`)
  - Teste primeiro: catálogo com dois provedores, provedor ausente, nenhum provedor, id legado e vozes derivadas; a rota devolve `{ vozes, avisos }` e nunca 500.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.3 Adaptador ElevenLabs
  - Depende: 1.2
  - Modelo: sonnet
  - Cobre: voz-tts, Síntese pelo provedor ElevenLabs (os três cenários); design D2, D3 e D8
  - Arquivos: `backend/modulos/elevenlabs.ts` (novo), `backend/config.ts`, `backend/modulos/provedores_voz.ts`, `testes/elevenlabs_adapter.test.ts` (novo)
  - Teste primeiro: cliente HTTP falso; chave lida do ambiente sem aparecer na resposta; listar e sintetizar; erro sanitizado; cancelamento aborta.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.4 Roteador de síntese e normalização
  - Depende: 1.3
  - Modelo: sonnet
  - Cobre: voz-tts, Síntese de voz por cena (os quatro cenários), Normalização do áudio do provedor (os dois cenários); design D3
  - Arquivos: `backend/modulos/servico_tts.ts`, `backend/modulos/job_sintetizar_voz.ts`, `testes/voz_roteador_provedor.test.ts` (novo)
  - Teste primeiro: Kokoro e ElevenLabs falsos; ajuste só no Kokoro; falha não cai para Kokoro e preserva o áudio anterior; ffmpeg falso normaliza para WAV 24 kHz; sem ffmpeg a nuvem falha.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.5 Assinatura canônica e continuidade
  - Depende: 1.1 e 1.4
  - Modelo: sonnet
  - Cobre: voz-tts, Provedor fixo por personagem e papel (os quatro cenários); design D1 e D7
  - Arquivos: `backend/modulos/assinatura_cena.ts`, `backend/modulos/voz.ts`, `testes/voz_assinatura_provedor.test.ts` (novo)
  - Teste primeiro: `pf_dora` e `kokoro/pf_dora` dão a mesma assinatura; `eleven/abc123` muda; o resolvedor devolve id qualificado; a cena antiga não aparece desatualizada só pelo prefixo.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.6 Prévia com texto e arquivo único
  - Depende: 1.2
  - Modelo: sonnet
  - Cobre: voz-tts, Prévia de voz (os quatro cenários); design D4
  - Arquivos: `backend/rotas/voz.ts`, `testes/rotas_voz_previa_texto.test.ts` (novo)
  - Teste primeiro: texto até 300; quatro prévias simultâneas com caminhos distintos; 400 acima de 300; 422 na falha; arquivo apagado ao terminar.
  - Feito quando: o teste e a suíte de rotas de voz verdes

- [x] 1.7 Migrações de elenco e consumo
  - Depende: 1.2
  - Modelo: sonnet
  - Cobre: personagens, Voz automática do personagem do enredo ("Elenco local por padrão"); voz-tts, Consumo de voz ("Consumo agregado"); design D6 e D7
  - Arquivos: `banco/migrations/031_projeto_elenco_provedor.sql` (novo), `banco/migrations/032_consumo_voz.sql` (novo), `backend/modulos/projetos.ts`, `testes/voz_migracoes.test.ts` (novo)
  - Teste primeiro: projeto existente ganha `provedor_elenco = 'local'`; a tabela `consumo_voz` aceita e agrega linhas; a leitura do projeto devolve o campo.
  - Feito quando: o teste e a suíte de banco verdes

- [x] 1.8 Consumo e rota de custo
  - Depende: 1.7
  - Modelo: sonnet
  - Cobre: voz-tts, Consumo de voz (os quatro cenários); design D6
  - Arquivos: `backend/modulos/consumo_voz.ts` (novo), `backend/rotas/voz.ts`, `backend/config.ts`, `testes/voz_custo.test.ts` (novo)
  - Teste primeiro: previsto por provedor; realizado do mês; créditos, reais e restante; alerta em 80%; cota e câmbio vindos da configuração.
  - Feito quando: o teste e a suíte de voz verdes

- [x] 1.9 Elenco automático e confirmação de custo
  - Depende: 1.7 e 1.8
  - Modelo: sonnet
  - Cobre: personagens, Voz automática do personagem do enredo (os quatro cenários); voz-tts, Consumo de voz ("Lote sem confirmação" e "Lote com confirmação"); design D7
  - Arquivos: `backend/modulos/enredo.ts`, `backend/rotas/voz.ts`, `compartilhado/contratos/voz.ts`, `testes/enredo_voz_provedor.test.ts` (novo)
  - Teste primeiro: elenco local por padrão; `nuvem` escolhe ElevenLabs; lote pago sem `confirmar_custo` devolve 422 com resumo e nenhum job; com `true`, 202; cena avulsa continua permitida.
  - Feito quando: o teste e as suítes de enredo e voz verdes

## 2. Frontend

- [x] 2.1 API e tipos do catálogo
  - Depende: 1.2, 1.6 e 1.8
  - Modelo: sonnet
  - Cobre: telas-projeto, Custo da voz visível ("Cartão de custo"); design D2, D4 e D6
  - Arquivos: `frontend/src/api.ts`, `testes/ui/voz_api_provedores.test.ts` (novo)
  - Teste primeiro: `listar_catalogo_vozes` devolve vozes e avisos; `previa_voz` aceita texto; `custo_voz` devolve previsto, realizado e cota; tipos novos.
  - Feito quando: o teste e o typecheck verdes

- [x] 2.2 Seletor e ordem por metadados
  - Depende: 2.1
  - Modelo: sonnet
  - Cobre: telas-projeto, Prévia de voz no seletor, Lista de vozes por gênero e idioma, Origem da voz no seletor e Dono da voz e continuidade (os cenários modificados); design D2 e D7
  - Arquivos: `frontend/src/componentes/voz/seletor_voz.vue`, `frontend/src/componentes/voz/ordem_vozes.ts`, `testes/ui/seletor_voz_provedor.test.ts` (novo), `testes/ui/ordem_vozes.test.ts` (ajustar)
  - Teste primeiro: chip de provedor e origem; ordem pt-BR, Kokoro antes de ElevenLabs; selecionada de outro gênero continua visível; alerta de provedor.
  - Feito quando: os testes de UI e o typecheck verdes

- [x] 2.3 Cache de prévia por voz e texto
  - Depende: 2.1
  - Modelo: sonnet
  - Cobre: telas-projeto, Reprodução da prévia (os dois cenários); design D4
  - Arquivos: `frontend/src/componentes/voz/previa_voz.ts`, `testes/ui/previa_voz_texto.test.ts` (novo)
  - Teste primeiro: mesma voz + texto usa cache; texto diferente chama de novo; tocar outra prévia para a anterior.
  - Feito quando: o teste e o typecheck verdes

- [x] 2.4 Modal de teste cego
  - Depende: 2.2 e 2.3
  - Modelo: sonnet
  - Cobre: telas-projeto, Teste cego de vozes (os cinco cenários); design D5
  - Arquivos: `frontend/src/componentes/voz/teste_cego_voz.vue` (novo), `frontend/src/componentes/voz/voz_config.vue`, `frontend/src/componentes/projeto/card_personagem.vue`, `testes/ui/teste_cego_voz.test.ts` (novo)
  - Teste primeiro: quatro candidatos 2+2; players anônimos; revelar; salvar pela rota existente; custo antes; provedor ausente.
  - Feito quando: os testes de UI e o typecheck verdes

- [x] 2.5 Cartão de custo e confirmação
  - Depende: 2.1 e 1.9
  - Modelo: sonnet
  - Cobre: telas-projeto, Custo da voz visível (os quatro cenários); design D6
  - Arquivos: `frontend/src/componentes/voz/custo_voz.vue` (novo), `frontend/src/telas/projeto/aba_configuracoes.vue`, `frontend/src/telas/projeto/editar_episodio.vue`, `testes/ui/custo_voz.test.ts` (novo)
  - Teste primeiro: caracteres, créditos, reais e restante; alerta em 80%; "Sintetizar todas" envia `confirmar_custo`; cancelar não enfileira.
  - Ajuste (revisão de 08/12): na tela não existe "Sintetizar todas"; o lote sai do cabeçalho do episódio (`POST /api/projetos/:id/episodios/:n/midia`), que não tinha a trava. A trava de 422 vale para qualquer lote com cena de voz paga (não só `provedor_elenco = nuvem`), em `POST /api/voz/:id` e na rota de mídia do episódio; arquivos extras: `backend/rotas/cenas.ts`, `backend/rotas/voz.ts`, `frontend/src/componentes/projeto/cabecalho_episodio.vue`.
  - Feito quando: os testes de UI e o typecheck verdes

## 3. Verificação

- [x] 3.1 Suíte completa, typecheck e teste real
  - Nota (08/12, teste real): o teste cego trouxe 2 Kokoro + 2 ElevenLabs depois de duas correções: vozes ElevenLabs marcadas em outro idioma entram quando não há nenhuma em português (com aviso); prévias pagas passam a contar na cota (migration 034, `consumo_voz_previa`) e a cota soma a conta inteira (todos os projetos do mês + prévias).
  - Nota (08/12): o cenário "Chave configurada" de Síntese pelo provedor ElevenLabs fica coberto por `testes/voz_roteador_provedor.test.ts` (texto, `voice_id`, modelo e WAV normalizado) junto com `testes/provedores_origem_voz.test.ts` (síntese sem `eleven`, caminho do job, com a chave do banco). Suíte 1950 verde e typecheck ok em 08/12.
  - Depende: 1.1 a 2.5
  - Modelo: sonnet
  - Cobre: todos os cenários automatizados e os de verificação na tela
  - Passos:
    - `npx vitest run`, `npm run typecheck` e `graphify update .`;
    - configurar a chave, a cota e o câmbio na página Configurações (change `configuracao-provedores`, que entra antes desta tarefa); o usuário cola a chave ele mesmo;
    - abrir a configuração de voz de um projeto;
    - rodar o teste cego com 4 candidatos, ouvir, revelar e salvar;
    - gerar a voz de uma cena nos dois provedores e conferir o áudio;
    - conferir o cartão de custo e o bloqueio do lote sem confirmação;
    - repetir sem a chave e confirmar que o app funciona só com Kokoro e avisa.
  - Feito quando: suíte e typecheck verdes, os cenários de tela conferidos e o usuário aprovar a voz/política escolhida
  - Antes de configurar a chave: isolar `ELEVENLABS_API_KEY` nos testes (`testes/rotas_voz.test.ts` usa o `criar_servidor` posicional, que lê o ambiente; com a chave definida, o teste iria à rede).
