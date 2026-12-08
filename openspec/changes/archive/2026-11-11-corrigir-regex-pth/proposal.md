# Proposal

## Why
`habilitar_pip_real` (`backend/modulos/instalar_ferramentas.ts`) procura o `pythonXX._pth` com a regex `/^python\d+_\.pth$/` (sublinhado ANTES do ponto), mas o arquivo real do build embeddable se chama `python311._pth` (ponto antes do sublinhado). Qualquer instalação limpa do Python (`instalar_python`) lança "Arquivo pythonXX._pth não encontrado no Python embutido" e o `import site` nunca é habilitado — quebrando o comportamento já especificado ("Python com pip habilitado") e, em cascata, o ComfyUI (sem `site-packages` no `sys.path`, as dependências não importam). O bug ficou invisível porque os testes usam o fake de `habilitar_pip`; a `editar_pth` da change `comfyui-boot-pth` já usa a forma correta.

## What Changes
- Corrigir a regex para `/^python\d+\._pth$/` e extrair a busca do nome do `_pth` numa função pura exportada (recebe as entradas do diretório, devolve o nome), usada pela `habilitar_pip_real` e pela `editar_pth` — testável direta, sem filesystem.

## Capabilities
### New Capabilities
(nenhuma — `skip_specs: true`: o comportamento já está especificado, a correção alinha a implementação)

### Modified Capabilities
(nenhuma)

## Fora de escopo
- Alterar o fluxo de download/extração do Python embutido ou o texto das mensagens.
- Unificar `editar_pth` e `habilitar_pip_real` numa única função (contratos diferentes: uma acrescenta caminho relativo, a outra habilita `import site`).

## Impact
- Código: `backend/modulos/instalar_ferramentas.ts` (regex + função pura compartilhada).
- Testes: `testes/instalar_ferramentas.test.ts` (testes diretos da função pura com o nome real do arquivo).
