# Design

## D-1 · Extrair a busca do `_pth` como função pura exportada
**Decisão:** `nome_do_pth(entradas: readonly string[]): string | null` — recebe as entradas do diretório (resultado de `readdir`) e devolve o nome que casa com `/^python\d+\._pth$/`, ou `null`. `editar_pth` (que já usa a forma correta) e `habilitar_pip_real` passam a chamá-la após o `readdir`. Teste direto com listas literais (nome real `python311._pth` casa; `python311_.pth` não casa), sem filesystem.
**Alternativa descartada:** corrigir a regex inline em `habilitar_pip_real` — a regex duplicaria pela segunda vez (uma já existe na `editar_pth`) e a função real continuaria intestável por baixo do fake: o bug só passou despercebido porque o teste nunca exercita a busca real.
