-- Repetição de tarefas e eventos (regra em JSON, validada pelo app). Nulo = não repete.
ALTER TABLE "tasks" ADD COLUMN "recurrence" jsonb;