# Design — corrigir-porta-em-uso

## D-1 · Falhar com mensagem, não trocar de porta
**Decisão:** `EADDRINUSE` → rejeição controlada com mensagem em pt-BR; o CLI imprime e sai com código 1.
**Alternativa descartada:** fallback para porta efêmera — o frontend (Vite) e o Electron chamam a 8787 fixa; trocar de porta em silêncio quebraria a UI sem aviso.

## D-2 · Guarda contra `address()` nulo
**Decisão:** dentro do callback de listen, só lê `s.address()` quando ela é objeto (não `null`); se for `null`, trata como falha de início com a mesma mensagem controlada. Elimina o `TypeError` da linha 681 independentemente do gatilho exato.
**Alternativa descartada:** usar o evento `'listening'` à parte do callback — mesmo resultado, mais código sem ganho.
