# Change: corrigir erro de porta em uso (API 8787)

## Why
Quando a porta 8787 já está em uso (ex.: outra instância do app ainda aberta), o boot da API cai com `TypeError` em `backend/servidor.ts:681` (`s.address()` devolve `null`) ou com o `EADDRINUSE` cru do Node. O usuário não sabe o que fazer.

## What changes
- `iniciar()` em `backend/servidor.ts`: tratamento explícito do evento `'error'` — `EADDRINUSE` vira rejeição controlada com mensagem em pt-BR indicando a porta ("Porta 8787 em uso. Feche a outra instância do app e tente de novo.").
- Guarda contra `s.address()` nulo (elimina o `TypeError` da linha 681, qualquer que seja o gatilho).
- O CLI (`iniciar_servidor`) continua saindo com código 1, mas agora imprime a mensagem em pt-BR.

## Fora de escopo
- Fallback para porta efêmera (quebraria o frontend, que chama a 8787 fixa).
- Porta do ComfyUI (8188) — já tem o padrão de health check antes de lançar.
- Qualquer outra porta ou protocolo.

## Impact
- Spec: `servidor-api` (nova, ADDED).
- Código: `backend/servidor.ts` (função `iniciar`) + um teste novo em `testes/`.
