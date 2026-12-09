# Proposal

## Why

Hoje o rodízio repete vozes quando faltam candidatas, cai nas vozes adultas ou no banco inteiro e, na síntese, usa a voz do narrador para personagem sem voz. Resultado: personagens da mesma história falam com a mesma voz, ou com uma voz que não combina com a idade e o gênero deles. O editor quer que cada personagem tenha uma voz própria e adequada, e que o projeto só produza áudio e vídeo depois disso.

## What Changes

- **BREAKING** A escolha automática só usa vozes do mesmo gênero e da mesma faixa etária do personagem, livres no projeto (sem outro personagem nem o narrador com ela) e fora as vozes padrão de narrador. Sem voz livre adequada, o personagem fica **sem voz**. Acabam o rodízio `k mod n` e as quedas para adultas e para o banco inteiro.
- **BREAKING** Escolher manualmente para um personagem uma voz que outro personagem ou o narrador do mesmo projeto já usa é recusado. Trocar o narrador para a voz de um personagem também é recusado.
- **BREAKING** Personagem sem voz deixa de cair na voz do narrador: a síntese dele falha com uma mensagem clara.
- No modo "personagens", enquanto algum personagem do projeto estiver sem voz, o backend recusa gerar áudio de cena, gerar vídeo de cena, gerar a mídia do episódio e exportar. O roteiro e as imagens continuam liberados.
- Alerta no episódio e no cartão do personagem ("Sem voz"), com o caminho para criar ou escolher uma voz; botões de áudio e vídeo desativados com o motivo. O seletor mostra as vozes já usadas no projeto como indisponíveis, com o nome do dono.
- Na inicialização, os projetos existentes passam pela regra nova: o primeiro dono de cada voz a mantém; quem a dividia, usava voz de narrador ou não tem voz recebe uma voz livre adequada ou fica sem voz.

Fora do escopo: criar vozes automaticamente para quem ficou sem voz (o editor cria pelo "Criar voz"); o modo "narrado", que só precisa da voz do narrador; e mudar como as imagens são geradas.

## Capabilities

### New Capabilities

### Modified Capabilities
- `voz-tts`: rodízio vira escolha de voz exclusiva e adequada; resolução da voz da cena sem queda para o narrador; bloqueio de áudio, vídeo e exportação sem voz; ajuste das vozes dos projetos existentes.
- `personagens`: voz automática do enredo pela regra nova; atualização manual da voz recusa voz já usada no projeto.
- `telas-projeto`: alerta de personagem sem voz, botões de áudio e vídeo bloqueados e vozes em uso indisponíveis no seletor.

## Impact

- Backend: `backend/modulos/voz.ts` (`escolher_voz`, `resolver_voz`), `enredo.ts` (`gravar_cast`), `personagens.ts` (troca de voz), `projetos.ts` (troca do narrador), `enfileirar_midia.ts`, `enfileirar_video.ts`, `plano_midia_cena.ts`, `rotas/exportar.ts`, `rotas/cenas.ts`, `servico_estado_projeto.ts`; módulo novo de ajuste no boot em `servidor.ts`.
- Frontend: `cabecalho_episodio.vue`, `card_personagem.vue`, `seletor_voz.vue`, `editar_episodio.vue`, `card_cena_edicao.vue`, `final_episodio.vue` e um aviso novo.
- Dados: personagens de projetos existentes podem ficar sem voz ou trocar de voz; as cenas deles com áudio ficam desatualizadas.
