# Proposal

## Why

O workspace devia ser portátil (banco e projetos juntos, levados para outra pasta ou outra
máquina), mas hoje não é:
- O banco que vale fica sempre em `workspace_padrao/gangoy.sqlite` (`caminhos.ts:11-13`). Em dev,
  isso é dentro da pasta do código.
- Os projetos vão para o `workspace_caminho` gravado nesse banco (`servidor.ts:478`).
- O `gangoy.sqlite` criado no workspace escolhido fica órfão (`workspace.ts:24`).

Também não há como mover o workspace nem abrir um workspace trazido de outra máquina.

## What Changes

- **Ponteiro na instalação:** `<instalação>\dados\workspace.json` guarda o caminho do
  workspace atual. O instalador passa a preservar `dados\` na atualização, como já faz com
  `ferramentas\`. Nada é gravado em `%APPDATA%` nem em outro lugar do PC.
- **Banco dentro do workspace:** o boot lê o ponteiro e abre `<workspace>\gangoy.sqlite`.
  Banco e projetos passam a andar juntos.
- **Unificação no primeiro boot:** quando o banco padrão aponta para outro workspace, o app faz
  um backup, copia o banco para o workspace e grava o ponteiro. O banco órfão do destino vira
  `.bak`.
- **Primeiro uso:** confirmar a pasta passa a levar o banco para ela.
- **Mover workspace:** copia o banco e `projetos\` para uma pasta vazia, confere e troca o
  ponteiro. A origem é apagada no boot seguinte, depois que o destino abriu.
- **Abrir workspace existente:** aponta para uma pasta que já tem um workspace, sem copiar.
- **Reinício da API:** depois de trocar o workspace, a API encerra com o código 75. O processo
  que a sobe (o Electron em produção, o `scripts/dev.cjs` em dev) a reinicia, e a tela recarrega.
- **Tela Sistema:** ganha a seção "Workspace", com o caminho atual, "Mover workspace" e "Abrir
  workspace existente".

## Fora do escopo

- Mais de um workspace aberto ao mesmo tempo e sincronização entre máquinas.
- Gravar logs em arquivo: a pasta `logs\` continua sendo criada, mas nada a usa ainda, e ela não
  é copiada na migração.
- Reinstalar as ferramentas em outra máquina: o painel Ferramentas já faz isso.
