# Design

**D1. Sonda real, não leitura de ACL.** Ler rótulos de integridade é frágil (idioma do `icacls`,
herança). A verdade é o próprio executável tentar gravar: ffmpeg gera 1 quadro
(`-f lavfi -i color=c=black:s=16x16 -frames:v 1 <ws>/.gangoy_sonda_ffmpeg.png`) e o Python roda
`-c "open(r'<ws>/.gangoy_sonda_python.txt','w').write('ok')"`. Sucesso = código 0 e arquivo existe;
o arquivo é apagado pelo Node. Ferramenta ausente → `nao_aplicavel` (não é falha de permissão).

**D2. Classificação da falha.** Falha de permissão = código ≠ 0 com "Permission denied",
"Access is denied", "Acesso negado" ou `PermissionError` na saída, ou código 4294967283 (-13).
Outras falhas viram `falhou` com a mensagem original resumida.

**D3. Ajuste só no Windows e só em `ferramentas/`.** Comando:
`icacls "<raiz>/ferramentas" /setintegritylevel (OI)(CI)M /T /C`, via `execFile` sem shell. O
processo do app (integridade média) pode elevar o rótulo de arquivos do próprio usuário até Médio.
Depois do ajuste, a sonda roda de novo; continuar falhando → `falhou` com o comando manual na
sugestão. Alternativa descartada: rebaixar o workspace para Baixo (enfraquece a proteção dos dados).

**D4. Módulo único injetável.** `backend/modulos/permissoes.ts` exporta
`verificar_gravacao(deps, workspace)` → `ResultadoPermissao[]` (`{ ferramenta, estado:
'ok'|'ajustada'|'falhou'|'nao_aplicavel', mensagem, sugestao? }`). `deps` traz `executar(binario,
args)`, `plataforma`, `binarios()` (caminhos do ffmpeg e do Python ou null) e `raiz_ferramentas`.
Testes usam fakes; nada de icacls real na suíte.

**D5. Memória curta.** O resultado fica em cache por workspace por 60 s, para o `GET
/api/ferramentas` não disparar processos a cada abertura da tela; instalar, verificar e trocar
workspace sempre ignoram o cache.

**D6. Contrato.** `StatusFerramenta` ganha `gravacao?: { estado, mensagem, sugestao? }` para
`ffmpeg`, `python`, `kokoro` (usa o Python) e `comfyui` (usa o Python). `PUT /api/workspace`
devolve `permissoes: ResultadoPermissao[]` junto do estado.

**D7. Ajuste sem elevação não funciona.** Elevar o rótulo exige administrador (`icacls` devolve
"Acesso negado", código 5). A tentativa automática sem elevação sai; no lugar, a sonda testa também
a pasta de contorno, e o estado passa a ser `contornada` quando a gravação direta falha mas a pasta
de contorno funciona.

**D8. Pasta de contorno.** `ferramentas/.saida_tmp/<uuid>/`, criada pelo Node; herda o rótulo de
`ferramentas/`, então os executáveis sempre gravam nela. Helper único
`com_saida_temporaria(destino, fn)` em `backend/modulos/saida_temporaria.ts`: chama `fn(caminho_tmp)`,
depois move para `destino` (`rename`; se falhar entre discos, `copyFile` + `unlink`) e apaga a pasta,
também em erro ou abort. Usado sempre (não só quando a sonda falha), para haver um caminho único e
testado: vídeo Ken Burns, export (clipes intermediários e final) e voz (`audio.wav` do Kokoro).

**D9. Ajuste elevado.** `POST /api/ferramentas/permissoes/ajustar` roda, via `execFile`,
`powershell -NoProfile -Command Start-Process icacls -ArgumentList <args> -Verb RunAs -Wait`;
o usuário aprova no UAC. Recusa do UAC vira 409 "Ajuste cancelado". Depois, a sonda roda sem cache.
Só no Windows; o elevador é injetável e nunca roda de verdade na suíte.

**D10. Checagem de versão.** `backend/modulos/versoes_ferramentas.ts` compara a versão instalada
(ffmpeg `-version`, `comfyui_version.py`, `pip show kokoro` pelo Python embutido) com a mais recente
(`https://www.gyan.dev/ffmpeg/builds/release-version`, GitHub `releases/latest` do ComfyUI, PyPI
`kokoro/json`), com comparação semântica e cache de 6 h. Falha de rede deixa sem botão, nunca vira
erro na tela. `StatusFerramenta` ganha `versao_disponivel?: string`. "Atualizar" reusa o instalador
com `forcar: true`; o ComfyUI preserva `models/`, `custom_nodes/`, `input/` e `output/`.
