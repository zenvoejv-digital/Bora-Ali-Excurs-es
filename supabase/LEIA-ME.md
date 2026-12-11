# Banco de dados (Supabase) — Bora Ali

Projeto **bora-ali-excursoes** (região São Paulo), na organização da Zenvo.
Endereço: `https://vwndhjoqzecepqbglgbl.supabase.co`

## O que tem lá

| Tabela | Para quê |
|---|---|
| `reservas` | Cópia da aba **Reservas** da planilha (uma linha por passageiro). A planilha continua mandando; o banco só copia, a cada 10 minutos. A linha inteira fica em `dados`. |
| `clientes` | Um cadastro por pessoa. Quem reserva pelo site entra sozinho (pelo CPF, origem *planilha*). Os clientes antigos são cadastrados pelos gestores (origem *cadastro*). |
| `viagens_anteriores` | Viagens que os clientes antigos fizeram antes do site. |
| `gestores` | Contas que podem entrar na área da gestão. |
| `clientes_resumo` (visão) | Cliente + total de viagens + data da última viagem (site e antigas juntas). |

Segurança: nada é público. Só quem está em `gestores` e fez login vê ou altera dados. A planilha grava com a chave secreta, que fica só nas Propriedades do script.

## Ligar a planilha (uma vez)

1. Cole o `google-apps-script/Codigo.gs` atualizado no Apps Script da planilha e salve. (Não precisa nova implantação.)
2. No Supabase: **Project Settings › API Keys › Secret keys** › copie a chave (`sb_secret_...`).
3. Na planilha: **Bora Ali › Banco de dados (clientes) › Ligar o banco de dados** e cole a chave.
   Ele copia todas as reservas na hora e liga a cópia automática a cada 10 minutos.

## Clientes cadastrados aparecem na planilha

Todo cliente cadastrado (ou editado) na página da gestão aparece na aba **Clientes cadastrados** da planilha,
com nome, CPF, nascimento, endereço, CEP, cidade, contato e as viagens feitas. A aba se atualiza junto com a cópia
das reservas (a cada 10 minutos) ou na hora pelo menu **Bora Ali › Banco de dados (clientes) › Puxar os clientes cadastrados agora**.
Ela é refeita a cada atualização: para corrigir um cliente, use a página, não a aba.

## Reserva preenchida sozinha no site

No formulário de reserva, quem já é cliente digita **CPF e data de nascimento** e o site preenche o que estiver vazio:
nome, RG, telefone, e-mail, endereço completo e contato de emergência. Serve para os clientes do site (vindos da planilha)
e para os cadastrados pelos gestores, desde que tenham **data de nascimento** salva.

Segurança: a busca só devolve dados quando os dois batem. Depois de 5 erros no mesmo aparelho (15 min) ou no mesmo CPF (1 hora),
ela para de responder por um tempo. Dados de saúde não são preenchidos.

## Dar acesso a um gestor

1. No Supabase: **Authentication › Users › Add user › Create new user**, com e-mail e senha, marcando *Auto Confirm User*.
2. Rode no **SQL Editor** (troque o e-mail):
   ```sql
   insert into public.gestores (user_id, email)
   select id, email from auth.users where email = 'gestor@exemplo.com';
   ```
3. O gestor entra em **boraaliexcursoes.com.br/gestao/clientes**.

Recomendado: em **Authentication › Sign In / Providers**, desligue *Allow new users to sign up*, para só a Zenvo criar contas.

O esquema completo está em `schema.sql`.
