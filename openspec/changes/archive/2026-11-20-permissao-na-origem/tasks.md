# Tasks

Decisões: `design.md` (D1 a D6). Execução com modelo local: uma tarefa por vez, na ordem; `Modelo` indica a dificuldade. Nunca rode `icacls`, UAC nem `ollama stop`.

## 1. Backend

- [x] 1.1 Função `erro_de_permissao` e sugestão única
  - Modelo: haiku
  - Cobre: permissoes-ferramentas — Erro de permissão nos jobs; Sonda (Sem permissão)
  - Ler antes: `backend/modulos/permissoes.ts` (grep `sugestao_manual\|comando_manual`), `backend/modulos/erros.ts`
  - Arquivos: `backend/modulos/permissoes.ts`, `testes/permissoes.test.ts`
  - Teste primeiro: `reconhece_permission_denied` (stderr do ffmpeg e `PermissionError` do Python → `ErroOperacional` com sugestão contendo `icacls "<pasta>" /setintegritylevel "(OI)(CI)M"`); `ignora_outros_erros` (→ null)
  - Feito quando: testes passam

- [x] 1.2 Gravação direta nos jobs (remover a pasta temporária)
  - Modelo: sonnet
  - Cobre: Workspace real no app; design D1 e D4
  - Ler antes: `grep -rn "com_saida_temporaria" backend testes`, `backend/modulos/saida_temporaria.ts`
  - Arquivos: `job_video_ken_burns.ts`, `job_sintetizar_voz.ts`, `job_exportar.ts`, testes desses jobs, `testes/auxiliares/ffmpeg_real.ts`, remover `saida_temporaria.ts` e `testes/saida_temporaria.test.ts`, `.gitignore` (linha `ferramentas/.saida_tmp/`)
  - Teste primeiro: em cada job, o caminho de saída passado ao ffmpeg/Python está dentro do workspace; o export grava `video_final.tmp.mp4` na pasta do projeto e renomeia (falha preserva o final anterior e apaga o `.tmp`); "Permission denied" do fake vira erro com a sugestão da 1.1
  - Feito quando: `grep -rn "saida_temporaria\|saida_tmp" backend testes frontend .gitignore` vazio e `npm test` verde

- [x] 1.3 Checagem única e fim do ajuste/UAC
  - Modelo: sonnet
  - Cobre: permissoes-ferramentas — Sonda; Verificação nos pontos de configuração (Troca de workspace)
  - Ler antes: `backend/modulos/permissoes.ts`, `backend/servidor.ts` (grep `permiss`), `compartilhado/contratos/ferramentas.ts`, `testes/permissoes_rotas.test.ts`
  - Arquivos: `permissoes.ts`, `servidor.ts`, `compartilhado/contratos/ferramentas.ts`, `testes/permissoes.test.ts`, `testes/permissoes_rotas.test.ts`
  - Teste primeiro: cenários da spec (ok, ausente, sem permissão sem executar icacls); `PUT /api/workspace` traz `gravacao`; `GET /api/ferramentas` traz `gravacao` único no topo da resposta (sem `gravacao` por ferramenta); a rota `.../permissoes/ajustar` responde 404
  - Feito quando: testes passam; `grep -rn "elevad\|ajustar_com_administrador\|contornada\|ajustada" backend compartilhado` vazio

## 2. Frontend e documentação

- [x] 2.1 Alerta único em Sistema e no primeiro uso
  - Modelo: sonnet
  - Cobre: Card da ferramenta (alerta único); Sem alerta quando grava
  - Ler antes: `frontend/src/componentes/sistema/painel_ferramentas.vue`, `frontend/src/telas/primeiro_uso.vue`, `frontend/src/api.ts` e `rotulos.ts` (grep `gravacao\|permiss`), `testes/ui/painel_ferramentas_gravacao.test.ts`
  - Arquivos: esses, mais `testes/ui/painel_ferramentas_gravacao.test.ts` e o teste do primeiro uso
  - Teste primeiro: `falhou_mostra_um_alerta` (mensagem, sugestão com o comando em fonte mono, nenhum botão de administrador); `ok_sem_alerta`
  - Feito quando: testes, `npm test` e `npm run typecheck` verdes

- [x] 2.2 Registrar o instalador por usuário no roadmap
  - Modelo: haiku
  - Cobre: design D6
  - Arquivos: `docs/003-reanalise/roadmap.md` (seção da change `endurecer-app`)
  - Feito quando: o roadmap cita `perMachine: false`, a pasta `%LOCALAPPDATA%\Programs` e a regra "ferramentas na pasta do app, workspace portátil, ferramentas reinstaladas em outra máquina"

## 3. Verificação

- [x] 3.1 [MANUAL] Conferir no app Electron
  - Conferido em 2026-11-20 com o app reiniciado: checagem "ok"; voz, Ken Burns e export da cena 2 gravados direto no workspace sem `.tmp` nem `ferramentas/.saida_tmp`; Sistema sem alerta e sem linha de gravação (`evidencias/sistema_sem_alerta.webp`); "Abrir pasta" abriu o Explorer na pasta do projeto (`evidencias/abrir_pasta.webp`).
  - Roteiro: `npm run dev`; Sistema sem alerta e sem linha de gravação; gerar um Ken Burns, sintetizar uma voz e exportar com gravação direta (sem `ferramentas/.saida_tmp`); "Abrir pasta" abre o Explorer na pasta do projeto. Prints em `evidencias/`.
  - Feito quando: os quatro pontos conferidos e `openspec validate permissao-na-origem --strict` passa
