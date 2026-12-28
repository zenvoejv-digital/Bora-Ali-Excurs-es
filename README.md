# Bora Ali Excursões — site

Site estático da **Bora Ali Excursões** (Salto/SP): agenda de excursões por categoria, filtro por mês, animações por destino e uma aba de reserva que manda o cadastro pronto para o WhatsApp.

Recursos da reserva:
- cadastro do contratante (com CEP que preenche o endereço sozinho e conferência de CPF), acompanhantes opcionais, contato de emergência e necessidades especiais;
- código de reserva (ex.: `BA-K3F9Q2`) na mensagem e na planilha;
- tela final com **QR Code do Pix** e copia e cola (sinal de 50% ou valor total), já com o valor; o mesmo QR Code fica em "Minhas reservas";
- cada cliente fica com um gestor só: o primeiro contato sorteia um dos dois WhatsApps e o site guarda; dúvidas, reserva, comprovante, lista de espera e contrato vão sempre para o mesmo número (na reserva o cliente também pode dizer com quem já está falando);
- **opcional:** planilha Google que recebe as reservas, conta as vagas ("Restam X vagas", "Esgotado" e lista de espera), deixa editar a agenda e gera a lista de embarque.

Feito só com HTML, CSS e JavaScript, sem build e sem dependências. Pronto para a Vercel.

## Estrutura

```
index.html              página principal
404.html                página de "não encontrado"
vercel.json             configuração da Vercel (URLs limpas, cache, cabeçalhos)
_headers                mesma configuração, para a Cloudflare
wrangler.toml           configuração da Cloudflare (404 e arquivos estáticos)
.vercelignore / .assetsignore  arquivos internos que não são publicados
robots.txt
favicon.ico
apple-touch-icon.png
assets/
  css/style.css         estilos e animações
  js/data.js            AGENDA DE VIAGENS e configurações (é aqui que se edita)
  js/art.js             ilustrações animadas (SVG) de cada destino e categoria
  js/main.js            filtro, cards e aba de reserva
  js/qrcode.js          desenha o QR Code do Pix (biblioteca qrcode-generator, licença MIT)
  img/                  logo, imagens de fundo e imagem de compartilhamento
google-apps-script/
  Codigo.gs             script da planilha de reservas
  LEIA-ME.md            como ligar a planilha ao site
```

## Como atualizar a agenda

Edite **`assets/js/data.js`**:

- **Nova viagem:** copie uma linha de `BORA_VIAGENS` e troque `data`, `dia`, `destino`, `categoria`, `valor`, `obs`, `selo`, `mes` e `cena`.
- **Novo mês:** acrescente em `BORA_MESES`, por exemplo `{ id: "mar", label: "Março" }`, e use `mes: "mar"` nas viagens.
- **Configurações em `BORA_CONFIG`:**
  - números de WhatsApp que recebem as reservas, parcelas máximas e cidades de embarque;
  - `pix.chave`: com ela preenchida, a tela final mostra o Pix copia e cola do sinal;
  - `planilhaUrl`: liga a planilha (veja `google-apps-script/LEIA-ME.md`);
  - `linkAvaliacao`: mostra "Avalie a gente no Google" no rodapé;
  - `avisoVagas`: a partir de quantas vagas restantes aparece o aviso "Restam X vagas".
- **Vagas:** preencha `vagas` em cada viagem (total de lugares). As vagas ocupadas são contadas pela planilha.

As categorias aceitas são `fds`, `praia`, `parques`, `natureza` e `passeios`. Em `cena`, use uma das chaves de `SCENES` em `assets/js/art.js`, ou `""` para uma cena genérica.

## Onde o site está publicado

O site está em **https://boraaliexcursoes.com.br** (e `www.`), na Cloudflare (Workers), publicado direto do GitHub: cada `git push` na `main` publica de novo sozinho.

- **Domínio:** comprado na Hostinger, com os nameservers apontando para a Cloudflare (`lars.ns.cloudflare.com` e `marge.ns.cloudflare.com`). O DNS é cuidado no painel da Cloudflare.
- **Ligação domínio ↔ site:** painel da Cloudflare › Workers e Pages › **bora-ali-excurs-es** › Domínios.
- **`wrangler.toml`:** mostra a `404.html` em endereços que não existem. **`.assetsignore`:** impede que arquivos internos (README, código da planilha) sejam publicados.
- **Links de contrato:** saem com o domínio (`SITE_URL` no código da planilha). Se o domínio mudar, troque ali e salve.
- `vercel.json` e `.vercelignore` só servem se um dia o site voltar para a Vercel.

## Modo demonstração

Abra o site com **`?demo=1`** no fim do endereço (ex.: `https://boraaliexcursoes.com.br/?demo=1`) para mostrar ao cliente as funções que dependem de dados reais: vagas e "Esgotado", Pix copia e cola e botão de avaliação, todos com dados fictícios. Nada é enviado para a planilha nesse modo, e quem abre o endereço normal não vê a demonstração.

Para mostrar como a agência recebe os cadastros, abra **`/demo/planilha`**: é uma página de apresentação com dados fictícios da planilha (reservas, lista de embarque e vagas). Ela não aparece no Google.

## Testar no computador

Na pasta do projeto:

```
python3 -m http.server 8000
```

e abra `http://localhost:8000`.
