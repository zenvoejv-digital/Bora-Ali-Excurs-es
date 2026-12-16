# Planilha de reservas — Bora Ali Excursões

Com a planilha ligada ao site:

- **cada reserva cai numa linha** (uma por passageiro), com código, dados, embarque e pagamento;
- o **status** de cada reserva fica num campo de escolha: *Aguardando sinal → Sinal pago → Pago*, ou *Cancelada*;
- as **vagas** são contadas sozinhas, e o site mostra "Restam X vagas" e "Esgotado" (reservas *Canceladas* devolvem a vaga);
- a **agenda** do site pode ser editada direto na aba *Agenda*, sem mexer em código;
- dá para **buscar qualquer reserva pelo código**, nome, CPF ou telefone;
- o **painel dos gestores** (arquivo separado, só para quem for liberado) mostra os clientes inativos há 90+ dias, o risco de perda e a viagem recomendada para cada perfil;
- o menu **Bora Ali** gera a **lista de embarque** de cada viagem e as **mensagens de pós-viagem** com o link de avaliação.

> O site **não lê** dados pessoais da planilha. Ele só envia as reservas e lê a agenda e a contagem de vagas.

## Como ligar (uns 10 minutos, uma vez só)

0. **Conta Google da agência:** use o e-mail **boraaliexcursoes@bol.com.br**. Como ele não é Gmail, crie a conta em [accounts.google.com/signup](https://accounts.google.com/signup) escolhendo **"Usar meu endereço de e-mail atual"** (o Google manda um código para esse e-mail). Se a conta já existir, é só entrar com ela.
1. Com a conta Google da agência, crie uma planilha nova em [sheets.google.com](https://sheets.google.com), por exemplo "Reservas Bora Ali".
2. Abra **Extensões › Apps Script**. Apague o que estiver lá, cole todo o conteúdo de `Codigo.gs` e salve (ícone de disquete).
3. Se quiser, preencha no topo do código o `LINK_AVALIACAO` (link de avaliação do Google).
4. Na barra de cima, escolha a função **`configurarPlanilha`** e clique em **Executar**. Autorize com a conta da agência. (O Google mostra um aviso de "app não verificado": clique em *Avançado › Acessar*. É o próprio script da agência.)
5. Clique em **Implantar › Nova implantação**. Em tipo, escolha **App da Web** e preencha:
   - *Executar como:* **Eu**
   - *Quem pode acessar:* **Qualquer pessoa**
6. Clique em **Implantar** e copie o **URL do app da Web** (termina em `/exec`).
7. No site, abra `assets/js/data.js` e cole o endereço em `planilhaUrl`:
   ```js
   planilhaUrl: "https://script.google.com/macros/s/XXXXXXXX/exec",
   ```
8. Publique o site. Faça uma reserva de teste e confira se ela aparece na aba **Reservas**.

### Se mudar o código do script depois

Use **Implantar › Gerenciar implantações › editar (lápis) › Versão: Nova versão › Implantar**. Assim o endereço continua o mesmo.

## Uso no dia a dia

- **Valor de cada passageiro:** a última coluna da aba Reservas mostra quanto cada um paga (crianças isentas aparecem com 0). O *Total da reserva*, na linha do contratante, já soma tudo.
- **Reservas:** quando o cliente pagar o sinal, mude o *Status* para **Sinal pago**. Se cancelar, use **Cancelada**: a vaga volta para o site.
- **Agenda:** cada linha é uma viagem. Veja a seção *Agenda do site (editada pelos gestores)* abaixo.
- **Buscar uma reserva (quando o cliente mandar o código):**
  - **Menu Bora Ali › Buscar reserva:** digite o **código**, parte do **nome**, o **CPF** ou o **telefone**. Abre uma janela com o resumo e a aba **Reservas** passa a mostrar só aquela reserva. Para ver todas de novo: **Bora Ali › Mostrar todas as reservas**.
  - Cada coluna da aba Reservas também tem o **filtro com busca** no cabeçalho (o ícone ao lado do nome da coluna).
  - Os dados pessoais (RG, CPF, endereço, emergência, responsável do menor…) ficam **agrupados e fechados**: clique no **+** acima das colunas para abrir. Assim nome, viagem, pagamento, comprovante, contrato e **O que fazer** ficam lado a lado.
- **Painel dos gestores (restrito), menu Bora Ali › Painel dos gestores (restrito):**
  - É um **arquivo separado** ("Bora Ali - Painel dos gestores (restrito)"), na mesma pasta do Drive. Funcionários que só acessam a planilha de reservas **não veem** esse arquivo.
  - **Atualizar e abrir o painel:** refaz as contas e mostra o link. A primeira vez cria o arquivo.
  - **Dar acesso a um gestor:** digite o e-mail (conta Google) do gestor. **Ver quem tem acesso** lista as pessoas e avisa se o arquivo estiver aberto por link.
  - Aba **Inativos 90+ dias**: quem não reserva há 90 dias ou mais, do "Em risco" para o "Perdido", com dias sem reservar, último destino, total gasto, perfil, a **viagem recomendada** e o botão **Enviar recomendação** (WhatsApp com a mensagem pronta, só para quem aceita novidades).
  - Aba **Clientes**: todos os clientes, como explicado abaixo.
- **Aba Clientes do painel dos gestores:**, com uma linha por cliente (agrupado pelo CPF):
  - nome completo, CPF, e-mail, telefone e cidade;
  - quantas viagens fez, cancelamentos, total gasto, primeira e última reserva, último destino e destinos já feitos;
  - **perfil**: categoria preferida, "viaja com crianças", "em grupo" ou "sozinho(a)", "cliente fiel";
  - **risco de perda** pela data da última reserva: Ativo / Novo (até 90 dias), Atenção (91 a 180), Em risco (181 a 365) e Perdido (mais de 365). Os prazos ficam no topo do script. A aba vem com filtro, e os clientes em risco aparecem primeiro;
  - **viagem recomendada**: da categoria preferida, um destino que ele ainda não fez (quem viaja com crianças tem prioridade em parques). O link **"Enviar recomendação"** abre o WhatsApp do cliente com a mensagem pronta, mas **só para quem marcou "Quero receber novidades"** na reserva (LGPD). Acompanhantes aparecem como "Falar com o contratante".
  - **Menu Bora Ali › Ficha do cliente:** busque pelo CPF, nome ou e-mail e veja todo o histórico dele (cada reserva, passageiros, status e valores), com RG, nascimento e endereço.
  - **Menu Bora Ali › Painel dos gestores › Atualizar o painel sozinho todo dia:** liga a atualização automática do painel dos gestores, todo dia por volta das 6h.
- **Menu Bora Ali › Gerar lista de embarque:** escolha a viagem e é criada uma aba com todos os passageiros, organizada por cidade de embarque e com a contagem por cidade, pronta para imprimir.
- **Menu Bora Ali › Mensagens pós-viagem:** cria uma aba com um botão "Abrir WhatsApp" para cada cliente, com a mensagem de agradecimento e o link de avaliação.

## Agenda do site (editada pelos gestores)

Tudo o que aparece nos cards do site sai da aba **Agenda**. Mudou na planilha, o site já mostra assim que a página for aberta ou recarregada.

| Coluna | O que colocar |
|---|---|
| `data`, `dia`, `destino`, `obs`, `selo` | Textos do card (ex.: `02/01`, `Sábado`, `Ilhabela`, `Bate e volta`, `Carnaval`). |
| `categoria` | Lista de escolha: `fds`, `praia`, `parques`, `natureza` ou `passeios`. |
| `valor` | Preço por pessoa (ex.: `199,99`). |
| `vagas` | Total de lugares no ônibus (ex.: `46`). Vazio = não controla vagas. |
| `ativo` | `sim` mostra no site, `não` esconde (a linha fica cinza). |
| `local` | Onde fica o passeio (ex.: `Ilhabela - SP`). Aparece no card e na reserva. |
| `embarques` | Pontos de embarque **só desta viagem**, separados por `;` (ex.: `Salto · Rodoviária; Itu · Tenda`). Vazio = todos os pontos de sempre. |
| `criança grátis até (idade)` | Até essa idade não paga (no colo). Vazio = regra geral (até 4 anos). |
| `valores de criança` | Faixas com preço ou desconto. Ex.: `5 a 8 = 199,99; 9 a 11 = 50%`. Também funciona escrito de outros jeitos: `De 5 a 8 anos 260,00`, `a partir de 9 anos = 150`, `5-8 = 1.100`. Quem fica fora das faixas paga o valor normal. **Ao editar, aparece um aviso no canto dizendo como o site entendeu** (se não entender, o aviso começa com ⚠). Atenção: o preço precisa estar **nesta coluna**; escrever só na descrição não muda o valor da reserva. |
| `aviso de criança` | Texto extra na reserva (ex.: *Criança acima de 1 metro paga o ingresso*). |
| `foto 1` … `foto 5` | Até 5 fotos. A `foto 1` vira a capa do card; clicando, o cliente vê todas em tela cheia. |
| `descrição` | O que está incluso, horários, dicas. Aparece no card quando o cliente passa o mouse, junto das fotos e na reserva. Sem descrição, o site monta um resumo com a observação, os embarques e o local. |
| `reservadas`, `restantes` | **Calculadas sozinhas** (não digite). A linha fica laranja com até 10 vagas e vermelha quando esgota. |

**Fotos, do jeito mais fácil: uma pasta por destino.** No Google Drive há a pasta **"Bora Ali - Fotos do site"**, com uma pasta para cada **destino** da Agenda (ex.: *Ilhabela*). As fotos valem para **todas as datas** daquele destino: ao repetir uma viagem em outra data, não precisa mandar as fotos de novo.
- **Pelo celular:** na galeria, escolha as fotos › **Compartilhar › Drive** › escolha a pasta do destino. **Pelo computador:** arraste as fotos para a pasta.
- **Fotos diferentes por data:** quando o mesmo destino tem mais de uma data no site (ex.: Copacabana Réveillon e Copacabana Bate e volta), dentro da pasta do destino aparece sozinha **uma subpasta para cada data** (ex.: *31/12 - Reveillon*, *07/02 - Bate e volta*). Foto colocada na subpasta vale **só para aquela data**; subpasta vazia usa as fotos gerais do destino. O link **Abrir pasta de fotos** da Agenda já leva para a subpasta da data. A **descrição** também é de cada linha da Agenda, então cada data pode ter o seu texto.
- Até 5 fotos por destino. A foto com **"capa"** no nome (ex.: `capa.jpg`) vira a capa do card; as outras seguem a ordem do nome. Para tirar uma foto do site, apague-a da pasta.
- As fotos entram no site sozinhas a cada 30 minutos (menu **Agenda do site › Pastas de fotos: atualizar sozinho**, ligado uma vez). Para ver na hora: **Pastas de fotos: criar e atualizar agora**.
- Na Agenda, a coluna **pasta de fotos** tem o link **Abrir pasta de fotos** em cada viagem: clique e coloque as fotos direto na pasta certa.
- Destino novo na Agenda? A pasta dele (e o link) aparece sozinha. Na pasta principal há o arquivo **"LEIA - como colocar as fotos"** com este passo a passo.
- Se a pasta do destino tiver fotos, ela manda nas colunas *foto 1* a *foto 5*. Se a pasta estiver vazia, valem os links colados à mão.
- Outra pessoa vai colocar fotos com a conta dela? **Pastas de fotos: liberar para alguém (e-mail)**.

**Também dá para enviar pelo menu** **Bora Ali › Agenda do site › Enviar fotos de uma viagem** (as fotos vão para a pasta da viagem) ou colar na coluna o link de uma foto do Drive compartilhada como **"Qualquer pessoa com o link"**.

**Nova viagem:** preencha `data` e `destino` numa linha vazia. O `id`, o `mes` e o `ativo = sim` se preenchem sozinhos. Para repetir um destino em outra data, use **Agenda do site › Duplicar viagem** (copia valor, local, fotos e regras de criança).

> Não mude o `id` de uma viagem que já tem reservas: é ele que liga as reservas à viagem.

**Já tinha a planilha antes?** Cole o código novo e rode **Bora Ali › Agenda do site › Arrumar a aba Agenda** uma vez. Ele cria as colunas novas no fim (sem mexer nas suas), as listas de escolha e as contas de vagas. Depois, publique uma **nova versão** do App da Web (veja *Se mudar o código do script depois*).

## Privacidade (LGPD)

A planilha guarda nome, RG, CPF, endereço e data de nascimento. Compartilhe só com quem atende as reservas e não deixe o link da planilha público. (O link do *App da Web* pode ser público: ele não mostra dados pessoais.)

## Menores de idade (autorização)

**No site:** quando um acompanhante tem menos de 18 anos na data do passeio, o site pede quem é o contratante para ele (pai/mãe, responsável legal, parente ou outra pessoa) e, se precisar, os dados de quem vai assinar. Depois da reserva, o cliente imprime a autorização pronta.

**Contratante menor de idade:** quem tem menos de 18 anos pode reservar, mas o site abre um quadro para os dados do pai, mãe ou responsável legal e pergunta com quem o menor viaja (com o responsável, com outro adulto da reserva ou só com o grupo). Na planilha, a coluna AC da linha do contratante mostra essa escolha.

**Na planilha (tudo automático):**
- Ao chegar uma reserva com menor, a linha fica **laranja** e a planilha gera a **autorização em PDF** na pasta *Bora Ali - Autorizações de menores* do seu Google Drive. O link fica na coluna **AI**. O arquivo é privado: para mandar ao cliente, baixe e envie no WhatsApp.
- A coluna **AB** resume quem assina e se precisa de firma reconhecida. Se faltar algum dado, ela diz o que falta (e o PDF só é gerado quando estiver completo).
- As colunas **AC a AH** e **AK–AL** guardam quem é o contratante para o menor e os dados do responsável (nome, mãe/pai/tutor, CPF, RG, telefone, nascimento e e-mail). Pode corrigir à vontade.
- A coluna **AJ** é a caixinha **Autorização entregue**: marque no embarque.
- A idade é calculada **na data do passeio** (ano em `ANO_VIAGENS`, no topo do código). Se mudar a data ou o nascimento e a pessoa fizer 18 anos antes da viagem, o destaque e a autorização somem sozinhos.

**Para a autorização se refazer sozinha quando alguém editar a reserva** (nome, nascimento, data, responsável, embarque...): menu **Bora Ali › Menores de idade › Refazer autorizações sozinho ao editar** (uma vez só; o Google pede autorização para o Drive). O PDF antigo vai para a lixeira e o novo entra no lugar, com o link atualizado.

Outros itens do menu *Menores de idade*:
- **Gerar/atualizar autorização (linhas selecionadas)**: refaz na hora as autorizações da reserva selecionada.
- **Conferir menores em todas as reservas**: destaca e gera o que faltar (útil depois de importar reservas antigas).

**Lista de embarque:** traz, para cada passageiro, **nome completo, CPF e data de nascimento** (nas primeiras colunas, fixas ao rolar), idade na viagem, RG, telefone, emergência, status/código e a coluna **Menor / autorização**. Menores com autorização entregue ficam verdes; os pendentes ficam laranja com "CONFERIR AUTORIZAÇÃO".

**Regra legal:** menor de 16 anos viajando com quem não é parente próximo precisa de autorização com **firma reconhecida em cartório** (Resolução CNJ nº 295/2019). Assinatura pelo gov.br não vale. O documento avisa quando é o caso.

## Sinal: prazo, link de pagamento e confirmação

**Prazo do sinal = prazo do link de pagamento.** Cada reserva nasce com um prazo (padrão: 24 horas, em `PRAZO_SINAL_HORAS` no código e `prazoSinalHoras` no `assets/js/data.js`, use o mesmo número nos dois). A data fica na coluna **AM (Prazo do sinal)**. No site, o cliente vê um **contador** depois de reservar, e um aviso no topo se voltar ao site com o sinal pendente.

**Pagamento pelo Pix (Bradesco):** depois de reservar, o cliente vê o QR Code e o Pix copia e cola do sinal, com a chave CNPJ 31.895.417/0001-93. O dinheiro cai direto na conta da Bora Ali no Bradesco, sem intermediário e sem taxa de plataforma. O valor já vem preenchido e o identificador do Pix leva o código da reserva (ex.: BAABC123), o que ajuda a achar o pagamento no extrato.

Para os prazos vencidos liberarem a vaga sozinhos: menu **Bora Ali › Pagamentos do sinal › Conferir prazos sozinho a cada 10 minutos** (uma vez só).

**Cliente anexou o comprovante no site (o normal):** depois de pagar o Pix, o cliente toca em **Já paguei: anexar o comprovante** (na tela da reserva ou em *Minhas reservas*) e escolhe a foto/print ou o PDF. Sem sair do site:
- o arquivo vai para a pasta **Bora Ali - Comprovantes de Pix** no Drive;
- a reserva vira **Sinal pago sozinha** (não precisa mexer no Status), com uma nota nas Observações;
- a coluna **AU (Comprovante do sinal)** ganha o link **Abrir comprovante**, em **amarelo**;
- a aba **Contratos e comprovantes** mostra a reserva em vermelho, para conferir o Pix;
- o cliente já vê "Reserva confirmada" e o botão **Assinar o contrato da viagem**.

**O que a agência faz:** abra o comprovante, confira no app do Bradesco se o Pix entrou e marque **AV (Pix conferido)**: o amarelo vira verde. Se o Pix **não** entrou, mude o Status para **Cancelada** (ou fale com o cliente). O pagamento total continua manual: quando o cliente quitar, mude o Status para **Pago**.

**Cliente mandou o comprovante no WhatsApp (opção):** confira no app do Bradesco se o Pix entrou e mude o **Status** para **Sinal pago** (ou **Pago**). Na hora:
- todos os passageiros da reserva ficam com o mesmo status;
- a data do pagamento entra na coluna AO;
- a coluna **AP (Confirmação ao cliente)** ganha o link **Enviar confirmação no WhatsApp**, com a mensagem pronta ("reserva confirmada", código, destino, data, embarque e passageiros);
- o contador do cliente no site para e mostra "Reserva confirmada".

Mudar o status na linha do **contratante** vale para a reserva inteira (por exemplo, Cancelada). Na linha de um acompanhante, só aquela pessoa muda (exceto Sinal pago/Pago, que confirmam a reserva toda).

**Prazo vencido:** se o prazo passar sem pagamento, a reserva vira **Prazo vencido** e **a vaga volta para o site** (para não liberar sozinho, mude `LIBERAR_VAGA_AO_VENCER` para `false`). Se o cliente pagar depois, confira se ainda há vaga antes de marcar nas Observações para conferir se ainda há vaga. Para conferir na hora: **Bora Ali › Pagamentos do sinal › Conferir pagamentos e prazos agora**.

**Confirmação automática no futuro:** o Bradesco tem uma API de Pix para empresas que avisa quando o Pix entra. Ela exige contrato com o gerente e certificado digital. Se um dia for ligada, a planilha pode confirmar o Pix sozinha. Hoje o Sinal pago é marcado pelo comprovante anexado e a conferência no Bradesco é feita à mão (coluna Pix conferido).

## Prazo para quitar (cancelamento automático)

O restante da viagem deve ser pago até **10 dias antes da viagem** (ex.: viagem em 07/02 → quitar até 28/01). Quem reserva já dentro desses 10 dias tem **2 dias** para quitar, sem passar da véspera da viagem. O prazo aparece na coluna **"Quitar até"** da aba Reservas e no contrato do cliente.

- Quando o cliente quitar, mude o Status para **Pago**: aí não há cancelamento.
- Se passar do prazo e a reserva ainda estiver em **Sinal pago**, a planilha **cancela sozinha** (Status = Cancelada) e a vaga volta para o site. A conferência roda a cada 10 minutos.
- Na reserva cancelada aparece, na coluna **"Confirmação ao cliente"**, o link **"Avisar o cliente do cancelamento"** (WhatsApp com a mensagem pronta), e a aba Contratos e comprovantes mostra a reserva em cinza.
- Para dar **mais prazo** a um cliente, é só mudar a data na coluna "Quitar até".
- Para mudar os 10 dias, altere `DIAS_ANTES_QUITAR` no começo do código (e `DIAS_QUITAR_RESERVA_EM_CIMA` para quem reserva em cima da hora).

## Agenda separada por categoria

Na aba **Agenda**, as viagens ficam agrupadas por categoria, cada grupo com uma **faixa colorida** no topo: **PRAIAS**, **FIM DE SEMANA**, **PARQUES**, **NATUREZA** e **PASSEIOS** (com quantas viagens tem cada uma). Dentro de cada grupo, as viagens seguem a ordem das datas; as que já saíram do site (ativo = não) ficam no fim do grupo.

- Ao **escolher ou trocar a categoria** de uma viagem, a linha **vai sozinha** para o grupo certo (aparece um aviso no canto com a linha nova).
- **Viagem nova:** preencha numa linha vazia no fim da aba. Dica: escolha a categoria por último, porque ao escolher a linha muda de lugar.
- Para reorganizar tudo de uma vez: **Bora Ali › Agenda do site › Organizar a Agenda por categoria**.
- Não escreva nas faixas coloridas: elas são refeitas a cada organização e o site as ignora.

## Aba "Contratos e comprovantes" (o painel do dia a dia)

- Uma linha por reserva com: situação, o que o cliente escolheu pagar (sinal ou valor total), quanto já pagou e quanto falta, prazo para quitar, comprovante, Pix conferido, contrato (assinado ou não), PDF assinado e o link para enviar ao cliente.
- A coluna **O que fazer** diz o próximo passo. Cores: **vermelho** = conferir agora (comprovante ou Pix) · **amarelo** = contrato sem assinar ou restante para cobrar · **azul** = esperando o cliente pagar · **verde** = tudo certo · **cinza** = cancelada ou vencida.
- Dá para mexer nela: mude a **Situação** ou marque **Pix conferido** e a aba Reservas é atualizada junto. O resto vem da aba Reservas.
- Atualiza sozinha a cada 10 minutos, quando chega comprovante, quando o cliente assina e quando o status muda. Menu: **Bora Ali › Contratos › Abrir a aba "Contratos e comprovantes"**.

- Na aba **Reservas**, as colunas de contrato, comprovante, Pix conferido, quitação e "Pagar agora" ficam **escondidas** (o site continua gravando nelas). Para ver ou mudar à mão (ex.: dar mais prazo no "Quitar até"): selecione as colunas vizinhas, clique com o botão direito › **Reexibir colunas**.

## Clientes antigos do CRM no painel dos gestores (automático)

- Os clientes antigos cadastrados no CRM (aba **Clientes cadastrados**) entram nas abas **Clientes** e **Inativos 90+ dias** do painel dos gestores, junto com quem reservou pelo site.
- O tempo sem viajar conta pela **data da última viagem** que o cliente fez (antiga ou pelo site). A categoria de cada destino antigo vem da Agenda, e a **viagem recomendada** é uma da agenda atual, da categoria que a pessoa prefere e de um destino que ela ainda não fez.
- A coluna **Origem** mostra de onde veio: Site, Cliente antigo (CRM) ou os dois.
- Quando entra ou muda um cliente antigo no CRM, o painel é refeito sozinho (a cada 10 minutos o banco é conferido); além disso ele é refeito todo dia.

## Reservas duplicadas e contratante junto dos acompanhantes (automático)

- **Duplicada** = a mesma pessoa (CPF, ou nome + telefone) reservando a mesma viagem com os mesmos passageiros mais de uma vez. Fica só uma: a mais adiantada (Pago > Sinal pago > Aguardando > Prazo vencido; empate: a que tem comprovante ou contrato; depois, a mais nova). As outras são apagadas sozinhas, com cópia na aba escondida **Duplicadas apagadas** (Exibir › abas ocultas, se precisar recuperar), e o aviso aparece em cinza no fim da aba **Contratos e comprovantes** por 7 dias.
- O site também bloqueia o clique duplo em "Enviar" e a planilha ignora o mesmo envio repetido.
- **Juntos:** as linhas de cada reserva ficam em bloco, com o contratante em cima e os acompanhantes logo abaixo. Se alguém ordenar ou mover linhas e separar uma reserva, a planilha junta de novo.
- Roda a cada reserva nova e a cada 10 minutos. Menu: **Bora Ali › Contratos › Procurar e apagar reservas duplicadas** e **Juntar contratante e acompanhantes**.

## Pagar só o sinal ou o valor total

- No site, o cliente escolhe **"Só o sinal (50%)"** ou **"Valor total"**. A escolha vai para a coluna **Pagar agora** da aba Reservas.
- Quem escolheu o valor total e manda o comprovante fica **Pago** (quitado) direto; quem escolheu o sinal fica **Sinal pago** e tem até 10 dias antes da viagem para quitar.

## Comprovantes colocados na pasta do Drive (automático)

- Salve o comprovante na pasta **Bora Ali - Comprovantes de Pix** com o **código da reserva** no nome (ex.: `BA-LJQN5S.pdf`) ou o **nome do contratante** (ex.: `Mayara Verdan Angelo.jpg`; só o primeiro nome também serve se não houver outra reserva com esse nome).
- A cada 10 minutos (ou no menu **Bora Ali › Contratos › Puxar comprovantes da pasta do Drive**) a planilha renomeia o arquivo no padrão, põe **"Abrir comprovante"** na linha do contratante **e dos acompanhantes**, e deixa a caixa **Pix conferido** para você marcar.
- Se a reserva ainda estava "Aguardando sinal" ou "Prazo vencido", ela vira **Sinal pago** e a confirmação com o link do contrato fica pronta na coluna "Confirmação ao cliente".
- **Contrato só com sinal pago:** reserva que não está "Sinal pago" ou "Pago" e ainda não assinou não fica com "Aguardando assinatura", e a página do contrato não abre para ela.

## Grupos de WhatsApp por viagem (aba "Grupos WhatsApp")

A aba **Grupos WhatsApp** junta os passageiros **confirmados** (Sinal pago ou Pago) de cada viagem, separados por destino e data, para o gestor montar os grupos no WhatsApp. Ela se atualiza **sozinha**:
- quando uma reserva vira Sinal pago/Pago (inclusive pelo comprovante anexado no site) ou é cancelada;
- a cada 10 minutos, se a conferência automática dos prazos estiver ligada;
- ou na hora, pelo menu **Bora Ali › Grupos de WhatsApp por viagem (atualizar agora)**.

Cada viagem tem uma faixa azul com o destino, a data, quantos estão confirmados (e de quantas vagas, se a coluna *vagas* da Agenda estiver preenchida) e quantos ainda aguardam o sinal. Quando as vagas acabam, a faixa fica **verde: GRUPO COMPLETO**. Viagens que já passaram saem da aba.

Para montar o grupo:
1. Crie o grupo no WhatsApp e copie o link (grupo › *Convidar via link* › *Copiar link*).
2. Cole o link na coluna **H** da faixa da viagem (ao lado de "Link do grupo →").
3. Em cada passageiro aparece **Enviar convite**: abre o WhatsApp com a mensagem e o link prontos. Acompanhantes sem telefone usam o número do responsável ou do contratante, e cada número recebe um convite só.
4. Marque **No grupo** quem já entrou (a linha fica verde).

O link colado e as marcações de "No grupo" ficam guardados quando a aba se atualiza. Não escreva outras coisas nessa aba: ela é refeita a cada atualização.

## Contrato digital (assinado pelo celular)

Quando o Status de uma reserva vira **Sinal pago** ou **Pago**, a mensagem de confirmação do WhatsApp (coluna "Confirmação ao cliente") já vai com o **link do contrato** daquela reserva. O cliente abre no celular, lê o contrato **já preenchido** com os dados da reserva, digita o nome, assina com o dedo e marca que aceita os termos.

- Na aba **Reservas**, a coluna **Contrato** mostra "Aguardando assinatura" (com o link) e depois **"Assinado ✓"**. A coluna **Contrato assinado em** guarda a data e a hora, e **Contrato (PDF)** abre o contrato assinado.
- Os PDFs ficam na pasta **"Bora Ali - Contratos assinados"** do Google Drive da agência (privada). Cada PDF tem a assinatura e um registro da assinatura eletrônica: data e hora, nome digitado, CPF do cadastro, WhatsApp da reserva e um código de conferência do texto.
- O cliente pode baixar a própria cópia em PDF na hora (botão "Baixar minha cópia").
- Cada link tem uma chave própria da reserva: sem ela, ninguém abre o contrato. O contrato só abre depois do pagamento confirmado.
- Se o contratante for menor de idade, quem aparece e assina é o responsável cadastrado.
- Para reenviar o link: selecione a linha da reserva e use **Bora Ali › Contratos › Gerar link do contrato**.

**O que vai em cada campo:** contratante, CPF e telefone vêm da reserva; destino, data, passageiros, embarque, valor total e forma de pagamento também. Por viagem, na aba **Agenda**, dá para preencher as colunas **contrato: serviços inclusos**, **contrato: não inclusos**, **contrato: grupo mínimo** e **contrato: prazo de quitação**. Vazias, valem os textos padrão do começo da parte "CONTRATO DIGITAL" do código (INCLUSOS_PADRAO, NAO_INCLUSOS_PADRAO, PRAZO_QUITACAO_PADRAO, GRUPO_MINIMO_PADRAO).

**Ver como fica:** abra o site em `/contrato?demo=1` (contrato de exemplo, nada é enviado).

## Aniversariantes do mês (desconto)

Quem faz aniversário no mês tem **desconto especial**, com as condições combinadas no WhatsApp.

- **No site:** se algum passageiro faz aniversário no **mês do passeio**, a reserva mostra o aviso "🎂 tem desconto especial, condições confirmadas pelo WhatsApp" e a mensagem para a agência sai com a linha **ANIVERSARIANTE DO MÊS** (o valor do site não muda: o desconto é combinado no WhatsApp). Para desligar: `descontoAniversario.ativo: false` em `assets/js/data.js`.
- **Nas reservas:** a coluna **AQ (Aniversariante do mês)** marca o passageiro, para a equipe conferir o desconto.
- **Aba "Aniversariantes":** menu **Bora Ali › Aniversariantes do mês (desconto)** (pergunta o mês; vazio = mês atual). Usa as datas de nascimento de todas as reservas e lista nome, CPF, aniversário, idade, telefone, viagens e último destino, com o link **Enviar parabéns + desconto** no WhatsApp (já sugerindo viagens da agenda daquele mês). Só aparece o link para quem tem o próprio telefone e **aceitou receber novidades** (LGPD); acompanhantes ficam como "Falar com o contratante".
- Marque **Desconto usado** e anote as **Condições combinadas**: isso é guardado quando a aba é atualizada.
- Com **Atualizar o painel sozinho todo dia** ligado, a aba de aniversariantes também se atualiza sozinha.
- Para citar um valor na mensagem (ex.: "10% de desconto"), escreva em `DESCONTO_ANIVERSARIO` no topo do código.

## Cores por situação

Cada reserva na aba **Reservas** muda de cor sozinha conforme o **Status**:

| Status | Cor da linha |
|---|---|
| Aguardando sinal | amarelo |
| Sinal pago | azul |
| Pago | verde |
| Prazo vencido | vermelho |
| Cancelada | cinza (letra apagada) |

A célula do Status fica com a cor mais forte e em negrito. Menores de idade têm o **nome** e a **autorização** em laranja. Em planilhas que já existiam, use uma vez o menu **Bora Ali › Aplicar cores por situação**.

## Leitura automática de comprovantes e contratos (OCR)

A cada 10 minutos (e no menu **Bora Ali › Contratos › Ler comprovantes e contratos das pastas agora**) a planilha usa o OCR do Google Drive para ler o texto dos arquivos (JPG, PNG, PDF):

- **Comprovante com qualquer nome** salvo em "Bora Ali - Comprovantes de Pix" (ex.: foto salva do WhatsApp): a reserva é descoberta pelo código BA-… no texto, pelo nome de quem viaja (primeiro nome + um sobrenome) ou pelo valor exato do sinal/total entre as reservas que aguardam pagamento. Arquivo que não for reconhecido ganha a descrição "Bora Ali: sem reserva reconhecida" e não é relido sozinho (o menu tenta de novo). Nesse caso, ponha o código no nome do arquivo.
- **Todo comprovante ligado** (pelo site ou pela pasta) é lido uma vez: a 1ª linha da nota do "Abrir comprovante" diz `Leitura automática: R$ 540,00 · 11/12/2026 · confere com o sinal ✓` ou `⚠ valor lido … não bate`. No painel "Contratos e comprovantes", "O que fazer" avisa quando não bate. Marcar "Pix conferido" continua sendo do gestor, depois de olhar no Bradesco.
- **Contrato assinado fora do site** (papel escaneado, PDF) salvo em "Bora Ali - Contratos assinados": a reserva é identificada pelo nome do arquivo ou pelo texto, e a planilha marca "Assinado ✓" com o link do arquivo. Contrato de reserva que já estava assinada não é mexido.
- Até 6 leituras por rodada (cada uma leva uns 5 segundos); o resto fica para a próxima.
- O link e a leitura do comprovante e o link do contrato vão para o banco (`dados._comprovante_url`, `_comprovante_leitura`, `_contrato_url`) e aparecem no CRM em Reservas e na ficha do cliente.

## Agenda agora é no CRM (dezembro/2026)

Datas, preços, vagas, fotos e regras de criança das viagens passaram a ser cadastrados no CRM, em **Agenda de viagens** (https://crm.boraaliexcursoes.com.br/pacotes).

- O site lê a agenda direto do CRM. A planilha também: vagas, contrato, painel e recomendações usam a agenda do CRM.
- A aba **Agenda** antiga não é mais usada e não é apagada. A aba **Agenda (cópia do CRM)** é refeita a cada 10 minutos, só para consulta.
- Se o banco estiver desligado ou o CRM fora do ar, a planilha volta sozinha a usar a aba Agenda.
- Os menus "Duplicar viagem" e "Enviar fotos de uma viagem" avisam que isso agora é feito no CRM.
