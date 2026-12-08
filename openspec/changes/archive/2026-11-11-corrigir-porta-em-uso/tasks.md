# Tasks

## 1. Teste do EADDRINUSE + guarda contra `address()` nulo (D-1, D-2)
- [x] 1.1 Teste em `testes/servidor_porta.test.ts` (novo): (a) suba um servidor fake na porta X e chame `iniciar_servidor({ porta: X })` → espere rejeição com mensagem em pt-BR contendo o número da porta, sem `TypeError` nem exceção não tratada; (b) `iniciar_servidor({ porta: 0 })` → sobe e `instancia.porta > 0`. Rode o teste (falha com o erro atual), ajuste `iniciar()` em `backend/servidor.ts` (manuseio do `'error'` + guarda do `address()`), confira passando. (Cobre os dois cenários do requisito "Início controlado com porta em uso".)

## 2. Verificação final
- [x] 2.1 Rode a suíte completa (`npm test`) e o typecheck; confirme que o boot do dev server em 8787 livre continua funcionando (mensagem `[api] ... disponível`).
