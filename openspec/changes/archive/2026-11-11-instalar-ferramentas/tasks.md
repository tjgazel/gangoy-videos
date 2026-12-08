# Instalador real de ferramentas — Tarefas

> O requisito modificado está em `specs/ferramentas-ollama/spec.md`; as decisões em `design.md` (D-10 a D-14). Baseline: `npm test` 220/220.

## Tarefas
- [x] **T-1 — Módulo de instalação com download/extração/pip injetáveis (teste primeiro)**
  - Critérios: cenários "Instalar ffmpeg e Python embutido", "Instalar o ComfyUI", "Falha de download em pt-BR"
  - Arquivos: `backend/modulos/instalar_ferramentas.ts`, `testes/instalar_ferramentas.test.ts`
  - Teste primeiro: com fakes de `baixar`/`extrair`/`pip` — dado ffmpeg ausente, `instalar_ffmpeg` chama download + extração e devolve `ok` + caminho normalizado; com a URL falhando, devolve `{ ok:false, erro }` em pt-BR; `instalar_python` extrai o embeddable e habilita pip; `instalar_comfyui` extrai o repo e chama `pip install -r`.
  - Depende de: nenhuma
- [x] **T-2 — Ações instalar no painel (ffmpeg, Python, ComfyUI) + Ollama só verifica**
  - Critérios: cenários "Instalar ffmpeg e Python embutido", "Instalar o ComfyUI", "Ollama só verifica, nunca instala"
  - Arquivos: `backend/modulos/ferramentas.ts`, `backend/servidor.ts`, `testes/ferramentas.test.ts`
  - Teste primeiro: com instalador fake, `instalar_ferramenta('ffmpeg')` → estado `ok` + mensagem com caminho relativo; `instalar_ferramenta('comfyui')` → `ok`; `instalar_ferramenta('ollama')` → no-op de verificação (mensagem D-6), sem download; repetir → mesmo `ok` (idempotente).
  - Depende de: T-1
- [x] **T-3 — Frontend: ocultar "Instalar" do Ollama**
  - Critérios: cenário "Ollama só verifica, nunca instala" (lado tela)
  - Arquivos: `frontend/src/telas/ferramentas.vue`
  - Teste primeiro: `vue-tsc --noEmit` limpo; na tela o card do Ollama mostra só "Verificar" (sem "Instalar"); os demais mantêm os dois botões.
  - Depende de: T-2
- [x] **T-4 — Verificação final (suíte completa + tela)**
  - Critérios: todos os cenários do requisito modificado
  - Arquivos: nenhum novo (re-rodar `testes/ferramentas.test.ts` e a suíte)
  - Suíte geral 100% verde (247/247) e `vue-tsc`/`tsc` limpos; na tela: "Instalar" no ffmpeg/Python baixa em `ferramentas/` e fica `ok` com caminho relativo; ComfyUI instala repo+deps (uv, 46 s); Ollama só tem "Verificar". Idempotência do comfyui corrigida e provada via endpoint: repo + deps ok → no-op; dep ausente → reinstala de verdade.
  - Depende de: T-1, T-2, T-3
