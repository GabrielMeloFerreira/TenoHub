<div align="center">

# 📝 Tenohub

**Um app de notas moderno e minimalista, inspirado no Notion — que funciona offline**

![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)
![TipTap](https://img.shields.io/badge/TipTap-6C63FF?style=for-the-badge)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)

🚧 **Em desenvolvimento ativo.**

<!-- [🔗 Ver demo ao vivo](https://tenohub.vercel.app) -->

</div>

---

## ✨ Funcionalidades

- ✏️ **Editor rico (TipTap)** — títulos, listas, checklists, citações, código, destaque (callout), links e alinhamento. O título é a primeira linha da nota. Passe o mouse numa linha e **segure o ⋮⋮ à esquerda para arrastar** o bloco para outro lugar.
- 🖼️ **Imagens nas notas** — colar (`Ctrl V`), arrastar ou pelo botão da barra. Fotos grandes são reduzidas antes de enviar; sem internet a imagem aparece na hora e é enviada quando a conexão voltar. Clicando na imagem: no canto ou no meio, tamanho (P/M/G/inteira ou arrastando a borda), spoiler (borrada até clicar) e "texto ao lado".
- ▥ **Colunas** como no Notion — imagem de um lado e texto do outro (ou 2–3 colunas de texto), com a nota continuando normal embaixo; no celular as colunas ficam uma embaixo da outra.
- 📴 **Offline-first** — tudo fica no aparelho (IndexedDB). Sem rede, você continua escrevendo; a fila sincroniza quando a conexão volta, mesmo depois de fechar a aba.
- 🔀 **Edição em vários dispositivos** — se duas sessões editam a mesma nota ao mesmo tempo, nada se perde: a sua versão vira uma cópia "(conflito)".
- 📁 **Pastas** — com cor, reordenáveis; arraste uma nota para uma pasta para movê-la.
- 🏷️ **Tags** — filtre por tag, renomeie e exclua pela barra lateral.
- ⭐ **Favoritas e fixadas** — favoritas têm filtro próprio; fixadas ficam no topo.
- 🔎 **Busca** (`Ctrl/⌘ K`) — instantânea, offline, ignora acentos e maiúsculas, aceita `#tag`.
- 🗂️ **Lista de notas** com filtro rápido por título (`/` para focar, `Enter` abre a primeira), filtros combináveis (favoritas, fixadas, com lembrete, compartilhadas, com imagens, com checklist e período), ordenação (editadas, criadas ou A–Z) e visualização em **lista ou 2 colunas**.
- ↔️ **Painéis redimensionáveis** — arraste a borda da barra lateral ou da lista para mudar a largura; arrastando até o fim, o painel fecha (a barra lateral volta pelo botão na borda da tela; a lista, pelo botão no topo da nota ou `Ctrl/⌘ \`). Duplo clique volta ao tamanho padrão; pelo teclado, setas (`Shift` para pular mais), `Home` e `End`. As larguras ficam salvas no aparelho. Também dá para esconder cada painel com um clique: barra lateral, lista de notas, painel do calendário e menu das configurações (que vira só ícones).
- 🗑️ **Lixeira** — restaurar, excluir de vez, esvaziar; "Desfazer" logo após excluir. Toda exclusão definitiva (e excluir pasta, tag, coluna ou tarefa) pede confirmação numa janela do app.
- ✅ **Tarefas** no estilo Planner/ClickUp: **Lista** agrupada por coluna (ou por prazo) com prazo, prioridade, checklist e foco; **Quadro** kanban com **colunas personalizadas** (criar, renomear, cor, tipo, reordenar, excluir) e arrastar e soltar; **Cronograma** (Gantt: arraste as barras para mudar as datas). Checklist com progresso, prioridade, início/prazo e descrição; adição rápida em linguagem natural (`Pagar boleto sexta !alta`); resumo compacto numa linha (para hoje, atrasadas, concluídas na semana, sequência e foco); **modo compacto** que esconde o cabeçalho e deixa mais espaço para a lista e o quadro.
- 🔁 **Repetição** de tarefas e eventos: todo dia, dias úteis, toda semana, todo mês, todo ano ou personalizada (a cada N dias/semanas/meses/anos, dias da semana escolhidos, terminando nunca, numa data ou depois de N vezes). Concluir uma tarefa que repete a reabre na próxima data (checklist zerado, lembrete junto, com "Desfazer"); o calendário mostra as próximas repetições apagadas. Evento que repete aparece em todas as datas, e o botão direito pula um dia só ("Pular só este dia"); o lembrete passa sozinho para a próxima vez.
- ⚡ **Automações** simples ("quando a tarefa entrar em X, então…", "quando o checklist for concluído…"). Grátis: até 3 ativas; Pro: ilimitadas.
- ⏱️ **Modo foco (Pomodoro)** por tarefa, com painel na barra lateral (como o de voz do Discord), tempo na aba e notificação no fim. No fim do foco, **pausa de 5 min** com minigame (estourar bolhas) ou respiração guiada.
- ⌨️ **Paleta de comandos** (`Ctrl/⌘ K`): buscar notas e tarefas, navegar, criar e trocar o tema pelo teclado.
- 🔗 **Tarefas da nota** — no topo de cada nota, o botão de tarefas lista as tarefas criadas a partir dela (concluir, abrir) e cria novas já ligadas; a tarefa mostra de qual nota veio.
- 🗓️ **Eventos** separados das tarefas: um evento tem dia e horário (ou dia inteiro, podendo durar vários dias), local, lembrete ("10 min antes", "1 dia antes"…) e descrição; **não atrasa nem é concluído**. Ficam só no calendário (fora da lista, do quadro e das estatísticas das tarefas).
- 📅 **Calendário** em tela própria, com tarefas (pelo prazo), eventos (com hora) e lembretes das notas: **Mês** ou **Semana**; botões **Nova tarefa** e **Novo evento** abrem a tela de criação com todas as opções (também com duplo clique ou botão direito num dia); **arraste** tarefas e eventos para outro dia para remarcar (com "Desfazer"), inclusive da lista **Sem data**; sem dia selecionado, o painel ao lado mostra os **Próximos**; atalhos `←` `→`, `T` (hoje), `M`/`S` (mês/semana), `N` (nova tarefa), `E` (novo evento) e `Esc`.
- 🖱️ **Botão direito do próprio app em todo lugar**: notas (abrir, fixar, favoritar, mover para pasta, copiar link, lixeira), tarefas (concluir, prioridade, prazo, coluna, focar, excluir), eventos, dias do calendário (criar tarefa ou evento), pastas e tags; **dentro da nota** (recortar, copiar, colar, colar sem formatação, formatar e transformar o bloco); campos de texto (recortar, copiar, colar); e um menu geral no resto (criar, buscar, ir para, barra lateral, tema). No celular, toque longo. **Shift + botão direito** abre o menu do navegador (ex.: correção ortográfica).
- 🎉 Confete ao concluir uma tarefa (dá para desligar).
- ✨ **Animações** (com [Motion](https://motion.dev)): trocar de tela, de seção nas configurações e de visualização nas tarefas tem transição; listas entram em cascata; o check da tarefa enche o círculo, desenha o ✓ e solta faíscas; interruptores e caixas de marcar animados; a seleção de tema, cor e fonte desliza até a opção escolhida; a bolinha da pasta ou coluna "pula" ao trocar de cor; a nota desliza no celular e a troca de tema faz um fade. Tudo desliga com "reduzir movimento" do sistema.
- 🎨 **Aparência** no estilo do Discord: temas Papel, Escuro, Grafite, Onyx e Sistema, 5 cores de destaque, tamanho do texto e fonte das notas — salvos na conta e aplicados sem piscar. No **Pro**: 6 temas de cor com gradiente e cor de destaque personalizada (quem é grátis experimenta em prévia).
- 📱 **App instalável (PWA)**: ícone na tela inicial, tela cheia, atalhos no ícone e abre sem internet. 🎯 Modo foco no editor.
- 🔗 **Compartilhar por link** — link público só de leitura, que você desliga quando quiser.
- 🔔 **Lembretes** em notas e tarefas, com notificação do sistema (e com o app fechado, via Web Push).
- 📤 **Exportar** — nota em Markdown ou PDF (imprimir), e tudo num .zip: notas com as imagens as tarefas em `tarefas.csv` e os eventos em `eventos.csv` (abre no Excel/Planilhas).
- 🎛️ **Controles do próprio app**: listas de opções, seletor de data (calendário), de hora, de cor e controles deslizantes desenhados pelo app (nada de `<select>` ou `<input type="date">` do navegador), com o mesmo visual em todo sistema e no tema escuro.
- ⚙️ **Configurações** com navegação lateral (abas no celular): perfil (com **foto**, recortada no próprio app), aparência, notificações, aplicativo, plano, dados, conta e atalhos.
- 💬 **Enviar feedback** de dentro do app (problema, ideia, elogio) — também pela paleta de comandos.
- 🧨 **Excluir a conta** — apaga notas, tarefas, imagens e o login, e cancela a assinatura Pro; pede para digitar `EXCLUIR`.
- 🔐 **Login** com e-mail/senha ou Google, confirmação de e-mail e "esqueci minha senha" (Supabase Auth).

### 🛣️ Próximos passos

- [x] Compartilhar nota por link
- [x] Lembretes e notificações
- [x] Exportar notas (Markdown/PDF)
- [x] Pagamento do Pro (Stripe: cartão recorrente e Pix por período)
- [x] Sync incremental (`?since=`). A busca continua no aparelho: ele tem todas as notas (offline), então buscar no servidor só valeria se um dia o app passar a carregar as notas aos poucos.

---

## 🛠️ Tecnologias

| Tecnologia | Uso |
|---|---|
| Next.js 16 (App Router) + React 19 | Framework, Server Actions, rotas de API |
| TypeScript | Tipagem estática |
| Supabase | Autenticação e Postgres |
| Drizzle ORM + drizzle-kit | Acesso ao banco e migrations |
| TanStack Query (+ persistência em IndexedDB) | Cache, escrita otimista e fila offline |
| TipTap 3 | Editor de texto rico |
| Tailwind CSS 4 + shadcn/ui (Base UI) | Estilização e componentes |
| Motion | Animações (mola, layout, gestos) |
| Zustand | Estado de interface |
| Zod | Validação de entrada |
| Vitest | Testes unitários e de integração |

---

## 🚀 Rodando localmente

Pré-requisitos: **Node 22** e um projeto no [Supabase](https://supabase.com).

```bash
git clone https://github.com/GabrielMeloFerreira/tenohub.git
cd tenohub
npm install
cp .env.example .env.local   # preencha as variáveis (ver abaixo)
npm run db:migrate           # cria as tabelas no Supabase
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

### Variáveis de ambiente (`.env.local`)

| Variável | Onde achar |
|---|---|
| `DATABASE_URL` | Supabase › Project Settings › Database › *Transaction pooler* (porta 6543) |
| `DIRECT_URL` | Mesma tela, *Direct connection* (porta 5432) — usada só pelas migrations. Ela só funciona por IPv6: se a sua rede não tiver, use a do *Session pooler* (também porta 5432) |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings › API |
| `NEXT_PUBLIC_SITE_URL` | URL pública do site (produção). Vazia em desenvolvimento |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings › API › `service_role`. **Só no servidor**, nunca com `NEXT_PUBLIC_`. Usada pelas imagens do link compartilhado e para excluir a conta (sem ela, o link abre sem as imagens e excluir a conta fica indisponível) |

### Configuração do Supabase

- **Authentication › URL Configuration**: em *Site URL* coloque a URL do site e, em *Redirect URLs*, adicione `https://SEU-SITE/auth/callback` (e `http://localhost:3000/auth/callback` para desenvolvimento). Os links de e-mail e o login com Google só voltam para endereços dessa lista.
- **Authentication › Providers › Google** (opcional) para o botão "Continuar com Google".
- Com *Confirm email* ligado, o cadastro pede para confirmar o e-mail antes do primeiro login.

### Manter o Supabase ativo (plano grátis)

O plano grátis do Supabase pausa o projeto depois de 7 dias sem uso. O workflow `.github/workflows/keep-alive.yml` chama `GET /api/health` uma vez por dia; a rota faz uma consulta no banco e uma requisição ao login do Supabase, o que conta como uso. O endereço vem da variável `SITE_URL` do repositório (Settings › Secrets and variables › Actions › Variables) ou, sem ela, `https://tenohub.vercel.app`. Para testar na hora: aba **Actions › Manter o Supabase ativo › Run workflow**. Se o site ou o projeto estiverem fora do ar, o job falha e o GitHub avisa por e-mail.

Em repositório público, o GitHub desliga agendamentos depois de 60 dias sem nenhum commit (avisa por e-mail; religue na aba Actions). No plano Pro do Supabase o projeto não pausa e este workflow pode ser removido.

### Imagens (Supabase Storage)

As imagens ficam no **Supabase Storage**, num bucket privado `note-images`, em `<id do usuário>/<id da imagem>`. A migration `0007_note_images_storage` cria o bucket (até 10 MB por arquivo; PNG, JPG, GIF e WebP) e as regras: cada usuário só lê, envia e apaga na própria pasta.

- **Envio**: direto do navegador para o Storage (`src/features/images/upload.ts`), com fila no IndexedDB para funcionar offline.
- **Exibição**: a nota guarda `/api/images/<id>`, um endereço que não expira; a rota confere o usuário e redireciona para uma URL assinada de 1 hora.
- **Limpeza**: excluir uma nota de vez (ou esvaziar a lixeira) apaga do Storage as imagens que nenhuma outra nota usa.

Se o `db:migrate` avisar que não tem permissão para configurar o Storage, crie pelo painel: **Storage › New bucket** `note-images` (privado, 10 MB, tipos `image/png, image/jpeg, image/gif, image/webp`) e rode no **SQL Editor** as três `CREATE POLICY` da migration `0007`.

Por que o Supabase Storage: o app já usa o Supabase para login e banco (as mesmas regras de acesso valem para os arquivos) e o plano Pro inclui 100 GB. Se o tráfego de imagens crescer muito, o Cloudflare R2 (sem custo de transferência) é a alternativa; como ambos seguem o padrão S3, a troca fica concentrada em `upload.ts` e `server/storage.ts`.

### Compartilhar por link

No topo da nota, **Compartilhar** cria um link `/s/<token>` que qualquer pessoa abre sem conta, só para ler. O token tem 128 bits aleatórios e nasce no aparelho (dá para compartilhar offline: o link funciona quando sincronizar). **Parar de compartilhar** apaga o token; compartilhar de novo gera outro link. Nota na lixeira deixa de abrir. A página não é indexada (`noindex`).

As imagens do link passam por `/s/<token>/imagens/<id>`, que só serve imagens que estão naquela nota e precisa de `SUPABASE_SERVICE_ROLE_KEY` (Project Settings › API › `service_role`, **só no servidor**). Sem ela o link abre sem as imagens.

### Lembretes e notificações

Notas (sino no topo) e tarefas (painel da tarefa) aceitam um lembrete: atalhos (daqui a 1 hora, hoje às 18h, amanhã às 9h, segunda) ou data e hora. Na hora marcada:

- **Com o app aberto** (em qualquer aba, inclusive em segundo plano): notificação do sistema + aviso na tela com "Abrir". Funciona sem configurar nada.
- **Com o app fechado** (Web Push): precisa das chaves e de um agendador.
  1. `npx web-push generate-vapid-keys` e coloque o par em `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`, mais `VAPID_SUBJECT` (`mailto:seu@email`) e um `CRON_SECRET` longo.
  2. Algo precisa chamar `GET /api/cron/reminders` **a cada minuto** com `Authorization: Bearer <CRON_SECRET>`. No Supabase (extensões `pg_cron` e `pg_net` ligadas em Database › Extensions), rode no SQL Editor:

     ```sql
     select cron.schedule('tenohub-lembretes', '* * * * *', $$
       select net.http_get(
         url := 'https://SEU-SITE/api/cron/reminders',
         headers := jsonb_build_object('Authorization', 'Bearer SEU_CRON_SECRET')
       );
     $$);
     ```

     Também serve o Vercel Cron (no plano Pro; o Hobby só roda uma vez por dia) ou um serviço como o cron-job.org.
  3. Cada pessoa liga em **Configurações › Notificações › Avisar mesmo com o app fechado** (no iPhone/iPad, só com o app instalado na Tela de Início, iOS 16.4+).

Quem avisa primeiro "pega" o lembrete no banco (`reminded_at`): o mesmo lembrete não chega duas vezes. Sair da conta desliga o push daquele aparelho.

### Foto de perfil

Em **Configurações › Perfil**, a pessoa escolhe uma foto e ajusta o recorte (arrastar e zoom). O navegador recorta e reduz para 256×256 (JPEG, uns 20 KB) e envia para a mesma pasta privada das imagens das notas (`note-images/<id do usuário>/<id>`); o id fica em `user_metadata.custom_avatar` e a foto aparece por `/api/images/<id>`. Trocar apaga a anterior; remover volta para a foto do Google (se o login foi com Google) ou para as iniciais. Não precisa de migration nem de configuração nova, e excluir a conta apaga a foto junto.

### Feedback e exclusão de conta

**Configurações › Enviar feedback** grava na tabela `feedback` (migration `0013`): tipo, mensagem, a tela em que a pessoa estava, navegador e tamanho da tela. O e-mail só é guardado se a pessoa marcar "Pode me responder por e-mail". Limite de 5 envios por hora por conta. Para ler, no **SQL Editor**:

```sql
select created_at, kind, message, email, context from feedback order by created_at desc;
```

**Configurações › Conta e segurança › Excluir conta** precisa de `SUPABASE_SERVICE_ROLE_KEY`. A ordem é pensada para não deixar nada pela metade: primeiro cancela a assinatura no cartão no Stripe (se falhar, para e nada é apagado), depois apaga as imagens do Storage, os dados do banco numa transação só e, por fim, o login no Supabase Auth.

### Instalar como app (PWA)

Em produção (HTTPS), o navegador oferece instalar o Tenohub:

- **Android / Chrome / Edge**: menu › *Instalar app* (ou o botão em Configurações › Aplicativo).
- **iPhone / iPad**: Safari › Compartilhar › *Adicionar à Tela de Início*.

O service worker (`public/sw.js`) só é registrado em produção. Ele guarda a página do app para abrir offline (os dados já ficam no IndexedDB) e é limpo no logout.

### Pagamento do Pro (Stripe)

O checkout é a página hospedada do Stripe: o cartão e o QR Code do Pix nunca passam pelo app.

- **Cartão**: assinatura recorrente (mensal ou anual). O Stripe renova e avisa por webhook; o assinante troca o cartão, vê faturas e cancela em **Gerenciar assinatura** (portal de cobrança do Stripe).
- **Pix**: pagamento único que libera 1 ou 12 meses (o Stripe não faz Pix recorrente). Um novo Pix soma ao que ainda falta.

Para ligar:

1. No [painel do Stripe](https://dashboard.stripe.com): ative **Pix** e **Cartão** em Settings › Payment methods e salve uma configuração do **Customer portal** (Settings › Billing › Customer portal).
2. `STRIPE_SECRET_KEY` (Developers › API keys) no `.env.local` / na hospedagem.
3. Crie um webhook (Developers › Webhooks) para `https://SEU-SITE/api/webhooks/stripe` com os eventos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated` e `customer.subscription.deleted`, e coloque o segredo dele em `STRIPE_WEBHOOK_SECRET`. Em desenvolvimento: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

Sem `STRIPE_SECRET_KEY`, a tela do Pro continua funcionando e o botão responde que o pagamento não está disponível (nada é cobrado).

- **Preços**: R$ 29,99/mês ou R$ 323,88/ano (R$ 26,99/mês, 10% de desconto), no cartão ou no Pix. Ficam em `src/features/pro/catalog.ts` (centavos); o desconto do anual mostrado na tela é calculado deles. O checkout usa sempre o preço do catálogo, nunca um valor vindo do cliente.
- A linha em `subscriptions` é gravada **só pelo webhook** (assinatura conferida com `STRIPE_WEBHOOK_SECRET`). Os eventos podem chegar repetidos ou fora de ordem: o Pix é idempotente pela sessão, e a assinatura no cartão é relida no Stripe a cada evento.
- O app considera Pro quem tem `plan = 'pro'` e `status` `active` ou `trialing` dentro do período. Para testar sem pagar:

```sql
insert into subscriptions (user_id, plan, status, current_period_end)
values ('<id do usuário>', 'pro', 'trialing', now() + interval '14 days');
```

### Pro de cortesia (você e amigos)

Para dar o Pro sem cobrança (o dono, amigos, parceiros, quem testa), use a tabela `pro_grants`, pelo **SQL Editor do Supabase**. Ela é por **e-mail**: dá para liberar antes de a pessoa criar a conta, e não passa pelo Stripe (nada de cupom ou cartão). Só vale com o e-mail **confirmado**; o app mostra "Pro · cortesia". Com prazo, perto do fim a pessoa pode assinar pela tela do Pro.

```sql
-- Liberar para sempre (e-mail em minúsculas)
insert into pro_grants (email, note) values (lower('amigo@exemplo.com'), 'amigo')
on conflict (email) do update set expires_at = null;

-- Liberar por um tempo
insert into pro_grants (email, note, expires_at) values (lower('alguem@exemplo.com'), 'teste', now() + interval '3 months')
on conflict (email) do update set expires_at = excluded.expires_at;

-- Ver quem tem
select * from pro_grants order by created_at;

-- Tirar
delete from pro_grants where email = lower('amigo@exemplo.com');
```

Quem assina e paga continua vendo a assinatura dele (o pago tem preferência); a cortesia vale sobre o teste grátis.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` / `npm run test:watch` | Testes (Vitest) |
| `npm run db:generate` | Gera migration a partir de `src/server/db/schema.ts` |
| `npm run db:migrate` | Aplica as migrations (usa `DIRECT_URL`); em caso de erro, mostra o motivo e uma dica |
| `npm run db:studio` | Drizzle Studio |
| `npm run db:seed -- <user-id>` | Cria notas de exemplo para um usuário |

---

## 🧭 Arquitetura

```
src/
  app/                 rotas (App Router): (app) área logada, (marketing) login/cadastro, api/ leituras
  features/<feature>/  notes, folders, tags, tasks, search, trash, settings, auth
    components/        UI da feature
    hooks/             dados + ações para a UI (TanStack Query)
    query.ts           mutations (escrita otimista, rollback) e fetchers
    server/            actions.ts ('use server'), queries.ts (server-only), schema.ts (Zod)
  server/              db (Drizzle), auth (requireUser), helpers das rotas
  lib/                 utilitários compartilhados (cliente de query, toasts, ids, tema…)
```

- **Leituras**: rotas `GET /api/*` (Route Handlers), em paralelo e com `superjson` para manter `Date`.
- **Escritas**: Server Actions. Toda action chama `requireUser()` e filtra por `user_id` — o id vem do cliente e nunca é confiável sozinho. Erros esperados voltam como valor (`ActionResult`: `invalid`, `not_found`, `conflict`), não como exceção.
- **RLS** fica ligado como segunda barreira para qualquer acesso pelo SDK do Supabase.
- **API REST do Supabase fechada** (migration 0012): a chave anônima é pública, então os papéis `anon`/`authenticated` não têm acesso a nenhuma tabela do app (nem às criadas depois). O Supabase é usado só para login e Storage; os dados passam sempre pelo servidor. Para conferir no SQL Editor: `select * from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated');` deve voltar vazio.
- **Cabeçalhos de segurança** em todas as respostas (`next.config.ts`): sem iframe de terceiros, `nosniff`, `Referrer-Policy` e HSTS.
- **Limites**: até 1000 imagens por usuário (política do Storage), até 10 aparelhos com notificação por pessoa e notificações só para os serviços de push dos navegadores.

### Sincronização

1. IDs nascem no cliente (UUID v7), então dá para criar nota sem rede.
2. Toda escrita é otimista: o cache muda na hora e a mutation entra numa fila **única e ordenada** (escopo `sync` do TanStack Query). A nota é sempre criada antes do primeiro save, e um save antigo re-tentado nunca passa na frente de um novo.
3. O texto do editor é enviado 800 ms depois da última tecla, ao sair do editor, ao trocar de nota, ao esconder a aba e ao fechar a página.
4. A fila e o cache ficam no IndexedDB (separados por usuário). Escritas não confirmadas são retomadas na próxima visita.
5. Um refetch nunca sobrescreve o que ainda não sincronizou: notas com escrita pendente ficam com a versão local.
6. Cada nota tem `version`. O save envia a versão em que se baseou; se outra sessão salvou antes, o servidor responde `conflict`, a versão local vira uma nota "(conflito)" e a original mostra a do servidor.
7. O logout envia o que falta e apaga o cache local.
8. **Sync incremental** (notas e tarefas): depois da primeira carga, os refetches pedem só o que mudou (`GET /api/notes?sync=1&since=<cursor>`), inclusive o que foi excluído. `changed_at` é mantido por um trigger no banco (pega toda escrita), o cursor volta 1 minuto por segurança e, se a contagem de registros não bater (ex.: nota apagada de vez com o aparelho offline), ou a cada 30 minutos, recarrega tudo.

---

## 🧪 Testes

```bash
npm test
```

- **Unitários** (sempre rodam): utilitários do editor, merge do sync, busca, datas, schemas.
- **Integração** (Server Actions contra Postgres de verdade, incluindo as regras de autorização entre usuários): rodam quando `TEST_DATABASE_URL` aponta para um banco **descartável** — o schema `public` dele é apagado e recriado a cada execução.

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/tenohub_test npm test
```

O CI (`.github/workflows/ci.yml`) roda lint, typecheck, testes (com Postgres) e build em cada push e pull request.

---

## 👨‍💻 Autor

**Gabriel Melo** — Desenvolvedor Fullstack

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=for-the-badge&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/gabriel-melo-dev/)
[![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/GabrielMeloFerreira)
