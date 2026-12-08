# Tasks

## 1. Função pura nome_do_pth (D-1)
- [x] 1.1 Teste em `testes/instalar_ferramentas.test.ts`: `nome_do_pth(entradas)` com listas literais — (a) `['python311._pth', 'python.exe']` devolve `'python311._pth'` (o nome real do embeddable); (b) lista sem nenhum `_pth` (ou só `python311_.pth`, a forma errada) devolve `null`. Rode (falha — função não existe), implemente `nome_do_pth` exportada em `backend/modulos/instalar_ferramentas.ts` (regex `/^python\d+\._pth$/`) e faça `editar_pth` e `habilitar_pip_real` chamarem-na no lugar da busca inline. Confira a suíte + typecheck passando.

## 2. Verificação final
- [x] 2.1 Rode a suíte completa (`npm test`) e o typecheck; verificação na tela: rode `nome_do_pth` sobre as entradas reais de `ferramentas/python` (ex.: via `npx tsx -e` com import de `node:fs`) e confira que devolve `python311._pth`.
