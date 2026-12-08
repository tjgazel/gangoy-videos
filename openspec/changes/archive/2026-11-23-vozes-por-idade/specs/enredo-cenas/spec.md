# Spec Delta

## MODIFIED Requirements

### Requirement: Elenco completo no plano
O prompt da fase 1 SHALL pedir, em `personagens`, todos os personagens que falam ou aparecem, cada um com `descricao_visual`, `genero` e `faixa_etaria` (`crianca`, `adulto` ou `idoso`), e, em `objetos` e `cenarios`, os objetos e lugares que aparecem em 2 ou mais cenas ou são importantes para o enredo, cada um com `descricao_visual` e `descricao_visual_en`. Os personagens novos dos blocos SHALL vir com a faixa também. O sync SHALL continuar só acrescentando: ficha que já existe não é sobrescrita.

#### Scenario: Prompt pede o elenco inteiro (teste automatizado)
- **WHEN** a fase 1 roda num projeto com a semente Bia já descrita
- **THEN** o prompt pede todos os personagens que falam ou aparecem, com visual e gênero, e a ficha da Bia não muda depois do sync

#### Scenario: Objetos e cenários do plano (teste automatizado)
- **WHEN** a fase 1 devolve o objeto "Ovo" e o cenário "Cabana do Léo", com visual nos dois idiomas
- **THEN** as duas fichas são criadas com o tipo certo, sem gênero nem voz, e uma segunda geração do plano não as sobrescreve

#### Scenario: Faixa etária pedida e gravada (teste automatizado)
- **WHEN** a fase 1 devolve o personagem "Léo" com `faixa_etaria: "crianca"` e o prompt do plano e o do bloco são montados
- **THEN** os dois prompts pedem `faixa_etaria`, e "Léo" é criado como criança
