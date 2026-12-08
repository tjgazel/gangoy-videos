## Why

Os executáveis rodavam com integridade baixa e não gravavam no workspace. A causa era o rótulo de integridade "Baixo" que um sandbox externo aplicou na pasta do repositório: todo executável dentro dela (`ferramentas/`, `electron.exe`) herdava o rótulo. O app passou a contornar o problema com uma pasta temporária, um ajuste automático com `icacls` e um botão de UAC, espalhados por todas as funcionalidades. Mesmo assim o "Abrir pasta" do Electron falhava. Em 2026-11-20 o usuário corrigiu a origem rodando `icacls "D:\Projects\gangoy-videos" /setintegritylevel "(OI)(CI)M"` como administrador. A partir daí, os executáveis do repositório gravam direto no workspace.

Regra do produto, definida pelo usuário: as ferramentas ficam no diretório de instalação do app. O workspace é portátil (projetos e banco) e, numa máquina nova, as ferramentas são reinstaladas porque dependem do sistema operacional. No app instalado, a pasta de instalação já tem integridade média, então os contornos não têm razão de existir.

## What Changes

- **BREAKING:**
  - Saem o contorno por pasta temporária (`saida_temporaria.ts`, `ferramentas/.saida_tmp`), o ajuste automático com `icacls` e a rota de ajuste por UAC (`POST /api/ferramentas/permissoes/ajustar`).
  - Ken Burns, voz e export voltam a gravar direto no workspace.
- A sonda vira uma checagem única da pasta do app: o ffmpeg (ou o Python, se não houver ffmpeg) grava um arquivo de teste no workspace. Ela só aparece na tela quando falha, com um alerta único em Sistema e no primeiro uso. O alerta explica a integridade da pasta do app e mostra o comando de administrador com o caminho real.
- Um job de ffmpeg ou Python que falhe com "Permission denied" vira um erro em pt-BR, com a mesma sugestão.
- O roadmap registra que o instalador da change `endurecer-app` deve ser por usuário (`%LOCALAPPDATA%\Programs`), para o app conseguir instalar ferramentas na própria pasta sem precisar de administrador.

## Capabilities

### New Capabilities
(nenhuma)

### Modified Capabilities
- `permissoes-ferramentas`: a sonda vira uma checagem única; saem o ajuste automático, a pasta temporária e o UAC; entra o erro de permissão nos jobs.

## Impact

- **Backend:**
  - `backend/modulos/permissoes.ts`, `saida_temporaria.ts` (removido), `job_video_ken_burns.ts`, `job_sintetizar_voz.ts`, `job_exportar.ts` e `executar_ffmpeg.ts`;
  - `backend/servidor.ts` (rotas de ferramentas e de workspace) e `compartilhado/contratos/ferramentas.ts`.
- **Frontend:** `painel_ferramentas.vue`, `primeiro_uso.vue`, `api.ts` e `rotulos.ts`.
- **Testes:** os de permissões, de saída temporária e dos jobs, e `testes/auxiliares/ffmpeg_real.ts`.
- **Documentação:** `docs/003-reanalise/roadmap.md`.
