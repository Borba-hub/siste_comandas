# Borba Comandas

App web mobile-first para garçons. HTML, CSS e JavaScript puros, com login e dados na nuvem pelo **Supabase**.

## Como rodar

```
npm install
npm run dev
```

Abre em http://localhost:5173. O `npm run build` lê o `.env`, gera `js/env.js` e copia a biblioteca do Supabase para `js/vendor/`, montando o site em `dist/`.

Sem o `.env` (ou abrindo o `index.html` direto), o app roda **só no aparelho**, como antes: sem login real e sem sincronização.

## Supabase (login e sincronização)

Variáveis no `.env` (modelo em `.env.example`; o `.env` não vai para o GitHub):

```
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Com elas configuradas:
- **Login obrigatório** com e-mail e senha (Supabase Auth). O nome do garçom aparece nas comandas e pode ser trocado em Ajustes → "Alterar meu nome"; a senha, em "Alterar minha senha". O login vale só enquanto o app está aberto: ao fechar e abrir de novo, pede a senha (precisa de internet para entrar).
- **Comandas, histórico do turno, nomes das mesas e contadores** ficam no banco e aparecem na hora em todos os celulares (Realtime). Cada aparelho também guarda uma cópia: sem internet o app continua funcionando e envia tudo quando a conexão voltar. A bolinha no botão do garçom mostra o estado: verde = sincronizado, amarela = enviando, vermelha = sem conexão.
- Tema, impressora e largura da bobina continuam sendo **por aparelho**.

**Área do gerente:** contas com papel `gerente` (tabela `perfis`) veem a aba **Gerente**, com um menu ☰ para:
- **Relatórios do dia** (escolha a data): faturamento, descontos, taxa de serviço, custo, lucro estimado e margem, ticket médio, pagamentos, vendas por hora; vendas por **garçom**, por **produto/categoria** e todas as **comandas** detalhadas. Botão para imprimir, salvar em PDF ou copiar o relatório.
- **Equipe:** criar conta de garçom (nome, usuário e senha), trocar senha e remover. O garçom entra só com o usuário (ex.: `joao`), que vira `joao@marcoslanches.app`. A criação passa pela Edge Function `equipe` (`supabase/functions/equipe`), que confere no servidor se quem pediu é gerente.
- **Custos:** custo de cada produto e acréscimo, usado no cálculo do lucro.

As vendas fechadas ficam guardadas para sempre na tabela `historico`; "Encerrar o dia" (tela Turno) oferece imprimir ou salvar o relatório em PDF e só limpa a lista da tela dos garçons. Para tornar alguém gerente: no Supabase, **Table Editor → perfis**, mude `papel` para `gerente`.

**Segurança recomendada:** em **Authentication → Sign In / Providers**, desligue **Allow new users to sign up**. Assim só quem você cadastrar consegue entrar. As tabelas só podem ser lidas por usuários logados (RLS).

Tabelas: `perfis` (nome e papel de cada usuário), `custos` (custo dos produtos), `loja` (dados compartilhados), `comandas` (abertas), `historico` (fechadas no turno).

## Publicar na Vercel

1. Em vercel.com, importe o repositório `Borba-hub/siste_comandas` (**Framework Preset: Other**). Build e pasta de saída já estão no `vercel.json` (`npm run build` → `dist`).
2. Em **Settings → Environment Variables**, cadastre `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com os mesmos valores do `.env`.
3. **Deploy** (ou **Redeploy**, se já publicou antes). Cada `git push` na `main` publica de novo.

O que já vem configurado:
- `vercel.json`: build, sem cache no `index.html` e no `sw.js` (os celulares sempre pegam a versão nova) e cabeçalhos de segurança.
- `sw.js`: o app continua abrindo com Wi-Fi fraco ou sem internet.
- `manifest.webmanifest` + `icons/`: no Chrome do Android, **⋮ → Instalar app** abre em tela cheia, com ícone próprio.

Observação: no modo `webhook`, o servidor da impressora precisa ter **https** (o site da Vercel é https e o navegador bloqueia envios para `http://`). O modo RawBT (padrão) não tem esse problema.

## Estrutura

| Arquivo | Conteúdo |
|---|---|
| `js/config.js` | **Configuração central**: `LOGIN_ENABLED`, garçons e PINs (só sem Supabase), número de mesas, % da taxa de serviço |
| `js/menu.js` | Cardápio completo (preços em centavos), categorias, acréscimos e observações rápidas |
| `js/cloud.js` | Supabase: login, envio das alterações e recebimento em tempo real |
| `scripts/build.js` | Gera `js/env.js` a partir do `.env` e monta `dist/` |
| `js/app.js` | Telas e regras: mesas, montagem da comanda, resumo/fechamento, turno, login, ajustes |
| `css/styles.css` | Visual (tema claro/escuro, paleta vinho + mostarda) |

## Tela de login

Com o Supabase configurado, o login é o de e-mail e senha (veja acima) e o que segue abaixo não se aplica.

Sem Supabase, ela vem **desativada** (`const LOGIN_ENABLED = false;` em `js/config.js`), e o app abre direto na operação.

- **Ativar de vez:** troque para `true` e recarregue a página.
- **Só testar:** Ajustes (engrenagem) → "Simular tela de login". Para ver o bloqueio real só neste aparelho, ligue "Exigir login neste aparelho (teste)".
- Os garçons e PINs desse modo são cadastrados em `WAITERS` (`js/config.js`), que vem vazio.

É um login de operação, que identifica quem lançou cada comanda. Não é uma proteção de segurança.

## Nomes das mesas

- **Nome da comanda** (cliente, grupo, "Aniversário"): toque no título da mesa (ícone de lápis) ou em "Nomear" no resumo. Ele some quando a comanda é fechada.
- **Nome fixo da mesa** ("Varanda", "Calçada"): fica no mesmo lugar, ou em Ajustes → "Nomes das mesas" para nomear todas de uma vez. Continua depois de fechar.

Os dois aparecem no card da mesa, no resumo e no ticket da cozinha.

## Enviar para a cozinha / impressora

- O botão amarelo **Enviar** (na montagem e no resumo) manda para a cozinha **só os itens novos**. Item retirado depois de enviado sai num bloco **CANCELAR** no próximo ticket.
- Cada item mostra se é "novo" ou "enviado". O card da mesa avisa "N p/ enviar". Ao fechar uma comanda com itens não enviados, o app pede confirmação.
- No resumo, "Envios à cozinha" lista os pedidos (#1, #2…) com o botão **Reimprimir**.
- O ticket separa **COZINHA** (lanches, pastéis, batatas, petiscos, artesanais) de **BAR / BEBIDAS**. A estação de cada categoria está em `js/menu.js` (`station`).

Como o ticket chega na impressora (`PRINT_MODE` em `js/config.js`, ou Ajustes → "Impressora da cozinha" para testar em um aparelho):

| Modo | Uso |
|---|---|
| `rawbt` (padrão) | Android + impressora térmica **Bluetooth**, via app RawBT. O ticket vai em ESC/POS (negrito, letra grande, faixa invertida no CANCELAR, corte), sem janela. |
| `browser` | Janela de impressão do navegador com o ticket em formato de bobina 58/80mm. Serve para qualquer impressora instalada. No PC do caixa, o Chrome aberto com `--kiosk-printing` imprime direto, sem janela. |
| `webhook` | `POST` JSON `{ ticket, text, escposBase64, copies, paperMm }` para `PRINT_WEBHOOK_URL` (ex.: um servidor no PC do caixa que repassa os bytes ESC/POS à impressora de rede). Só marca como enviado se responder 2xx. |
| `none` | Não imprime, só marca como enviado. |

### Configurar a impressora Bluetooth no Android (uma vez por celular)

1. Ligue a impressora e pareie-a em **Configurações → Bluetooth** do Android. O PIN costuma ser `0000` ou `1234`.
2. Instale o **RawBT** (Play Store, gratuito). Abra-o, vá em **Configurações → Conexão → Bluetooth** e escolha a impressora.
3. No RawBT, confira se a **largura do papel** bate com a bobina e faça a impressão de teste dele.
4. No sistema de comandas: **Ajustes → Impressora da cozinha** deve estar em **RawBT**. Ajuste a **Largura da bobina** (58 ou 80mm) e toque em **Imprimir ticket de teste**.
5. Se o Chrome perguntar se pode abrir o RawBT, confirme.

O ticket sai sem acentos ("Maracujá" vira "MARACUJA") porque a maioria das térmicas Bluetooth não imprime acentos corretamente. Se o RawBT não estiver instalado, o Android abre a página dele na Play Store.

Para outro tipo de impressora, a integração inteira passa pela função `deliverTicket()` em `js/app.js`. Em Ajustes há o botão **Imprimir ticket de teste**.

## Fluxo

1. **Mesas:** toque numa mesa livre para abrir a comanda. As ocupadas mostram total, nº de itens e tempo desde o último pedido. As que "pediram a conta" ficam em amarelo. "Nova avulsa" serve para balcão, viagem ou delivery.
2. **Montagem:** use a busca (aceita `xbacon`, `coca`, sem acento) ou as categorias.
   - `+` adiciona na hora.
   - Os botões "+ Ao leite" e "+ Cheddar e Bacon" lançam o item já com o acréscimo.
   - Tocar no nome abre as observações rápidas (chips), o campo livre e a quantidade.
   - O Pastel Frango Cheddar exige escolher Catupiry ou Cheddar.
   - Toda adição pode ser desfeita pelo aviso na parte de baixo da tela.
3. **Resumo:**
   - Edite a quantidade de cada item ou toque nele para mudar as observações.
   - Ajuste desconto (R$ ou %), taxa de serviço de 10% e divisão por pessoas.
   - Escolha a forma de pagamento; em dinheiro, o troco é calculado.
   - Também dá para trocar de mesa, copiar o resumo ou marcar "Pediu a conta".
   - Para fechar, toque em "Fechar comanda". Dá para desfazer pelo aviso logo depois.
4. **Turno:** mostra faturamento, ticket médio, totais por forma de pagamento e as comandas fechadas (cada uma pode ser reaberta). O botão "Relatório" imprime, salva em PDF ou copia. "Encerrar o dia" zera a lista e já oferece imprimir ou salvar; o relatório do último dia encerrado fica guardado no aparelho.
