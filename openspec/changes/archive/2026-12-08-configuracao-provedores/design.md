# Design

## Context

- `backend/config.ts` monta a `Config` só a partir do ambiente (`elevenlabs_api_key`,
  `elevenlabs_cota_creditos_mensal`, `elevenlabs_preco_credito_usd`,
  `elevenlabs_cambio_brl`), e `config_padrao()` é memoizada: mudar exige reiniciar.
- A config do ElevenLabs é lida em três pontos:
  - `rotas/voz.ts:52` lê `ctx.config?.elevenlabs_api_key` para o catálogo;
  - `rotas/voz.ts:212` repassa `ctx.config` ao custo;
  - `modulos/servico_tts.ts:243` chama `config_padrao().elevenlabs_api_key` na síntese;
  - `modulos/consumo_voz.ts:149` usa `opcoes.config ?? config_padrao()`.
- O banco já tem a tabela `config` (chave e valor, com `obter_config` e `definir_config` em
  `banco.ts`). As migrations ficam em `banco/migrations`; a última é a 032.
- No desenvolvimento a API roda com `tsx` em Node puro, sem Electron; por isso o
  `safeStorage` do Electron não está disponível em todos os modos.
- O rail (`componentes/rail_app.vue`) tem Projetos, Sistema e Jobs. A seção de workspace
  é o componente `SecaoWorkspace`, usado em `telas/sistema.vue:74`.

## Goals / Non-Goals

**Goals:**
- Página única de configurações, extensível a novos provedores sem mexer na estrutura.
- Segredos cifrados em repouso e nunca devolvidos ao frontend.
- Uma origem única (banco, depois ambiente, depois padrão), lida a cada uso.

**Non-Goals:**
- OAuth do YouTube (consentimento, tokens, upload), Azure e Google, outros sistemas
  operacionais, várias contas por provedor.

## Decisions

### D1. Cifra pela DPAPI do Windows, num processo PowerShell, com cifra injetável
- O módulo de segredos expõe `cifrar(texto)` e `decifrar(base64)`.
- A implementação real chama
  `powershell -NoProfile -NonInteractive -Command` com
  `[Security.Cryptography.ProtectedData]::Protect(..., CurrentUser)`.
- O texto vai pela **entrada padrão** do processo, nunca por argumento, para não
  aparecer na lista de processos. Chamada com `execFile`, sem shell, e
  `windowsHide`.
- Os testes injetam uma cifra falsa (por exemplo, um prefixo reversível), então
  nenhum teste chama o PowerShell. Um teste marcado só para Windows faz uma volta
  completa com a cifra real.
- **Alternativas consideradas:**
  - `safeStorage` do Electron: não existe com `tsx`.
  - Chave AES num arquivo ao lado do banco: quem copia a pasta leva as duas coisas.
  - Credential Manager via módulo nativo: exige compilação nativa.
- **Custo:** cerca de 300 ms por chamada. Por isso o valor decifrado fica em cache
  na memória do processo, invalidado a cada gravação e remoção.

### D2. Tabela `provedores` (migration 033)
- Colunas: `provedor TEXT`, `campo TEXT`, `valor TEXT`, `secreto INTEGER`,
  `atualizado_em INTEGER` (epoch ms), com `PRIMARY KEY (provedor, campo)`.
- Campos secretos guardam o base64 da DPAPI; os demais, o texto.
- Uma tabela própria, e não a tabela `config`, para separar segredo de preferência e
  permitir listar por provedor.

### D3. Registro declarativo de provedores
- Uma lista em código descreve cada provedor: `id`, `nome`, `secao` (`voz_ia` ou
  `publicacao`) e `campos[]`. Cada campo traz `id`, `rotulo`, `tipo` (`texto`,
  `numero`, `segredo`), `env` (variável de reserva) e `padrao`.
- Provedores desta change:
  - **ElevenLabs:**
    - `api_key`, segredo, env `ELEVENLABS_API_KEY`;
    - `cota_creditos_mensal`, padrão 10000;
    - `preco_credito_usd`, padrão 0;
    - `cambio_brl`, padrão 1.
  - **YouTube:** `client_id` (texto) e `client_secret` (segredo).
- A `vozes-gratis` e a `publicacao-automatica` só acrescentam entradas.
- O frontend recebe o registro pela API e desenha os cartões de forma genérica.

### D4. Resolução `banco → ambiente → padrão`, lida a cada uso
- `valor_provedor(banco, provedor, campo)` devolve `{ valor, origem }`, com origem
  `banco`, `ambiente` ou `padrao`.
- `config_eleven(banco)` monta o objeto no mesmo formato de hoje
  (`elevenlabs_api_key`, cota, preço, câmbio). Assim, `consumo_voz`, `rotas/voz`,
  `rotas/cenas` e `servico_tts` só trocam a fonte; as assinaturas que já aceitam
  `config` não mudam.
- O ambiente é lido a cada chamada (do `process.env` injetável), não pela
  `config_padrao()` memoizada, para que remover a chave do banco volte à reserva na
  hora.
- Nos testes, o `env` vazio do `vitest.config.ts` continua isolando a chave real.

### D5. API
- `GET /api/provedores` lista o registro com, por campo:
  - `configurado` e `origem`;
  - `final` (4 caracteres) se for segredo;
  - o valor, se não for segredo.
- `PUT /api/provedores/:id` grava os campos enviados:
  - segredo vazio ou ausente mantém o atual;
  - números passam por validação com zod.
- `DELETE /api/provedores/:id/:campo` remove um campo.
- `POST /api/provedores/elevenlabs/testar` usa `listar_vozes_elevenlabs` com o
  cliente injetável e traduz os erros 401/403, rede e sem chave para as mensagens da
  spec.
- Nenhuma rota registra corpo de requisição em log.

### D6. Frontend
- `telas/configuracoes.vue` (rota `/configuracoes`, item no rail com `mdiCog`) tem as
  três seções.
- `componentes/configuracoes/cartao_provedor.vue` é genérico: campo de segredo com
  `type="password"`, placeholder `••••abcd` quando configurado, botões "Salvar" e
  "Remover chave", e "Testar conexão" quando o provedor o suporta.
- `SecaoWorkspace` sai de `sistema.vue` e vai para a seção "Pasta de trabalho", sem
  mudar o componente.

- Ajuste da implementação (1.4): a síntese dos jobs lê a chave por uma origem global em
  `servico_tts.ts` (`definir_origem_eleven`), ligada pelo servidor ao repositório; os campos
  ElevenLabs de `deps.config` (testes antigos) entram como camada de ambiente.

## Risks / Trade-offs

- **PowerShell ausente ou bloqueado por política:** o processo usa
  `-ExecutionPolicy Bypass` só no comando inline. Se falhar, a gravação é recusada
  com erro em pt-BR, e o ambiente continua servindo de reserva.
- **Banco copiado para outro usuário do Windows:** a DPAPI não decifra. O provedor
  aparece como "Erro ao ler a chave, salve de novo", sem derrubar a API.
- **Latência da primeira decifra:** cerca de 300 ms na primeira chamada; depois,
  cache.
- **Segredo na memória do processo:** aceitável num app local de um usuário só.
