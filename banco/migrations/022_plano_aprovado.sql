-- resumo-geral-aprovado · 1.1: data da aprovação do plano (nula até o usuário aprovar).
-- Projetos que já têm cenas foram aprovados antes desta mudança: ganham a data de atualização.
ALTER TABLE projetos ADD COLUMN plano_aprovado_em INTEGER;
UPDATE projetos
  SET plano_aprovado_em = atualizado_em
  WHERE EXISTS (SELECT 1 FROM cenas WHERE cenas.projeto_id = projetos.id);
