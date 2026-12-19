/**
 * Bora Ali Excursões — planilha de reservas
 * Cole este código em: Planilha Google › Extensões › Apps Script.
 * Passo a passo completo em google-apps-script/LEIA-ME.md
 */

// ====== AJUSTES ======
var LINK_AVALIACAO = '';           // link de avaliação do Google (Perfil da Empresa › Pedir avaliações)
var NOME_AGENCIA = 'Bora Ali Excursões';
var STATUS = ['Aguardando sinal', 'Sinal pago', 'Pago', 'Prazo vencido', 'Cancelada'];
// SINAL: o prazo do sinal é o prazo do link de pagamento. Passou do prazo sem pagar, a reserva vira "Prazo vencido" e a vaga volta para o site.
var PRAZO_SINAL_HORAS = 24;
var LIBERAR_VAGA_AO_VENCER = true;
// O CRM vence os prazos (sinal e quitação) e o gestor decide o que fazer: a planilha não vence nem cancela sozinha.
var CRM_CUIDA_DOS_PRAZOS = true;
// ANIVERSARIANTE DO MÊS: desconto com condições combinadas no WhatsApp.
// Se quiser citar um valor na mensagem, escreva aqui (ex.: '10% de desconto'); vazio = "um desconto especial".
var DESCONTO_ANIVERSARIO = '10%';   // o site já aplica sozinho no valor de quem faz aniversário no mês do passeio
var ABA_ANIVERSARIANTES = 'Aniversariantes';
// Pagamento: Pix direto na conta Bradesco (chave CNPJ). A confirmação é feita mudando o Status para "Sinal pago".
// (O código do Mercado Pago ficou desligado e fora do menu; só funciona se um token for guardado no projeto.)
// Risco de perda do cliente: dias desde a última reserva
var DIAS_ATIVO = 90;       // até 90 dias: Ativo
var DIAS_ATENCAO = 180;    // 91 a 180: Atenção
var DIAS_RISCO = 365;      // 181 a 365: Em risco · acima disso: Perdido
// Menores de idade: ano das viagens da agenda (para calcular a idade no dia do passeio) e pasta das autorizações no Drive
var ANO_VIAGENS = 0;   // 0 = automático: o ano de cada viagem é o da data mais perto de hoje (a agenda só tem dia/mês)
var PASTA_AUTORIZACOES = 'Bora Ali - Autorizações de menores';
var COR_MENOR = '#ffe8d6';
// =====================

var ABA_RESERVAS = 'Reservas';
var ABA_AGENDA = 'Agenda';
var ABA_CLIENTES = 'Clientes';
var ABA_GRUPOS = 'Grupos WhatsApp';
var CAB_RESERVAS = ['Recebido em', 'Código', 'Status', 'ID viagem', 'Destino', 'Data', 'Tipo', 'Nome', 'RG', 'CPF',
  'Nascimento', 'Idade', 'Telefone', 'E-mail', 'Endereço', 'Embarque', 'Emergência (nome)', 'Emergência (tel.)',
  'Necessidades / saúde', 'Pagamento', 'Parcelas', 'Total da reserva', 'Sinal (50%)', 'Observações', 'WhatsApp que recebeu',
  'Aceita novidades', 'Valor do passageiro', 'Autorização do menor',
  'Contratante é (menor)', 'Responsável (nome)', 'Responsável é', 'Responsável (CPF)', 'Responsável (RG)', 'Responsável (telefone)',
  'Link da autorização', 'Autorização entregue', 'Responsável (nascimento)', 'Responsável (e-mail)',
  'Prazo do sinal', 'Link de pagamento', 'Sinal pago em', 'Confirmação ao cliente', 'Aniversariante do mês',
  'Contrato', 'Contrato assinado em', 'Contrato (PDF)', 'Comprovante do sinal', 'Pix conferido', 'Quitar até', 'Pagar agora', 'O que fazer'];
var COL_NIVER = 43;
var COL_CONTRATO = 44, COL_CT_EM = 45, COL_CT_PDF = 46, COL_COMPROV = 47, COL_CONFERIDO = 48, COL_QUITAR = 49, COL_PAGAR = 50, COL_FAZER = 51;
// PAGAR AGORA: o cliente escolhe no site entre pagar só o sinal (50%) ou o valor total.
// Quem escolheu "Valor total" e manda o comprovante já fica "Pago" (quitado).
var PAGAR_SINAL = 'Sinal (50%)', PAGAR_TOTAL = 'Valor total (quitar já)';
function quitaJa_(l) { return /^Valor total/.test(String(l[COL_PAGAR - 1] || '')); }
// status certo quando chega o comprovante: quem escolheu pagar tudo fica "Pago"
function statusPeloComprovante_(l) { return quitaJa_(l) ? 'Pago' : 'Sinal pago'; }
// QUITAÇÃO: o restante deve ser pago até estes dias ANTES da viagem. Passou sem quitar, a reserva é cancelada sozinha e a vaga volta para o site.
// (quem reserva já dentro desse prazo tem 2 dias para quitar, sem passar da véspera da viagem)
var DIAS_ANTES_QUITAR = 10;
var DIAS_QUITAR_RESERVA_EM_CIMA = 2;
var COL_PRAZO = 39, COL_LINKPAG = 40, COL_PAGOEM = 41, COL_CONFIRMA = 42;
var SEM_VAGA = ['Cancelada', 'Prazo vencido'];   // status que não ocupam lugar no ônibus
// colunas (1 = A) usadas pelas autorizações
var COL_AUT = 28, COL_VINC = 29, COL_LINK = 35, COL_ENTREGUE = 36;
var VINC_ROTULO = { pai: 'Pai ou mãe', resp: 'Responsável legal', parente: 'Parente', outro: 'Outra pessoa',
  // quando o próprio contratante é menor: com quem ele viaja
  junto: 'Viaja com o responsável', acomp: 'Viaja com adulto da reserva', sozinho: 'Viaja só com o grupo' };
var CAB_AGENDA = ['id', 'data', 'dia', 'destino', 'categoria', 'valor', 'obs', 'selo', 'mes', 'cena', 'vagas', 'ativo'];
// Colunas extras da Agenda (ficam depois de "ativo"). O código acha cada uma pelo nome do cabeçalho.
// "reservadas" e "restantes" são calculadas sozinhas (não digite nelas).
var AGENDA_EXTRAS = [
  { k: 'local', h: 'local', nota: 'Onde fica o passeio (ex.: Ilhabela - SP). Aparece no card do site e na reserva.' },
  { k: 'embarques', h: 'embarques', nota: 'Pontos de embarque SÓ desta viagem, separados por ponto e vírgula. Ex.: Salto · Rodoviária; Itu · Tenda. Vazio = todos os pontos de sempre.' },
  { k: 'gratis', h: 'criança grátis até (idade)', nota: 'Até esta idade a criança não paga (no colo). Ex.: 5. Vazio = regra geral do site (até 4 anos).' },
  { k: 'valoresCrianca', h: 'valores de criança', nota: 'Preço ou desconto por faixa de idade.\nEx.: 5 a 8 = 199,99; 9 a 11 = 50%\nTambém vale: De 5 a 8 anos 260,00 · a partir de 9 anos = 150 · 5-8 = 1.100\nQuem está fora das faixas paga o valor normal. Ao editar, aparece um aviso dizendo como o site entendeu.' },
  { k: 'avisoCrianca', h: 'aviso de criança', nota: 'Texto extra mostrado na reserva. Ex.: Criança acima de 1 metro paga o ingresso do parque.' },
  { k: 'foto1', h: 'foto 1', nota: 'Até 5 fotos por viagem. Use o menu Bora Ali › Agenda do site › Enviar fotos de uma viagem, ou cole aqui o link da foto (Google Drive compartilhado como "Qualquer pessoa com o link" ou link direto da imagem). A foto 1 vira a capa do card.' },
  { k: 'foto2', h: 'foto 2' }, { k: 'foto3', h: 'foto 3' }, { k: 'foto4', h: 'foto 4' }, { k: 'foto5', h: 'foto 5' },
  { k: 'pastaFotos', h: 'pasta de fotos', nota: 'Preenchido sozinho: link da pasta do Drive com as fotos deste destino. Clique, coloque as fotos lá e elas entram no site sozinhas (em até 30 minutos). Não digite aqui.' },
  { k: 'descricao', h: 'descrição', nota: 'O que está incluso, horário aproximado, dicas. Aparece nas fotos e na reserva. Opcional.' },
  { k: 'inclusos', h: 'contrato: serviços inclusos', nota: 'Vai para o contrato do cliente. Ex.: Transporte ida e volta; ingresso do parque; seguro viagem.\nVazio = "' + 'Transporte rodoviário de ida e volta."' },
  { k: 'naoInclusos', h: 'contrato: não inclusos', nota: 'Vai para o contrato do cliente. Ex.: Alimentação; passeios opcionais.\nVazio = texto padrão (alimentação, ingressos e despesas pessoais).' },
  { k: 'grupoMinimo', h: 'contrato: grupo mínimo', nota: 'Quantos passageiros a viagem precisa para sair (cláusula 5 do contrato). Ex.: 30.\nVazio = usa GRUPO_MINIMO_PADRAO do código.' },
  { k: 'quitacao', h: 'contrato: prazo de quitação', nota: 'Não precisa preencher: o prazo de quitação agora é automático (DIAS_ANTES_QUITAR dias antes da viagem). Ele aparece na coluna "Quitar até" da aba Reservas e no contrato.' },
  { k: 'reservadas', h: 'reservadas', calc: true, nota: 'Calculado sozinho: passageiros desta viagem na aba Reservas (sem Cancelada e Prazo vencido). Não digite aqui.' },
  { k: 'restantes', h: 'restantes', calc: true, nota: 'Calculado sozinho: vagas - reservadas. Não digite aqui.' }
];
var CATEGORIAS_AGENDA = ['fds', 'praia', 'parques', 'natureza', 'passeios'];
var PASTA_FOTOS = 'Bora Ali - Fotos do site';

// Fórmulas: escritas com vírgula; em planilhas em português (e outros idiomas com vírgula decimal)
// o Google exige ponto e vírgula entre os argumentos. Converte fora das aspas.
function fx_(f, ss) {
  var loc = '';
  try { loc = String((ss || SpreadsheetApp.getActive()).getSpreadsheetLocale() || ''); } catch (e) { loc = 'pt_BR'; }
  if (/^(en|ja|zh|ko|th|he|iw|hi|ms|tl|fil)(_|$)/i.test(loc)) return f;
  var out = '', aspas = false;
  for (var i = 0; i < f.length; i++) {
    var ch = f.charAt(i);
    if (ch === '"') aspas = !aspas;
    out += (!aspas && ch === ',') ? ';' : ch;
  }
  return out;
}

// ---------- menu ----------
function onOpen() {
  try { garantirColunasReservas_(); } catch (e) { /* segue */ }
  SpreadsheetApp.getUi().createMenu('Bora Ali')
    .addItem('Preparar planilha (1ª vez)', 'configurarPlanilha')
    .addSeparator()
    .addItem('Buscar reserva (código, nome, CPF ou telefone)', 'buscarReserva')
    .addItem('Mostrar todas as reservas (limpar busca)', 'mostrarTodasReservas')
    .addItem('Organizar a aba Reservas (esconder dados pessoais)', 'organizarColunasReservas')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Painel dos gestores (restrito)')
      .addItem('Atualizar e abrir o painel', 'abrirPainelGestores')
      .addItem('Dar acesso a um gestor (e-mail)', 'darAcessoGestor')
      .addItem('Ver quem tem acesso', 'verAcessoGestores')
      .addItem('Atualizar o painel sozinho todo dia', 'ativarAtualizacaoDiaria'))
    .addItem('Ficha do cliente (histórico completo)', 'fichaCliente')
    .addItem('Aniversariantes do mês (desconto)', 'atualizarAniversariantes')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Agenda do site')
      .addItem('Enviar fotos de uma viagem', 'enviarFotosViagem')
      .addItem('Pastas de fotos: criar e atualizar agora', 'criarPastasFotos')
      .addItem('Pastas de fotos: atualizar sozinho (automático)', 'ativarFotosAutomaticas')
      .addItem('Pastas de fotos: liberar para alguém (e-mail)', 'liberarPastasFotos')
      .addItem('Duplicar viagem (nova data)', 'duplicarViagem')
      .addItem('Organizar a Agenda por categoria', 'organizarAgendaMenu')
      .addItem('Arrumar a aba Agenda (colunas, listas e contas)', 'arrumarAbaAgenda'))
    .addItem('Gerar lista de embarque', 'gerarListaEmbarque')
    .addItem('Grupos de WhatsApp por viagem (atualizar agora)', 'atualizarGruposMenu')
    .addItem('Aplicar cores por situação', 'aplicarCoresStatus')
    .addItem('Cores e organização da planilha', 'colorirPlanilha')
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Menores de idade')
      .addItem('Gerar/atualizar autorização (linhas selecionadas)', 'gerarAutorizacaoSelecionada')
      .addItem('Conferir menores em todas as reservas', 'atualizarMenores')
      .addItem('Refazer autorizações sozinho ao editar', 'ativarAutorizacaoAutomatica'))
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Pagamentos do sinal')
      .addItem('Conferir prazos agora', 'conferirPagamentosMenu')
      .addItem('Conferir prazos sozinho a cada 10 minutos', 'ativarConferenciaPagamentos'))
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Contratos')
      .addItem('Abrir a aba "Contratos e comprovantes" (atualizar)', 'abrirPainelContratos')
      .addItem('Procurar e apagar reservas duplicadas', 'removerDuplicadasMenu')
      .addItem('Juntar contratante e acompanhantes', 'agruparReservasMenu')
      .addItem('Gerar link do contrato (reserva selecionada)', 'linkContratoSelecionado')
      .addItem('Ler comprovantes e contratos das pastas agora', 'puxarComprovantesMenu')
      .addItem('Abrir a pasta dos contratos assinados', 'abrirPastaContratos'))
    .addItem('Mensagens pós-viagem (avaliação)', 'mensagensPosViagem')
    .addSeparator()
    .addSubMenu(SpreadsheetApp.getUi().createMenu('Banco de dados (clientes)')
      .addItem('Ligar o banco de dados (1ª vez)', 'configurarSupabase')
      .addItem('Copiar as reservas agora', 'sincronizarSupabaseMenu')
      .addItem('Puxar os clientes cadastrados agora', 'puxarClientesSupabaseMenu'))
    .addToUi();
}

// ---------- 1ª vez: cria as abas ----------
function configurarPlanilha() {
  var ss = SpreadsheetApp.getActive();
  var r = ss.getSheetByName(ABA_RESERVAS) || ss.insertSheet(ABA_RESERVAS);
  if (r.getLastRow() === 0) {
    r.appendRow(CAB_RESERVAS);
    r.setFrozenRows(1);
    r.getRange(1, 1, 1, CAB_RESERVAS.length).setFontWeight('bold').setBackground('#0A4D8C').setFontColor('#FFFFFF');
    var regra = SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build();
    r.getRange('C2:C').setDataValidation(regra);
    r.getRange('B:B').setFontWeight('bold');
    validacoesMenores_(r);
    aplicarCoresStatus_(r);
    r.setColumnWidths(1, CAB_RESERVAS.length, 140);
  }
  var a = ss.getSheetByName(ABA_AGENDA) || ss.insertSheet(ABA_AGENDA);
  if (a.getLastRow() === 0) {
    a.appendRow(CAB_AGENDA);
    a.setFrozenRows(1);
    var seed = AGENDA_INICIAL;
    a.getRange(2, 1, seed.length, CAB_AGENDA.length).setValues(seed);
    a.getRange('B:B').setNumberFormat('@');
    a.getRange(1, 1).setNote('Cada linha é uma viagem do site. "vagas": total de lugares (vazio = sem controle). ' +
      '"ativo": escreva "não" para esconder do site. "categoria": fds, praia, parques, natureza ou passeios. ' +
      'Nova viagem: preencha data e destino numa linha vazia; o id é criado sozinho.');
  }
  prepararAbaAgenda_(a);
  colorirPlanilha_();
  try { organizarColunasReservas_(); } catch (e) { /* segue */ }
  var msg = 'Pronto! Abas "Reservas" e "Agenda" criadas. Agora publique como App da Web (veja o LEIA-ME).';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); } // pelo editor não há janela: a mensagem vai para o registro
}

// ---------- busca na própria aba Reservas (filtro no cabeçalho) ----------
function filtroReservas_(r) {
  var f = r.getFilter();
  if (!f) f = r.getRange(1, 1, r.getMaxRows(), CAB_RESERVAS.length).createFilter();
  return f;
}
// mostra só as linhas destes códigos
function filtrarReservas_(r, codigos) {
  var f = filtroReservas_(r);
  var todos = r.getRange(2, 2, Math.max(1, r.getLastRow() - 1), 1).getDisplayValues().map(function (x) { return x[0]; });
  var esconder = todos.filter(function (c, i, a) { return codigos.indexOf(c) < 0 && a.indexOf(c) === i; });
  if (esconder.indexOf('') < 0) esconder.push('');
  f.setColumnFilterCriteria(2, SpreadsheetApp.newFilterCriteria().setHiddenValues(esconder).build());
}
function mostrarTodasReservas() {
  var r = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS), f = r && r.getFilter();
  if (f) for (var c = 1; c <= CAB_RESERVAS.length; c++) { if (f.getColumnFilterCriteria(c)) f.removeColumnFilterCriteria(c); }
  SpreadsheetApp.getActive().setActiveSheet(r);
  SpreadsheetApp.getActive().toast('Mostrando todas as reservas.', 'Bora Ali', 4);
}
// junta os dados pessoais em grupos fechados (botão + no topo para abrir): ficam à vista nome, viagem, pagamento, comprovante e contrato
var COLUNAS_FECHADAS = [[4, 4], [9, 12], [14, 15], [17, 21], [25, 26], [28, 40], [43, 43]];
function organizarColunasReservas_() {
  var r = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!r) return;
  garantirColunasReservas_();
  // um grupo por faixa (pela letra da coluna); faixa que já tem grupo fica como está
  COLUNAS_FECHADAS.forEach(function (g) {
    if (r.getColumnGroupDepth(g[0]) > 0) return;
    r.getRange(colLetra_(g[0]) + '1:' + colLetra_(g[1]) + '1').shiftColumnGroupDepth(1);
    try { r.getColumnGroup(g[0], 1).collapse(); } catch (e) { /* segue */ }
  });
  r.setFrozenRows(1);
  r.setFrozenColumns(Math.max(r.getFrozenColumns(), 3));
  r.setColumnWidth(COL_FAZER, 320);
  // contrato, comprovante, Pix conferido, quitação e "pagar agora" ficam só na aba "Contratos e comprovantes"
  // (as colunas continuam aqui, escondidas: é onde o site e a planilha guardam esses dados)
  r.hideColumns(COL_CONTRATO, COL_PAGAR - COL_CONTRATO + 1);
  // apagar ou mover coluna da aba Reservas embaralha os dados das reservas: o cabeçalho avisa antes
  if (!r.getProtections(SpreadsheetApp.ProtectionType.RANGE).some(function (p) { return p.getDescription() === 'cabecalho-reservas'; })) {
    r.getRange('1:1').protect().setDescription('cabecalho-reservas').setWarningOnly(true);
  }
  filtroReservas_(r);
}
function organizarColunasReservas() {
  organizarColunasReservas_();
  try { atualizarPainelContratos_(); } catch (e) { /* segue */ }
  SpreadsheetApp.getActive().toast('Dados pessoais agrupados: clique no "+" acima das colunas para abrir. Cada coluna tem filtro/busca no cabeçalho.', 'Bora Ali', 8);
}

// Menu: pergunta o código (ou nome/CPF), mostra o resumo da reserva e seleciona as linhas na aba Reservas
function buscarReserva() {
  var ui = SpreadsheetApp.getUi();
  var resp = ui.prompt('Buscar reserva', 'Digite o código (ex.: BA-K3F9Q2), parte do nome, CPF ou telefone:', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var termo = String(resp.getResponseText()).trim();
  if (!termo) return;
  var r = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!r || r.getLastRow() < 2) { ui.alert('Ainda não há reservas.'); return; }
  var dados = r.getRange(2, 1, r.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues();
  var t = termo.toLowerCase(), d = termo.replace(/\D/g, '');
  var achadas = [];
  dados.forEach(function (l, i) {
    var texto = (l[1] + ' ' + l[7] + ' ' + l[9] + ' ' + l[12]).toLowerCase();
    var nums = (l[9] + ' ' + l[12]).replace(/\D/g, '');
    if (texto.indexOf(t) >= 0 || (d.length >= 4 && nums.indexOf(d) >= 0)) achadas.push({ linha: i + 2, l: l });
  });
  if (!achadas.length) { ui.alert('Nada encontrado para "' + termo + '".'); return; }
  // agrupa por código
  var porCodigo = {};
  achadas.forEach(function (a) { (porCodigo[a.l[1]] = porCodigo[a.l[1]] || []).push(a); });
  var html = '<div style="font-family:Arial,sans-serif;font-size:13px;line-height:1.5">';
  Object.keys(porCodigo).forEach(function (cod) {
    var g = porCodigo[cod], c = g[0].l;
    html += '<div style="border:1px solid #D6E4F2;border-radius:8px;padding:10px 12px;margin-bottom:10px">' +
      '<div style="font-size:15px;font-weight:bold;color:#0A4D8C">' + esc_(cod) + ' · ' + esc_(c[2]) + '</div>' +
      '<div><b>' + esc_(c[4]) + '</b> — ' + esc_(c[5]) + '</div>';
    g.forEach(function (a) {
      var l = a.l;
      html += '<div>• ' + esc_(l[6]) + ': <b>' + esc_(l[7]) + '</b> · CPF ' + esc_(l[9]) + ' · embarque ' + esc_(l[15]) + ' <span style="color:#888">(linha ' + a.linha + ')</span></div>';
      if (l[19]) html += '<div style="margin-top:4px">Pagamento: ' + esc_(l[19]) + (l[20] && l[20] !== '1' ? ' em ' + esc_(l[20]) + 'x' : '') + ' · Total ' + esc_(l[21]) + ' · Sinal ' + esc_(l[22]) + ' · Tel. ' + esc_(l[12]) + '</div>';
    });
    html += '</div>';
  });
  html += '<div style="color:#555">As linhas encontradas ficaram selecionadas na aba Reservas.</div></div>';
  var ss = SpreadsheetApp.getActive();
  ss.setActiveSheet(r);
  filtrarReservas_(r, Object.keys(porCodigo));
  html = html.replace('As linhas encontradas ficaram selecionadas na aba Reservas.', 'A aba Reservas está mostrando só esta(s) reserva(s). Para ver todas de novo: Bora Ali › Mostrar todas as reservas.');
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(520).setHeight(Math.min(560, 140 + achadas.length * 60)),
    achadas.length + ' linha(s) encontrada(s)');
}

function esc_(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// ---------- recebe reservas do site ----------
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var d = {};
    try { d = JSON.parse(e.postData.contents); } catch (errJson) { d = {}; }
    // aviso do banco (Mercado Pago) de que um pagamento mudou
    if (ehAvisoPagamento_(e, d)) { receberAvisoPagamento_(e, d); return json_({ ok: true }); }
    // comando do CRM (ex.: status mudado lá), com o token guardado no banco
    if (d.tipo === 'crm') return json_(comandoDoCrm_(d));
    // cliente assinou o contrato pelo site
    if (d.tipo === 'assinatura') return json_(assinarContrato_(d));
    // cliente anexou o comprovante do Pix pelo site
    if (d.tipo === 'comprovante') return json_(receberComprovante_(d));
    if (d.tipo !== 'reserva' || !/^BA-[A-Z0-9]{4,8}$/.test(String(d.codigo)) || !d.viagem || !d.contratante) return json_({ ok: false });
    var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
    // planilhas criadas antes de novas colunas ganham o cabeçalho que falta
    garantirColunasReservas_();
    if (sh.getRange(1, CAB_RESERVAS.length).getValue() !== CAB_RESERVAS[CAB_RESERVAS.length - 1]) {
      sh.getRange(1, 1, 1, CAB_RESERVAS.length).setValues([CAB_RESERVAS]).setFontWeight('bold').setBackground('#0A4D8C').setFontColor('#FFFFFF');
      sh.getRange(2, 3, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build());
      aplicarCoresStatus_(sh);
    }
    // prazo do sinal = prazo do link de pagamento
    var agoraMs = Date.now(), limite = agoraMs + PRAZO_SINAL_HORAS * 3600000;
    var pedido = Date.parse(d.prazoSinal || '');
    var prazo = new Date(pedido > agoraMs && pedido <= limite + 600000 ? Math.min(pedido, limite) : limite);
    var novidades = d.aceitaNovidades ? 'Sim' : 'Não';
    var agora = new Date();
    var v = d.viagem, c = d.contratante, p = d.pagamento || {};
    var base = [agora, d.codigo, STATUS[0], v.id, v.destino, v.data];
    var linhas = [];
    linhas.push(base.concat(['Contratante', c.nome, c.rg, c.cpf, c.nascimento, c.idade, c.telefone, c.email, c.endereco,
      c.embarque, c.emergenciaNome, c.emergenciaTelefone, d.saude, p.forma, p.parcelas, p.total, p.sinal, d.observacoes, d.atendente, novidades, c.valor, c.autorizacao || ''
      ].concat(colunasMenor_(c.menor), [prazo, '', '', '', niverTxt_(c.nascimento, v.data)])));
    (d.acompanhantes || []).slice(0, 20).forEach(function (a) {
      linhas.push(base.concat(['Acompanhante de ' + c.nome, a.nome, a.rg, a.cpf, a.nascimento, a.idade, c.telefone, '', '',
        a.embarque, c.emergenciaNome, c.emergenciaTelefone, '', '', '', '', '', '', d.atendente, novidades, a.valor, a.autorizacao || ''].concat(colunasMenor_(a.menor), ['', '', '', '', niverTxt_(a.nascimento, v.data)])));
    });
    linhas = linhas.map(function (l) { while (l.length < CAB_RESERVAS.length) l.push(''); return l.slice(0, CAB_RESERVAS.length).map(limpa_); });
    // o mesmo envio repetido (internet ruim, clique duplo) não cria outra reserva
    if (sh.getLastRow() > 1 && sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().some(function (x) { return x[0] === d.codigo; })) {
      return json_({ ok: true, repetida: true });
    }
    var linhaContratante = sh.getLastRow() + 1;
    sh.getRange(linhaContratante, 1, linhas.length, CAB_RESERVAS.length).setValues(linhas);
    sh.getRange(linhaContratante, COL_PRAZO).setNumberFormat('dd/mm/yyyy hh:mm');
    sh.getRange(linhaContratante, COL_PAGAR).setValue(p.quitar ? PAGAR_TOTAL : PAGAR_SINAL);
    // duas pessoas pegando a última vaga ao mesmo tempo: a reserva entra, mas fica marcada para o gestor ver
    try {
      var lim = null;
      lerLinhasAgenda_(true).some(function (x) { if (x.id === String(v.id)) { lim = x.vagas; return true; } return false; });
      if (lim != null) {
        var ocup = 0;
        sh.getRange(2, 3, sh.getLastRow() - 1, 2).getValues().forEach(function (x) { if (x[1] === String(v.id) && SEM_VAGA.indexOf(x[0]) < 0) ocup++; });
        if (ocup > lim) {
          var obs = sh.getRange(linhaContratante, 24);
          obs.setValue(String(obs.getValue() || '') + ' [ATENÇÃO: passou do limite de vagas (' + ocup + ' de ' + lim + '). Confirme com o cliente.]')
            .setBackground('#FDE2E1').setFontColor('#8A1C1C').setFontWeight('bold');
        }
      }
    } catch (errVaga) { /* a reserva já foi gravada */ }
    // link de pagamento do sinal, que vence junto com o prazo
    var linkPag = '';
    try { linkPag = criarLinkPagamento_(d, Number(p.quitar ? p.total : p.sinal) || 0, prazo); } catch (errLink) { linkPag = ''; }
    if (linkPag) sh.getRange(linhaContratante, COL_LINKPAG).setValue(linkPag);
    // menores: destaca e gera a autorização em PDF no Drive
    try { prepararMenores_(sh, [d.codigo], false); } catch (errMenor) { /* a reserva já foi gravada; a autorização pode ser gerada pelo menu */ }
    limparCacheAgenda_();
    try { removerDuplicadas_(); } catch (eDup) { /* confere de novo em 10 minutos */ }
    try { agruparReservas_(); } catch (eAgr) { /* junta de novo em 10 minutos */ }
    return json_({ ok: true, codigo: d.codigo, prazo: prazo.toISOString(), link: linkPag, k: chaveContrato_(d.codigo) });
  } catch (err) {
    return json_({ ok: false });
  } finally {
    lock.releaseLock();
  }
}

// ---------- comandos do CRM ----------
// O CRM manda o status mudado lá; a planilha aplica como se o gestor tivesse mudado a coluna Status
// (confirmação ao cliente, prazo de quitação, grupos). O token fica no banco (Vault), lido com a chave secreta.
function tokenDoCrm_() {
  var cache = CacheService.getScriptCache(), t = cache.get('crm-token');
  if (t) return t;
  var k = chaveSupabase_();
  if (!k) return '';
  try {
    var r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/planilha_token', { method: 'post', contentType: 'application/json', payload: '{}', muteHttpExceptions: true, headers: { apikey: k } });
    if (r.getResponseCode() !== 200) return '';
    t = JSON.parse(r.getContentText()) || '';
  } catch (e) { return ''; }
  if (t) cache.put('crm-token', t, 600);
  return t;
}
function comandoDoCrm_(d) {
  var t = tokenDoCrm_();
  if (!t || String(d.token || '') !== t) return { ok: false, erro: 'não autorizado' };
  if (d.acao === 'status') {
    var codigo = String(d.codigo || ''), status = String(d.status || '');
    if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo) || STATUS.indexOf(status) < 0) return { ok: false, erro: 'dados inválidos' };
    var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
    if (!sh || sh.getLastRow() < 2) return { ok: false, erro: 'sem reservas' };
    var tem = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().some(function (x) { return x[0] === codigo; });
    if (!tem) return { ok: false, erro: 'reserva ainda não chegou na planilha' };
    aplicarStatusNaReserva_(sh, codigo, status);
    limparCacheAgenda_();
    return { ok: true };
  }
  // chaves dos links de contrato/comprovante já enviados aos clientes (o CRM passa a conferir)
  if (d.acao === 'chaves') {
    var chaves = {};
    (d.codigos || []).slice(0, 500).forEach(function (c) { c = String(c || ''); if (/^BA-[A-Z0-9]{4,8}$/.test(c)) chaves[c] = chaveContrato_(c); });
    return { ok: true, chaves: chaves };
  }
  // novo prazo dado no CRM (sinal ou quitação): a cópia fica igual ao CRM
  if (d.acao === 'prazo') {
    var codP = String(d.codigo || '');
    if (!/^BA-[A-Z0-9]{4,8}$/.test(codP)) return { ok: false, erro: 'dados inválidos' };
    garantirColunasReservas_();
    var shP = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
    if (!shP || shP.getLastRow() < 2) return { ok: false, erro: 'sem reservas' };
    var sinalP = d.sinal ? new Date(d.sinal) : null, quitarP = d.quitar ? new Date(d.quitar) : null, achouP = false;
    shP.getRange(2, 1, shP.getLastRow() - 1, 7).getValues().forEach(function (l, i) {
      if (l[1] !== codP) return;
      achouP = true;
      if (sinalP && !isNaN(sinalP)) shP.getRange(i + 2, COL_PRAZO).setValue(sinalP).setNumberFormat('dd/mm/yyyy hh:mm');
      if (quitarP && !isNaN(quitarP) && /^Contratante/.test(l[6])) shP.getRange(i + 2, COL_QUITAR).setValue(quitarP).setNumberFormat('dd/mm/yyyy');
    });
    return { ok: achouP };
  }
  // cópia de segurança: contrato assinado e comprovante recebidos no CRM
  if (d.acao === 'anotar') {
    var cod = String(d.codigo || '');
    if (!/^BA-[A-Z0-9]{4,8}$/.test(cod)) return { ok: false, erro: 'dados inválidos' };
    garantirColunasReservas_();
    var shA = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
    if (!shA || shA.getLastRow() < 2) return { ok: false, erro: 'sem reservas' };
    var vals = shA.getRange(2, 1, shA.getLastRow() - 1, 7).getValues(), feito = false;
    vals.forEach(function (l, i) {
      if (l[1] !== cod) return;
      var linha = i + 2, link = function (t, u) { return SpreadsheetApp.newRichTextValue().setText(t).setLinkUrl(u).build(); };
      if (d.comprovante_url) shA.getRange(linha, COL_COMPROV).setRichTextValue(link('Abrir no CRM', String(d.comprovante_url))).setFontWeight('bold');
      if (d.contrato_em && /^Contratante/.test(l[6])) {
        shA.getRange(linha, COL_CONTRATO).setValue('Assinado ✓').setFontColor('#14532D').setFontWeight('bold');
        shA.getRange(linha, COL_CT_EM).setValue(new Date(d.contrato_em)).setNumberFormat('dd/mm/yyyy hh:mm');
        if (d.contrato_url) shA.getRange(linha, COL_CT_PDF).setRichTextValue(link('Abrir no CRM', String(d.contrato_url)));
      }
      feito = true;
    });
    return { ok: feito };
  }
  return { ok: false, erro: 'comando desconhecido' };
}

// ---------- entrega agenda e vagas ocupadas para o site (sem dados pessoais) ----------
var CHAVE_CACHE_AGENDA = 'agenda-site';
function limparCacheAgenda_() { try { CacheService.getScriptCache().remove(CHAVE_CACHE_AGENDA); } catch (e) { /* segue */ } }
function doGet(e) {
  var ss = SpreadsheetApp.getActive();
  var prm = (e && e.parameter) || {};
  if (prm.acao === 'status') return json_(statusDaReserva_(String(prm.codigo || '')));
  if (prm.acao === 'contrato') return json_(contratoParaSite_(String(prm.codigo || ''), String(prm.k || '')));
  // agenda e vagas ficam guardadas 2 minutos (o cache é limpo sempre que algo muda): aguenta picos de visitas
  var cache = CacheService.getScriptCache(), guardado = cache.get(CHAVE_CACHE_AGENDA);
  if (guardado) return ContentService.createTextOutput(guardado).setMimeType(ContentService.MimeType.JSON);
  var viagens = lerLinhasAgenda_().filter(function (v) { return !viagemJaPassou_(v.data); }).map(viagemParaSite_);
  var ocupadas = {};
  var r = ss.getSheetByName(ABA_RESERVAS);
  if (r && r.getLastRow() > 1) {
    r.getRange(2, 3, r.getLastRow() - 1, 2).getValues().forEach(function (x) {
      if (SEM_VAGA.indexOf(x[0]) >= 0 || !x[1]) return;
      ocupadas[x[1]] = (ocupadas[x[1]] || 0) + 1;
    });
  }
  var saida = JSON.stringify({ ok: true, viagens: viagens, ocupadas: ocupadas });
  try { if (saida.length < 90000) cache.put(CHAVE_CACHE_AGENDA, saida, 120); } catch (e) { /* sem cache */ }
  return ContentService.createTextOutput(saida).setMimeType(ContentService.MimeType.JSON);
}

// ---------- lista de embarque de uma viagem ----------
function gerarListaEmbarque() {
  var v = escolherViagem_('Gerar lista de embarque');
  if (!v) return;
  var pax = passageirosDa_(v.id);
  var ss = SpreadsheetApp.getActive();
  var nome = ('Embarque ' + v.destino + ' ' + v.data).replace(/[\/\\?*\[\]:]/g, '-').slice(0, 90);
  var sh = ss.getSheetByName(nome);
  if (sh) sh.clear(); else sh = ss.insertSheet(nome);
  pax.sort(function (a, b) { return String(a.embarque).localeCompare(b.embarque) || String(a.nome).localeCompare(b.nome); });
  var NC = 11;
  var V = function () { var l = []; for (var k = 0; k < NC; k++) l.push(''); return l; };
  var nMenores = pax.filter(function (p) { return p.menor; }).length;
  var pendentes = pax.filter(function (p) { return p.menor && !p.entregue; }).length;
  var titulo = V(); titulo[0] = NOME_AGENCIA + ' — Lista de passageiros';
  var info = V(); info[0] = 'Destino: ' + v.destino; info[1] = 'Data: ' + v.data; info[2] = 'Total: ' + pax.length + ' passageiros';
  info[3] = nMenores ? 'Menores: ' + nMenores + (pendentes ? ' (' + pendentes + ' sem autorização entregue)' : ' (todas as autorizações entregues)') : '';
  var out = [titulo, info, V(),
    ['Nº', 'Embarque', 'Nome completo', 'CPF', 'Data de nascimento', 'Idade na viagem', 'RG', 'Telefone', 'Emergência', 'Status / Código', 'Menor / autorização']];
  pax.forEach(function (p, i) {
    out.push([i + 1, p.embarque, p.nome, p.cpf, p.nascimento, p.idadeViagem == null ? p.idade : p.idadeViagem, p.rg, p.telefone, [p.emgNome, p.emgTel].filter(String).join(' - '), p.status + ' / ' + p.codigo,
      p.menor ? (p.entregue ? 'Menor · autorização entregue' : 'MENOR · CONFERIR AUTORIZAÇÃO' + (/firma reconhecida/.test(p.aut) ? ' (firma reconhecida)' : '')) : '']);
  });
  var porCidade = {};
  pax.forEach(function (p) { porCidade[p.embarque] = (porCidade[p.embarque] || 0) + 1; });
  out.push(V());
  Object.keys(porCidade).forEach(function (k) { var l = V(); l[1] = k; l[2] = porCidade[k] + ' passageiro(s)'; out.push(l); });
  sh.getRange(1, 1, out.length, NC).setNumberFormat('@');   // CPF e datas como texto (não viram número)
  sh.getRange(1, 1, out.length, NC).setValues(out.map(function (l) { return l.map(limpa_); }));
  sh.getRange(1, 1).setFontSize(14).setFontWeight('bold');
  sh.getRange(4, 1, 1, NC).setFontWeight('bold').setBackground('#0A4D8C').setFontColor('#FFFFFF');
  pax.forEach(function (p, i) { if (p.menor) sh.getRange(5 + i, 1, 1, NC).setBackground(p.entregue ? '#e6f4ea' : COR_MENOR); });
  sh.setFrozenRows(4);
  sh.setFrozenColumns(3);
  sh.autoResizeColumns(1, NC);
  ss.setActiveSheet(sh);
  SpreadsheetApp.getUi().alert('Lista criada na aba "' + nome + '". Para imprimir: Arquivo › Imprimir.');
}

// ---------- mensagens de pós-viagem com link de avaliação ----------
function mensagensPosViagem() {
  var v = escolherViagem_('Mensagens pós-viagem');
  if (!v) return;
  var ss = SpreadsheetApp.getActive();
  var r = ss.getSheetByName(ABA_RESERVAS);
  var dados = r.getLastRow() > 1 ? r.getRange(2, 1, r.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues() : [];
  var nome = ('Pós-viagem ' + v.destino + ' ' + v.data).replace(/[\/\\?*\[\]:]/g, '-').slice(0, 90);
  var sh = ss.getSheetByName(nome);
  if (sh) sh.clear(); else sh = ss.insertSheet(nome);
  var out = [['Nome', 'Telefone', 'Enviar']];
  dados.forEach(function (l) {
    if (l[3] !== v.id || l[6] !== 'Contratante' || SEM_VAGA.indexOf(l[2]) >= 0) return;
    var primeiro = String(l[7]).split(' ')[0];
    var msg = 'Oi, ' + primeiro + '! Aqui é da ' + NOME_AGENCIA + '. Obrigado por viajar com a gente para ' + v.destino + '! 🧡' +
      (LINK_AVALIACAO ? ' Se puder, deixa sua avaliação, ajuda muito: ' + LINK_AVALIACAO : '') + ' Bora para a próxima?';
    var tel = '55' + String(l[12]).replace(/\D/g, '');
    out.push([l[7], l[12], fx_('=HYPERLINK("https://wa.me/' + tel + '?text=' + encodeURIComponent(msg) + '","Abrir WhatsApp")')]);
  });
  sh.getRange(1, 1, out.length, 3).setValues(out);
  sh.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#F47B20');
  sh.autoResizeColumns(1, 3);
  ss.setActiveSheet(sh);
}


// =====================================================================
// PAINEL DE CLIENTES (para os gestores)
// Uma linha por cliente (agrupado pelo CPF): dados, histórico, gasto,
// perfil, risco de perda e a próxima viagem recomendada para ele.
// =====================================================================
function atualizarClientes(silencioso) {
  var ss = SpreadsheetApp.getActive();
  var res = ss.getSheetByName(ABA_RESERVAS);
  if (!res || res.getLastRow() < 2) { if (silencioso !== true) SpreadsheetApp.getUi().alert('Ainda não há reservas.'); return; }
  var linhas = res.getRange(2, 1, res.getLastRow() - 1, CAB_RESERVAS.length).getValues();
  var txt = res.getRange(2, 1, res.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues();
  var agenda = lerAgenda_();
  var catPorId = {}; agenda.forEach(function (v) { catPorId[v.id] = v.categoria; });
  var nomeCat = { fds: 'Fins de semana', praia: 'Praias', parques: 'Parques', natureza: 'Natureza', passeios: 'Passeios' };

  // contratante de cada reserva (para contato dos acompanhantes)
  var contrat = {};
  txt.forEach(function (l) { if (l[6] === 'Contratante') contrat[l[1]] = { nome: l[7], tel: l[12], email: l[13], cidade: cidadeDe_(l[14]), novidades: l[25] }; });
  // passageiros por reserva (para saber se viaja sozinho, em grupo, com crianças)
  var porReserva = {};
  txt.forEach(function (l) { (porReserva[l[1]] = porReserva[l[1]] || []).push(l); });

  var clientes = {};
  txt.forEach(function (l, i) {
    var chave = String(l[9]).replace(/\D/g, '') || ('nome:' + String(l[7]).toLowerCase());
    var c = clientes[chave];
    var dono = contrat[l[1]] || {};
    if (!c) c = clientes[chave] = { nome: l[7], cpf: l[9], email: '', tel: '', cidade: '', contato: '', reservas: {}, canceladas: 0,
      gasto: 0, cats: {}, destinos: {}, ultima: null, primeira: null, ultimoDestino: '', comCriancas: false, sozinho: 0, grupo: 0, novidades: '' };
    if (l[6] === 'Contratante') { c.email = l[13] || c.email; c.tel = l[12] || c.tel; c.cidade = cidadeDe_(l[14]) || c.cidade; c.contato = 'próprio'; c.novidades = l[25] || c.novidades; }
    else if (!c.tel) { c.tel = dono.tel || ''; c.email = c.email || ''; c.contato = 'via ' + (dono.nome || 'contratante'); c.novidades = c.novidades || dono.novidades || ''; }
    var quando = linhas[i][0] instanceof Date ? linhas[i][0] : null;
    var cancelada = l[2] === 'Cancelada';
    if (cancelada) { c.canceladas++; }
    else {
      c.reservas[l[1]] = { quando: quando, destino: l[4], data: l[5], status: l[2] };
      c.destinos[l[4]] = 1;
      var cat = catPorId[l[3]]; if (cat) c.cats[cat] = (c.cats[cat] || 0) + 1;
      var valor = numero_(linhas[i][21]); if (l[6] === 'Contratante' && valor) c.gasto += valor;
      if (quando && (!c.ultima || quando > c.ultima)) { c.ultima = quando; c.ultimoDestino = l[4]; }
      if (quando && (!c.primeira || quando < c.primeira)) c.primeira = quando;
      var grupo = porReserva[l[1]] || [];
      if (grupo.length === 1) c.sozinho++; else c.grupo++;
      grupo.forEach(function (g) { var id = parseInt(g[11], 10); if (id >= 0 && id < 12) c.comCriancas = true; });
    }
  });

  Object.keys(clientes).forEach(function (k) { clientes[k].origem = 'Site'; });
  // clientes antigos cadastrados no CRM (aba "Clientes cadastrados"): entram com as viagens que já fizeram,
  // pela DATA DA VIAGEM. Quem também reservou pelo site soma as duas coisas.
  try { juntarClientesAntigos_(ss, clientes); } catch (eAnt) { Logger.log('clientes antigos: ' + eAnt); }

  var hoje = new Date();
  var saida = [], resumo = { 'Ativo': 0, 'Novo': 0, 'Atenção': 0, 'Em risco': 0, 'Perdido': 0 };
  Object.keys(clientes).forEach(function (k) {
    var c = clientes[k];
    var nRes = Object.keys(c.reservas).length;
    var dias = c.ultima ? Math.floor((hoje - c.ultima) / 86400000) : null;
    var risco = dias == null ? 'Perdido' : dias <= DIAS_ATIVO ? (nRes === 1 ? 'Novo' : 'Ativo') : dias <= DIAS_ATENCAO ? 'Atenção' : dias <= DIAS_RISCO ? 'Em risco' : 'Perdido';
    if (nRes === 0) risco = 'Perdido';
    if (risco === 'Ativo' && c.canceladas > 0 && c.canceladas >= nRes) risco = 'Atenção';
    resumo[risco] = (resumo[risco] || 0) + 1;
    var catsOrd = Object.keys(c.cats).sort(function (a, b) { return c.cats[b] - c.cats[a]; });
    var perfil = [];
    if (catsOrd[0]) perfil.push('Prefere ' + nomeCat[catsOrd[0]]);
    if (c.comCriancas) perfil.push('Viaja com crianças');
    else if (c.grupo > c.sozinho) perfil.push('Viaja em grupo');
    else if (c.sozinho) perfil.push('Viaja sozinho(a)');
    if (nRes >= 5) perfil.push('Cliente fiel');
    if (!nRes && c.origem !== 'Site') perfil.push('Cadastro sem viagens registradas');
    var rec = recomendar_(agenda, catsOrd, c.destinos, c.comCriancas);
    var primeiro = String(c.nome).split(' ')[0];
    var msg = rec ? mensagemRecomendacao_(primeiro, c.ultimoDestino, rec, risco) : '';
    var tel = String(c.tel).replace(/\D/g, '');
    var proprio = c.contato === 'próprio';
    var podeEnviar = proprio && c.novidades === 'Sim' && tel.length >= 10 && rec;
    saida.push([
      c.nome, c.cpf, c.email, c.tel + (c.contato && c.contato !== 'próprio' ? ' (' + c.contato + ')' : ''), c.cidade,
      nRes, c.canceladas, c.gasto, c.primeira || '', c.ultima || '', dias == null ? '' : dias, c.ultimoDestino,
      Object.keys(c.destinos).join(', '), perfil.join(' · '), risco,
      rec ? rec.destino + ' — ' + rec.data + ' (' + brl_(rec.valor) + ')' : '—',
      c.novidades || 'Não informado',
      podeEnviar ? fx_('=HYPERLINK("https://wa.me/55' + tel.replace(/^55(?=\d{10,11}$)/, '') + '?text=' + encodeURIComponent(msg) + '","Enviar recomendação")') : (!proprio ? 'Falar com o contratante' : c.novidades === 'Sim' ? '—' : 'Sem autorização'),
      c.origem || 'Site'
    ]);
  });
  var ordem = { 'Em risco': 0, 'Atenção': 1, 'Perdido': 2, 'Novo': 3, 'Ativo': 4 };
  saida.sort(function (a, b) { return (ordem[a[14]] - ordem[b[14]]) || (b[7] - a[7]); });

  var cab = ['Nome completo', 'CPF', 'E-mail', 'Telefone', 'Cidade', 'Viagens', 'Canceladas', 'Total gasto', 'Primeira viagem',
    'Última viagem', 'Dias sem viajar', 'Último destino', 'Destinos já feitos', 'Perfil', 'Risco de perda', 'Viagem recomendada',
    'Aceita novidades', 'Ação', 'Origem'];
  // o painel fica num arquivo separado, só dos gestores
  var pg = planilhaGestores_(true);
  var sh = pg.getSheetByName(ABA_CLIENTES) || pg.insertSheet(ABA_CLIENTES);
  var fAnt = sh.getFilter(); if (fAnt) fAnt.remove();
  sh.clear(); sh.clearConditionalFormatRules();
  var velha = ss.getSheetByName(ABA_CLIENTES); if (velha) ss.deleteSheet(velha); // versão antiga, aberta a todos
  sh.getRange('A1').setValue('Painel de clientes').setFontSize(16).setFontWeight('bold').setFontColor('#0A4D8C');
  sh.getRange('A2').setValue('Atualizado em ' + Utilities.formatDate(hoje, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') +
    ' · Ativos: ' + resumo['Ativo'] + ' · Novos: ' + resumo['Novo'] + ' · Atenção: ' + resumo['Atenção'] +
    ' · Em risco: ' + resumo['Em risco'] + ' · Perdidos: ' + resumo['Perdido']).setFontColor('#33445A');
  sh.getRange(4, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#0A4D8C').setFontColor('#FFFFFF');
  if (saida.length) {
    sh.getRange(5, 1, saida.length, cab.length).setValues(saida.map(function (l) { return l.map(function (x, j) { return j === 17 || x instanceof Date ? x : limpa_(x); }); }));
    sh.getRange(5, 8, saida.length, 1).setNumberFormat('"R$" #,##0.00');
    sh.getRange(5, 9, saida.length, 2).setNumberFormat('dd/mm/yyyy');
    var faixa = sh.getRange(5, 15, saida.length, 1);
    var cores = [['Em risco', '#FDE2D2', '#9A3412'], ['Atenção', '#FFF1CC', '#7A5300'], ['Perdido', '#ECECEC', '#55657A'], ['Novo', '#E2F1FC', '#0A4D8C'], ['Ativo', '#E6F4EA', '#1E5B37']];
    sh.setConditionalFormatRules(cores.map(function (c) {
      return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(c[0]).setBackground(c[1]).setFontColor(c[2]).setBold(true).setRanges([faixa]).build();
    }));
  }
  sh.setFrozenRows(4); sh.setFrozenColumns(1);
  sh.setColumnWidths(1, cab.length, 140); sh.setColumnWidth(1, 220); sh.setColumnWidth(13, 260); sh.setColumnWidth(14, 220); sh.setColumnWidth(16, 260);
  if (saida.length) sh.getRange(4, 1, saida.length + 1, cab.length).createFilter();
  sh.setTabColor('#0A4D8C');
  montarInativos_(pg, saida, hoje);
  montarLeiaGestores_(pg, hoje, resumo, saida.length);
  if (silencioso !== true) SpreadsheetApp.getActive().toast('Painel dos gestores atualizado: ' + saida.length + ' clientes.', 'Bora Ali', 5);
  return pg;
}

// clientes antigos (aba "Clientes cadastrados", vinda do CRM) entram no painel com as viagens que já fizeram
function juntarClientesAntigos_(ss, clientes) {
  var cad = ss.getSheetByName(ABA_CADASTRADOS);
  if (!cad || cad.getLastRow() < 2) return 0;
  var v = cad.getRange(2, 1, cad.getLastRow() - 1, CAB_CADASTRADOS.length).getDisplayValues();
  // categoria de cada destino pela agenda (inclusive viagens passadas)
  var catDest = {};
  lerLinhasAgenda_(true).forEach(function (a) { if (a.destino && a.categoria) catDest[normNome_(a.destino)] = a.categoria; });
  var dataDe = function (t) { var m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(t || ''); return m ? new Date(+m[3], +m[2] - 1, +m[1], 12) : null; };
  var n = 0, porNome = {};
  Object.keys(clientes).forEach(function (k) { porNome[normNome_(clientes[k].nome)] = k; });
  v.forEach(function (l) {
    var nome = String(l[0] || '').trim(); if (!nome) return;
    var cpf = String(l[1] || '').replace(/\D/g, '');
    var chave = cpf || ('nome:' + nome.toLowerCase());
    // sem CPF (ou CPF diferente do que veio no site): junta pela mesma pessoa pelo nome completo
    if (!clientes[chave] && porNome[normNome_(nome)]) chave = porNome[normNome_(nome)];
    var c = clientes[chave];
    if (!c) {
      c = clientes[chave] = { nome: nome, cpf: l[1], email: '', tel: '', cidade: '', contato: '', reservas: {}, canceladas: 0,
        gasto: 0, cats: {}, destinos: {}, ultima: null, primeira: null, ultimoDestino: '', comCriancas: false, sozinho: 0, grupo: 0, novidades: '', origem: 'Cliente antigo (CRM)' };
    } else {
      c.origem = 'Site + cliente antigo';
    }
    c.tel = c.tel || l[6]; c.email = c.email || l[7]; c.cidade = c.cidade || l[5];
    if (!c.contato || c.contato !== 'próprio') c.contato = 'próprio';
    if (!c.novidades) c.novidades = l[12] === 'Sim' ? 'Sim' : 'Não';
    // "Destino (dd/mm/aaaa); Destino 2 (dd/mm/aaaa)"
    String(l[9] || '').split(/\s*;\s*/).forEach(function (t) {
      if (!t) return;
      var m = /^(.*?)\s*\((\d{2}\/\d{2}\/\d{4})\)\s*$/.exec(t), destino = (m ? m[1] : t).trim(), quando = m ? dataDe(m[2]) : null;
      if (!destino) return;
      c.reservas['antiga:' + destino + ':' + (m ? m[2] : '')] = { quando: quando, destino: destino, data: m ? m[2] : '', status: 'Viagem antiga' };
      c.destinos[destino] = 1;
      var cat = catDest[normNome_(destino)]; if (cat) c.cats[cat] = (c.cats[cat] || 0) + 1;
      if (quando && (!c.ultima || quando > c.ultima)) { c.ultima = quando; c.ultimoDestino = destino; }
      if (quando && (!c.primeira || quando < c.primeira)) c.primeira = quando;
      c.sozinho++;
    });
    c.gasto += numero_(l[11]) || 0;
    n++;
  });
  return n;
}

// escolhe a próxima viagem para o perfil: categoria preferida, destino que ainda não fez;
// quem viaja com crianças ganha prioridade em parques
function recomendar_(agenda, catsOrd, feitos, comCriancas) {
  var ordem = catsOrd.slice();
  if (comCriancas && ordem.indexOf('parques') < 0) ordem.splice(1, 0, 'parques');
  ['praia', 'parques', 'natureza', 'passeios', 'fds'].forEach(function (c) { if (ordem.indexOf(c) < 0) ordem.push(c); });
  for (var i = 0; i < ordem.length; i++) {
    for (var j = 0; j < agenda.length; j++) {
      var v = agenda[j];
      if (v.categoria === ordem[i] && !feitos[v.destino]) return v;
    }
  }
  return agenda[0] || null;
}

function mensagemRecomendacao_(primeiro, ultimo, rec, risco) {
  var abre = risco === 'Em risco' || risco === 'Perdido' || risco === 'Atenção'
    ? 'Oi, ' + primeiro + '! Que saudade de você nas nossas viagens! 🧡'
    : 'Oi, ' + primeiro + '! Tudo bem? 🧡';
  var ponte = ultimo ? ' Como você curtiu ' + ultimo + ', separamos uma que é a sua cara:' : ' Separamos uma viagem que é a sua cara:';
  return abre + ponte + ' *' + rec.destino + '* em ' + rec.data + ', por ' + brl_(rec.valor) + ' por pessoa. ' +
    'Quer que eu reserve sua vaga? — ' + NOME_AGENCIA;
}

// Menu: ficha completa de um cliente (todas as reservas e passageiros)
function fichaCliente() {
  var ui = SpreadsheetApp.getUi();
  var resp = ui.prompt('Ficha do cliente', 'Digite o CPF, nome ou e-mail do cliente:', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var termo = String(resp.getResponseText()).trim(); if (!termo) return;
  var r = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!r || r.getLastRow() < 2) { ui.alert('Ainda não há reservas.'); return; }
  var dados = r.getRange(2, 1, r.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues();
  var t = termo.toLowerCase(), d = termo.replace(/\D/g, '');
  var achou = dados.filter(function (l) {
    return (d.length >= 6 && String(l[9]).replace(/\D/g, '') === d) || String(l[7]).toLowerCase().indexOf(t) >= 0 || (t.indexOf('@') > 0 && String(l[13]).toLowerCase() === t);
  });
  if (!achou.length) { ui.alert('Nenhum cliente encontrado para "' + termo + '".'); return; }
  var cpfs = {}; achou.forEach(function (l) { cpfs[String(l[9]).replace(/\D/g, '') || l[7]] = l; });
  var chaves = Object.keys(cpfs);
  if (chaves.length > 1) {
    ui.alert('Encontrei ' + chaves.length + ' clientes:\n\n' + chaves.map(function (k) { return '• ' + cpfs[k][7] + ' — CPF ' + cpfs[k][9]; }).join('\n') + '\n\nBusque pelo CPF para abrir a ficha de um deles.');
    return;
  }
  var cpf = chaves[0];
  var mesmas = dados.filter(function (l) { return (String(l[9]).replace(/\D/g, '') || l[7]) === cpf; });
  var base = mesmas.filter(function (l) { return l[6] === 'Contratante'; })[0] || mesmas[0];
  var html = '<div style="font-family:Arial,sans-serif;font-size:13px;line-height:1.5">' +
    '<div style="font-size:17px;font-weight:bold;color:#0A4D8C">' + esc_(base[7]) + '</div>' +
    '<div>CPF ' + esc_(base[9]) + ' · RG ' + esc_(base[8]) + ' · Nascimento ' + esc_(base[10]) + '</div>' +
    '<div>Telefone ' + esc_(base[12]) + (base[13] ? ' · ' + esc_(base[13]) : '') + '</div>' +
    (base[14] ? '<div>Endereço ' + esc_(base[14]) + '</div>' : '') +
    '<div>Aceita novidades: <b>' + esc_(base[25] || 'Não informado') + '</b></div>' +
    '<div style="margin:10px 0 4px;font-weight:bold">Histórico (' + mesmas.length + ')</div>';
  mesmas.forEach(function (l) {
    html += '<div style="border-top:1px solid #E4EDF6;padding:6px 0"><b>' + esc_(l[4]) + '</b> — ' + esc_(l[5]) + ' · ' + esc_(l[1]) +
      ' · <span style="color:' + (l[2] === 'Cancelada' ? '#9A3412' : '#1E5B37') + '">' + esc_(l[2]) + '</span><br>' +
      esc_(l[6]) + ' · embarque ' + esc_(l[15]) + (l[21] ? ' · total ' + esc_(l[21]) : '') + ' · recebido em ' + esc_(l[0]) + '</div>';
  });
  html += '</div>';
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(560).setHeight(Math.min(600, 220 + mesmas.length * 52)), 'Ficha do cliente');
}

function ativarAtualizacaoDiaria() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'atualizarClientesDiario') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('atualizarClientesDiario').timeBased().everyDays(1).atHour(6).create();
  SpreadsheetApp.getUi().alert('Pronto! O painel dos gestores (clientes e inativos) e a aba de aniversariantes do mês vão se atualizar sozinhos todo dia, por volta das 6h.');
}
function atualizarClientesDiario() { atualizarClientes(true); try { atualizarAniversariantes(true); } catch (e) { /* segue */ } }

function lerAgenda_() {
  return lerLinhasAgenda_().map(function (v) { return { id: v.id, data: v.data, destino: v.destino, categoria: v.categoria, valor: v.valor }; });
}
function cidadeDe_(endereco) { var m = /,\s*([^,]+?)\s*-\s*CEP/i.exec(String(endereco || '')); return m ? m[1] : ''; }
function brl_(v) { return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

// ---------- auxiliares ----------
function escolherViagem_(titulo) {
  var ui = SpreadsheetApp.getUi();
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (!a || a.getLastRow() < 2) { ui.alert('Rode "Preparar planilha" primeiro.'); return null; }
  var lista = a.getRange(2, 1, a.getLastRow() - 1, 4).getDisplayValues().filter(function (r) { return r[0]; });
  var texto = lista.map(function (r, i) { return (i + 1) + ') ' + r[3] + ' — ' + r[1]; }).join('\n');
  var resp = ui.prompt(titulo, 'Digite o número da viagem:\n\n' + texto, ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return null;
  var n = parseInt(resp.getResponseText(), 10);
  if (!(n >= 1 && n <= lista.length)) { ui.alert('Número inválido.'); return null; }
  var r = lista[n - 1];
  return { id: r[0], data: r[1], destino: r[3] };
}

function passageirosDa_(id) {
  var r = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!r || r.getLastRow() < 2) return [];
  return r.getRange(2, 1, r.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues()
    .filter(function (l) { return l[3] === id && SEM_VAGA.indexOf(l[2]) < 0; })
    .map(function (l) {
      var iv = idadeNaViagem_(l[10], l[5]);
      return { codigo: l[1], status: l[2], nome: l[7], rg: l[8], cpf: l[9], nascimento: l[10], idade: l[11], telefone: l[12],
        embarque: l[15], emgNome: l[16], emgTel: l[17], idadeViagem: iv,
        menor: iv != null && iv >= 0 && iv < 18, entregue: String(l[35]).toUpperCase() === 'TRUE', aut: l[27] };
    });
}

// aceita 1200, "1.200,00" ou "1200.50"
function numero_(x) {
  if (typeof x === 'number') return x;
  var t = String(x).replace(/[^\d,.]/g, '');
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  return Number(t) || 0;
}

// impede que um texto vire fórmula na planilha
function limpa_(x) {
  if (typeof x === 'string' && /^[=+\-@]/.test(x)) return "'" + x;
  return x == null ? '' : x;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Agenda inicial (copiada do site). Depois de criada, edite direto na aba "Agenda".
// colunas extras da semente (local, embarques, criança grátis até, valores de criança, aviso de criança)
var AGENDA_EXTRAS_INICIAL = {"olimpia-jan-30": ["Olímpia - SP"], "rio-de-janeiro-fev-06": ["Rio de Janeiro - RJ"], "sao-thome-das-letras-fev-27": ["São Thomé das Letras - MG"], "boraceia-bertioga-jan-02": ["Bertioga - SP"], "ilhabela-jan-02": ["Ilhabela - SP"], "ipanema-rj-jan-10": ["Rio de Janeiro - RJ"], "prumirim-jan-24": ["Ubatuba - SP"], "guaruja-fev-02": ["Guarujá - SP"], "copacabana-fev-07": ["Rio de Janeiro - RJ"], "maresias-fev-21": ["São Sebastião - SP"], "hopi-hari-jan-16": ["Vinhedo - SP", "", "", "", "Criança acima de 1 metro paga o ingresso do parque (valor confirmado no WhatsApp)."], "wet-n-wild-jan-17": ["Itupeva - SP", "", 1, "2 a 4 = 99,99; 5 a 6 = 199,99", "A partir de 7 anos, valor normal."], "maeda-fev-02": ["Itu - SP"], "thermas-de-sao-pedro-fev-07": ["São Pedro - SP"], "holambra-jan-24": ["Holambra - SP", "", 5], "extrema-mg-fev-09": ["Extrema - MG"], "campos-do-jordao-fev-21": ["Campos do Jordão - SP"], "zoologico-de-sao-paulo-jan-03": ["São Paulo - SP"], "aparecida-do-norte-jan-10": ["Aparecida - SP"], "serra-negra-jan-17": ["Serra Negra - SP"], "ctn-fev-28": ["São Paulo - SP"]};
var AGENDA_INICIAL = [
    ["olimpia-jan-30", "30 e 31/01", "Sáb e dom", "Olímpia", "fds", 1200.0, "Com Thermas dos Laranjais", "", "Janeiro", "olimpia", "", "sim"],
    ["rio-de-janeiro-fev-06", "06 a 09/02", "Feriadão", "Rio de Janeiro", "fds", 1200.0, "Fim de semana de Carnaval", "Carnaval", "Fevereiro", "rio", "", "sim"],
    ["sao-thome-das-letras-fev-27", "27 e 28/02", "Sáb e dom", "São Thomé das Letras", "fds", 899.99, "Fim de semana na serra mineira", "", "Fevereiro", "saothome", "", "sim"],
    ["boraceia-bertioga-jan-02", "02/01", "Sábado", "Boracéia / Bertioga", "praia", 230.0, "Bate e volta", "", "Janeiro", "boraceia", "", "sim"],
    ["ilhabela-jan-02", "02/01", "Sábado", "Ilhabela", "praia", 250.0, "Bate e volta", "", "Janeiro", "ilhabela", "", "sim"],
    ["ipanema-rj-jan-10", "10/01", "Domingo", "Ipanema / RJ", "praia", 299.99, "Bate e volta", "", "Janeiro", "ipanema", "", "sim"],
    ["prumirim-jan-24", "24/01", "Domingo", "Prumirim", "praia", 299.99, "Bate e volta", "", "Janeiro", "prumirim", "", "sim"],
    ["guaruja-fev-02", "02/02", "Terça", "Guarujá", "praia", 230.0, "Bate e volta", "Feriado de Itu", "Fevereiro", "guaruja", "", "sim"],
    ["copacabana-fev-07", "07/02", "Domingo", "Copacabana", "praia", 299.99, "Bate e volta", "Carnaval", "Fevereiro", "copacabana", "", "sim"],
    ["maresias-fev-21", "21/02", "Domingo", "Maresias", "praia", 250.0, "Bate e volta", "", "Fevereiro", "maresias", "", "sim"],
    ["thermas-da-mata-jan-03", "03/01", "Domingo", "Thermas da Mata", "parques", 230.0, "Bate e volta", "", "Janeiro", "thermasmata", "", "sim"],
    ["castelo-park-jan-09", "09/01", "Sábado", "Castelo Park", "parques", 230.0, "Bate e volta", "", "Janeiro", "castelo", "", "sim"],
    ["hopi-hari-jan-16", "16/01", "Sábado", "Hopi Hari", "parques", 199.99, "Transporte com ingresso", "Férias", "Janeiro", "hopihari", "", "sim"],
    ["wet-n-wild-jan-17", "17/01", "Domingo", "Wet'n Wild", "parques", 240.0, "Transporte com ingresso", "", "Janeiro", "wetnwild", "", "sim"],
    ["maeda-fev-02", "02/02", "Terça", "Maeda", "parques", 260.0, "Bate e volta", "Feriado de Itu", "Fevereiro", "maeda", "", "sim"],
    ["thermas-de-sao-pedro-fev-07", "07/02", "Domingo", "Thermas de São Pedro", "parques", 230.0, "Bate e volta", "Carnaval", "Fevereiro", "thermassp", "", "sim"],
    ["cidade-das-criancas-fev-14", "14/02", "Domingo", "Cidade das Crianças", "parques", 230.0, "Bate e volta", "", "Fevereiro", "criancas", "", "sim"],
    ["greencamp-jan-23", "23/01", "Sábado", "Greencamp", "natureza", 280.0, "Bate e volta", "", "Janeiro", "greencamp", "", "sim"],
    ["holambra-jan-24", "24/01", "Domingo", "Holambra", "natureza", 199.99, "Cidade das Flores", "", "Janeiro", "holambra", "", "sim"],
    ["extrema-mg-fev-09", "09/02", "Terça", "Extrema / MG", "natureza", 199.99, "Bate e volta", "Carnaval", "Fevereiro", "extrema", "", "sim"],
    ["pico-do-lopo-fev-14", "14/02", "Domingo", "Pico do Lopo", "natureza", 280.0, "Bate e volta", "", "Fevereiro", "picolopo", "", "sim"],
    ["campos-do-jordao-fev-21", "21/02", "Domingo", "Campos do Jordão", "natureza", 220.0, "Bate e volta", "", "Fevereiro", "campos", "", "sim"],
    ["zoologico-de-sao-paulo-jan-03", "03/01", "Domingo", "Zoológico de São Paulo", "passeios", 250.0, "Bate e volta", "", "Janeiro", "zoo", "", "sim"],
    ["aparecida-do-norte-jan-10", "10/01", "Domingo", "Aparecida do Norte", "passeios", 180.0, "Bate e volta", "", "Janeiro", "aparecida", "", "sim"],
    ["serra-negra-jan-17", "17/01", "Domingo", "Serra Negra", "passeios", 199.99, "Compras e Circuito das Águas", "", "Janeiro", "serranegra", "", "sim"],
    ["rincao-fev-28", "28/02", "Domingo", "Rincão", "passeios", 280.0, "Bate e volta", "", "Fevereiro", "rincao", "", "sim"],
    ["ctn-fev-28", "28/02", "Domingo", "CTN", "passeios", 150.0, "Centro de Tradições Nordestinas", "", "Fevereiro", "ctn", "", "sim"]
];

// ======================================================================
// MENORES DE IDADE: destaque, autorização em PDF e atualização automática
// ======================================================================

// valores das colunas AC a AJ para um acompanhante vindo do site
function colunasMenor_(m) {
  if (!m) return ['', '', '', '', '', '', '', '', '', ''];
  var r = m.responsavel || {};
  return [VINC_ROTULO[m.vinculo] || '', r.nome || '', r.papel || '', r.cpf || '', r.rg || '', r.telefone || '', '', false, r.nascimento || '', r.email || ''];
}

function validacoesMenores_(sh) {
  var v = function (lista) { return SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(false).build(); };
  sh.getRange(2, COL_VINC, sh.getMaxRows() - 1, 1).setDataValidation(v(Object.keys(VINC_ROTULO).map(function (k) { return VINC_ROTULO[k]; })));
  sh.getRange(2, COL_VINC + 2, sh.getMaxRows() - 1, 1).setDataValidation(v(AUT_.PAPEIS));
}

// "10/08/2016" ou "2016-08-10" (ou Date) -> "2016-08-10"
function isoDe_(x) {
  if (x instanceof Date) return Utilities.formatDate(x, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  var t = String(x || '').trim(), m;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  return '';
}
function idadeNaViagem_(nasc, dataViagem) { return AUT_.idade(isoDe_(nasc), String(dataViagem || ''), ANO_VIAGENS); }

function chaveVinculo_(rotulo) {
  var t = String(rotulo || '').trim().toLowerCase();
  for (var k in VINC_ROTULO) if (VINC_ROTULO[k].toLowerCase() === t || k === t) return k;
  return '';
}

// Confere as linhas das reservas indicadas (ou todas): destaca menores e gera/atualiza a autorização.
// forcar = refaz o PDF mesmo que já exista (usado quando alguém edita a reserva).
function prepararMenores_(sh, codigos, forcar) {
  var n = sh.getLastRow() - 1;
  var res = { menores: 0, pdfs: 0, pendentes: [] };
  if (n < 1) return res;
  var txt = sh.getRange(2, 1, n, CAB_RESERVAS.length).getDisplayValues();
  var alvo = null;
  if (codigos) { alvo = {}; codigos.forEach(function (c) { alvo[c] = 1; }); }
  var contratantes = {};
  txt.forEach(function (l) { if (/^Contratante/.test(l[6])) contratantes[l[1]] = l; });
  var dias = {};
  var ag = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (ag && ag.getLastRow() > 1) ag.getRange(2, 1, ag.getLastRow() - 1, 3).getDisplayValues().forEach(function (r) { dias[r[0]] = r[2]; });
  txt.forEach(function (l, i) {
    if (alvo && !alvo[l[1]]) return;
    var linha = i + 2, faixa = sh.getRange(linha, 1, 1, CAB_RESERVAS.length);
    var id = idadeNaViagem_(l[10], l[5]);
    var ehContratante = /^Contratante/.test(l[6]);
    var menor = id != null && id >= 0 && id < 18;
    if (!menor) {
      // deixou de ser menor (data ou nascimento corrigidos): tira o destaque e a autorização
      if (String(faixa.getBackground()).toLowerCase() === COR_MENOR) faixa.setBackground(null);
      if (/^Menor/.test(l[COL_AUT - 1])) sh.getRange(linha, COL_AUT).setValue('');
      if (l[COL_LINK - 1]) { apagaArquivo_(l[COL_LINK - 1]); sh.getRange(linha, COL_LINK).setValue(''); }
      return;
    }
    res.menores++;
    if (String(faixa.getBackground()).toLowerCase() === COR_MENOR) faixa.setBackground(null);   // o destaque do menor agora é feito pelas cores automáticas
    var ent = String(l[COL_ENTREGUE - 1]).toUpperCase();
    if (ent !== 'TRUE' && ent !== 'FALSE') sh.getRange(linha, COL_ENTREGUE).insertCheckboxes();
    var c = contratantes[l[1]] || [];
    var a = { contratante: ehContratante, nome: l[7], nasc: isoDe_(l[10]), rg: l[8], cpf: l[9], dif: c.length && l[15] !== c[15], emb: l[15],
      vinc: chaveVinculo_(l[COL_VINC - 1]), rNome: l[29], rVinc: l[30], rCpf: l[31], rRg: l[32], rTel: l[33], rNasc: isoDe_(l[36]), rEmail: l[37] };
    var adultos = txt.filter(function (o) { if (o[1] !== l[1]) return false; var io = idadeNaViagem_(o[10], o[5]); return io != null && io >= 18; })
      .map(function (o) { return o[7]; });
    var r = { codigo: l[1], ano: ANO_VIAGENS, v: { destino: l[4], data: l[5], dia: dias[l[3]] || '' },
      f: { nome: c[7] || '', rg: c[8] || '', cpf: c[9] || '', tel: c[12] || '', nasc: isoDe_(c[10]), email: c[13] || '', embarque: c[15] || l[15], cidade: cidadeDe_(c[14]), saude: c[18] || '', emgNome: c[16] || '', emgTel: c[17] || '' },
      adultos: adultos };
    var falta = [];
    if (!c.length) falta.push('linha do contratante');
    if (!a.vinc) falta.push(ehContratante ? 'com quem o menor viaja (coluna AC)' : 'quem é o contratante (coluna AC)');
    else if (ehContratante && a.vinc === 'acomp' && !adultos.length) falta.push('um acompanhante maior de idade na reserva');
    else if (AUT_.precisaResp(a)) {
      if (String(a.rNome).trim().split(/\s+/).length < 2) falta.push('nome do responsável (AD)');
      if (!a.rVinc) falta.push('responsável é mãe, pai ou tutor (AE)');
      if (!a.rCpf) falta.push('CPF do responsável (AF)');
      if (!a.rRg) falta.push('RG do responsável (AG)');
      if (!a.rTel) falta.push('telefone do responsável (AH)');
      if (!a.rNasc) falta.push('nascimento do responsável (AK)');
      if (!a.rEmail) falta.push('e-mail do responsável (AL)');
    }
    var resumo = 'Menor (' + id + (id === 1 ? ' ano' : ' anos') + ' na viagem): ' +
      (falta.length ? 'autorização PENDENTE, falta ' + falta.join(', ') : 'autorização ' + AUT_.texto(a, r.f, id));
    if (l[COL_AUT - 1] !== resumo) sh.getRange(linha, COL_AUT).setValue(resumo);
    if (falta.length) {
      res.pendentes.push(l[7] + ' (' + l[1] + ')');
      if (l[COL_LINK - 1]) { apagaArquivo_(l[COL_LINK - 1]); sh.getRange(linha, COL_LINK).setValue(''); }   // não deixa um PDF desatualizado
      return;
    }
    if (l[COL_LINK - 1] && !forcar) return;
    var nome = ('Autorização - ' + l[7] + ' - ' + l[1] + '.pdf').replace(/[\\\/:*?"<>|]/g, '-');
    sh.getRange(linha, COL_LINK).setValue(criarPdfAutorizacao_(AUT_.html(r, a), nome, l[COL_LINK - 1]));
    res.pdfs++;
  });
  return res;
}

function criarPdfAutorizacao_(corpo, nome, linkAntigo) {
  if (linkAntigo) apagaArquivo_(linkAntigo);
  var pastas = DriveApp.getFoldersByName(PASTA_AUTORIZACOES);
  var pasta = pastas.hasNext() ? pastas.next() : DriveApp.createFolder(PASTA_AUTORIZACOES);
  var doc = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;line-height:1.5;color:#111}' +
    AUT_.CSS + '</style></head><body>' + corpo + '</body></html>';
  var pdf = Utilities.newBlob(doc, 'text/html', 'autorizacao.html').getAs('application/pdf').setName(nome);
  return pasta.createFile(pdf).getUrl();   // o arquivo fica privado na conta da agência
}
function apagaArquivo_(link) {
  var m = /\/d\/([-\w]{20,})|id=([-\w]{20,})/.exec(String(link || ''));
  if (!m) return;
  try { DriveApp.getFileById(m[1] || m[2]).setTrashed(true); } catch (e) { /* já foi apagado */ }
}

// ---------- menu ----------
function gerarAutorizacaoSelecionada() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ABA_RESERVAS);
  var sel = ss.getActiveRange();
  if (!sel || sel.getSheet().getName() !== ABA_RESERVAS || sel.getLastRow() < 2) { ui.alert('Selecione, na aba Reservas, a linha do menor (ou qualquer linha da reserva).'); return; }
  var ini = Math.max(2, sel.getRow());
  var cods = sh.getRange(ini, 2, sel.getLastRow() - ini + 1, 1).getDisplayValues().map(function (r) { return r[0]; }).filter(String);
  var res = prepararMenores_(sh, unicos_(cods), true);
  ui.alert(relatorioMenores_(res));
}
function atualizarMenores() {
  var res = prepararMenores_(SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS), null, false);
  SpreadsheetApp.getUi().alert(relatorioMenores_(res));
}
function relatorioMenores_(res) {
  if (!res.menores) return 'Nenhum menor de idade nessas reservas.';
  return res.menores + ' menor(es) destacados em laranja. ' + res.pdfs + ' autorização(ões) gerada(s) na pasta "' + PASTA_AUTORIZACOES + '" do Drive (link na coluna AI).' +
    (res.pendentes.length ? '\n\nFaltam dados para: ' + res.pendentes.join(', ') + '. Veja a coluna AB.' : '');
}
function ativarAutorizacaoAutomatica() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'aoEditarReservas') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('aoEditarReservas').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  validacoesMenores_(SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS));
  SpreadsheetApp.getUi().alert('Pronto! Quando alguém editar uma reserva com menor (nome, nascimento, data, responsável...), a autorização em PDF é refeita sozinha com os dados novos.');
}
// gatilho instalado por ativarAutorizacaoAutomatica
function aoEditarReservas(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (sh.getName() !== ABA_RESERVAS) return;
  var r0 = Math.max(2, e.range.getRow()), r1 = e.range.getLastRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (r1 < 2) return;
  if (c0 >= COL_AUT && c1 <= COL_AUT) return;            // resumo escrito pelo próprio script
  if (c0 >= COL_LINK && c1 <= COL_ENTREGUE) return;     // link e "entregue" não mudam o documento (AK e AL mudam)
  if (c0 === 3 && c1 === 3) return;                     // só o status mudou
  var cods = sh.getRange(r0, 2, r1 - r0 + 1, 1).getDisplayValues().map(function (r) { return r[0]; }).filter(String);
  prepararMenores_(sh, unicos_(cods), true);
}
function unicos_(l) { var o = {}; l.forEach(function (x) { o[x] = 1; }); return Object.keys(o); }

// Núcleo da autorização — cópia de assets/js/autorizacao.js (o mesmo texto do site).
var AUT_ = (function () {
  // <núcleo>
  var VINCULOS = {
    pai: 'Pai ou mãe do menor',
    resp: 'Responsável legal do menor (tutor ou guarda)',
    parente: 'Avô/avó, tio(a) ou irmão(ã) maior de idade',
    outro: 'Outra pessoa (amigo, vizinho, padrinho...)'
  };
  var PAPEIS = ['Mãe', 'Pai', 'Tutor(a) ou guardião(ã)'];
  // contratante menor de idade: com quem ele viaja
  var VIAJA_COM = {
    junto: 'Com o responsável (ele vai como acompanhante nesta reserva)',
    acomp: 'Com outro adulto desta reserva (acompanhante maior de idade)',
    sozinho: 'Sem adulto conhecido, só com o grupo da excursão'
  };

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dataBr(v) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (v || ''); }

  // idade no dia do passeio ("16/01", "30 e 31/01", "06 a 09/02")
  // a agenda escreve só dia/mês ("02/01"): o ano é o da data mais perto de hoje (até 6 meses para trás ou para a frente)
  function anoDe(dia, mes, hoje) {
    hoje = hoje || new Date();
    var y = hoje.getFullYear(), d = new Date(y, mes - 1, dia), meio = 183 * 86400000;
    if (d - hoje < -meio) y++; else if (d - hoje > meio) y--;
    return y;
  }
  // último dia da viagem ("30 e 31/01" -> 31/01, "06 a 09/02" -> 09/02, "30/01 a 01/02" -> 01/02), como Date
  function fimDe(dataViagem, hoje) {
    var t = String(dataViagem || ''), todas = t.match(/\d{1,2}\/\d{1,2}/g);
    if (!todas) return null;
    var u = todas[todas.length - 1].split('/'), dia = +u[0], mes = +u[1];
    if (todas.length === 1) { var m = /(\d{1,2})\s*(?:a|e|-|até)\s*(\d{1,2})\/(\d{1,2})/i.exec(t); if (m) dia = +m[2]; }
    return new Date(anoDe(dia, mes, hoje), mes - 1, dia, 23, 59, 59);
  }
  function idade(nascIso, dataViagem, ano) {
    var n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nascIso || '');
    var d = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(dataViagem || '');
    if (!n) return null;
    var mes = d ? +d[2] : new Date().getMonth() + 1, dia = d ? +d[1] : new Date().getDate();
    var y = +(ano || anoDe(dia, mes));
    var a = y - +n[1];
    if (mes < +n[2] || (mes === +n[2] && dia < +n[3])) a--;
    return a;
  }
  function ehMenor(a, r) { var i = idade(a.nasc, r.v.data, r.ano); return i != null && i >= 0 && i < 18; }
  function precisaResp(a) { return !!a.contratante || a.vinc === 'parente' || a.vinc === 'outro'; }
  function exigeFirma(a, idadeNaViagem) { return idadeNaViagem < 16 && (a.contratante ? a.vinc === 'sozinho' : a.vinc === 'outro'); }
  function quemAssina(a, f) {
    if (precisaResp(a)) return { nome: (a.rNome || '').trim(), rg: (a.rRg || '').trim(), cpf: a.rCpf || '', tel: a.rTel || '', papel: a.rVinc || '', nasc: a.rNasc || '', email: (a.rEmail || '').trim() };
    return { nome: f.nome, rg: f.rg, cpf: f.cpf, tel: f.tel, papel: a.vinc === 'resp' ? 'Tutor(a) ou guardião(ã)' : '', nasc: f.nasc || '', email: f.email || '' };
  }
  function texto(a, f, idadeNaViagem) {
    var q = quemAssina(a, f);
    return 'assinada por ' + q.nome + (q.papel ? ' (' + q.papel.toLowerCase() + ')' : '') + (exigeFirma(a, idadeNaViagem) ? ', com firma reconhecida' : '') + ', entregue no embarque';
  }

  // r = { codigo, ano, v: { destino, data, dia }, f: { nome, rg, cpf, tel, embarque, cidade, saude, emgNome, emgTel } }
  function html(r, a) {
    var v = r.v, f = r.f, q = quemAssina(a, f), id = idade(a.nasc, v.data, r.ano);
    var mesmo = a.contratante ? a.vinc === 'junto' : !precisaResp(a);
    var box = function (on) { return '<span class="ap-box">' + (on ? 'X' : '&nbsp;') + '</span>'; };
    var ln = function (t) { return t ? '<strong>' + esc(t) + '</strong>' : '<span class="ap-blank"></span>'; };
    var nota = exigeFirma(a, id)
      ? '<strong>Firma reconhecida obrigatória.</strong> O(a) menor tem menos de 16 anos e viaja com quem não é parente próximo: reconheça a firma desta assinatura em cartório (Resolução CNJ nº 295/2019). Assinatura eletrônica (gov.br) não é aceita.'
      : (id < 16 && a.contratante && a.vinc === 'acomp'
        ? 'Se o adulto acompanhante não for avô/avó, tio(a) ou irmão(ã) maior de idade, reconheça a firma desta assinatura em cartório (Resolução CNJ nº 295/2019). Se for parente, leve documento que comprove o parentesco.'
        : id < 16 && a.vinc === 'parente'
        ? 'O(a) menor viaja com parente: leve também um documento que comprove o parentesco (certidão de nascimento ou RG com filiação).'
        : 'Leve esta autorização assinada e um documento com foto do(a) menor no dia do embarque.');
    return '<section class="ap-doc">' +
      '<table class="ap-head"><tr><td><strong class="ap-brand">Bora Ali Excursões</strong><br>Salto/SP · Reserva ' + esc(r.codigo) + '</td><td class="ap-right">' + esc(v.destino) + ' · ' + esc(v.data) + '</td></tr></table>' +
      '<h1>Autorização de viagem para menor de idade</h1>' +
      '<p>Eu, ' + ln(q.nome) + ', nascido(a) em ' + ln(dataBr(q.nasc)) + ', RG nº ' + ln(q.rg) + ', CPF nº ' + ln(q.cpf) + ', telefone ' + ln(q.tel) + ', e-mail ' + ln(q.email) + ', na qualidade de ' +
        box(q.papel === 'Mãe') + ' mãe ' + box(q.papel === 'Pai') + ' pai ' + box(q.papel === PAPEIS[2]) + ' tutor(a) ou guardião(ã),</p>' +
      '<p><strong>AUTORIZO</strong> o(a) menor ' + ln((a.nome || '').trim()) + ', nascido(a) em ' + ln(dataBr(a.nasc)) + ' (' + id + (id === 1 ? ' ano' : ' anos') + ' na data do passeio), RG nº ' + ln((a.rg || '').trim()) + ', CPF nº ' + ln(a.cpf) +
        ', a participar da excursão para <strong>' + esc(v.destino) + '</strong> no dia <strong>' + esc(v.data) + (v.dia ? ' (' + esc(v.dia) + ')' : '') + '</strong>, organizada pela Bora Ali Excursões, com embarque e retorno em <strong>' + esc(a.dif && a.emb ? a.emb : f.embarque) + '</strong>.</p>' +
      (a.contratante && !mesmo
        ? (a.vinc === 'acomp'
          ? '<p>O(a) menor, que fez esta reserva, viajará acompanhado(a) de ' + ln((r.adultos || []).join(', ')) + ', maior(es) de idade, que se responsabiliza(m) por ele(a) durante toda a excursão.</p>'
          : '<p>O(a) menor, que fez esta reserva, viajará com o grupo da excursão, sem acompanhante adulto conhecido, sob os cuidados da equipe da Bora Ali Excursões.</p>')
        : mesmo
        ? '<p>O(a) menor viajará acompanhado(a) por mim' + (a.contratante ? '' : ', responsável pela reserva,') + ' durante toda a excursão.</p>'
        : '<p>O(a) menor viajará acompanhado(a) de ' + ln(f.nome) + ', RG nº ' + ln(f.rg) + ', CPF nº ' + ln(f.cpf) + ', telefone ' + ln(f.tel) + ', ' +
          (a.vinc === 'parente' ? 'parente maior de idade do(a) menor' : 'pessoa maior de idade de minha confiança') + ', que se responsabiliza por ele(a) durante toda a excursão.</p>') +
      '<p>Saúde e necessidades informadas: ' + esc(f.saude || 'nenhuma') + '. Contato de emergência: ' + esc([f.emgNome, f.emgTel].filter(Boolean).join(' - ') || q.nome + ' - ' + q.tel) + '.</p>' +
      '<p>Em caso de emergência, autorizo ' + (mesmo || (a.contratante && a.vinc === 'sozinho') ? 'a Bora Ali Excursões' : 'o(a) acompanhante e a Bora Ali Excursões') + ' a levar o(a) menor para atendimento médico. Declaro que as informações acima são verdadeiras.</p>' +
      '<p class="ap-local">' + esc(f.cidade || '______________') + ', ____ de ______________ de ________.</p>' +
      '<table class="ap-sign"><tr><td class="ap-assina"><div class="ap-line"></div>' + esc(q.nome) + '<br><small>Assinatura do(a) responsável legal</small></td><td class="ap-firma">Espaço para reconhecimento de firma</td></tr></table>' +
      '<p class="ap-note">' + nota + '</p>' +
    '</section>';
  }

  // </núcleo>
  var CSS = '#aut-print{display:none}' +
    '@media print{@page{size:A4;margin:16mm}body.imprimindo{background:#fff !important}body.imprimindo>*:not(#aut-print){display:none !important}' +
    'body.imprimindo #aut-print{display:block !important;color:#111;font-family:Arial,Helvetica,sans-serif;font-size:12.5pt;line-height:1.55}}' +
    '.ap-doc{page-break-after:always;break-after:page}.ap-doc:last-child{page-break-after:auto;break-after:auto}' +
    '.ap-head{width:100%;border-collapse:collapse;border-bottom:2px solid #0A4D8C;margin-bottom:14px;font-size:10.5pt;color:#333}.ap-head td{padding:0 0 8px;vertical-align:bottom}.ap-right{text-align:right}.ap-brand{font-size:14pt;color:#0A4D8C}' +
    '.ap-doc h1{font-size:15pt;text-align:center;text-transform:uppercase;letter-spacing:.5px;margin:6px 0 16px}.ap-doc p{margin:0 0 11px;text-align:justify}' +
    '.ap-box{display:inline-block;width:14px;height:14px;border:1.2px solid #111;text-align:center;line-height:13px;font-size:10pt;font-weight:700;vertical-align:-2px}' +
    '.ap-blank{display:inline-block;min-width:160px;border-bottom:1px solid #111}.ap-local{margin-top:22px !important}' +
    '.ap-sign{width:100%;border-collapse:separate;border-spacing:20px 0;margin:40px -20px 0;width:calc(100% + 40px)}.ap-assina{vertical-align:bottom;text-align:center;font-size:11pt}' +
    '.ap-line{border-top:1px solid #111;margin-bottom:4px}' +
    '.ap-firma{width:200px;height:110px;border:1px dashed #777;color:#777;font-size:9pt;text-align:center;vertical-align:middle;padding:6px}' +
    '.ap-note{margin-top:22px !important;border:1px solid #F47B20;background:#FFF8F1;padding:8px 10px;font-size:10.5pt}';
  return { VINCULOS: VINCULOS, PAPEIS: PAPEIS, VIAJA_COM: VIAJA_COM, idade: idade, anoDe: anoDe, fimDe: fimDe, precisaResp: precisaResp, exigeFirma: exigeFirma, texto: texto, html: html, CSS: CSS };
})();

// ======================================================================
// SINAL: link de pagamento (Mercado Pago), prazo e baixa automática
// ======================================================================
function tokenMP_() { return PropertiesService.getScriptProperties().getProperty('MP_ACCESS_TOKEN') || ''; }
function dataMP_(d) { return Utilities.formatDate(d, 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss.SSSXXX"); }

// Cria o link de pagamento do sinal. Vence no prazo do sinal. Sem Mercado Pago ligado, devolve ''.
function criarLinkPagamento_(d, sinal, prazo) {
  var token = tokenMP_();
  if (!token || !(sinal > 0)) return '';
  var c = d.contratante || {}, v = d.viagem || {};
  var nomes = String(c.nome || '').trim().split(/\s+/);
  var corpo = {
    items: [{ id: d.codigo, title: 'Sinal 50% - ' + v.destino + ' ' + v.data + ' (' + d.codigo + ')', quantity: 1, currency_id: 'BRL', unit_price: Math.round(sinal * 100) / 100 }],
    payer: { name: nomes[0] || '', surname: nomes.slice(1).join(' '), email: c.email || undefined,
      identification: { type: 'CPF', number: String(c.cpf || '').replace(/\D/g, '') } },
    external_reference: d.codigo,
    notification_url: ScriptApp.getService().getUrl() + '?origem=mp',
    expires: true, expiration_date_from: dataMP_(new Date()), expiration_date_to: dataMP_(prazo),
    date_of_expiration: dataMP_(prazo),
    payment_methods: { installments: 12, excluded_payment_types: [{ id: 'ticket' }] },   // sem boleto (demora dias para cair)
    statement_descriptor: 'BORA ALI'
  };
  var r = UrlFetchApp.fetch('https://api.mercadopago.com/checkout/preferences', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify(corpo)
  });
  if (r.getResponseCode() >= 300) return '';
  var j = JSON.parse(r.getContentText());
  return j.init_point || '';
}

// Aviso automático do Mercado Pago ("notification_url")
function ehAvisoPagamento_(e, d) {
  var prm = (e && e.parameter) || {};
  return prm.origem === 'mp' || prm.topic === 'payment' || prm.type === 'payment' || d.type === 'payment' || /^payment\./.test(d.action || '');
}
function receberAvisoPagamento_(e, d) {
  var prm = (e && e.parameter) || {};
  var id = (d.data && d.data.id) || prm['data.id'] || prm.id;
  if (!id || !tokenMP_()) return;
  var pg = consultarPagamentoMP_(id);   // sempre confere direto no Mercado Pago (o aviso em si não é confiável)
  if (pg && pg.status === 'approved' && pg.external_reference) marcarSinalPago_(pg.external_reference, pg.transaction_amount, pg.date_approved);
}
function consultarPagamentoMP_(id) {
  var r = UrlFetchApp.fetch('https://api.mercadopago.com/v1/payments/' + encodeURIComponent(id), {
    muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tokenMP_() } });
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
}
function pagamentoAprovadoDe_(codigo) {
  var r = UrlFetchApp.fetch('https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&external_reference=' + encodeURIComponent(codigo), {
    muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tokenMP_() } });
  if (r.getResponseCode() !== 200) return null;
  var lista = (JSON.parse(r.getContentText()).results) || [];
  for (var i = 0; i < lista.length; i++) if (lista[i].status === 'approved') return lista[i];
  return null;
}

// Marca todas as linhas da reserva como "Sinal pago" (ou "Pago", se pagou o total)
function marcarSinalPago_(codigo, valor, quando) {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 2) return false;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues();
    var total = 0, achou = false;
    dados.forEach(function (l) { if (l[1] === codigo && /^Contratante/.test(l[6])) total = numero_(l[21]); });
    var novo = valor && total && Number(valor) >= total - 0.01 ? 'Pago' : 'Sinal pago';
    var dataPg = quando ? new Date(quando) : new Date();
    dados.forEach(function (l, i) {
      if (l[1] !== codigo) return;
      achou = true;
      if (l[2] === 'Aguardando sinal' || l[2] === 'Prazo vencido') {
        if (l[2] === 'Prazo vencido') sh.getRange(i + 2, 24).setValue(String(l[23] || '') + ' [pagou depois do prazo: conferir se ainda há vaga]');
        sh.getRange(i + 2, 3).setValue(novo);
      }
      if (/^Contratante/.test(l[6])) sh.getRange(i + 2, COL_PAGOEM).setValue(dataPg).setNumberFormat('dd/mm/yyyy hh:mm');
    });
    if (achou) confirmarReserva_(sh, codigo, novo);
    return achou;
  } finally { lock.releaseLock(); }
}

// Confere reservas aguardando sinal: pagamento aprovado vira "Sinal pago"; prazo vencido libera a vaga.
function conferirPagamentos(silencioso) {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  var res = { pagos: [], vencidos: [] };
  if (!sh || sh.getLastRow() < 2) return res;
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues();
  var agora = new Date(), temMP = !!tokenMP_();
  dados.forEach(function (l, i) {
    if (!/^Contratante/.test(l[6]) || l[2] !== 'Aguardando sinal') return;
    var codigo = l[1];
    if (temMP) {
      var pg = pagamentoAprovadoDe_(codigo);
      if (pg) { marcarSinalPago_(codigo, pg.transaction_amount, pg.date_approved); res.pagos.push(codigo); return; }
    }
    var prazo = l[COL_PRAZO - 1];
    if (!CRM_CUIDA_DOS_PRAZOS && LIBERAR_VAGA_AO_VENCER && prazo instanceof Date && prazo < agora) {
      dados.forEach(function (o, k) { if (o[1] === codigo && o[2] === 'Aguardando sinal') sh.getRange(k + 2, 3).setValue('Prazo vencido'); });
      res.vencidos.push(codigo);
    }
  });
  // QUITAÇÃO: só pagou o sinal e passou do prazo de quitação → cancela e libera a vaga
  res.cancelados = [];
  try { garantirColunasReservas_(); migrarPrazosQuitacao_(sh); if (!CRM_CUIDA_DOS_PRAZOS) res.cancelados = cancelarNaoQuitadas_(sh, agora); } catch (e) { /* tenta de novo na próxima conferência */ }
  try { res.comprovantes = sincronizarComprovantesPasta_(); } catch (e) { Logger.log('comprovantes: ' + e); }
  try { lerComprovantesPendentes_(sh); } catch (e) { Logger.log('leitura de comprovantes: ' + e); }
  try { res.contratos = sincronizarContratosPasta_(sh); } catch (e) { Logger.log('contratos da pasta: ' + e); }
  try { comprovanteNosAcompanhantes_(sh); contratosSoComSinal_(sh); } catch (e) { Logger.log('comprovantes: ' + e); }
  if (res.vencidos.length || res.pagos.length || res.cancelados.length) limparCacheAgenda_();
  return res;
}
// prazo para quitar: DIAS_ANTES_QUITAR dias antes da viagem (fim do dia)
function inicioViagem_(data) {
  if (data instanceof Date) data = Utilities.formatDate(data, 'America/Sao_Paulo', 'dd/MM');
  var t = String(data || ''), mm = t.match(/\d{1,2}\/\d{1,2}/g);
  if (!mm) return null;
  var p = /(\d{1,2})/.exec(t), dia = +p[1], mes = +mm[0].split('/')[1];
  if (/^\s*\d{1,2}\/\d{1,2}/.test(t)) { dia = +mm[0].split('/')[0]; }
  var d = new Date(AUT_.anoDe(dia, mes), mes - 1, dia, 0, 0, 0);
  var f = AUT_.fimDe(t);
  if (f && d > f) d.setFullYear(d.getFullYear() - 1);
  return d;
}
function prazoQuitacao_(base, dataViagem) {
  var ini = inicioViagem_(dataViagem);
  if (!ini) return null;
  var lim = new Date(ini.getTime() - DIAS_ANTES_QUITAR * 86400000); lim.setHours(23, 59, 0, 0);
  if (lim <= base) {
    // reservou já dentro do prazo: tem alguns dias para quitar, sem passar da véspera da viagem
    lim = new Date(base.getTime() + DIAS_QUITAR_RESERVA_EM_CIMA * 86400000); lim.setHours(23, 59, 0, 0);
    var vespera = new Date(ini.getTime() - 86400000); vespera.setHours(23, 59, 0, 0);
    if (lim > vespera) lim = vespera;
  }
  return lim - base >= 86400000 ? lim : null;   // menos de 1 dia (sinal pago na véspera): sem cancelamento automático
}
// a regra mudou de "10 dias depois do sinal" para "10 dias antes da viagem": recalcula uma vez as reservas com sinal pago
function migrarPrazosQuitacao_(sh) {
  var pr = PropertiesService.getScriptProperties();
  if (pr.getProperty('QUITACAO_REGRA') === 'antes-da-viagem') return;
  var dados = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), CAB_RESERVAS.length).getValues();
  dados.forEach(function (l, i) {
    if (!/^Contratante/.test(l[6]) || l[2] !== 'Sinal pago') return;
    var lim = prazoQuitacao_(new Date(), l[5]);
    sh.getRange(i + 2, COL_QUITAR).setValue(lim || 'no embarque').setNumberFormat('dd/mm/yyyy');
  });
  pr.setProperty('QUITACAO_REGRA', 'antes-da-viagem');
}
function cancelarNaoQuitadas_(sh, agora) {
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues(), out = [];
  dados.forEach(function (l, i) {
    if (!/^Contratante/.test(l[6]) || l[2] !== 'Sinal pago') return;
    var lim = l[COL_QUITAR - 1];
    if (!(lim instanceof Date)) {
      // reserva antiga (de antes desta regra): o prazo começa a contar de hoje
      lim = prazoQuitacao_(agora, l[5]);
      if (lim) sh.getRange(i + 2, COL_QUITAR).setValue(lim).setNumberFormat('dd/mm/yyyy');
      else sh.getRange(i + 2, COL_QUITAR).setValue('no embarque');
      return;
    }
    if (lim > agora) return;
    var codigo = l[1], quando = Utilities.formatDate(agora, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
    dados.forEach(function (o, k) {
      if (o[1] !== codigo || ['Sinal pago', 'Aguardando sinal', 'Prazo vencido'].indexOf(o[2]) < 0) return;
      sh.getRange(k + 2, 3).setValue('Cancelada').setNote('Cancelada sozinha em ' + quando + ': o restante não foi quitado até ' +
        Utilities.formatDate(lim, 'America/Sao_Paulo', 'dd/MM/yyyy') + '. A vaga voltou para o site. Se o cliente pagou, mude para "Pago".');
    });
    sh.getRange(i + 2, 24).setValue(String(l[23] || '') + ' [Cancelada sozinha em ' + quando + ': não quitou até ' + Utilities.formatDate(lim, 'America/Sao_Paulo', 'dd/MM') + ']');
    // link para avisar o cliente no WhatsApp
    var tel = telWa_(l[12]), primeiro = String(l[7]).trim().split(/\s+/)[0];
    if (tel) {
      var msg = 'Olá, ' + primeiro + '! Aqui é da ' + NOME_AGENCIA + '. A sua reserva ' + codigo + ' (' + l[4] + ', ' + l[5] + ') foi cancelada porque o restante não foi pago até ' +
        Utilities.formatDate(lim, 'America/Sao_Paulo', 'dd/MM') + ', como combinado no contrato. Se quiser conversar sobre isso, é só responder aqui.';
      sh.getRange(i + 2, COL_CONFIRMA).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Avisar o cliente do cancelamento')
        .setLinkUrl('https://wa.me/' + tel + '?text=' + encodeURIComponent(msg)).build());
    }
    out.push(codigo);
  });
  if (out.length) {
    try { atualizarGrupos_(); } catch (e) {}
    try { atualizarPainelContratos_(); } catch (e) {}
  }
  return out;
}
function conferirPagamentosMenu() {
  var r = conferirPagamentos(false);
  SpreadsheetApp.getUi().alert((tokenMP_() ? 'Sinais pagos agora: ' + (r.pagos.join(', ') || 'nenhum') + '\n' : '') +
    'Prazos vencidos (vaga liberada): ' + (r.vencidos.join(', ') || 'nenhum') + '\n' +
    'Canceladas por falta de quitação: ' + ((r.cancelados || []).join(', ') || 'nenhuma'));
}
function conferirPagamentosAgendado() { try { removerDuplicadas_(); } catch (e) { Logger.log('duplicadas: ' + e); } try { agruparReservas_(); } catch (e) { Logger.log('agrupar: ' + e); } conferirPagamentos(true); try { desativarViagensPassadas_(false); } catch (e) { /* segue */ } try { atualizarGrupos_(); } catch (e) { /* segue */ } try { atualizarPainelContratos_(); } catch (e) { /* segue */ } }
function ativarConferenciaPagamentos() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'conferirPagamentosAgendado') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('conferirPagamentosAgendado').timeBased().everyMinutes(10).create();
  SpreadsheetApp.getUi().alert('Pronto! A cada 10 minutos a planilha confere os prazos do sinal e libera as vagas das reservas com prazo vencido.');
}
function configurarMercadoPago() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Ligar Mercado Pago',
    'Cole o Access Token de PRODUÇÃO (Mercado Pago › Seu negócio › Configurações › Credenciais).\nEle fica guardado em segredo no projeto, fora da planilha. Para desligar, deixe em branco.',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var t = r.getResponseText().trim(), props = PropertiesService.getScriptProperties();
  if (!t) { props.deleteProperty('MP_ACCESS_TOKEN'); ui.alert('Mercado Pago desligado. As reservas continuam com prazo do sinal, sem link automático.'); return; }
  props.setProperty('MP_ACCESS_TOKEN', t);
  var teste = UrlFetchApp.fetch('https://api.mercadopago.com/users/me', { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + t } });
  ui.alert(teste.getResponseCode() === 200 ? 'Mercado Pago ligado! Cada nova reserva recebe um link de pagamento do sinal, que vence no prazo de ' + PRAZO_SINAL_HORAS + ' horas.'
    : 'O Mercado Pago não aceitou esse token (código ' + teste.getResponseCode() + '). Confira se é o Access Token de produção.');
}

// Situação de uma reserva para o contador do site (só status, prazo e link: nenhum dado pessoal)
function statusDaReserva_(codigo) {
  if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo)) return { ok: false };
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 2) return { ok: false };
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues(), l = null;
  for (var i = 0; i < dados.length; i++) if (dados[i][1] === codigo && /^Contratante/.test(dados[i][6])) { l = dados[i]; break; }
  if (!l) return { ok: false };
  // confere no banco no máximo a cada 30 segundos por reserva
  if (l[2] === 'Aguardando sinal' && tokenMP_()) {
    var cache = CacheService.getScriptCache(), chave = 'st-' + codigo;
    if (!cache.get(chave)) {
      cache.put(chave, '1', 30);
      var pg = pagamentoAprovadoDe_(codigo);
      if (pg) { marcarSinalPago_(codigo, pg.transaction_amount, pg.date_approved); l[2] = 'Sinal pago'; }
    }
  }
  var prazo = l[COL_PRAZO - 1];
  return { ok: true, codigo: codigo, status: l[2], prazo: prazo instanceof Date ? prazo.toISOString() : '', link: l[COL_LINKPAG - 1] || '' };
}

// ======================================================================
// CONFIRMAÇÃO MANUAL: o cliente manda o comprovante no WhatsApp e o gestor muda o status
// ======================================================================
// Gatilho simples do Google (funciona sozinho, sem instalar): ao mudar o Status de uma linha,
//  - "Sinal pago" ou "Pago": confirma a reserva inteira, registra a data e prepara a mensagem de confirmação;
//  - qualquer status na linha do contratante vale para todos os passageiros da reserva.
function onEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (sh.getName() === ABA_AGENDA || sh.getName() === ABA_RESERVAS) limparCacheAgenda_();
  if (sh.getName() === ABA_AGENDA) { try { aoEditarAgenda_(sh, e.range); } catch (er) { /* segue */ } return; }
  if (sh.getName() === ABA_PAINEL) { try { aoEditarPainel_(sh, e.range); } catch (er) { SpreadsheetApp.getActive().toast('Não deu para aplicar: ' + er.message, 'Bora Ali', 6); } return; }
  if (sh.getName() === ABA_RESERVAS && e.range.getColumn() <= COL_PAGAR && e.range.getLastColumn() >= COL_CONTRATO && e.range.getRow() > 1) {
    try { atualizarPainelContratos_(); } catch (er) { /* segue */ }
  }
  if (sh.getName() !== ABA_RESERVAS || e.range.getColumn() > 3 || e.range.getLastColumn() < 3) return;
  var r0 = Math.max(2, e.range.getRow()), r1 = e.range.getLastRow();
  if (r1 < 2) return;
  var linhas = sh.getRange(r0, 1, r1 - r0 + 1, 7).getValues();
  var feitos = {};
  linhas.forEach(function (l) {
    var codigo = l[1], status = l[2];
    if (!codigo || feitos[codigo] || STATUS.indexOf(status) < 0) return;
    if (status === 'Sinal pago' || status === 'Pago' || /^Contratante/.test(l[6])) {
      feitos[codigo] = 1;
      aplicarStatusNaReserva_(sh, codigo, status);
    }
  });
  var cods = Object.keys(feitos);
  if (cods.length) SpreadsheetApp.getActive().toast(cods.map(function (c) { return c; }).join(', ') +
    (/^(Sinal pago|Pago)$/.test(linhas[0][2]) ? ': reserva confirmada. A mensagem para o cliente está na coluna "Confirmação ao cliente".' : ': status aplicado a todos os passageiros.'), 'Bora Ali', 6);
}

function aplicarStatusNaReserva_(sh, codigo, status) {
  garantirColunasReservas_();
  var n = sh.getLastRow() - 1;
  var dados = sh.getRange(2, 1, n, CAB_RESERVAS.length).getValues();
  var pago = status === 'Sinal pago' || status === 'Pago';
  dados.forEach(function (l, i) {
    if (l[1] !== codigo) return;
    // pagamento confirmado não "ressuscita" passageiro cancelado à parte
    if (l[2] !== status && !(pago && l[2] === 'Cancelada' && !/^Contratante/.test(l[6]))) sh.getRange(i + 2, 3).setValue(status);
    if (pago && /^Contratante/.test(l[6])) {
      if (!l[COL_PAGOEM - 1]) sh.getRange(i + 2, COL_PAGOEM).setValue(new Date()).setNumberFormat('dd/mm/yyyy hh:mm');
      if (status === 'Sinal pago' && !(l[COL_QUITAR - 1] instanceof Date)) {
        var lim = prazoQuitacao_(l[COL_PAGOEM - 1] instanceof Date ? l[COL_PAGOEM - 1] : new Date(), l[5]);
        if (lim) sh.getRange(i + 2, COL_QUITAR).setValue(lim).setNumberFormat('dd/mm/yyyy');
      }
      if (status === 'Pago') sh.getRange(i + 2, COL_QUITAR).setValue('Quitado');
      if (l[2] === 'Prazo vencido') sh.getRange(i + 2, 24).setValue(String(l[23] || '') + ' [pago depois do prazo: conferir se ainda há vaga]');
    }
  });
  if (pago) confirmarReserva_(sh, codigo, status);
  try { atualizarGrupos_(); } catch (e) { /* a aba de grupos se atualiza na próxima conferência */ }
  try { atualizarPainelContratos_(); } catch (e) { /* a aba de contratos se atualiza na próxima conferência */ }
}

// Prepara, na linha do contratante, o link do WhatsApp com a confirmação da reserva para o cliente
function confirmarReserva_(sh, codigo, status) {
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues();
  var c = null, nomes = [], linhaC = 0;
  dados.forEach(function (l, i) {
    if (l[1] !== codigo || l[2] === 'Cancelada') return;
    if (/^Contratante/.test(l[6])) { c = l; linhaC = i + 2; }
    nomes.push(l[7]);
  });
  if (!c) return;
  var tel = String(c[12]).replace(/\D/g, '');
  if (tel.length >= 10 && tel.length <= 11) tel = '55' + tel;
  var primeiro = String(c[7]).trim().split(/\s+/)[0];
  var texto = 'Olá, ' + primeiro + '! Aqui é da ' + NOME_AGENCIA + ' 💙🧡\n\n' +
    (status === 'Pago' ? 'Recebemos o pagamento total' : 'Recebemos o seu sinal') + ' e a sua *reserva está confirmada!* ✅\n\n' +
    '*Código:* ' + codigo + '\n*Destino:* ' + c[4] + '\n*Data:* ' + c[5] + '\n*Embarque:* ' + c[15] + '\n*Passageiros:* ' + nomes.join(', ') +
    (status === 'Pago' ? '' : '\n\nO restante (' + brl_(numero_(c[21]) - numero_(c[22])) + ') deve ser pago antes do passeio.') +
    '\nO horário de embarque chega por aqui antes da viagem. Qualquer dúvida, é só chamar!';
  // contrato: link exclusivo desta reserva para ler e assinar
  var assinado = String(c[COL_CT_EM - 1] || '').trim();
  if (!assinado) {
    var linkCt = linkContrato_(codigo);
    texto += '\n\n📝 *Contrato da viagem:* para concluir, leia e assine o contrato pelo link abaixo (leva 1 minuto, dá para assinar com o dedo):\n' + linkCt;
    sh.getRange(linhaC, COL_CONTRATO).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Aguardando assinatura').setLinkUrl(linkCt).build());
  }
  var url = 'https://wa.me/' + tel + '?text=' + encodeURIComponent(texto);
  sh.getRange(linhaC, COL_CONFIRMA).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Enviar confirmação no WhatsApp').setLinkUrl(url).build());
  try { SpreadsheetApp.getActive().toast('✓ ' + (status === 'Pago' ? 'Pagamento total' : 'Sinal pago') + ': ' + codigo + ' · ' + c[7] + ' · ' + c[4] + '. Veja o próximo passo na aba "Contratos e comprovantes".', 'Bora Ali', 8); } catch (e) { /* sem tela aberta */ }
}

// ======================================================================
// ANIVERSARIANTES DO MÊS: desconto especial, condições combinadas no WhatsApp
// ======================================================================
// "02/02/1985" + data da viagem "24/01" -> texto da coluna "Aniversariante do mês" da reserva
function niverTxt_(nasc, dataViagem) {
  var n = /^(\d{1,2})\/(\d{1,2})\//.exec(String(nasc || '')), d = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(String(dataViagem || ''));
  if (!n || !d || +n[2] !== +d[2]) return '';
  return 'Sim (' + ('0' + n[1]).slice(-2) + '/' + ('0' + n[2]).slice(-2) + '): ' + DESCONTO_ANIVERSARIO + ' de desconto já aplicado no site';
}

// Monta a aba "Aniversariantes" com quem faz aniversário no mês (a partir dos cadastros das reservas)
function atualizarAniversariantes(silencioso) {
  var ss = SpreadsheetApp.getActive(), res = ss.getSheetByName(ABA_RESERVAS);
  if (!res || res.getLastRow() < 2) { if (silencioso !== true) SpreadsheetApp.getUi().alert('Ainda não há reservas.'); return; }
  var hoje = new Date(), mes = hoje.getMonth() + 1, ano = hoje.getFullYear();
  if (silencioso !== true) {
    var ui = SpreadsheetApp.getUi();
    var r = ui.prompt('Aniversariantes do mês', 'Qual mês? (1 a 12, vazio = mês atual: ' + mes + ')', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;
    var m = parseInt(r.getResponseText(), 10);
    if (m >= 1 && m <= 12) { if (m < mes) ano++; mes = m; }
  }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var txt = res.getRange(2, 1, res.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues();
  var contrat = {};
  txt.forEach(function (l) { if (/^Contratante/.test(l[6])) contrat[l[1]] = { nome: l[7], tel: l[12], novidades: l[25] }; });
  // uma linha por pessoa (CPF), com a reserva mais recente
  var pessoas = {};
  txt.forEach(function (l) {
    var n = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(l[10]).trim());
    if (!n || +n[2] !== mes) return;
    var chave = String(l[9]).replace(/\D/g, '') || 'nome:' + String(l[7]).toLowerCase();
    var p = pessoas[chave] || (pessoas[chave] = { nome: l[7], cpf: l[9], dia: +n[1], anoNasc: +n[3], viagens: 0, ultimo: '', tel: '', contato: '', novidades: '' });
    if (l[2] !== 'Cancelada' && l[2] !== 'Prazo vencido') { p.viagens++; p.ultimo = l[4]; }
    if (/^Contratante/.test(l[6])) { p.tel = l[12]; p.contato = 'próprio'; p.novidades = l[25]; p.email = l[13]; }
    else if (!p.tel) { var d = contrat[l[1]] || {}; p.tel = d.tel || ''; p.contato = 'via ' + (d.nome || 'contratante'); p.novidades = d.novidades || ''; }
  });
  // viagens da agenda no mês do aniversário (para sugerir na mensagem)
  var noMes = lerAgenda_().filter(function (v) { var d = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(v.data); return d && +d[2] === mes; });
  // guarda o que o gestor já marcou ("Desconto usado") e as anotações, para não perder ao atualizar
  var sh = ss.getSheetByName(ABA_ANIVERSARIANTES), antes = {};
  if (sh && sh.getLastRow() > 4) sh.getRange(5, 1, sh.getLastRow() - 4, 11).getValues().forEach(function (l) { antes[String(l[1]).replace(/\D/g, '') + '|' + l[10]] = { usado: l[8], obs: l[9] }; });
  var ref = ano + '-' + ('0' + mes).slice(-2);
  var desconto = DESCONTO_ANIVERSARIO || 'um desconto especial';
  var saida = Object.keys(pessoas).map(function (k) {
    var p = pessoas[k], primeiro = String(p.nome).split(' ')[0], tel = String(p.tel).replace(/\D/g, '');
    var sug = noMes.slice(0, 3).map(function (v) { return v.destino + ' (' + v.data + ')'; });
    var msg = 'Feliz aniversário, ' + primeiro + '! 🎂🎉 Aqui é da ' + NOME_AGENCIA + '.\n\nNo mês do seu aniversário você tem *' + desconto + '* nas nossas excursões!' +
      (sug.length ? ' Que tal comemorar viajando? Em ' + MESES[mes - 1] + ' tem ' + sug.join(', ') + '.' : '') +
      '\n\nResponda esta mensagem que a gente te passa as condições. 💙🧡';
    var podeEnviar = p.contato === 'próprio' && p.novidades === 'Sim' && tel.length >= 10;
    var acao = podeEnviar ? SpreadsheetApp.newRichTextValue().setText('Enviar parabéns + desconto').setLinkUrl('https://wa.me/55' + tel + '?text=' + encodeURIComponent(msg)).build()
      : SpreadsheetApp.newRichTextValue().setText(p.contato !== 'próprio' ? 'Falar com o contratante (' + p.contato.replace('via ', '') + ')' : 'Sem autorização para novidades').build();
    var a = antes[String(p.cpf).replace(/\D/g, '') + '|' + ref] || {};
    return { dia: p.dia, linha: [p.nome, p.cpf, ('0' + p.dia).slice(-2) + '/' + ('0' + mes).slice(-2), ano - p.anoNasc,
      p.tel + (p.contato && p.contato !== 'próprio' ? ' (' + p.contato + ')' : ''), p.viagens, p.ultimo || '—', p.novidades || 'Não informado',
      a.usado === true, a.obs || '', ref], acao: acao };
  }).sort(function (x, y) { return x.dia - y.dia; });

  sh = sh || ss.insertSheet(ABA_ANIVERSARIANTES, 2);
  sh.clear();
  var cab = ['Nome completo', 'CPF', 'Aniversário', 'Faz (anos)', 'Telefone', 'Viagens', 'Último destino', 'Aceita novidades', 'Desconto usado', 'Condições combinadas', 'Mês', 'Ação'];
  sh.getRange('A1').setValue('Aniversariantes de ' + MESES[mes - 1] + ' 🎂').setFontSize(16).setFontWeight('bold').setFontColor('#0A4D8C');
  sh.getRange('A2').setValue(saida.length + ' aniversariante(s). Desconto de aniversário com condições combinadas no WhatsApp. Marque "Desconto usado" quando o cliente aproveitar.' +
    (DESCONTO_ANIVERSARIO ? ' Desconto: ' + DESCONTO_ANIVERSARIO + '.' : '')).setFontColor('#33445A');
  sh.getRange(4, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#F47B20').setFontColor('#06284D');
  if (saida.length) {
    sh.getRange(5, 1, saida.length, 11).setValues(saida.map(function (x) { return x.linha.map(function (v, j) { return j === 8 ? v : limpa_(v); }); }));
    sh.getRange(5, 9, saida.length, 1).insertCheckboxes();
    sh.getRange(5, 9, saida.length, 1).setValues(saida.map(function (x) { return [x.linha[8]]; }));
    sh.getRange(5, 12, saida.length, 1).setRichTextValues(saida.map(function (x) { return [x.acao]; }));
    var dia = hoje.getDate(), mesHoje = hoje.getMonth() + 1;
    saida.forEach(function (x, i) { if (mesHoje === mes && x.dia === dia) sh.getRange(5 + i, 1, 1, cab.length).setBackground('#FFE8D6'); });
  }
  sh.hideColumns(11);
  sh.setFrozenRows(4); sh.setColumnWidths(1, cab.length, 130); sh.setColumnWidth(1, 220); sh.setColumnWidth(10, 220); sh.setColumnWidth(12, 230);
  if (silencioso !== true) { ss.setActiveSheet(sh); ss.toast(saida.length + ' aniversariante(s) em ' + MESES[mes - 1] + '.', 'Bora Ali', 5); }
}

// ======================================================================
// CORES POR SITUAÇÃO: cada linha da aba Reservas muda de cor sozinha conforme o Status
// ======================================================================
var CORES_STATUS = {
  'Aguardando sinal': { linha: '#FFF6DB', status: '#FFE08A', texto: '#7A4B00' },
  'Sinal pago':       { linha: '#E4F0FD', status: '#A9CFF7', texto: '#0A3D6E' },
  'Pago':             { linha: '#E4F6EA', status: '#93D8A8', texto: '#14532D' },
  'Prazo vencido':    { linha: '#FDE6E3', status: '#F4A99F', texto: '#7F1D1D' },
  'Cancelada':        { linha: '#EFEFEF', status: '#C9C9C9', texto: '#555555' }
};
function aplicarCoresStatus_(sh) {
  var n = Math.max(sh.getMaxRows() - 1, 1), cols = CAB_RESERVAS.length;
  var linhas = sh.getRange(2, 1, n, cols), status = sh.getRange(2, 3, n, 1);
  var nome = sh.getRange(2, 8, n, 1), aut = sh.getRange(2, COL_AUT, n, 1);
  var R = function () { return SpreadsheetApp.newConditionalFormatRule(); };
  var regras = [];
  // 1) a célula do Status, em destaque
  Object.keys(CORES_STATUS).forEach(function (st) {
    var c = CORES_STATUS[st];
    regras.push(R().whenTextEqualTo(st).setBackground(c.status).setFontColor(c.texto).setBold(true).setRanges([status]).build());
  });
  // 2) menor de idade: nome e autorização em laranja
  regras.push(R().whenFormulaSatisfied('=$AB2<>""').setBackground(COR_MENOR).setFontColor('#7A3608').setBold(true).setRanges([nome, aut]).build());
  // 3) comprovante anexado no site (fórmulas sem vírgula/TRUE: funcionam com a planilha em português): verde quando o Pix foi conferido; a linha fica amarela até conferir
  var comp = sh.getRange(2, COL_COMPROV, n, 1);
  regras.push(R().whenFormulaSatisfied('=($AU2<>"")*($AV2*1=1)').setBackground('#93D8A8').setFontColor('#14532D').setBold(true).setRanges([comp]).build());
  regras.push(R().whenFormulaSatisfied('=($AU2<>"")*($AV2*1<>1)').setBackground('#FFD966').setFontColor('#5C3B00').setBold(true).setRanges([comp]).build());
  regras.push(R().whenFormulaSatisfied('=($AU2<>"")*($AV2*1<>1)*($C2="Sinal pago")').setBackground('#FFF3C4').setRanges([linhas]).build());
  // 4) a linha inteira na cor da situação
  Object.keys(CORES_STATUS).forEach(function (st) {
    var c = CORES_STATUS[st], r = R().whenFormulaSatisfied('=$C2="' + st + '"').setBackground(c.linha).setRanges([linhas]);
    if (st === 'Cancelada') r = r.setFontColor('#8A8A8A');
    regras.push(r.build());
  });
  sh.setConditionalFormatRules(regras);
}
function aplicarCoresStatus() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh) { SpreadsheetApp.getUi().alert('Ainda não existe a aba Reservas.'); return; }
  // tira cores antigas pintadas à mão pelo script (as novas são automáticas)
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).setBackground(null);
  aplicarCoresStatus_(sh);
  SpreadsheetApp.getActive().toast('Cores aplicadas: amarelo = aguardando sinal, azul = sinal pago, verde = pago, vermelho = prazo vencido, cinza = cancelada. Menores ficam em laranja no nome.', 'Bora Ali', 8);
}


// =====================================================================
// AGENDA DO SITE: viagens, vagas, local, fotos e regras de criança
// =====================================================================
function normCab_(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function colLetra_(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

// { chave: nº da coluna } lendo o cabeçalho (aceita colunas fora de ordem)
function mapaAgenda_(a) {
  var cab = a.getRange(1, 1, 1, Math.max(1, a.getLastColumn())).getDisplayValues()[0].map(normCab_);
  var m = {};
  CAB_AGENDA.forEach(function (k) { var i = cab.indexOf(normCab_(k)); if (i >= 0) m[k] = i + 1; });
  AGENDA_EXTRAS.forEach(function (c) { var i = cab.indexOf(normCab_(c.h)); if (i >= 0) m[c.k] = i + 1; });
  return m;
}

// Cria as colunas que faltam, notas, listas de escolha, contas de vagas e cores. Pode rodar quantas vezes quiser.
function prepararAbaAgenda_(a) {
  if (!a) return;
  if (a.getLastRow() === 0) a.appendRow(CAB_AGENDA);
  // remove colunas de conta que ficaram com erro (versões antigas da fórmula)
  var nc0 = a.getLastColumn(), cabF = a.getRange(1, 1, 1, nc0).getFormulas()[0], cabV = a.getRange(1, 1, 1, nc0).getDisplayValues()[0];
  for (var c0 = nc0; c0 >= 1; c0--) {
    if (/^=\{"(reservadas|restantes)"/.test(cabF[c0 - 1]) && /^#/.test(cabV[c0 - 1])) a.deleteColumn(c0);
  }
  var m = mapaAgenda_(a);
  CAB_AGENDA.forEach(function (k) { if (!m[k]) { a.getRange(1, a.getLastColumn() + 1).setValue(k); } });
  AGENDA_EXTRAS.forEach(function (c) { if (!m[c.k]) a.getRange(1, a.getLastColumn() + 1).setValue(c.h); });
  m = mapaAgenda_(a);
  var ultima = a.getLastColumn();
  a.setFrozenRows(1);
  a.getRange(1, 1, 1, ultima).setFontWeight('bold').setBackground('#F47B20').setFontColor('#06284D').setWrap(true).setVerticalAlignment('middle');
  // grupos de colunas com cores diferentes, para achar tudo mais rápido
  [[['valor', 'vagas'], '#1E8E5A'], [['local', 'embarques'], '#0F7C8C'], [['gratis', 'valoresCrianca', 'avisoCrianca'], '#BE185D'],
   [['foto1', 'foto2', 'foto3', 'foto4', 'foto5', 'pastaFotos', 'descricao'], '#5B3FA0'], [['inclusos', 'naoInclusos', 'grupoMinimo', 'quitacao'], '#06284D']].forEach(function (g) {
    g[0].forEach(function (k) { if (m[k]) a.getRange(1, m[k]).setBackground(g[1]).setFontColor('#FFFFFF'); });
  });
  a.setRowHeight(1, 42);
  AGENDA_EXTRAS.forEach(function (c) {
    var cel = a.getRange(1, m[c.k]);
    if (c.nota) cel.setNote(c.nota);
    if (c.calc) cel.setBackground('#0A4D8C').setFontColor('#FFFFFF');
  });
  // semente das colunas extras (só onde estiver tudo vazio, na 1ª vez)
  var n = Math.max(0, a.getLastRow() - 1);
  if (n) {
    var ids = a.getRange(2, m.id, n, 1).getDisplayValues();
    ['local', 'embarques', 'gratis', 'valoresCrianca', 'avisoCrianca'].forEach(function (k, j) {
      var faixa = a.getRange(2, m[k], n, 1), vals = faixa.getValues(), mudou = false;
      if (vals.some(function (r) { return r[0] !== ''; })) return;
      ids.forEach(function (r, i) { var e = AGENDA_EXTRAS_INICIAL[r[0]]; if (e && e[j] !== undefined && e[j] !== '') { vals[i][0] = e[j]; mudou = true; } });
      if (mudou) faixa.setValues(vals);
    });
  }
  // listas de escolha e números
  var linhas = a.getMaxRows() - 1;
  a.getRange(2, m.categoria, linhas, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(CATEGORIAS_AGENDA, true).setAllowInvalid(false).setHelpText('fds, praia, parques, natureza ou passeios').build());
  a.getRange(2, m.ativo, linhas, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['sim', 'não'], true).setAllowInvalid(false).build());
  [['vagas', 'Total de lugares no ônibus (ex.: 46). Vazio = não controlar vagas.'], ['gratis', 'Idade (ex.: 5)'], ['valor', 'Preço por pessoa (ex.: 199,99)']].forEach(function (x) {
    a.getRange(2, m[x[0]], linhas, 1).setDataValidation(SpreadsheetApp.newDataValidation()
      .requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).setHelpText(x[1]).build());
  });
  a.getRange(2, m.valor, linhas, 1).setNumberFormat('"R$ "#,##0.00');
  a.getRange(1, m.vagas).setNote('Total de lugares no ônibus (ex.: 46). O site mostra "Restam X vagas" e "Esgotado". Vazio = não controlar.');
  // contas: reservadas e restantes (fórmula única no cabeçalho, vale para todas as linhas)
  var A = colLetra_(m.id), V = colLetra_(m.vagas), R = colLetra_(m.reservadas);
  a.getRange(2, m.reservadas, linhas, 2).clearContent();
  a.getRange(1, m.reservadas).setFormula(fx_('={"reservadas";ARRAYFORMULA(IF(' + A + '2:' + A + '="","",COUNTIFS(' + ABA_RESERVAS + '!D:D,' + A + '2:' + A +
    ',' + ABA_RESERVAS + '!C:C,"<>Cancelada",' + ABA_RESERVAS + '!C:C,"<>Prazo vencido")))}'));
  a.getRange(1, m.restantes).setFormula(fx_('={"restantes";ARRAYFORMULA(IF((' + A + '2:' + A + '="")+(' + V + '2:' + V + '=""),"",' + V + '2:' + V + '-' + R + '2:' + R + '))}'));
  a.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) { if (p.getDescription() === 'Contas da agenda') p.remove(); });
  a.getRange(1, m.reservadas, a.getMaxRows(), 2).protect().setDescription('Contas da agenda').setWarningOnly(true);
  // cores: esgotado, poucas vagas, viagem escondida
  var tudo = a.getRange(2, 1, linhas, ultima), RS = colLetra_(m.restantes), AT = colLetra_(m.ativo);
  var fInat = '=$' + AT + '2="não"', fEsg = fx_('=AND($' + RS + '2<>"",$' + RS + '2<=0)'), fPoucas = fx_('=AND($' + RS + '2<>"",$' + RS + '2<=10)');
  var regras = a.getConditionalFormatRules().filter(function (r) {
    var c = r.getBooleanCondition(), f = c && c.getCriteriaValues()[0];
    return [fInat, fEsg, fPoucas, '=AND($' + RS + '2<>"",$' + RS + '2<=0)', '=AND($' + RS + '2<>"",$' + RS + '2<=10)'].indexOf(f) < 0;
  });
  // categoria em "etiqueta" colorida (vem antes, para aparecer mesmo nas linhas pintadas)
  var colCat = a.getRange(2, m.categoria, linhas, 1);
  regras = regras.filter(function (r) {
    var c = r.getBooleanCondition();
    return !(c && c.getCriteriaType() === SpreadsheetApp.BooleanCriteria.TEXT_EQ && CATEGORIAS_AGENDA.indexOf(String(c.getCriteriaValues()[0])) >= 0);
  });
  Object.keys(CORES_CATEGORIA).forEach(function (k) {
    regras.unshift(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k).setBackground(CORES_CATEGORIA[k][0])
      .setFontColor(CORES_CATEGORIA[k][1]).setBold(true).setRanges([colCat]).build());
  });
  regras.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(fInat).setBackground('#E6E6E6').setFontColor('#7A7A7A').setRanges([tudo]).build());
  regras.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(fEsg).setBackground('#FDE2E1').setRanges([tudo]).build());
  regras.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(fPoucas).setBackground('#FFF1E6').setRanges([tudo]).build());
  a.setConditionalFormatRules(regras);
  a.setColumnWidths(1, ultima, 130);
  for (var f = 1; f <= 5; f++) a.setColumnWidth(m['foto' + f], 180);
  if (m.pastaFotos) a.setColumnWidth(m.pastaFotos, 160);
  a.setColumnWidth(m.descricao, 260);
}
function arrumarAbaAgenda() {
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (!a) { SpreadsheetApp.getUi().alert('Rode "Preparar planilha (1ª vez)" primeiro.'); return; }
  prepararAbaAgenda_(a);
  try { organizarAgendaPorCategoria_(a); } catch (e) { /* segue */ }
  SpreadsheetApp.getUi().alert('Pronto! A aba Agenda tem as colunas de local, embarques, crianças, 5 fotos e descrição, ' +
    'listas de escolha, e as contas de "reservadas" e "restantes" por viagem.');
}

// lê todas as viagens ativas como objetos
// ---------- AGENDA: agora vem do CRM (tabela "viagens" no Supabase) ----------
// Com o banco ligado e viagens cadastradas no CRM, a agenda do site, as vagas, o contrato e o painel
// usam a agenda do CRM. Sem banco (ou CRM vazio/fora do ar), continua valendo a aba Agenda.
var URL_AGENDA_CRM = 'https://crm.boraaliexcursoes.com.br/pacotes';
var CHAVE_CACHE_AGENDA_CRM = 'agenda-crm';
function lerLinhasAgenda_(incluirInativas) {
  var crm = lerLinhasAgendaCrm_(incluirInativas);
  return crm || lerLinhasAgendaPlanilha_(incluirInativas);
}
function agendaVemDoCrm_() { return !!lerLinhasAgendaCrm_(true); }
var DIA_SEMANA_ = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
function dataIso_(iso) { var p = String(iso || '').split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)); }
function dataTextoCrm_(ida, volta) {
  var a = dataIso_(ida), d2 = function (n) { return ('0' + n).slice(-2); };
  var da = d2(a.getUTCDate()), ma = d2(a.getUTCMonth() + 1);
  if (!volta || volta === ida) return da + '/' + ma;
  var b = dataIso_(volta), db = d2(b.getUTCDate()), mb = d2(b.getUTCMonth() + 1);
  var umDia = Math.round((b - a) / 86400000) === 1;
  if (ma === mb) return da + (umDia ? ' e ' : ' a ') + db + '/' + mb;
  return da + '/' + ma + (umDia ? ' e ' : ' a ') + db + '/' + mb;
}
function textoFaixasCrm_(faixas) {
  return (faixas || []).map(function (f) {
    var idade = f.de === f.ate ? f.de + ' anos' : f.de + ' a ' + f.ate + ' anos';
    return idade + ': ' + (f.percentual != null ? f.percentual + '%' : String((+f.valor || 0).toFixed(2)).replace('.', ','));
  }).join('; ');
}
// null = não usar o CRM (sem banco, erro ou vazio); senão a lista no mesmo formato da aba Agenda
function lerLinhasAgendaCrm_(incluirInativas) {
  var k = chaveSupabase_();
  if (!k) return null;
  var cache = CacheService.getScriptCache(), bruto = cache.get(CHAVE_CACHE_AGENDA_CRM);
  if (!bruto) {
    try {
      var r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/viagens?select=*&order=data_ida', { muteHttpExceptions: true, headers: { apikey: k } });
      if (r.getResponseCode() !== 200) return null;
      bruto = r.getContentText();
      if (bruto.length < 95000) cache.put(CHAVE_CACHE_AGENDA_CRM, bruto, 120);
    } catch (e) { return null; }
  }
  var lista;
  try { lista = JSON.parse(bruto); } catch (e2) { return null; }
  if (!lista || !lista.length) return null;
  return lista.filter(function (v) { return incluirInativas || v.ativo; }).map(function (v) {
    var ida = v.data_ida, volta = v.data_volta;
    var dia = v.dia || (DIA_SEMANA_[dataIso_(ida).getUTCDay()] + (volta && volta !== ida ? ' a ' + DIA_SEMANA_[dataIso_(volta).getUTCDay()] : ''));
    return {
      linha: null, id: v.id, data: v.data_texto || dataTextoCrm_(ida, volta), dia: dia, destino: v.destino, categoria: v.categoria,
      valor: +v.valor || 0, obs: v.obs || '', selo: v.selo || '', mes: v.mes || MES_NOME_[dataIso_(ida).getUTCMonth()], cena: v.cena || '',
      vagas: v.vagas == null ? null : +v.vagas, ativo: v.ativo ? 'sim' : 'não',
      local: v.local || '', embarques: v.embarques || [],
      gratis: v.criancas_isenta_ate == null ? null : +v.criancas_isenta_ate, valoresCrianca: textoFaixasCrm_(v.criancas_faixas), avisoCrianca: v.criancas_aviso || '',
      fotos: (v.fotos || []).slice(0, 5), descricao: v.descricao || '',
      inclusos: v.inclusos || '', naoInclusos: v.nao_inclusos || '', grupoMinimo: v.grupo_minimo == null ? '' : String(v.grupo_minimo), quitacao: '',
      dataIda: ida, dataVolta: volta || ''
    };
  });
}
function avisoAgendaNoCrm_() {
  SpreadsheetApp.getUi().alert('A agenda agora é cadastrada no CRM', 'Datas, preços, vagas e fotos das viagens ficam no CRM, em "Agenda de viagens":\n' + URL_AGENDA_CRM +
    '\n\nA aba "Agenda (cópia do CRM)" mostra uma cópia, só para consulta.', SpreadsheetApp.getUi().ButtonSet.OK);
}
// cópia só de consulta da agenda do CRM numa aba própria (a aba Agenda antiga não é mexida)
var ABA_AGENDA_CRM = 'Agenda (cópia do CRM)';
function copiarAgendaDoCrm_() {
  var lista = lerLinhasAgendaCrm_(true);
  if (!lista) return 0;
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ABA_AGENDA_CRM) || ss.insertSheet(ABA_AGENDA_CRM);
  var cab = ['Código', 'Data', 'Dia', 'Destino', 'Categoria', 'Preço', 'Vagas', 'No site', 'Texto', 'Selo', 'Local', 'Criança grátis até', 'Valores de criança', 'Fotos'];
  var linhas = lista.map(function (v) {
    return [v.id, v.data, v.dia, v.destino, v.categoria, v.valor, v.vagas == null ? '' : v.vagas, v.ativo, v.obs, v.selo, v.local,
      v.gratis == null ? '' : v.gratis, v.valoresCrianca, v.fotos.length];
  });
  sh.clearContents();
  sh.getRange(1, 1).setValue('Cópia automática da agenda do CRM (atualiza a cada 10 minutos). Para mudar, use o CRM: ' + URL_AGENDA_CRM).setFontWeight('bold').setFontColor('#0A4D8C');
  sh.getRange(2, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#0A4D8C').setFontColor('#FFFFFF');
  if (linhas.length) {
    sh.getRange(3, 1, linhas.length, cab.length).setValues(linhas.map(function (l) { return l.map(limpa_); }));
    sh.getRange(3, 6, linhas.length, 1).setNumberFormat('R$ #,##0.00');
    sh.getRange(3, 2, linhas.length, 1).setNumberFormat('@');
  }
  try { sh.setFrozenRows(2); } catch (e) { /* segue */ }
  return linhas.length;
}
function lerLinhasAgendaPlanilha_(incluirInativas) {
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (!a || a.getLastRow() < 2) return [];
  var m = mapaAgenda_(a), nc = a.getLastColumn();
  var faixa = a.getRange(2, 1, a.getLastRow() - 1, nc), brutos = faixa.getValues(), txt = faixa.getDisplayValues();
  var out = [];
  txt.forEach(function (r, n) {
    var b = brutos[n];
    function T(k) { return m[k] ? String(r[m[k] - 1]).trim() : ''; }
    function B(k) { return m[k] ? b[m[k] - 1] : ''; }
    var ativo = T('ativo').toLowerCase();
    if (!T('id') || (!incluirInativas && (ativo === 'não' || ativo === 'nao'))) return;
    var fotos = [];
    for (var f = 1; f <= 5; f++) { var u = fotoUrl_(B('foto' + f) || T('foto' + f)); if (u) fotos.push(u); }
    out.push({
      linha: n + 2, id: T('id'), data: T('data'), dia: T('dia'), destino: T('destino'), categoria: T('categoria'),
      valor: numero_(B('valor')), obs: T('obs'), selo: T('selo'), mes: T('mes'), cena: T('cena'),
      vagas: B('vagas') === '' ? null : numero_(B('vagas')), ativo: ativo,
      local: T('local'), embarques: T('embarques').split(/\s*;\s*|\n+/).filter(String),
      gratis: B('gratis') === '' ? null : numero_(B('gratis')), valoresCrianca: T('valoresCrianca'), avisoCrianca: T('avisoCrianca'),
      fotos: fotos, descricao: T('descricao'),
      inclusos: T('inclusos'), naoInclusos: T('naoInclusos'), grupoMinimo: T('grupoMinimo'), quitacao: T('quitacao')
    });
  });
  return out;
}

// viagem cujo último dia já passou (some do site no dia seguinte)
function viagemJaPassou_(data) { var f = AUT_.fimDe(data); return !!f && f < new Date(); }
// Uma vez por dia: viagens que já aconteceram ficam com ativo = "não" na Agenda (o histórico continua lá)
function desativarViagensPassadas_(forcar) {
  if (agendaVemDoCrm_()) return 0;   // no CRM, viagem passada some do site pela data
  var p = PropertiesService.getScriptProperties(), hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
  if (!forcar && p.getProperty('AGENDA_LIMPA_EM') === hoje) return 0;
  p.setProperty('AGENDA_LIMPA_EM', hoje);
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (!a || a.getLastRow() < 2) return 0;
  var m = mapaAgenda_(a), n = 0;
  if (!m.ativo || !m.data) return 0;
  lerLinhasAgenda_(false).forEach(function (v) {
    if (viagemJaPassou_(v.data)) { a.getRange(v.linha, m.ativo).setValue('não'); n++; }
  });
  if (n) limparCacheAgenda_();
  return n;
}

// Valores de criança escritos do jeito que a agência escreve. Exemplos que funcionam:
// "5 a 8 = 199,99; 9 a 11 = 50%"   "De 5 a 8 anos = 199,99"   "5 a 8 anos 260,00, a partir de 9 anos valor normal"
// "5-8 = 850 9 anos = 899,99"      "5-8 = 1.100" (ou 1,100 = mil e cem)   "a partir de 5 anos = 150"
// Faixa com o mesmo preço do adulto (ou "valor normal") é ignorada: quem está fora das faixas paga o valor normal.
function valorBr_(t) {
  t = String(t).trim();
  var m = /^(\d{1,3}(?:[.,]\d{3})+)(?:,(\d{1,2}))?$/.exec(t);          // 1.100 · 1,100 · 1.100,00 = milhar
  if (m) return Number(m[1].replace(/[.,]/g, '') + (m[2] ? '.' + m[2] : ''));
  return numero_(t);
}
function faixasCrianca_(t, valorAdulto) {
  var out = [], txt = String(t || '').toLowerCase().replace(/r\$\s*/g, '');
  var re = /(a\s*partir\s*(?:de|dos?)?\s*)?(?:de\s+)?(\d{1,2})\s*(?:(?:a|até|ate|à|-)\s*(\d{1,2}))?\s*(?:anos?)?\s*(?:[=:]\s*|\s+)(\d{1,3}(?:[.,]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)\s*(%)?/g, m;
  while ((m = re.exec(txt))) {
    var de = +m[2], ate = m[3] != null ? +m[3] : (m[1] ? 17 : de);
    if (ate < de) { var x = de; de = ate; ate = x; }
    if (de > 17) continue;
    if (m[5]) { out.push({ de: de, ate: ate, percentual: Math.min(100, numero_(m[4])) }); continue; }
    var val = valorBr_(m[4]);
    if (valorAdulto && val >= valorAdulto) continue;              // "9 anos = 899,99" (= adulto): nada a fazer
    out.push({ de: de, ate: ate, valor: val });
  }
  return out;
}
// como o site entendeu as regras de criança de uma viagem (aparece num aviso ao editar a Agenda)
function resumoCriancas_(gratis, valores, valorAdulto) {
  var f = faixasCrianca_(valores, valorAdulto), partes = [];
  var g = gratis === '' || gratis == null ? (f.length ? null : 4) : +gratis;
  if (g != null) partes.push(g === 0 ? 'bebê (menos de 1 ano) não paga' : 'até ' + g + (g === 1 ? ' ano' : ' anos') + ' não paga');
  f.forEach(function (x) {
    partes.push((x.de === x.ate ? x.de + ' anos' : x.de + ' a ' + x.ate + ' anos') + ': ' + (x.percentual != null ? x.percentual + '% de desconto' : 'R$ ' + x.valor.toFixed(2).replace('.', ',')));
  });
  partes.push('demais: valor normal' + (valorAdulto ? ' (R$ ' + Number(valorAdulto).toFixed(2).replace('.', ',') + ')' : ''));
  var naoEntendi = String(valores || '').trim() && !f.length && !/normal|integral/i.test(valores);
  return (naoEntendi ? '⚠ Não entendi os "valores de criança" (' + valores + '). Escreva assim: 5 a 8 = 199,99; 9 a 11 = 50%.  Agora está: ' : '') + partes.join(' · ');
}

// o que vai para o site (sem dados pessoais)
function viagemParaSite_(v) {
  var o = { id: v.id, data: v.data, dia: v.dia, destino: v.destino, categoria: v.categoria, valor: v.valor, obs: v.obs, selo: v.selo,
    mes: v.mes, cena: v.cena, vagas: v.vagas, local: v.local, embarques: v.embarques, fotos: v.fotos, descricao: v.descricao };
  var faixas = faixasCrianca_(v.valoresCrianca, v.valor);
  if (v.gratis != null || faixas.length || v.avisoCrianca) o.criancas = { isentaAte: v.gratis, faixas: faixas, aviso: v.avisoCrianca };
  return o;
}

// link do Google Drive (ou link direto) -> endereço de imagem que o site consegue mostrar
function fotoUrl_(x) {
  if (x && typeof x === 'object') {
    try { x = (x.getUrl && x.getUrl()) || (x.getContentUrl && x.getContentUrl()) || ''; } catch (e) { x = ''; }
  }
  var t = String(x || '').trim();
  if (!t) return '';
  var id = (/\/file\/d\/([\w-]{20,})/.exec(t) || /[?&]id=([\w-]{20,})/.exec(t) || /googleusercontent\.com\/d\/([\w-]{20,})/.exec(t) || [])[1];
  if (/drive\.google\.com|docs\.google\.com|googleusercontent\.com\/d\//.test(t) && id) return 'https://lh3.googleusercontent.com/d/' + id + '=w1600';
  if (/^https:\/\/\S+$/i.test(t)) return t;
  return '';
}

// id sozinho: ao preencher data e destino numa linha nova
function slugId_(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
var MES_CURTO_ = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
var MES_NOME_ = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function novoIdViagem_(destino, data, existentes) {
  var d = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(String(data || ''));
  var base = slugId_(destino) + (d ? '-' + MES_CURTO_[(+d[2] - 1) % 12] + '-' + ('0' + d[1]).slice(-2) : '');
  var id = base, k = 2;
  while (existentes[id]) id = base + '-' + (k++);
  return id;
}
function aoEditarAgenda_(a, faixa) {
  if (faixa.getLastRow() < 2) return;
  var m = mapaAgenda_(a);
  if (!m.id || !m.destino || !m.data) return;
  var r0 = Math.max(2, faixa.getRow()), n = faixa.getLastRow() - r0 + 1;
  var nc = a.getLastColumn(), linhas = a.getRange(r0, 1, n, nc).getDisplayValues();
  var existentes = {};
  a.getRange(2, m.id, a.getLastRow() - 1, 1).getDisplayValues().forEach(function (r) { if (r[0]) existentes[r[0]] = 1; });
  linhas.forEach(function (r, i) {
    var lin = r0 + i, destino = r[m.destino - 1], data = r[m.data - 1];
    if (r[m.id - 1] || !destino || !data) return;
    var id = novoIdViagem_(destino, data, existentes);
    existentes[id] = 1;
    a.getRange(lin, m.id).setValue(id);
    if (m.ativo && !r[m.ativo - 1]) a.getRange(lin, m.ativo).setValue('sim');
    var d = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(data);
    if (m.mes && !r[m.mes - 1] && d) a.getRange(lin, m.mes).setValue(MES_NOME_[(+d[2] - 1) % 12]);
    SpreadsheetApp.getActive().toast('Viagem "' + destino + '" criada (id ' + id + '). Ela já aparece no site.', 'Bora Ali', 5);
  });
  // mexeu nas regras de criança (ou no valor): mostra como o site entendeu
  var colsCri = [m.gratis, m.valoresCrianca, m.valor].filter(Boolean);
  if (colsCri.some(function (c) { return c >= faixa.getColumn() && c <= faixa.getLastColumn(); })) {
    var lc = a.getRange(r0, 1, 1, nc).getValues()[0], dl = a.getRange(r0, 1, 1, nc).getDisplayValues()[0];
    if (dl[m.destino - 1]) SpreadsheetApp.getActive().toast(resumoCriancas_(m.gratis ? lc[m.gratis - 1] : '', m.valoresCrianca ? dl[m.valoresCrianca - 1] : '', numero_(lc[m.valor - 1])),
      'Crianças · ' + dl[m.destino - 1] + ' ' + dl[m.data - 1], 12);
  }
  // escolheu/trocou a categoria: a linha vai para o grupo da categoria
  if (m.categoria && faixa.getColumn() <= m.categoria && faixa.getLastColumn() >= m.categoria) {
    var idEditado = a.getRange(r0, m.id).getDisplayValue(), destEditado = a.getRange(r0, m.destino).getDisplayValue();
    var novaLinha = organizarAgendaPorCategoria_(a, idEditado || ('#' + r0));
    if (novaLinha) {
      try { a.setActiveSelection(a.getRange(novaLinha, m.categoria)); } catch (e) {}
      var cat = a.getRange(novaLinha, m.categoria).getDisplayValue();
      if (novaLinha !== r0) SpreadsheetApp.getActive().toast((destEditado || 'A viagem') + ' foi para o grupo ' + (NOMES_CATEGORIA_[cat] || cat.toUpperCase()) + ' (linha ' + novaLinha + ').', 'Agenda organizada', 5);
    }
  }
}

// ---------- duplicar viagem (mesmo destino em outra data) ----------
function duplicarViagem() {
  if (agendaVemDoCrm_()) { avisoAgendaNoCrm_(); return; }
  var ui = SpreadsheetApp.getUi();
  var v = escolherViagem_('Duplicar viagem');
  if (!v) return;
  var resp = ui.prompt('Nova data para ' + v.destino, 'Como aparece no site. Ex.: 14/03 ou 20 e 21/03', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK || !resp.getResponseText().trim()) return;
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA), m = mapaAgenda_(a);
  var orig = lerLinhasAgenda_(true).filter(function (x) { return x.id === v.id; })[0];
  if (!orig) return;
  var nc = a.getLastColumn(), linha = a.getRange(orig.linha, 1, 1, nc).getValues()[0];
  var existentes = {}; lerLinhasAgenda_(true).forEach(function (x) { existentes[x.id] = 1; });
  var data = resp.getResponseText().trim(), d = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(data);
  linha[m.id - 1] = novoIdViagem_(orig.destino, data, existentes);
  linha[m.data - 1] = data;
  if (d && m.mes) linha[m.mes - 1] = MES_NOME_[(+d[2] - 1) % 12];
  if (m.dia) linha[m.dia - 1] = '';
  if (m.ativo) linha[m.ativo - 1] = 'sim';
  if (m.reservadas) { linha[m.reservadas - 1] = ''; linha[m.restantes - 1] = ''; }
  var nova = a.getLastRow() + 1;
  a.getRange(nova, 1, 1, nc).setValues([linha]);
  a.getRange(nova, m.data).setNumberFormat('@').setValue(data);
  var idNovo = a.getRange(nova, m.id).getDisplayValue();
  var lin2 = idNovo ? organizarAgendaPorCategoria_(a, idNovo) : 0;
  if (lin2) nova = lin2;
  a.setActiveRange(a.getRange(nova, m.dia || m.data));
  ui.alert('Pronto! Criei a linha ' + nova + ' com ' + orig.destino + ' em ' + data + ' (mesmo valor, local, fotos e regras de criança). ' +
    'Confira o dia da semana e as vagas.');
}

// ---------- enviar fotos do computador ----------
function enviarFotosViagem() {
  if (agendaVemDoCrm_()) { avisoAgendaNoCrm_(); return; }
  var viagens = lerLinhasAgenda_(true).map(function (v) {
    return { id: v.id, nome: v.destino + ' — ' + v.data, fotos: v.fotos.length };
  });
  if (!viagens.length) { SpreadsheetApp.getUi().alert('A aba Agenda está vazia.'); return; }
  var t = HtmlService.createTemplate(HTML_FOTOS_);
  t.viagens = JSON.stringify(viagens).replace(/</g, '\\u003c');
  SpreadsheetApp.getUi().showModalDialog(t.evaluate().setWidth(520).setHeight(560), 'Fotos da viagem no site');
}
// chamada pela janela de envio (não renomeie: o nome não pode terminar com _)
function salvarFotosViagem(id, arquivos, substituir) {
  if (!arquivos || !arquivos.length) return { ok: false, msg: 'Escolha pelo menos uma foto.' };
  var v = lerLinhasAgenda_(true).filter(function (x) { return x.id === id; })[0];
  if (!v) return { ok: false, msg: 'Viagem não encontrada.' };
  var raiz = pastaRaizFotos_(), pasta = pastaDaViagem_(raiz, pastasDasViagens_(raiz), v);
  var datas = datasNoSite_(lerLinhasAgenda_(true)), subP = subpastaDaViagem_(pasta, subpastasDe_(pasta), v, (datas[chaveDestino_(v.destino)] || 0) > 1);
  if (subP) pasta = subP;   // destino com várias datas: as fotos vão só para esta data
  var tem = fotosDaPasta_(pasta, true);
  if (substituir) { tem.forEach(function (x) { try { x.setTrashed(true); } catch (e) {} }); tem = []; }
  var livres = Math.max(0, 5 - tem.length);
  if (!livres) return { ok: false, msg: 'Esta pasta já tem 5 fotos. Marque "Trocar as fotos atuais" ou apague uma na pasta "' + pasta.getName() + '".' };
  var postas = 0;
  arquivos.slice(0, livres).forEach(function (arq, k) {
    var n = ('0' + (tem.length + k + 1)).slice(-2);
    pasta.createFile(Utilities.newBlob(Utilities.base64Decode(arq.b64), arq.tipo || 'image/jpeg', n + '-foto-' + Date.now() + '.jpg'));
    postas++;
  });
  sincronizarFotosPastas(v.id);
  var sobra = arquivos.length - postas;
  return { ok: true, msg: postas + (postas === 1 ? ' foto colocada' : ' fotos colocadas') + ' em ' + v.destino + ' (pasta "' + pasta.getName() + '"). Ao recarregar o site, ' +
    (postas === 1 ? 'ela já aparece' : 'elas já aparecem') + '.' + (sobra > 0 ? ' ' + sobra + ' ficaram de fora (máximo de 5 por pasta).' : '') };
}
var HTML_FOTOS_ = '<!DOCTYPE html><html><head><base target="_top"><style>' +
  'body{font-family:Arial,sans-serif;color:#0F1B2D;margin:0;padding:4px 6px;font-size:14px}label{font-weight:bold;display:block;margin:14px 0 6px}' +
  'select,input[type=file]{width:100%;font-size:14px;padding:8px;box-sizing:border-box}.dica{color:#55657A;font-size:12px;margin-top:4px}' +
  '#prev{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#prev img{width:86px;height:86px;object-fit:cover;border-radius:8px;border:1px solid #DDE6F0}' +
  'button{background:#F47B20;color:#06284D;border:none;border-radius:999px;padding:12px 22px;font-weight:bold;font-size:15px;cursor:pointer;margin-top:16px}' +
  'button:disabled{opacity:.5;cursor:default}#msg{margin-top:12px;font-weight:bold}.ok{color:#1E5B37}.erro{color:#B42318}' +
  '</style></head><body>' +
  '<label for="v">Viagem</label><select id="v"></select>' +
  '<label for="f">Fotos (até 5)</label><input id="f" type="file" accept="image/*" multiple>' +
  '<div class="dica">Fotos na horizontal ficam melhores. Elas são reduzidas sozinhas antes de enviar. A 1ª vira a capa do card.</div>' +
  '<div id="prev"></div>' +
  '<label style="font-weight:normal"><input type="checkbox" id="trocar"> Trocar as fotos atuais deste destino</label>' +
  '<button id="ir" disabled>Enviar para o site</button><div id="msg" role="status"></div>' +
  '<script>var V=<?!= viagens ?>;var sel=document.getElementById("v");' +
  'V.forEach(function(x){var o=document.createElement("option");o.value=x.id;o.textContent=x.nome+(x.fotos?" ("+x.fotos+" foto"+(x.fotos>1?"s":"")+")":"");sel.appendChild(o);});' +
  'var prontos=[];function reduz(file){return new Promise(function(ok,erro){var r=new FileReader();r.onload=function(){var im=new Image();im.onload=function(){' +
  'var M=1600,w=im.width,h=im.height,k=Math.min(1,M/Math.max(w,h));var c=document.createElement("canvas");c.width=Math.round(w*k);c.height=Math.round(h*k);' +
  'c.getContext("2d").drawImage(im,0,0,c.width,c.height);var u=c.toDataURL("image/jpeg",0.85);ok({url:u,b64:u.split(",")[1],tipo:"image/jpeg"});};' +
  'im.onerror=function(){erro("Não consegui abrir "+file.name)};im.src=r.result;};r.onerror=erro;r.readAsDataURL(file);});}' +
  'document.getElementById("f").onchange=function(){var fs=[].slice.call(this.files,0,5);var p=document.getElementById("prev");p.innerHTML="";prontos=[];' +
  'document.getElementById("ir").disabled=true;document.getElementById("msg").textContent=fs.length?"Preparando...":"";' +
  'Promise.all(fs.map(reduz)).then(function(l){prontos=l;l.forEach(function(x){var i=document.createElement("img");i.src=x.url;i.alt="";p.appendChild(i);});' +
  'document.getElementById("msg").textContent=this.files&&this.files.length>5?"Só as 5 primeiras serão enviadas.":"";document.getElementById("ir").disabled=!l.length;}.bind(this))' +
  '.catch(function(e){document.getElementById("msg").textContent=String(e);});};' +
  'document.getElementById("ir").onclick=function(){var b=this,msg=document.getElementById("msg");b.disabled=true;msg.className="";msg.textContent="Enviando...";' +
  'google.script.run.withSuccessHandler(function(r){msg.className=r.ok?"ok":"erro";msg.textContent=r.msg;b.disabled=!r.ok;})' +
  '.withFailureHandler(function(e){msg.className="erro";msg.textContent="Não deu certo: "+e.message;b.disabled=false;})' +
  '.salvarFotosViagem(sel.value,prontos.map(function(x){return{b64:x.b64,tipo:x.tipo}}),document.getElementById("trocar").checked);};' +
  '</script></body></html>';


// =====================================================================
// CORES E ORGANIZAÇÃO: cabeçalhos por grupo, abas coloridas, formatos
// =====================================================================
var CORES_CATEGORIA = {
  fds: ['#EDE4FB', '#4C2A8A'], praia: ['#DCEFFD', '#0A4D8C'], parques: ['#D9F3E4', '#14532D'],
  natureza: ['#E6F2D3', '#3F6212'], passeios: ['#FFE6D1', '#9A3412']
};
// grupos de colunas da aba Reservas (nº da 1ª e da última coluna)
var GRUPOS_RESERVAS = [
  [1, 3, '#06284D', 'Reserva'], [4, 7, '#0A4D8C', 'Viagem'], [8, 12, '#1E8E5A', 'Passageiro'],
  [13, 16, '#0F7C8C', 'Contato e embarque'], [17, 19, '#B42318', 'Emergência e saúde'],
  [20, 23, '#5B3FA0', 'Pagamento'], [24, 26, '#55657A', 'Outros'], [27, 27, '#5B3FA0', 'Pagamento'],
  [28, 38, '#C2560C', 'Menor de idade'], [39, 42, '#14532D', 'Sinal e confirmação'], [43, 43, '#BE185D', 'Aniversário'], [44, 46, '#06284D', 'Contrato'], [47, 48, '#7A3608', 'Comprovante do sinal']
];
var CORES_ABAS = { 'Contratos e comprovantes': '#7A3608', 'Reservas': '#0A4D8C', 'Agenda': '#F47B20', 'Clientes': '#5B3FA0', 'Aniversariantes': '#BE185D' };

function colorirPlanilha_() {
  var ss = SpreadsheetApp.getActive();
  var r = ss.getSheetByName(ABA_RESERVAS);
  if (r) {
    GRUPOS_RESERVAS.forEach(function (g) {
      r.getRange(1, g[0], 1, g[1] - g[0] + 1).setBackground(g[2]).setFontColor('#FFFFFF').setFontWeight('bold')
        .setWrap(true).setVerticalAlignment('middle').setNote(null);
      r.getRange(1, g[0]).setNote('Grupo: ' + g[3]);
    });
    r.setRowHeight(1, 42);
    r.setFrozenColumns(3);
    var n = Math.max(r.getMaxRows() - 1, 1);
    r.getRange(2, 1, n, 1).setNumberFormat('dd/mm/yyyy hh:mm');
    r.getRange(2, 2, n, 1).setFontWeight('bold').setFontColor('#0A4D8C');
    [22, 23, 27].forEach(function (c) { r.getRange(2, c, n, 1).setNumberFormat('"R$ "#,##0.00'); });
    r.getRange(2, COL_PRAZO, n, 1).setNumberFormat('dd/mm/yyyy hh:mm');
    r.getRange(2, COL_PAGOEM, n, 1).setNumberFormat('dd/mm/yyyy hh:mm');
    r.getRange(2, COL_CT_EM, n, 1).setNumberFormat('dd/mm/yyyy hh:mm');
    // linha separando cada reserva: borda azul em cima de cada contratante
    var regras = r.getConditionalFormatRules().filter(function (x) {
      var c = x.getBooleanCondition(); return !(c && c.getCriteriaValues()[0] === '=$G2="Contratante"');
    });
    regras.unshift(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$G2="Contratante"').setBold(true)
      .setRanges([r.getRange(2, 8, n, 1)]).build());
    r.setConditionalFormatRules(regras);
  }
  ss.getSheets().forEach(function (sh) {
    var nome = sh.getName(), cor = CORES_ABAS[nome];
    if (!cor && /^Embarque|^Lista|^Pós|^Pos/.test(nome)) cor = '#0F7C8C';
    if (cor) sh.setTabColor(cor);
  });
}
function colorirPlanilha() {
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (a) prepararAbaAgenda_(a);
  var r = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (r) aplicarCoresStatus_(r);
  colorirPlanilha_();
  var msg = 'Pronto! Cabeçalhos coloridos por grupo, categorias com etiqueta de cor, abas coloridas e linhas pintadas pela situação.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}


// =====================================================================
// PAINEL DOS GESTORES (arquivo separado, só para quem os gestores liberarem)
// Clientes ativos, inativos há 90+ dias, risco de perda e recomendações.
// =====================================================================
var NOME_PAINEL_GESTORES = 'Bora Ali - Painel dos gestores (restrito)';
var ABA_INATIVOS = 'Inativos 90+ dias';

function planilhaGestores_(criar) {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('GESTORES_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { /* apagado ou sem acesso: cria de novo */ } }
  if (!criar) return null;
  var pg = SpreadsheetApp.create(NOME_PAINEL_GESTORES);
  props.setProperty('GESTORES_ID', pg.getId());
  // mesmo idioma e fuso da planilha de reservas (fórmulas com ";" e datas dd/mm)
  try { pg.setSpreadsheetLocale(SpreadsheetApp.getActive().getSpreadsheetLocale() || 'pt_BR'); pg.setSpreadsheetTimeZone(Session.getScriptTimeZone()); } catch (e) {}
  // fica na mesma pasta da planilha de reservas
  try {
    var arq = DriveApp.getFileById(pg.getId()), pais = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getParents();
    if (pais.hasNext()) arq.moveTo(pais.next());
  } catch (e) { /* fica no Meu Drive */ }
  return pg;
}

function montarInativos_(pg, saida, hoje) {
  // saida: linhas do painel de clientes (coluna 11 = dias sem reservar, 15 = risco)
  var lista = saida.filter(function (l) { return l[10] === '' || Number(l[10]) >= DIAS_ATIVO; });
  var ordem = { 'Em risco': 0, 'Atenção': 1, 'Perdido': 2 };
  lista.sort(function (a, b) { return ((ordem[a[14]] == null ? 9 : ordem[a[14]]) - (ordem[b[14]] == null ? 9 : ordem[b[14]])) || (Number(a[10] || 9999) - Number(b[10] || 9999)); });
  var cab = ['Cliente', 'Telefone', 'Cidade', 'Dias sem viajar', 'Última viagem', 'Último destino', 'Viagens feitas', 'Total gasto',
    'Risco de perda', 'Perfil', 'Recomendação', 'Aceita novidades', 'Ação', 'Origem'];
  var sh = pg.getSheetByName(ABA_INATIVOS) || pg.insertSheet(ABA_INATIVOS, 0);
  sh.clear(); sh.clearConditionalFormatRules();
  var f = sh.getFilter(); if (f) f.remove();
  sh.getRange('A1').setValue('Clientes sem viajar há ' + DIAS_ATIVO + ' dias ou mais (site + clientes antigos do CRM)').setFontSize(16).setFontWeight('bold').setFontColor('#9A3412');
  sh.getRange('A2').setValue('Atualizado em ' + Utilities.formatDate(hoje, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') + ' · ' + lista.length +
    ' clientes para reconquistar. Comece pelos "Em risco": ainda lembram da Bora Ali. O botão "Enviar recomendação" abre o WhatsApp com a mensagem pronta.')
    .setFontColor('#33445A').setWrap(false);
  sh.getRange(4, 1, 1, cab.length).setValues([cab]).setFontWeight('bold').setBackground('#9A3412').setFontColor('#FFFFFF').setWrap(true).setVerticalAlignment('middle');
  sh.setRowHeight(4, 36);
  if (lista.length) {
    var linhas = lista.map(function (l) {
      return [l[0], l[3], l[4], l[10], l[9], l[11], l[5], l[7], l[14], l[13], l[15], l[16], l[17], l[18] || 'Site'].map(function (x, j) { return j === 12 || x instanceof Date ? x : limpa_(x); });
    });
    sh.getRange(5, 1, linhas.length, cab.length).setValues(linhas);
    sh.getRange(5, 5, linhas.length, 1).setNumberFormat('dd/mm/yyyy');
    sh.getRange(5, 8, linhas.length, 1).setNumberFormat('"R$" #,##0.00');
    var risco = sh.getRange(5, 9, linhas.length, 1), tudo = sh.getRange(5, 1, linhas.length, cab.length);
    var cores = [['Em risco', '#FDE2D2', '#9A3412'], ['Atenção', '#FFF1CC', '#7A5300'], ['Perdido', '#ECECEC', '#55657A']];
    var regras = cores.map(function (c) { return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(c[0]).setBackground(c[1]).setFontColor(c[2]).setBold(true).setRanges([risco]).build(); });
    regras.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=ISEVEN(ROW())').setBackground('#FFF8F3').setRanges([tudo]).build());
    sh.setConditionalFormatRules(regras);
    sh.getRange(4, 1, linhas.length + 1, cab.length).createFilter();
  } else {
    sh.getRange('A5').setValue('Nenhum cliente inativo por enquanto. 🎉').setFontColor('#1E5B37');
  }
  sh.setFrozenRows(4); sh.setFrozenColumns(1);
  sh.setColumnWidths(1, cab.length, 130); sh.setColumnWidth(1, 220); sh.setColumnWidth(10, 220); sh.setColumnWidth(11, 260);
  sh.setTabColor('#9A3412');
}

function montarLeiaGestores_(pg, hoje, resumo, total) {
  var sh = pg.getSheetByName('Como usar') || pg.insertSheet('Como usar');
  sh.clear();
  var t = [
    ['Painel dos gestores · ' + NOME_AGENCIA],
    ['Este arquivo é separado da planilha de reservas e só abre para quem os gestores liberarem.'],
    ['Atualizado em ' + Utilities.formatDate(hoje, Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm') + ' · ' + total + ' clientes'],
    [''],
    ['Resumo: Ativos ' + (resumo['Ativo'] || 0) + ' · Novos ' + (resumo['Novo'] || 0) + ' · Atenção ' + (resumo['Atenção'] || 0) +
      ' · Em risco ' + (resumo['Em risco'] || 0) + ' · Perdidos ' + (resumo['Perdido'] || 0)],
    [''],
    ['Abas'],
    ['• ' + ABA_INATIVOS + ': quem não reserva há ' + DIAS_ATIVO + ' dias ou mais, com o risco de perda e a viagem recomendada para o perfil.'],
    ['• ' + ABA_CLIENTES + ': todos os clientes, com histórico, total gasto e perfil.'],
    [''],
    ['Risco de perda'],
    ['• Ativo/Novo: reservou nos últimos ' + DIAS_ATIVO + ' dias.'],
    ['• Atenção: ' + (DIAS_ATIVO + 1) + ' a ' + DIAS_ATENCAO + ' dias sem reservar.'],
    ['• Em risco: ' + (DIAS_ATENCAO + 1) + ' a ' + DIAS_RISCO + ' dias. Melhor hora para chamar.'],
    ['• Perdido: mais de ' + DIAS_RISCO + ' dias.'],
    [''],
    ['Como atualizar: na planilha de reservas, menu Bora Ali › Painel dos gestores (restrito) › Atualizar e abrir o painel.'],
    ['Para liberar um gestor: Bora Ali › Painel dos gestores (restrito) › Dar acesso a um gestor. Não compartilhe este arquivo com outras pessoas.'],
    ['Só envie recomendação para quem marcou que aceita novidades (coluna "Aceita novidades" = Sim).']
  ];
  sh.getRange(1, 1, t.length, 1).setValues(t).setWrap(true);
  sh.getRange('A1').setFontSize(18).setFontWeight('bold').setFontColor('#0A4D8C');
  sh.getRange('A3').setFontColor('#55657A');
  sh.getRange('A5').setFontWeight('bold').setBackground('#EEF5FC');
  ['A7', 'A11'].forEach(function (a) { sh.getRange(a).setFontWeight('bold').setFontColor('#F47B20'); });
  sh.setColumnWidth(1, 820);
  sh.setTabColor('#1E8E5A');
  // abas na ordem: Inativos, Clientes, Como usar; apaga a "Página1" vazia do arquivo novo
  pg.getSheets().forEach(function (x) { if (/^(Página|Sheet|Planilha)1$/.test(x.getName()) && x.getLastRow() === 0 && pg.getSheets().length > 1) pg.deleteSheet(x); });
  var ina = pg.getSheetByName(ABA_INATIVOS); if (ina) { pg.setActiveSheet(ina); pg.moveActiveSheet(1); }
}

function abrirPainelGestores() {
  var pg = atualizarClientes(true) || planilhaGestores_(true);
  var url = pg.getUrl();
  var html = '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">' +
    '<p>Painel atualizado: clientes inativos há ' + DIAS_ATIVO + '+ dias, risco de perda e recomendações.</p>' +
    '<p><a href="' + url + '" target="_blank" style="display:inline-block;background:#0A4D8C;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Abrir o painel dos gestores</a></p>' +
    '<p style="color:#55657A;font-size:12px">O painel é um arquivo separado. Só abre para quem tiver acesso liberado.</p></div>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(440).setHeight(200), 'Painel dos gestores');
}

function darAcessoGestor() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Dar acesso a um gestor', 'E-mail do gestor (conta Google). Ele poderá ver e editar o painel dos gestores:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var email = String(r.getResponseText()).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { ui.alert('E-mail inválido.'); return; }
  var pg = planilhaGestores_(true);
  DriveApp.getFileById(pg.getId()).addEditor(email);
  ui.alert('Pronto! ' + email + ' agora tem acesso ao painel dos gestores. O Google manda um e-mail com o link para ele.');
}

function verAcessoGestores() {
  var pg = planilhaGestores_(false);
  if (!pg) { SpreadsheetApp.getUi().alert('O painel ainda não foi criado. Use "Atualizar e abrir o painel".'); return; }
  var f = DriveApp.getFileById(pg.getId());
  var dono = f.getOwner() ? f.getOwner().getEmail() : '';
  var lista = [dono + ' (dono)'].concat(f.getEditors().map(function (u) { return u.getEmail(); }).filter(function (e) { return e !== dono; }))
    .concat(f.getViewers().map(function (u) { return u.getEmail() + ' (só ver)'; }));
  var publico = f.getSharingAccess() !== DriveApp.Access.PRIVATE;
  SpreadsheetApp.getUi().alert('Quem tem acesso ao painel dos gestores:\n\n' + lista.join('\n') +
    (publico ? '\n\nAtenção: o arquivo está compartilhado por link. Para deixar só com os gestores, abra o arquivo › Compartilhar › Acesso geral › Restrito.' : '\n\nCompartilhamento por link: desligado (restrito). ✓'));
}


// =====================================================================
// FOTOS POR PASTA: uma pasta no Drive para cada viagem. O gestor salva as
// fotos na pasta (pelo celular: Compartilhar › Drive) e o site se atualiza.
// Se a pasta tiver fotos, ela manda nas colunas "foto 1" a "foto 5".
// =====================================================================
function pastaRaizFotos_() {
  var it = DriveApp.getFoldersByName(PASTA_FOTOS);
  if (it.hasNext()) return it.next();
  var f = DriveApp.createFolder(PASTA_FOTOS);
  f.setDescription('Uma pasta por destino. Coloque até 5 fotos em cada uma: elas aparecem no site sozinhas, em todas as datas do destino. A foto com "capa" no nome vira a capa.');
  try { var pais = DriveApp.getFileById(SpreadsheetApp.getActive().getId()).getParents(); if (pais.hasNext()) f.moveTo(pais.next()); } catch (e) { /* fica no Meu Drive */ }
  return f;
}
// UMA PASTA POR DESTINO (ex.: "Ilhabela"): todas as datas do mesmo destino usam as mesmas fotos,
// então ao repetir uma viagem em outra data não é preciso mandar as fotos de novo.
function chaveDestino_(d) {
  return String(d || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function nomePastaViagem_(v) { return String(v.destino || '').replace(/\s+/g, ' ').replace(/[\/\\]/g, '-').trim(); }
// { chave do destino: pasta } pela descrição "destino:..." de cada pasta (sobrevive a renomear).
// Na primeira vez, junta as fotos das pastas antigas (uma por data) na pasta do destino.
var PASTAS_SOLTAS_ = {};   // pastas criadas à mão (sem descrição): adotadas pelo nome do destino
function pastasDasViagens_(raiz) {
  var mapa = {}, antigas = [], it = raiz.getFolders();
  PASTAS_SOLTAS_ = {};
  while (it.hasNext()) {
    var f = it.next(); if (f.isTrashed()) continue;
    var d = f.getDescription() || '', m = /destino:([\w-]+)/.exec(d);
    if (m) mapa[m[1]] = f;
    else if (/id:[\w-]+/.test(d)) antigas.push(f);
    else if (!/antiga/.test(d)) {
      var nome = String(f.getName());
      [chaveDestino_(nome), chaveDestino_(nome.split(' - ')[0])].forEach(function (k) { if (k && !PASTAS_SOLTAS_[k]) PASTAS_SOLTAS_[k] = f; });
    }
  }
  if (antigas.length) migrarPastasPorData_(raiz, mapa, antigas);
  garantirLeiaFotos_(raiz);
  return mapa;
}
function migrarPastasPorData_(raiz, mapa, antigas) {
  var porId = {};
  try { lerLinhasAgenda_(true).forEach(function (v) { porId[v.id] = v.destino; }); } catch (e) {}
  antigas.forEach(function (f) {
    var id = (/id:([\w-]+)/.exec(f.getDescription()) || [])[1];
    var destino = porId[id] || String(f.getName()).replace(/\s+-\s+[^-]*\d[^-]*$/, '').trim();
    if (!destino) return;
    var alvo = pastaDaViagem_(raiz, mapa, { destino: destino }), it = f.getFiles(), sobrou = false;
    if (!alvo || alvo.getId() === f.getId()) {
      if (!alvo && !f.getFiles().hasNext() && !f.getFolders().hasNext()) { try { f.setTrashed(true); } catch (e) {} return; }   // pasta vazia sem destino
      f.setDescription(String(f.getDescription()).replace(/id:[\w-]+/, 'antiga')); return;
    }
    while (it.hasNext()) { var a = it.next(); if (a.isTrashed()) continue; try { a.moveTo(alvo); } catch (e) { sobrou = true; } }
    if (!sobrou && !f.getFolders().hasNext()) { try { f.setTrashed(true); } catch (e) {} }
    else f.setDescription(String(f.getDescription()).replace(/id:[\w-]+/, 'antiga'));
  });
}
function pastaDaViagem_(raiz, mapa, v) {
  var k = chaveDestino_(v.destino), nome = nomePastaViagem_(v), f = mapa[k];
  if (!k) return null;
  if (!f && PASTAS_SOLTAS_[k]) {   // o gestor já criou a pasta à mão: usa ela
    f = PASTAS_SOLTAS_[k]; delete PASTAS_SOLTAS_[k];
    f.setDescription('destino:' + k + ' · Fotos de ' + nome + ' para o site (todas as datas deste destino). Até 5 fotos; a que tiver "capa" no nome vira a capa.');
    mapa[k] = f; return f;   // mantém o nome que o gestor deu
  }
  if (!f) {
    f = raiz.createFolder(nome);
    f.setDescription('destino:' + k + ' · Fotos de ' + nome + ' para o site (todas as datas deste destino). Até 5 fotos; a que tiver "capa" no nome vira a capa.');
    mapa[k] = f;
  } else if (f.getName() !== nome) f.setName(nome);
  return f;
}
// arquivo de instruções na pasta principal (para quem abre pelo celular)
function garantirLeiaFotos_(raiz) {
  var nome = 'LEIA - como colocar as fotos.txt';
  var texto = [
    'FOTOS DO SITE BORA ALI',
    '',
    'Aqui tem uma pasta para cada DESTINO (ex.: Copacabana). As fotos dela valem para todas as datas desse destino.',
    '',
    'FOTOS DIFERENTES POR DATA: quando o destino tem mais de uma data no site, dentro da pasta dele aparece',
    'uma subpasta para cada data (ex.: "31/12 - Reveillon" e "07/02 - Bate e volta"). Foto colocada na subpasta',
    'vale só para aquela data. Subpasta vazia = usa as fotos gerais do destino.',
    '',
    'COMO COLOCAR PELO CELULAR:',
    '1. Na galeria, escolha as fotos (até 5).',
    '2. Toque em Compartilhar > Drive.',
    '3. Escolha a pasta do destino e toque em Salvar.',
    '',
    'PELO COMPUTADOR: arraste as fotos para a pasta do destino.',
    '',
    'DICAS:',
    '- A foto com "capa" no nome vira a capa do card (ex.: capa.jpg). Sem isso, vale a ordem do nome do arquivo.',
    '- Fotos deitadas (na horizontal) ficam melhores.',
    '- Para tirar uma foto do site, apague da pasta.',
    '- O site atualiza sozinho em até 30 minutos. Para ver na hora: na planilha, menu Bora Ali > Agenda do site > Pastas de fotos: criar e atualizar agora.',
    '- Destino novo na Agenda? A pasta dele aparece aqui sozinha.'
  ].join('\n');
  var it = raiz.getFilesByName(nome);
  if (it.hasNext()) { var arq = it.next(); try { if (arq.getBlob().getDataAsString() !== texto) arq.setContent(texto); } catch (e) {} return; }
  raiz.createFile(nome, texto, MimeType.PLAIN_TEXT);
}
// SUBPASTA POR DATA: dentro da pasta do destino, cada data tem a sua (ex.: "Copacabana › 31/12 - Réveillon").
// Fotos na subpasta valem só para aquela data; subpasta vazia = usa as fotos gerais do destino.
// As subpastas são criadas sozinhas quando o destino tem mais de uma data no site.
function nomeSubpasta_(v) { return (String(v.data || '').trim() + (v.obs ? ' - ' + String(v.obs).trim() : '')).replace(/\s+/g, ' ').slice(0, 80) || v.id; }
function subpastasDe_(pasta) {
  var mapa = {}, it = pasta.getFolders();
  while (it.hasNext()) { var f = it.next(); if (f.isTrashed()) continue; var m = /viagem:(\S+)/.exec(f.getDescription() || ''); if (m) mapa[m[1]] = f; }
  return mapa;
}
function subpastaDaViagem_(pasta, subs, v, criar) {
  var f = subs[v.id], nome = nomeSubpasta_(v);
  if (!f && criar) {
    f = pasta.createFolder(nome);
    f.setDescription('viagem:' + v.id + ' · Fotos só de ' + v.destino + ' em ' + v.data + '. Vazia = usa as fotos gerais da pasta ' + pasta.getName() + '.');
    subs[v.id] = f;
  } else if (f && f.getName() !== nome) f.setName(nome);
  return f || null;
}
function linksPublicos_(arquivos) {
  return arquivos.map(function (x) {
    try { if (x.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) x.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* segue */ }
    return 'https://drive.google.com/file/d/' + x.getId() + '/view';
  });
}
function datasNoSite_(todasV) {
  var c = {};
  todasV.forEach(function (v) { if (v.ativo !== 'não' && v.ativo !== 'nao') { var k = chaveDestino_(v.destino); c[k] = (c[k] || 0) + 1; } });
  return c;
}

function fotosDaPasta_(f, todas) {
  var l = [], it = f.getFiles();
  while (it.hasNext()) { var a = it.next(); if (/^image\//.test(a.getMimeType()) && !a.isTrashed()) l.push(a); }
  l.sort(function (x, y) {
    var cx = /capa/i.test(x.getName()) ? 0 : 1, cy = /capa/i.test(y.getName()) ? 0 : 1;
    return cx - cy || x.getName().localeCompare(y.getName(), 'pt-BR', { numeric: true, sensitivity: 'base' });
  });
  return todas ? l : l.slice(0, 5);
}
// confere as pastas e preenche as colunas de foto (todas as viagens, ou só uma pelo id)
function sincronizarFotosPastas(soId) {
  if (agendaVemDoCrm_()) return 0;   // fotos agora são enviadas no CRM
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (!a || a.getLastRow() < 2) return 0;
  var m = mapaAgenda_(a);
  if (!m.foto1 || !m.pastaFotos) { try { prepararAbaAgenda_(a); } catch (e) { /* segue */ } m = mapaAgenda_(a); if (!m.foto1) return 0; }   // colunas de foto apagadas (ou a do link da pasta ainda não existe): recria
  var linksPasta = m.pastaFotos && a.getLastRow() > 1 ? a.getRange(2, m.pastaFotos, a.getLastRow() - 1, 1).getRichTextValues() : [];
  var cols = [1, 2, 3, 4, 5].map(function (k) { return m['foto' + k]; });
  var tudo = a.getRange(1, 1, a.getLastRow(), a.getLastColumn()).getDisplayValues();
  var raiz = pastaRaizFotos_(), mapa = pastasDasViagens_(raiz), props = PropertiesService.getScriptProperties(), mudou = 0, porDestino = {}, subsDe = {};
  // só viagens ativas (as que já passaram ficam com ativo = "não" e não gastam tempo); um id pedido sempre entra
  var todasV = lerLinhasAgenda_(true), destinoPedido = '';
  if (typeof soId === 'string' && soId) todasV.forEach(function (v) { if (v.id === soId) destinoPedido = chaveDestino_(v.destino); });
  var datas = datasNoSite_(todasV);
  todasV.forEach(function (v) {
    if (typeof soId === 'string' && soId) { if (chaveDestino_(v.destino) !== destinoPedido) return; }
    else if (v.ativo === 'não' || v.ativo === 'nao') return;
    var k = chaveDestino_(v.destino);
    if (!k) return;
    var pasta = pastaDaViagem_(raiz, mapa, v);
    if (!pasta) return;
    if (!subsDe[k]) subsDe[k] = subpastasDe_(pasta);
    var sub = subpastaDaViagem_(pasta, subsDe[k], v, (datas[k] || 0) > 1);
    // link "Abrir pasta de fotos" na linha da viagem (a subpasta da data, quando existe)
    if (m.pastaFotos) {
      var rt = linksPasta[v.linha - 2] && linksPasta[v.linha - 2][0], urlP = (sub || pasta).getUrl();
      if (!rt || rt.getLinkUrl() !== urlP || rt.getText() !== 'Abrir pasta de fotos')
        a.getRange(v.linha, m.pastaFotos).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir pasta de fotos').setLinkUrl(urlP).build());
    }
    if (!porDestino[k]) porDestino[k] = linksPublicos_(fotosDaPasta_(pasta));
    var proprias = sub ? fotosDaPasta_(sub) : [];
    var links = proprias.length ? linksPublicos_(proprias) : porDestino[k];   // fotos da data ou, se não tiver, as gerais do destino
    var atuais = cols.map(function (c) { return tudo[v.linha - 1][c - 1]; });
    var chave = 'FOTOS_PASTA_' + v.id, ultima = props.getProperty(chave) || '';
    var escreve = function (lista) { cols.forEach(function (c, k) { a.getRange(v.linha, c).setValue(lista[k] || ''); }); mudou++; };
    if (links.length) {
      var alvo = [0, 1, 2, 3, 4].map(function (k) { return links[k] || ''; });
      if (atuais.join('|') !== alvo.join('|')) escreve(alvo);
      props.setProperty(chave, JSON.stringify(links));
    } else if (ultima && ultima !== '[]') {
      // a pasta ficou vazia: tira do site só as fotos que tinham vindo dela
      var antes = JSON.parse(ultima);
      if (atuais.filter(String).every(function (u) { return antes.indexOf(u) >= 0; })) escreve([]);
      props.setProperty(chave, '[]');
    }
  });
  if (mudou) limparCacheAgenda_();
  return mudou;
}
// roda no máximo a cada 30 minutos (contas Google gratuitas têm ~90 min/dia de rotinas automáticas);
// mudanças na Agenda já são aplicadas na hora pelo aoEditarAgendaPastas
function sincronizarFotosAgendado() {
  var p = PropertiesService.getScriptProperties(), ult = +(p.getProperty('FOTOS_SINC_EM') || 0);
  if (Date.now() - ult < 28 * 60000) return;
  p.setProperty('FOTOS_SINC_EM', String(Date.now()));
  sincronizarFotosPastas();
}

// a viagem mudou na Agenda (nova, outro destino ou outra data): a pasta acompanha na hora
function aoEditarAgendaPastas(e) {
  if (agendaVemDoCrm_()) return;
  if (!e || !e.range || e.range.getSheet().getName() !== ABA_AGENDA || e.range.getLastRow() < 2) return;
  var a = e.range.getSheet(), m = mapaAgenda_(a);
  var c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  var tocou = [m.id, m.destino, m.data].concat([1, 2, 3, 4, 5].map(function (k) { return m['foto' + k]; }))
    .some(function (c) { return c && c >= c1 && c <= c2; });
  if (!tocou) return;
  Utilities.sleep(1500); // dá tempo do id ser criado sozinho numa viagem nova
  var r0 = Math.max(2, e.range.getRow()), r1 = e.range.getLastRow();
  var ids = a.getRange(r0, m.id, r1 - r0 + 1, 1).getDisplayValues().map(function (r) { return r[0]; }).filter(String);
  ids.forEach(function (id) { try { sincronizarFotosPastas(id); } catch (er) { /* a conferência de 30 em 30 minutos pega */ } });
}

function criarPastasFotos() {
  sincronizarFotosPastas();
  var raiz = pastaRaizFotos_(), url = raiz.getUrl();
  var html = '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5">' +
    '<p>Pronto! Cada <b>destino</b> da Agenda tem uma pasta dentro de <b>' + PASTA_FOTOS + '</b>, no Google Drive. As fotos valem para todas as datas do destino.</p>' +
    '<p><b>Pelo celular:</b> na galeria, escolha as fotos › Compartilhar › Drive › escolha a pasta do destino.<br>' +
    '<b>Pelo computador:</b> arraste as fotos para a pasta.</p>' +
    '<p>Até 5 fotos por destino. A foto com "capa" no nome vira a capa; as outras seguem a ordem do nome.</p>' +
    '<p><a href="' + url + '" target="_blank" style="display:inline-block;background:#0A4D8C;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Abrir as pastas de fotos</a></p></div>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(480).setHeight(300), 'Fotos por pasta');
}
function ativarFotosAutomaticas() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['sincronizarFotosAgendado', 'aoEditarAgendaPastas'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sincronizarFotosAgendado').timeBased().everyMinutes(30).create();
  ScriptApp.newTrigger('aoEditarAgendaPastas').forSpreadsheet(SpreadsheetApp.getActive()).onEdit().create();
  sincronizarFotosPastas();
  var msg = 'Pronto! As fotos das pastas vão para o site sozinhas a cada 30 minutos. E quando entrar um destino novo na Agenda, a pasta dele é criada na hora.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); }
}
function liberarPastasFotos() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Liberar as pastas de fotos', 'E-mail (conta Google) de quem vai colocar fotos nas pastas:', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var email = String(r.getResponseText()).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { ui.alert('E-mail inválido.'); return; }
  pastaRaizFotos_().addEditor(email);
  ui.alert('Pronto! ' + email + ' pode colocar fotos nas pastas. Ele recebe um e-mail do Google com o link.');
}

// ======================================================================
// CONTRATO DIGITAL: depois do sinal (ou do pagamento total), o cliente recebe no WhatsApp
// um link exclusivo da reserva, lê o contrato já preenchido e assina pelo site.
// O PDF assinado fica no Drive da agência e a aba Reservas marca "Assinado".
// ======================================================================
var SITE_URL = 'https://boraaliexcursoes.com.br';   // domínio do site (Cloudflare)
var PASTA_CONTRATOS = 'Bora Ali - Contratos assinados';
var CNPJ_AGENCIA = '31.895.417/0001-93';
var ENDERECO_AGENCIA = 'Marechal Deodoro, 1117 – Vila Nova, Salto/SP.';
var TELEFONES_AGENCIA = '(11) 97488-2023 | (11) 99538-3275';
var CIDADE_CONTRATO = 'Salto/SP';
// usados quando a coluna da viagem na aba Agenda estiver vazia
var INCLUSOS_PADRAO = 'Transporte rodoviário de ida e volta.';
var NAO_INCLUSOS_PADRAO = 'Alimentação, ingressos, passeios opcionais e despesas pessoais, salvo quando informado em "Serviços inclusos".';
var PRAZO_QUITACAO_PADRAO = 'Até o dia do embarque.';
var GRUPO_MINIMO_PADRAO = '';   // ex.: 30 (vazio = "informado pela agência")

// Colunas novas (Contrato, assinado em, PDF) em planilhas antigas
function garantirColunasReservas_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh) return;
  var falta = CAB_RESERVAS.length - sh.getMaxColumns();
  if (falta > 0) sh.insertColumnsAfter(sh.getMaxColumns(), falta);
  // cores do comprovante (uma vez por versão das regras)
  var pr = PropertiesService.getScriptProperties();
  if (pr.getProperty('CORES_RESERVAS_V') !== '3') { aplicarCoresStatus_(sh); pr.setProperty('CORES_RESERVAS_V', '3'); }
  if (sh.getRange(1, CAB_RESERVAS.length).getValue() === CAB_RESERVAS[CAB_RESERVAS.length - 1]) return;
  var cab = sh.getRange(1, COL_CONTRATO, 1, CAB_RESERVAS.length - COL_CONTRATO + 1);
  cab.setValues([CAB_RESERVAS.slice(COL_CONTRATO - 1)]).setFontWeight('bold').setFontColor('#FFFFFF').setWrap(true);
  sh.getRange(1, COL_CONTRATO, 1, 3).setBackground('#06284D');
  sh.getRange(1, COL_COMPROV, 1, 2).setBackground('#7A3608');
  sh.getRange(1, COL_QUITAR).setBackground('#8A1C1C').setNote('Prazo para o cliente quitar o restante: ' + DIAS_ANTES_QUITAR + ' dias antes da viagem (quem reserva depois disso tem ' + DIAS_QUITAR_RESERVA_EM_CIMA + ' dias). Passou sem a reserva estar "Pago", ela é cancelada sozinha e a vaga volta para o site. Para dar mais prazo a um cliente, mude a data aqui.');
  sh.getRange(1, COL_CONTRATO).setNote('Contrato digital: o link vai junto com a confirmação no WhatsApp. Muda para "Assinado ✓" quando o cliente assina pelo site.');
  sh.getRange(1, COL_COMPROV).setNote('Comprovante do Pix que o cliente anexou no site. Ao anexar, a reserva vira "Sinal pago" sozinha. Fica amarelo até alguém conferir no app do Bradesco e marcar "Pix conferido".');
  sh.getRange(1, COL_CONFERIDO).setNote('Marque depois de ver no app do Bradesco que o Pix entrou. Se o Pix não entrou, mude o Status para "Cancelada".');
  sh.getRange(1, COL_FAZER).setBackground('#7A3608').setNote('Próximo passo da reserva (o mesmo da aba "Contratos e comprovantes"). Atualiza sozinho.');
  sh.getRange(1, COL_PAGAR).setBackground('#0A4D8C').setNote('O que o cliente escolheu pagar agora no site: só o sinal (50%) ou o valor total. Quem escolheu o valor total fica "Pago" quando manda o comprovante.');
  sh.setColumnWidths(COL_CONTRATO, CAB_RESERVAS.length - COL_CONTRATO + 1, 150);
}

// chave secreta do projeto (guardada nas propriedades do script, nunca na planilha)
function segredoContrato_() {
  var p = PropertiesService.getScriptProperties(), s = p.getProperty('CONTRATO_SEGREDO');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('CONTRATO_SEGREDO', s); }
  return s;
}
// cada reserva tem uma chave própria: sem ela, ninguém abre o contrato (que tem CPF)
function chaveContrato_(codigo) {
  var sig = Utilities.computeHmacSha256Signature(String(codigo), segredoContrato_());
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '').slice(0, 20);
}
function linkContrato_(codigo) {
  return SITE_URL.replace(/\/+$/, '') + '/contrato?c=' + encodeURIComponent(codigo) + '&k=' + chaveContrato_(codigo);
}
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function normNome_(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
var MES_EXTENSO_ = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Junta tudo o que o contrato precisa sobre a reserva
function dadosContrato_(codigo) {
  if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo)) return null;
  garantirColunasReservas_();
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 2) return null;
  var faixa = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length);
  var txt = faixa.getDisplayValues(), val = faixa.getValues();
  var c = null, cv = null, linha = 0, nomes = [];
  txt.forEach(function (l, i) {
    if (l[1] !== codigo || l[2] === 'Cancelada') return;
    if (/^Contratante/.test(l[6])) { c = l; cv = val[i]; linha = i + 2; }
    nomes.push(l[7]);
  });
  if (!c) return null;
  var v = null;
  lerLinhasAgenda_(true).some(function (x) { if (x.id === c[3]) { v = x; return true; } return false; });
  v = v || {};
  // contratante menor de idade: quem assina é o responsável
  var resp = String(c[28] || '').trim() && String(c[29] || '').trim();
  var total = numero_(cv[21]), sinal = numero_(cv[22]);
  var forma = String(c[19] || 'Pix').trim(), parc = String(c[20] || '').trim();
  var pagoEm = c[COL_PAGOEM - 1] ? ' em ' + String(c[COL_PAGOEM - 1]).split(' ')[0] : '';
  var formaTxt = c[2] === 'Pago' ? forma + (parc && parc !== '1' ? ' (' + parc + 'x)' : '') + ' · pagamento total confirmado' + pagoEm
    : forma + (parc && parc !== '1' ? ' (' + parc + 'x)' : '') + ' · sinal de ' + brl_(sinal) + ' pago' + pagoEm + ' + restante de ' + brl_(total - sinal);
  var emCt = cv[COL_CT_EM - 1];
  return {
    linha: linha, codigo: codigo, status: c[2], atendente: String(cv[24] || '').replace(/\D/g, ''),
    nome: resp ? c[29] : c[7], cpf: resp ? c[31] : c[9], telefone: resp ? (c[33] || c[12]) : c[12],
    menor: resp ? c[7] : '',
    destino: c[4] + (v.local && v.local.toLowerCase() !== String(c[4]).toLowerCase() ? ' (' + v.local + ')' : ''),
    data: c[5] + (v.dia ? ' · ' + v.dia : ''), embarque: c[15], passageiros: nomes, qtd: nomes.length,
    total: brl_(total), forma: formaTxt,
    quitacao: c[2] === 'Pago' ? 'Quitado' + pagoEm + '.' : textoQuitacao_(cv[COL_QUITAR - 1], cv[COL_PAGOEM - 1], c[5]),
    inclusos: v.inclusos || INCLUSOS_PADRAO, naoInclusos: v.naoInclusos || NAO_INCLUSOS_PADRAO,
    grupoMinimo: String(v.grupoMinimo || GRUPO_MINIMO_PADRAO || '').trim(),
    assinadoEm: emCt instanceof Date ? emCt : null, pdf: sh.getRange(linha, COL_CT_PDF).getRichTextValue() ? (sh.getRange(linha, COL_CT_PDF).getRichTextValue().getLinkUrl() || '') : ''
  };
}

// Texto do contrato (o mesmo que o cliente lê no site e que vai para o PDF)
var CLAUSULAS_ = [
  ['1. RESERVA E PAGAMENTO', 'A reserva será confirmada mediante o pagamento acordado entre as partes. O valor integral deverá ser quitado até a data indicada em "Prazo de quitação". Caso o valor restante não seja quitado até essa data, a reserva será cancelada automaticamente e a vaga liberada, aplicando-se ao valor já pago as condições de cancelamento deste contrato.'],
  ['2. TRANSPORTE', 'O transporte será realizado em ônibus, micro-ônibus ou van, conforme a quantidade de passageiros confirmados para a excursão, utilizando veículos devidamente regularizados e respeitando as condições ofertadas e as normas de segurança.'],
  ['3. CONDIÇÕES CLIMÁTICAS', 'A excursão não será cancelada exclusivamente em razão de previsões meteorológicas, possibilidade de chuva, tempo nublado ou ausência de sol. Em situações que comprometam a segurança dos passageiros, como eventos climáticos severos, interdições de rodovias ou determinações das autoridades competentes, a agência poderá alterar, remarcar ou cancelar a viagem, respeitando os direitos do consumidor. A desistência voluntária motivada por previsão climática estará sujeita às condições de cancelamento deste contrato.'],
  ['4. CANCELAMENTO E DESISTÊNCIA PELO CONTRATANTE', 'Toda solicitação de cancelamento deverá ser formalizada por escrito, inclusive via WhatsApp. Fora das hipóteses legais de reembolso integral, poderão ser descontados custos efetivamente incorridos, comprovados e proporcionais, conforme as condições previamente informadas ao contratante. O não comparecimento no embarque será considerado desistência, observadas as condições de reembolso aplicáveis. Nas contratações realizadas fora do estabelecimento comercial, será respeitado o direito legal de arrependimento de sete dias, quando aplicável.'],
  ['5. CANCELAMENTO PELA CONTRATADA', 'A realização da excursão está condicionada à formação de um grupo mínimo de {GRUPO} passageiros, informado no momento da contratação. Caso a agência cancele a viagem, o contratante poderá optar pela restituição integral dos valores pagos ou pela transferência do crédito para outra viagem, mediante sua concordância.'],
  ['6. HORÁRIOS E PONTUALIDADE', 'O passageiro deverá comparecer ao local de embarque com antecedência mínima de 15 minutos e respeitar todos os horários estabelecidos pela equipe responsável durante a excursão. Eventuais despesas decorrentes de atrasos exclusivamente atribuíveis ao passageiro poderão ser de sua responsabilidade.'],
  ['7. ALTERAÇÕES NO ROTEIRO', 'O roteiro e os horários poderão sofrer ajustes por motivos operacionais, trânsito, condições climáticas, segurança ou força maior, preservando-se, sempre que possível, os serviços contratados e os direitos do consumidor.'],
  ['8. DOCUMENTAÇÃO E MENORES DE IDADE', 'É responsabilidade do passageiro portar documento de identificação válido e apresentar as autorizações exigidas pela legislação para viagens com menores de idade.'],
  ['9. BAGAGENS E OBJETOS PESSOAIS', 'O passageiro deverá zelar por seus pertences pessoais, documentos, dinheiro e objetos de valor, sem prejuízo da responsabilidade legal da agência e da transportadora pelas bagagens e serviços sob sua guarda.'],
  ['10. CONDUTA DURANTE A VIAGEM', 'O passageiro deverá respeitar os demais participantes, motoristas, guias e equipe da agência, bem como as regras dos estabelecimentos visitados e as orientações de segurança. Não serão toleradas agressões, assédio, discriminação ou comportamentos que coloquem em risco a integridade do grupo.'],
  ['11. PROTEÇÃO DE DADOS PESSOAIS', 'Os dados pessoais fornecidos serão utilizados para a execução dos serviços contratados, organização da viagem e cumprimento das obrigações legais, podendo ser compartilhados com fornecedores quando necessário para essas finalidades.']
];
function contratoHtml_(d) {
  var e = esc_;
  function campo(rot, val) { return '<p class="ct-campo"><b>' + rot + ':</b> ' + e(val) + '</p>'; }
  var h = '<div class="ct">' +
    '<h1 class="ct-t">BORA ALI EXCURSÕES</h1><p class="ct-st">CONTRATO DE PRESTAÇÃO DE SERVIÇOS TURÍSTICOS<br>PACOTE RODOVIÁRIO</p>' +
    '<p class="ct-cod">Reserva ' + e(d.codigo) + '</p>' +
    campo('CONTRATADA', 'BORA ALI EXCURSÕES | CNPJ: ' + CNPJ_AGENCIA) + campo('Endereço', ENDERECO_AGENCIA) + campo('Telefones', TELEFONES_AGENCIA) +
    campo('CONTRATANTE', d.nome + (d.menor ? ' (responsável legal por ' + d.menor + ')' : '')) +
    campo('CPF', d.cpf || '—') + campo('Telefone', d.telefone || '—') +
    '<h2 class="ct-s">DADOS DA VIAGEM</h2>' +
    campo('Destino', d.destino) + campo('Data da viagem', d.data) + campo('Quantidade de passageiros', d.qtd) +
    campo('Passageiros', d.passageiros.join(', ')) + (d.embarque ? campo('Embarque', d.embarque) : '') +
    campo('Valor total', d.total) + campo('Forma de pagamento', d.forma) + campo('Prazo de quitação', d.quitacao) +
    campo('Serviços inclusos', d.inclusos) + campo('Serviços não inclusos', d.naoInclusos);
  CLAUSULAS_.forEach(function (c) {
    h += '<h2 class="ct-s">' + c[0] + '</h2><p>' + e(c[1]).replace('{GRUPO}', d.grupoMinimo ? '<b>' + e(d.grupoMinimo) + '</b>' : '<b>(número informado pela agência)</b>') + '</p>';
  });
  h += '<h2 class="ct-s">12. REGISTROS FOTOGRÁFICOS E DIREITO DE IMAGEM</h2>' +
    '<p>O contratante declara estar ciente de que, durante as excursões realizadas pela BORA ALI EXCURSÕES, poderão ocorrer registros fotográficos e audiovisuais das atividades, passeios, destinos e momentos coletivos do grupo. Os passageiros que não desejarem participar desses registros poderão comunicar sua preferência à equipe responsável. A agência respeitará a privacidade, a honra e a integridade dos passageiros, solicitando autorização específica para a utilização promocional de imagens em que sejam identificáveis. Eventuais solicitações de retirada de imagens poderão ser encaminhadas pelos canais oficiais de atendimento da agência, respeitando-se a legislação vigente.</p>' +
    '<p>O contratante declara ter lido, compreendido e aceitado as condições deste contrato, recebendo uma cópia do documento.</p></div>';
  return h;
}

// GET do site: devolve o contrato preenchido (só com a chave certa e depois do pagamento)
function contratoParaSite_(codigo, k) {
  if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo) || !k || k !== chaveContrato_(codigo)) return { ok: false, motivo: 'link' };
  var d = dadosContrato_(codigo);
  if (!d) return { ok: false, motivo: 'reserva' };
  if (d.status !== 'Sinal pago' && d.status !== 'Pago') return { ok: false, motivo: 'pagamento' };
  return { ok: true, codigo: codigo, nome: d.nome, html: contratoHtml_(d), atendente: d.atendente,
    assinado: d.assinadoEm ? Utilities.formatDate(d.assinadoEm, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm") : '' };
}

// POST do site: registra a assinatura e gera o PDF
function assinarContrato_(x) {
  var codigo = String(x.codigo || '');
  if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo) || String(x.k || '') !== chaveContrato_(codigo)) return { ok: false, motivo: 'link' };
  var d = dadosContrato_(codigo);
  if (!d) return { ok: false, motivo: 'reserva' };
  if (d.status !== 'Sinal pago' && d.status !== 'Pago') return { ok: false, motivo: 'pagamento' };
  if (d.assinadoEm) return { ok: true, ja: true, assinado: Utilities.formatDate(d.assinadoEm, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm") };
  var nomeDig = String(x.nome || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  var png = String(x.assinatura || '');
  if (x.aceite !== true) return { ok: false, motivo: 'aceite' };
  // o nome digitado precisa bater com o do contratante (primeiro e último nome, sem ligar para acentos)
  var a = normNome_(nomeDig).split(' '), b = normNome_(d.nome).split(' ');
  if (a.length < 2 || a[0] !== b[0] || a[a.length - 1] !== b[b.length - 1]) return { ok: false, motivo: 'nome' };
  if (!/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(png) || png.length > 400000) return { ok: false, motivo: 'assinatura' };
  var agora = new Date();
  var quando = Utilities.formatDate(agora, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm:ss");
  var corpo = contratoHtml_(d);
  var hash = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, corpo, Utilities.Charset.UTF_8));
  var dia = Utilities.formatDate(agora, 'America/Sao_Paulo', 'd'), mes = MES_EXTENSO_[+Utilities.formatDate(agora, 'America/Sao_Paulo', 'M') - 1], ano = Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy');
  var assin = '<div style="page-break-inside:avoid;margin-top:16px">' +
    '<p>' + CIDADE_CONTRATO + ', ' + dia + ' de ' + mes + ' de ' + ano + '.</p>' +
    '<div style="page-break-inside:avoid;margin-top:10px"><img src="' + png + '" style="max-width:240px;max-height:100px"><br>' +
    '______________________________________<br>Assinatura do contratante<br><b>' + esc_(d.nome) + '</b></div>' +
    '<div style="page-break-inside:avoid;margin-top:26px">______________________________________<br>BORA ALI EXCURSÕES<br>CNPJ ' + CNPJ_AGENCIA + '</div></div>' +
    '<div style="page-break-inside:avoid;margin-top:22px;border:1px solid #9fb3c8;border-radius:6px;padding:10px 12px;font-size:9pt;color:#33445A">' +
    '<b>Registro da assinatura eletrônica</b><br>' +
    'Assinado pelo site em ' + quando + ' (horário de Brasília), pelo link exclusivo da reserva ' + esc_(codigo) + ' enviado ao WhatsApp ' + esc_(d.telefone) + '.<br>' +
    'Nome digitado: ' + esc_(nomeDig) + ' · CPF do cadastro: ' + esc_(d.cpf || '—') + '<br>' +
    'Aceite dos termos: sim<br>' +
    'Navegador: ' + esc_(String(x.ua || '').slice(0, 220)) + '<br>' +
    'Código de conferência do texto (SHA-256): ' + hash + '</div>';
  var doc = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;line-height:1.45;color:#111}' +
    '.ct-t{text-align:center;font-size:15pt;margin:0}.ct-st{text-align:center;font-weight:bold;margin:2px 0 4px}.ct-cod{text-align:center;color:#55657A;margin:0 0 10px}' +
    '.ct-s{font-size:10.5pt;margin:12px 0 3px}.ct-campo{margin:1px 0}p{margin:0 0 4px;text-align:justify}</style></head><body>' +
    corpo + assin + '</body></html>';
  var pastas = DriveApp.getFoldersByName(PASTA_CONTRATOS);
  var pasta = pastas.hasNext() ? pastas.next() : DriveApp.createFolder(PASTA_CONTRATOS);
  var nomeArq = 'Contrato ' + codigo + ' - ' + d.nome + ' - ' + Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd') + '.pdf';
  var arq = pasta.createFile(Utilities.newBlob(doc, 'text/html', 'contrato.html').getAs('application/pdf').setName(nomeArq));
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  sh.getRange(d.linha, COL_CONTRATO).setValue('Assinado ✓').setFontColor('#14532D').setFontWeight('bold');
  sh.getRange(d.linha, COL_CT_EM).setValue(agora).setNumberFormat('dd/mm/yyyy hh:mm');
  sh.getRange(d.linha, COL_CT_PDF).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir contrato (PDF)').setLinkUrl(arq.getUrl()).build());
  try { atualizarPainelContratos_(); } catch (e) { /* atualiza na próxima conferência */ }
  return { ok: true, assinado: Utilities.formatDate(agora, 'America/Sao_Paulo', "dd/MM/yyyy 'às' HH:mm"), html: corpo, hash: hash };
}

// Menu: link do contrato da reserva da linha selecionada (para reenviar ao cliente)
function linkContratoSelecionado() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive(), sh = ss.getActiveSheet();
  var codigo = '';
  if (sh.getName() === ABA_RESERVAS || sh.getName() === ABA_PAINEL) {
    var lin = sh.getActiveRange().getRow(), colCod = sh.getName() === ABA_PAINEL ? 1 : 2;
    if (lin >= (sh.getName() === ABA_PAINEL ? 3 : 2)) codigo = String(sh.getRange(lin, colCod).getValue() || '').trim();
  }
  if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo)) {
    var r = ui.prompt('Contrato', 'Código da reserva (ex.: BA-K3F9Q2):', ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return;
    codigo = r.getResponseText().trim().toUpperCase();
  }
  var d = dadosContrato_(codigo);
  if (!d) { ui.alert('Reserva ' + codigo + ' não encontrada.'); return; }
  if (d.assinadoEm) { ui.alert('O contrato da ' + codigo + ' já foi assinado em ' + Utilities.formatDate(d.assinadoEm, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm') + '.\nO PDF está na coluna "Contrato (PDF)".'); return; }
  if (d.status !== 'Sinal pago' && d.status !== 'Pago') { ui.alert('O contrato fica disponível depois que o Status for "Sinal pago" ou "Pago".\nStatus atual: ' + d.status); return; }
  var link = linkContrato_(codigo), tel = String(d.telefone).replace(/\D/g, '');
  if (tel.length >= 10 && tel.length <= 11) tel = '55' + tel;
  var wa = 'https://wa.me/' + tel + '?text=' + encodeURIComponent('Olá, ' + String(d.nome).split(' ')[0] + '! Segue o contrato da sua viagem para ' + d.destino + ' (' + d.data + '). É só ler e assinar pelo link: ' + link);
  var html = HtmlService.createHtmlOutput('<div style="font-family:Arial;font-size:14px;line-height:1.5">' +
    '<p><b>' + esc_(codigo) + '</b> · ' + esc_(d.nome) + '</p>' +
    '<p><a href="' + wa + '" target="_blank" style="display:inline-block;background:#25D366;color:#06284D;font-weight:bold;padding:10px 16px;border-radius:999px;text-decoration:none">Enviar no WhatsApp do cliente</a></p>' +
    '<p>Ou copie o link:<br><input style="width:100%;padding:6px" value="' + esc_(link) + '" onclick="this.select()" readonly></p></div>').setWidth(460).setHeight(220);
  ui.showModalDialog(html, 'Link do contrato');
}
function abrirPastaContratos() {
  var pastas = DriveApp.getFoldersByName(PASTA_CONTRATOS);
  var pasta = pastas.hasNext() ? pastas.next() : DriveApp.createFolder(PASTA_CONTRATOS);
  var url = pasta.getUrl();
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<p style="font-family:Arial"><a href="' + url + '" target="_blank">Abrir a pasta "' + PASTA_CONTRATOS + '"</a></p><script>window.open(' + JSON.stringify(url) + ',"_blank");</script>').setWidth(380).setHeight(90), 'Contratos assinados');
}


// ======================================================================
// COMPROVANTE PELO SITE: o cliente anexa a foto ou o PDF do Pix na tela de pagamento.
// A reserva vira "Sinal pago" sozinha e fica destacada até alguém conferir no app do Bradesco.
// O pagamento total ("Pago") continua sendo marcado pela agência.
// ======================================================================
var PASTA_COMPROVANTES = 'Bora Ali - Comprovantes de Pix';
var SINAL_PELO_SITE_ = false;
var TIPOS_COMPROVANTE_ = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' };

function receberComprovante_(x) {
  var codigo = String(x.codigo || '').toUpperCase();
  if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo) || String(x.k || '') !== chaveContrato_(codigo)) return { ok: false, motivo: 'link' };
  var m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+\/=]+)$/.exec(String(x.arquivo || ''));
  if (!m || !TIPOS_COMPROVANTE_[m[1]]) return { ok: false, motivo: 'tipo' };
  if (m[2].length > 11000000) return { ok: false, motivo: 'grande' };
  garantirColunasReservas_();
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 2) return { ok: false, motivo: 'reserva' };
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues(), linha = 0, c = null;
  dados.forEach(function (l, i) { if (!c && l[1] === codigo && /^Contratante/.test(l[6])) { c = l; linha = i + 2; } });
  if (!c) return { ok: false, motivo: 'reserva' };
  if (c[2] === 'Cancelada') return { ok: false, motivo: 'cancelada' };
  var agora = new Date(), quando = Utilities.formatDate(agora, 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
  var pastas = DriveApp.getFoldersByName(PASTA_COMPROVANTES);
  var pasta = pastas.hasNext() ? pastas.next() : DriveApp.createFolder(PASTA_COMPROVANTES);
  var nome = 'Comprovante ' + codigo + ' - ' + String(c[7]).trim() + ' - ' + Utilities.formatDate(agora, 'America/Sao_Paulo', 'yyyy-MM-dd HH.mm') + '.' + TIPOS_COMPROVANTE_[m[1]];
  var arq = pasta.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nome));
  // mais de um comprovante: guarda todos e mostra o último (no contratante e nos acompanhantes)
  ligarComprovante_(sh, dados, codigo, arq.getUrl(), 'Enviado pelo cliente no site em ' + quando + ': ' + arq.getUrl());
  var status = c[2];
  if (status === 'Aguardando sinal' || status === 'Prazo vencido') {
    var obs = sh.getRange(linha, 24);
    status = statusPeloComprovante_(c);
    obs.setValue(String(obs.getValue() || '') + ' [' + (status === 'Pago' ? 'Pagamento total' : 'Sinal') + ' marcado pelo comprovante enviado no site em ' + quando + ': conferir no Bradesco]');
    SINAL_PELO_SITE_ = true;
    try { aplicarStatusNaReserva_(sh, codigo, status); } finally { SINAL_PELO_SITE_ = false; }
  }
  limparCacheAgenda_();
  try { atualizarPainelContratos_(); } catch (e) { /* atualiza na próxima conferência */ }
  var assinado = sh.getRange(linha, COL_CT_EM).getValue();
  return { ok: true, status: status, contrato: assinado ? '' : linkContrato_(codigo) };
}

// ======================================================================
// COMPROVANTES COLOCADOS PELO GESTOR NA PASTA DO DRIVE
// Basta salvar o arquivo na pasta "Bora Ali - Comprovantes de Pix" com o CÓDIGO da reserva no nome
// (ex.: "BA-LJQN5S.pdf") ou o nome do contratante (ex.: "Mayara Verdan Angelo.jpg"; só "Mayara" serve se não houver outra Mayara).
// A cada 10 minutos (e no menu Bora Ali › Contratos › Puxar comprovantes da pasta) a planilha:
//  - renomeia o arquivo no padrão "Comprovante BA-XXXXXX - Nome - data";
//  - põe "Abrir comprovante" na linha do contratante e dos acompanhantes;
//  - se a reserva ainda estava "Aguardando sinal" ou "Prazo vencido", marca "Sinal pago"
//    (gera a confirmação e o link do contrato, como no comprovante enviado pelo site).
// Arquivo sem código e sem nome reconhecível fica parado e aparece no registro.
// ======================================================================
function sincronizarComprovantesPasta_(forcar) {
  ocrFeitos_ = 0; semReserva_ = [];
  var it = DriveApp.getFoldersByName(PASTA_COMPROVANTES);
  if (!it.hasNext()) return [];
  var pasta = it.next();
  garantirColunasReservas_();
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 2) return [];
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues();
  var notas = sh.getRange(2, COL_COMPROV, dados.length, 1).getNotes();
  var jaLigados = notas.map(function (n) { return n[0]; }).join('\n');
  // contratantes: código → linha; nome normalizado → códigos
  var porCodigo = {}, porNome = {};
  dados.forEach(function (l, i) {
    if (!l[1] || !/^Contratante/.test(l[6])) return;
    porCodigo[l[1]] = { linha: i + 2, l: l };
    var n = normNome_(l[7]);
    if (n) (porNome[n] = porNome[n] || []).push(l[1]);
  });
  var feitos = [], fs = pasta.getFiles();
  while (fs.hasNext()) {
    var f = fs.next(), id = f.getId();
    if (jaLigados.indexOf(id) >= 0) continue;            // já está na planilha
    if (forcar && /^Bora Ali: sem reserva/.test(f.getDescription() || '')) f.setDescription('');
    var nomeArq = f.getName(), codigo = '';
    var m = /(?:^|[^A-Z0-9])BA[-_ ]?([A-Z0-9]{6})(?![A-Z0-9])/i.exec(nomeArq);
    if (m && porCodigo['BA-' + m[1].toUpperCase()]) codigo = 'BA-' + m[1].toUpperCase();
    if (!codigo) {
      var alvo = normNome_(nomeArq.replace(/\.[a-z0-9]+$/i, '').replace(/comprovante|pix|sinal|contrato/ig, ' '));
      var achados = Object.keys(porNome).filter(function (n) { return n && (' ' + alvo + ' ').indexOf(' ' + n + ' ') >= 0; });
      if (achados.length === 1 && porNome[achados[0]].length === 1) codigo = porNome[achados[0]][0];
      // só o primeiro nome (ex.: "ComprovanteSantander-Mayara.pdf"): vale se uma única reserva ativa tiver esse nome;
      // com mais de uma, desempata pelo sobrenome
      if (!codigo) {
        var palavras = (' ' + normNome_(nomeArq.replace(/\.[a-z0-9]+$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2')) + ' ');
        var cand = Object.keys(porCodigo).filter(function (cod) {
          var x = porCodigo[cod].l; if (x[2] === 'Cancelada') return false;
          var pr = normNome_(x[7]).split(' ')[0];
          return pr.length >= 3 && palavras.indexOf(' ' + pr + ' ') >= 0;
        });
        if (cand.length > 1) cand = cand.filter(function (cod) {
          return normNome_(porCodigo[cod].l[7]).split(' ').slice(1).some(function (w) { return w.length >= 3 && palavras.indexOf(' ' + w + ' ') >= 0; });
        });
        if (cand.length === 1) codigo = cand[0];
      }
    }
    // nome do arquivo não disse de quem é (ex.: foto salva do WhatsApp): lê o comprovante e procura
    // o código, o nome do contratante ou de um acompanhante, ou o valor exato do sinal/total
    var info = null;
    if (!codigo && ocrFeitos_ < OCR_POR_RODADA && !/^Bora Ali: sem reserva/.test(f.getDescription() || '')) {
      try { ocrFeitos_++; info = analisarComprovante_(textoDoArquivo_(f)); codigo = reservaPeloComprovante_(info, dados); }
      catch (e) { Logger.log('Leitura do comprovante ' + nomeArq + ': ' + e); }
      if (!codigo) { try { f.setDescription('Bora Ali: sem reserva reconhecida (lido em ' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM HH:mm') + ')'); } catch (e) { /* segue */ } }
    }
    if (!codigo) { Logger.log('Comprovante sem reserva reconhecida: ' + nomeArq); semReserva_.push(nomeArq); continue; }
    var c = porCodigo[codigo];
    if (c.l[2] === 'Cancelada') { Logger.log('Comprovante de reserva cancelada (não ligado): ' + nomeArq); if (info) { try { f.setDescription('Bora Ali: sem reserva reconhecida (reserva ' + codigo + ' cancelada)'); } catch (e) { /* segue */ } } continue; }
    var ext = (/\.([a-z0-9]+)$/i.exec(nomeArq) || [])[1] || '';
    if (!/^Comprovante BA-/.test(nomeArq)) {
      f.setName('Comprovante ' + codigo + ' - ' + String(c.l[7]).trim() + ' - ' +
        Utilities.formatDate(f.getDateCreated(), 'America/Sao_Paulo', 'yyyy-MM-dd HH.mm') + (ext ? '.' + ext.toLowerCase() : ''));
    }
    var quando = Utilities.formatDate(f.getDateCreated(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
    ligarComprovante_(sh, dados, codigo, f.getUrl(), (info ? textoLeitura_(info, c.l) + '\n' : '') + 'Colocado na pasta do Drive em ' + quando + ': ' + f.getUrl());
    jaLigados += '\n' + id;
    if (c.l[2] === 'Aguardando sinal' || c.l[2] === 'Prazo vencido') {
      var obs = sh.getRange(c.linha, 24);
      var stNovo = statusPeloComprovante_(c.l);
      obs.setValue(String(obs.getValue() || '') + ' [' + (stNovo === 'Pago' ? 'Pagamento total' : 'Sinal') + ' marcado pelo comprovante colocado na pasta em ' + quando + ': conferir no Bradesco]');
      if (!(sh.getRange(c.linha, COL_PAGOEM).getValue() instanceof Date)) sh.getRange(c.linha, COL_PAGOEM).setValue(f.getDateCreated()).setNumberFormat('dd/mm/yyyy hh:mm');
      SINAL_PELO_SITE_ = true;
      try { aplicarStatusNaReserva_(sh, codigo, stNovo); } finally { SINAL_PELO_SITE_ = false; }
    }
    feitos.push(codigo);
  }
  if (feitos.length) limparCacheAgenda_();
  return feitos;
}
// "Abrir comprovante" no contratante e nos acompanhantes da reserva (o último comprovante fica no link; os anteriores, na nota)
function ligarComprovante_(sh, dados, codigo, url, texto) {
  dados.forEach(function (l, i) {
    if (l[1] !== codigo) return;
    var cel = sh.getRange(i + 2, COL_COMPROV), notaAnt = String(cel.getNote() || '');
    cel.setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir comprovante').setLinkUrl(url).build())
      .setFontWeight('bold').setNote(texto + (notaAnt ? '\n' + notaAnt : ''));
    if (/^Contratante/.test(l[6])) {
      var conf = sh.getRange(i + 2, COL_CONFERIDO);
      if (conf.getValue() !== true) conf.insertCheckboxes().setValue(false);
    }
  });
}
// os acompanhantes ganham o mesmo link do comprovante que já está no contratante
function comprovanteNosAcompanhantes_(sh) {
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues();
  var rich = sh.getRange(2, COL_COMPROV, dados.length, 1).getRichTextValues(), notas = sh.getRange(2, COL_COMPROV, dados.length, 1).getNotes();
  var link = {};
  dados.forEach(function (l, i) { var u = rich[i][0] && rich[i][0].getLinkUrl(); if (u && /^Contratante/.test(l[6])) link[l[1]] = { u: u, n: notas[i][0] }; });
  dados.forEach(function (l, i) {
    if (/^Contratante/.test(l[6]) || !link[l[1]] || (rich[i][0] && rich[i][0].getLinkUrl() === link[l[1]].u)) return;
    sh.getRange(i + 2, COL_COMPROV).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir comprovante').setLinkUrl(link[l[1]].u).build())
      .setFontWeight('bold').setNote(link[l[1]].n);
  });
}
// ======================================================================
// LEITURA AUTOMÁTICA DE COMPROVANTES E CONTRATOS (JPG, PNG, PDF)
// O Google Drive lê o texto do arquivo (OCR). Com isso a planilha:
//  - descobre de quem é um comprovante salvo na pasta com qualquer nome (ex.: "IMG-20261212-WA0003.jpg"),
//    pelo código BA-…, pelo nome do contratante/acompanhante ou pelo valor exato do sinal ou do total;
//  - confere o valor lido com o sinal/total da reserva e escreve na nota do "Abrir comprovante"
//    ("Leitura automática: R$ 540,00 · confere com o sinal ✓" ou "⚠ valor diferente");
//  - marca como assinado o contrato que alguém salvar na pasta "Bora Ali - Contratos assinados"
//    (ex.: contrato assinado em papel e escaneado), identificando a reserva pelo nome ou pelo texto.
// A conferência no Bradesco continua com o gestor: a leitura só avisa quando algo não bate.
// ======================================================================
var OCR_POR_RODADA = 6, ocrFeitos_ = 0, semReserva_ = [];
var MARCA_LEITURA = 'Leitura automática:';

function idDoLinkDrive_(url) { var m = /[-\w]{25,}/.exec(String(url || '')); return m ? m[0] : ''; }

// texto do arquivo pelo OCR do Drive (cópia temporária como Google Docs, exportada e apagada)
function textoDoArquivo_(arq) {
  var h = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, api = 'https://www.googleapis.com/drive/v3/files/';
  var mime = arq.getMimeType();
  if (mime === 'application/vnd.google-apps.document') return UrlFetchApp.fetch(api + arq.getId() + '/export?mimeType=text/plain', { headers: h }).getContentText('UTF-8');
  if (!/^image\/|application\/pdf/.test(mime)) throw new Error('tipo de arquivo não lido: ' + mime);
  var r = UrlFetchApp.fetch(api + arq.getId() + '/copy?ocrLanguage=pt&fields=id', {
    method: 'post', contentType: 'application/json', headers: h, muteHttpExceptions: true,
    payload: JSON.stringify({ name: 'leitura temporária ' + arq.getId(), mimeType: 'application/vnd.google-apps.document' })
  });
  if (r.getResponseCode() >= 300) throw new Error('OCR ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  var tmp = JSON.parse(r.getContentText()).id;
  try { return UrlFetchApp.fetch(api + tmp + '/export?mimeType=text/plain', { headers: h }).getContentText('UTF-8'); }
  finally { UrlFetchApp.fetch(api + tmp, { method: 'delete', headers: h, muteHttpExceptions: true }); }
}

function analisarComprovante_(texto) {
  // "R$ 1.080,00", "R$ 460,00" ou só "R$ 810" (Mercado Pago)
  var t = String(texto || ''), valores = [], m, re = /R\$\s*(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?)(?![\d,])/g;
  while ((m = re.exec(t))) { var v = numero_(m[1]); if (v > 0 && valores.indexOf(v) < 0) valores.push(v); }
  if (!valores.length) { re = /(?:valor|total|quantia)[^\d\n]{0,25}([\d.]{1,9},\d{2})/gi; while ((m = re.exec(t))) { var v2 = numero_(m[1]); if (v2 > 0 && valores.indexOf(v2) < 0) valores.push(v2); } }
  // datas: 11/12/2026, 11/12/26, 11/dez/2026, 11/dezembro/2026, 11 DEZ 2026
  var d = /(\d{2})\/(\d{2})\/(\d{4})/.exec(t) || /(\d{2})\/(\d{2})\/(\d{2})(?!\d)/.exec(t);
  if (!d) {
    var dm = /(\d{1,2})(?:\s+de)?[\s\/.-]+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s+de)?[\s\/.-]+(\d{4})/i.exec(t);
    if (dm) d = [dm[0], ('0' + dm[1]).slice(-2), ('0' + (['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].indexOf(dm[2].toLowerCase()) + 1)).slice(-2), dm[3]];
  }
  var cod = /BA[-_ ]?([A-Z0-9]{6})(?![A-Z0-9])/.exec(t.toUpperCase());
  return { valores: valores, data: d ? d[1] + '/' + d[2] + '/' + (d[3].length === 2 ? '20' + d[3] : d[3]) : '',
    pix: /\bpix\b/i.test(t), codigo: cod ? 'BA-' + cod[1] : '', norm: ' ' + normNome_(t) + ' ', vazio: t.replace(/\s/g, '').length < 15 };
}

// reserva (código) de um comprovante lido: código no texto > nome de quem viaja > valor exato entre as que esperam pagamento
function reservaPeloComprovante_(info, dados) {
  var ativos = {};
  dados.forEach(function (l) { if (l[1] && l[2] !== 'Cancelada') ativos[l[1]] = true; });
  if (info.codigo && ativos[info.codigo]) return info.codigo;
  var porNome = {};
  dados.forEach(function (l) {
    if (!ativos[l[1]]) return;
    var p = normNome_(l[7]).split(' ').filter(function (w) { return w.length >= 2; });
    if (p.length < 2) return;
    var sobrenomes = p.slice(1).filter(function (w) { return w.length >= 3 && ['dos', 'das', 'de', 'da', 'do'].indexOf(w) < 0; });
    if (info.norm.indexOf(' ' + p[0] + ' ') >= 0 && sobrenomes.some(function (w) { return info.norm.indexOf(' ' + w + ' ') >= 0; })) porNome[l[1]] = true;
  });
  var nomes = Object.keys(porNome);
  if (nomes.length === 1) return nomes[0];
  var cand = (nomes.length ? nomes : null);
  var porValor = [];
  dados.forEach(function (l) {
    if (!/^Contratante/.test(l[6]) || !ativos[l[1]] || (cand && cand.indexOf(l[1]) < 0)) return;
    if (!cand && l[2] !== 'Aguardando sinal' && l[2] !== 'Prazo vencido') return;
    if (conferirValorComprovante_(info, l).ok) porValor.push(l[1]);
  });
  return porValor.length === 1 ? porValor[0] : '';
}

function conferirValorComprovante_(info, l) {
  var total = numero_(l[21]), sinal = numero_(l[22]) || total / 2, perto = function (a, b) { return b > 0 && Math.abs(a - b) <= 0.05; };
  var achou = function (alvo) { return info.valores.filter(function (v) { return perto(v, alvo); })[0]; };
  if (achou(total)) return { ok: true, tipo: 'total', valor: achou(total) };
  if (achou(sinal)) return { ok: true, tipo: 'sinal', valor: achou(sinal) };
  if (l[2] === 'Sinal pago' && achou(total - sinal)) return { ok: true, tipo: 'restante', valor: achou(total - sinal) };
  // aniversariante do mês: desconto dado à parte (reserva feita antes do desconto automático do site)
  var pct = /^Sim/i.test(String(l[COL_NIVER - 1] || '')) ? numero_(DESCONTO_ANIVERSARIO) / 100 : 0;
  if (pct > 0 && pct < 1) {
    var f = 1 - pct, arred = function (v) { return Math.round(v * f * 100) / 100; };
    if (achou(arred(total))) return { ok: true, tipo: 'total com desconto de aniversário', valor: achou(arred(total)) };
    if (achou(arred(sinal))) return { ok: true, tipo: 'sinal com desconto de aniversário', valor: achou(arred(sinal)) };
  }
  return { ok: false, total: total, sinal: sinal };
}

function textoLeitura_(info, l) {
  if (info.vazio) return MARCA_LEITURA + ' não deu para ler o arquivo (foto escura ou cortada?) · conferir manualmente';
  var x = conferirValorComprovante_(info, l), quando = info.data ? ' · ' + info.data : '';
  if (x.ok) return MARCA_LEITURA + ' ' + brl_(x.valor) + quando + ' · confere com o ' + (x.tipo === 'total' ? 'valor total' : x.tipo) + ' ✓';
  if (!info.valores.length) return MARCA_LEITURA + ' ⚠ não achei o valor no comprovante' + quando + ' · conferir no Bradesco';
  return MARCA_LEITURA + ' ⚠ valor lido ' + info.valores.slice(0, 3).map(brl_).join(' / ') + quando + ' não bate com o sinal (' + brl_(x.sinal) + ') nem com o total (' + brl_(x.total) + ') · conferir no Bradesco';
}

// comprovantes já ligados (pelo site ou pela pasta) que ainda não foram lidos
function lerComprovantesPendentes_(sh) {
  if (!sh || sh.getLastRow() < 2) return 0;
  var n = sh.getLastRow() - 1, dados = sh.getRange(2, 1, n, CAB_RESERVAS.length).getValues();
  var rich = sh.getRange(2, COL_COMPROV, n, 1).getRichTextValues(), notas = sh.getRange(2, COL_COMPROV, n, 1).getNotes(), lidos = 0;
  for (var i = 0; i < n && ocrFeitos_ < OCR_POR_RODADA; i++) {
    var l = dados[i];
    if (!/^Contratante/.test(l[6]) || l[2] === 'Cancelada') continue;
    var url = rich[i][0] && rich[i][0].getLinkUrl(), nota = String(notas[i][0] || '');
    if (!url || nota.indexOf(MARCA_LEITURA) === 0) continue;
    var txt;
    try { ocrFeitos_++; txt = textoLeitura_(analisarComprovante_(textoDoArquivo_(DriveApp.getFileById(idDoLinkDrive_(url)))), l); }
    catch (e) { Logger.log('Leitura do comprovante ' + l[1] + ': ' + e); txt = MARCA_LEITURA + ' não deu para ler este arquivo · conferir manualmente'; }
    dados.forEach(function (o, k) { if (o[1] === l[1]) { var cel = sh.getRange(k + 2, COL_COMPROV); cel.setNote(txt + '\n' + String(cel.getNote() || '')); } });
    lidos++;
  }
  return lidos;
}

// contratos salvos à mão na pasta de contratos (assinados em papel, escaneados, ou PDF que veio por fora)
function sincronizarContratosPasta_(sh) {
  var it = DriveApp.getFoldersByName(PASTA_CONTRATOS);
  if (!it.hasNext() || !sh || sh.getLastRow() < 2) return [];
  var n = sh.getLastRow() - 1, dados = sh.getRange(2, 1, n, CAB_RESERVAS.length).getValues();
  var ligados = sh.getRange(2, COL_CT_PDF, n, 1).getRichTextValues().map(function (r) { return idDoLinkDrive_(r[0] && r[0].getLinkUrl()); }).join(' ');
  var porCodigo = {};
  dados.forEach(function (l, i) { if (l[1] && /^Contratante/.test(l[6])) porCodigo[l[1]] = { linha: i + 2, l: l }; });
  var feitos = [], fs = it.next().getFiles();
  while (fs.hasNext()) {
    var f = fs.next(), id = f.getId(), nomeArq = f.getName();
    if (ligados.indexOf(id) >= 0 || /^Bora Ali:/.test(f.getDescription() || '')) continue;
    var m = /BA[-_ ]?([A-Z0-9]{6})(?![A-Z0-9])/i.exec(nomeArq), codigo = m && porCodigo['BA-' + m[1].toUpperCase()] ? 'BA-' + m[1].toUpperCase() : '';
    if (!codigo && ocrFeitos_ < OCR_POR_RODADA) {
      try { ocrFeitos_++; var info = analisarComprovante_(textoDoArquivo_(f)); info.valores = []; codigo = reservaPeloComprovante_(info, dados); }
      catch (e) { Logger.log('Leitura do contrato ' + nomeArq + ': ' + e); }
      if (!codigo) { try { f.setDescription('Bora Ali: sem reserva reconhecida (lido em ' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM HH:mm') + ')'); } catch (e) { /* segue */ } }
    }
    if (!codigo || !porCodigo[codigo]) { if (!codigo) Logger.log('Contrato sem reserva reconhecida: ' + nomeArq); continue; }
    var c = porCodigo[codigo];
    if (c.l[COL_CT_EM - 1]) { try { f.setDescription('Bora Ali: reserva ' + codigo + ' já tinha contrato assinado'); } catch (e) { /* segue */ } continue; }
    if (!/^Contrato BA-/.test(nomeArq)) f.setName('Contrato ' + codigo + ' - ' + String(c.l[7]).trim() + ' - assinado em papel' + ((/\.([a-z0-9]+)$/i.exec(nomeArq) || [''])[0] || '').toLowerCase());
    sh.getRange(c.linha, COL_CONTRATO).setValue('Assinado ✓').setFontColor('#14532D').setFontWeight('bold');
    sh.getRange(c.linha, COL_CT_EM).setValue(f.getDateCreated()).setNumberFormat('dd/mm/yyyy hh:mm');
    sh.getRange(c.linha, COL_CT_PDF).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Abrir contrato').setLinkUrl(f.getUrl()).build());
    c.l[COL_CT_EM - 1] = f.getDateCreated();
    feitos.push(codigo);
  }
  return feitos;
}

// CONTRATO SÓ COM SINAL PAGO: reserva que não está "Sinal pago"/"Pago" e não assinou perde o "Aguardando assinatura"
function contratosSoComSinal_(sh) {
  var dados = sh.getRange(2, 1, sh.getLastRow() - 1, CAB_RESERVAS.length).getValues(), n = 0;
  dados.forEach(function (l, i) {
    var pago = l[2] === 'Sinal pago' || l[2] === 'Pago';
    if (pago || l[COL_CT_EM - 1] || !String(l[COL_CONTRATO - 1] || '').trim()) return;
    sh.getRange(i + 2, COL_CONTRATO).clearContent(); n++;
  });
  return n;
}
function puxarComprovantesMenu() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  var f = sincronizarComprovantesPasta_(true);
  var lidos = lerComprovantesPendentes_(sh);
  var ct = sincronizarContratosPasta_(sh);
  comprovanteNosAcompanhantes_(sh);
  var n = contratosSoComSinal_(sh);
  try { atualizarPainelContratos_(); } catch (e) { /* segue */ }
  SpreadsheetApp.getActive().toast((f.length ? 'Comprovantes ligados: ' + f.join(', ') + '.' : 'Nenhum comprovante novo na pasta.') +
    (lidos ? ' ' + lidos + ' comprovante(s) lido(s).' : '') + (ct.length ? ' Contratos marcados como assinados: ' + ct.join(', ') + '.' : '') +
    (semReserva_.length ? ' Sem reserva reconhecida: ' + semReserva_.join(', ') + ' (coloque o código BA-… no nome do arquivo).' : '') +
    (n ? ' ' + n + ' contrato(s) sem sinal pago foram retirados.' : ''), 'Bora Ali', 12);
}

// ======================================================================
// GRUPOS DE WHATSAPP: uma faixa por viagem (destino e data) com os passageiros CONFIRMADOS
// (Sinal pago ou Pago). Atualiza sozinha quando uma reserva é confirmada ou cancelada
// e a cada 10 minutos (com a conferência automática ligada).
// O gestor cola o link do grupo na faixa da viagem, envia o convite e marca "No grupo".
// O que o gestor marca/cola é guardado quando a aba se atualiza.
// ======================================================================
var CAB_GRUPOS = ['Nº', 'Passageiro', 'Telefone', 'Embarque', 'Reserva', 'Situação', 'No grupo', 'Convite', 'chave'];

function atualizarGruposMenu() {
  var n = atualizarGrupos_();
  SpreadsheetApp.getActive().setActiveSheet(SpreadsheetApp.getActive().getSheetByName(ABA_GRUPOS));
  SpreadsheetApp.getActive().toast(n ? n + ' viagem(ns) com reservas. A aba se atualiza sozinha quando um sinal é pago.' : 'Ainda não há reservas em viagens futuras.', 'Grupos de WhatsApp', 6);
}

function telWa_(t) {
  var d = String(t || '').replace(/\D/g, '');
  if (d.length >= 10 && d.length <= 11) d = '55' + d;
  return d.length >= 12 ? d : '';
}

function atualizarGrupos_() {
  var ss = SpreadsheetApp.getActive(), r = ss.getSheetByName(ABA_RESERVAS);
  if (!r) return 0;
  var NC = CAB_GRUPOS.length;
  var sh = ss.getSheetByName(ABA_GRUPOS) || ss.insertSheet(ABA_GRUPOS);
  // guarda o que o gestor já marcou: "No grupo" por passageiro e o link do grupo por viagem
  var marcado = {}, linkGrupo = {};
  if (sh.getLastRow() > 1 && sh.getLastColumn() >= NC) {
    sh.getRange(1, 1, sh.getLastRow(), NC).getValues().forEach(function (l) {
      var k = String(l[NC - 1] || '');
      if (/^GRUPO\|/.test(k)) { if (String(l[7] || '').trim()) linkGrupo[k] = String(l[7]).trim(); }
      else if (k && l[6] === true) marcado[k] = true;
    });
  }
  var dados = r.getLastRow() > 1 ? r.getRange(2, 1, r.getLastRow() - 1, CAB_RESERVAS.length).getDisplayValues() : [];
  // viagens: da Agenda (ordem, dia, vagas) + qualquer viagem que só aparece nas reservas
  var agenda = {}, ordem = [];
  lerLinhasAgenda_(true).forEach(function (v) { agenda[v.id] = v; ordem.push(v.id); });
  var porViagem = {}, telContratante = {};
  dados.forEach(function (l) { if (/^Contratante/.test(l[6])) telContratante[l[1]] = l[12]; });
  dados.forEach(function (l) {
    var id = l[3], st = l[2];
    if (!id || SEM_VAGA.indexOf(st) >= 0) return;
    var g = porViagem[id] || (porViagem[id] = { id: id, destino: l[4], data: l[5], conf: [], pend: 0 });
    if (st === 'Sinal pago' || st === 'Pago') g.conf.push(l); else g.pend++;
  });
  var ids = Object.keys(porViagem).filter(function (id) { return !viagemJaPassou_((agenda[id] || porViagem[id]).data); });
  ids.sort(function (a, b) {
    var fa = AUT_.fimDe((agenda[a] || porViagem[a]).data), fb = AUT_.fimDe((agenda[b] || porViagem[b]).data);
    return (fa ? fa.getTime() : 9e15) - (fb ? fb.getTime() : 9e15) || ordem.indexOf(a) - ordem.indexOf(b);
  });
  var V = function () { var l = []; for (var k = 0; k < NC; k++) l.push(''); return l; };
  var quando = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM HH:mm');
  var out = [], fmt = [];   // fmt: tipo de cada linha (titulo, faixa, cab, pax, vazio)
  var t = V(); t[0] = 'Grupos de WhatsApp por viagem · só passageiros confirmados (Sinal pago ou Pago) · atualizado em ' + quando; out.push(t); fmt.push('titulo');
  var a2 = V(); a2[0] = 'Como usar: crie o grupo no WhatsApp, cole o link de convite na coluna H da faixa da viagem, toque em "Enviar convite" de cada pessoa e marque "No grupo".'; out.push(a2); fmt.push('ajuda');
  var convites = [];   // [linha, formula]
  ids.forEach(function (id) {
    var g = porViagem[id], ag = agenda[id] || {};
    var vagas = ag.vagas, nConf = g.conf.length, chaveG = 'GRUPO|' + id;
    out.push(V()); fmt.push('vazio');
    var f = V();
    f[0] = g.destino + ' · ' + g.data + (ag.dia ? ' (' + ag.dia + ')' : '');
    f[4] = nConf + (vagas ? ' de ' + vagas + ' vagas' : (nConf === 1 ? ' confirmado' : ' confirmados'));
    f[5] = vagas && nConf >= vagas ? 'GRUPO COMPLETO' : (g.pend ? g.pend + ' aguardando sinal' : 'Montando');
    f[6] = 'Link do grupo →'; f[7] = linkGrupo[chaveG] || ''; f[8] = chaveG;
    out.push(f); fmt.push(vagas && nConf >= vagas ? 'faixaOk' : 'faixa');
    var linhaFaixa = out.length;
    var c = CAB_GRUPOS.slice(); c[8] = ''; out.push(c); fmt.push('cab');
    if (!nConf) { var z = V(); z[1] = 'Ninguém confirmado ainda.'; out.push(z); fmt.push('vazio'); return; }
    g.conf.sort(function (x, y) { return String(x[15]).localeCompare(y[15]) || String(x[1]).localeCompare(y[1]) || (/^Contratante/.test(x[6]) ? -1 : 1); });
    var jaConvidado = {};
    g.conf.forEach(function (l, i) {
      var proprio = telWa_(l[12]), resp = telWa_(l[33]), contr = telWa_(telContratante[l[1]]);
      var tel = proprio || resp || contr, origem = proprio ? '' : resp ? ' (responsável)' : contr ? ' (contratante)' : '';
      var p = V(), k = l[1] + '|' + String(l[7]).trim();
      p[0] = i + 1; p[1] = l[7]; p[2] = tel ? '+' + tel + origem : 'sem telefone';
      p[3] = l[15]; p[4] = l[1]; p[5] = l[2] + (/^Contratante/.test(l[6]) ? '' : ' · acompanhante'); p[6] = !!marcado[k]; p[8] = k;
      out.push(p); fmt.push('pax');
      if (tel && !jaConvidado[tel]) {
        jaConvidado[tel] = 1;
        var primeiro = String(l[7]).trim().split(/\s+/)[0];
        var msg = 'Oi, ' + primeiro + '! Aqui é da ' + NOME_AGENCIA + ' 💙🧡 Este é o grupo da viagem ' + g.destino + ' (' + g.data + '), com os avisos e o horário de embarque. Entre pelo link: ';
        convites.push([out.length, '=IF($H$' + linhaFaixa + '="","cole o link do grupo",HYPERLINK("https://wa.me/' + tel + '?text="&ENCODEURL("' + msg.replace(/"/g, '""') + '"&$H$' + linhaFaixa + '),"Enviar convite"))']);
      }
    });
  });
  if (!ids.length) { out.push(V()); fmt.push('vazio'); var nada = V(); nada[0] = 'Ainda não há reservas em viagens futuras.'; out.push(nada); fmt.push('vazio'); }
  // escreve tudo de uma vez
  sh.clear(); sh.clearNotes(); sh.clearConditionalFormatRules();
  try { sh.getRange(1, 1, sh.getMaxRows(), NC).removeCheckboxes(); } catch (e) {}
  if (sh.getMaxColumns() < NC) sh.insertColumnsAfter(sh.getMaxColumns(), NC - sh.getMaxColumns());
  if (sh.getMaxRows() < out.length + 5) sh.insertRowsAfter(sh.getMaxRows(), out.length + 5 - sh.getMaxRows());
  sh.getRange(1, 3, out.length, 1).setNumberFormat('@');
  var colH = out.map(function (l) { return [limpa_(l[7])]; });
  convites.forEach(function (cv) { colH[cv[0] - 1] = [fx_(cv[1], ss)]; });
  sh.getRange(1, 1, out.length, NC).setValues(out.map(function (l) { return l.map(function (x) { return typeof x === 'string' ? limpa_(x) : x; }); }));
  sh.getRange(1, 8, out.length, 1).setValues(colH);   // convites (fórmulas) de uma vez
  sh.getRange(1, 1).setFontSize(13).setFontWeight('bold').setFontColor('#06284D');
  sh.getRange(2, 1).setFontColor('#33445A').setFontStyle('italic');
  var caixas = [];
  fmt.forEach(function (tipo, i) {
    var row = sh.getRange(i + 1, 1, 1, NC - 1);
    if (tipo === 'faixa' || tipo === 'faixaOk') {
      row.setBackground(tipo === 'faixaOk' ? '#14532D' : '#06284D').setFontColor('#FFFFFF').setFontWeight('bold');
      sh.getRange(i + 1, 1).setFontSize(12);
      sh.getRange(i + 1, 8).setBackground('#FFFFFF').setFontColor('#0A4D8C').setFontWeight('normal')
        .setNote('Cole aqui o link de convite do grupo (WhatsApp › grupo › Convidar via link › Copiar link).');
      if (tipo === 'faixa') sh.getRange(i + 1, 6).setFontColor('#FFE2C4');
    } else if (tipo === 'cab') {
      row.setBackground('#DCE9F7').setFontColor('#06284D').setFontWeight('bold');
    } else if (tipo === 'pax') caixas.push('G' + (i + 1));
  });
  if (caixas.length) sh.getRangeList(caixas).insertCheckboxes();
  // passageiro já no grupo: linha verde clara
  var faixaPax = sh.getRange(3, 1, Math.max(out.length - 2, 1), NC - 1);
  sh.setConditionalFormatRules([SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$G3*1=1').setBackground('#E4F6EA').setRanges([faixaPax]).build()]);
  sh.hideColumns(NC);
  sh.setColumnWidth(1, 40); sh.setColumnWidth(2, 240); sh.setColumnWidth(3, 190); sh.setColumnWidth(4, 170);
  sh.setColumnWidth(5, 120); sh.setColumnWidth(6, 170); sh.setColumnWidth(7, 110); sh.setColumnWidth(8, 220);
  sh.setFrozenRows(2);
  return ids.length;
}

// ======================================================================
// AGENDA SEPARADA POR CATEGORIA: uma faixa colorida para cada categoria (praias, fim de semana, ...)
// e as viagens agrupadas embaixo dela. Ao escolher/trocar a categoria, a linha vai sozinha para o grupo.
// As faixas ficam com o id vazio, então o site não as trata como viagem.
// ======================================================================
var ORDEM_CATEGORIAS_ = ['praia', 'fds', 'parques', 'natureza', 'passeios'];
var NOMES_CATEGORIA_ = { praia: 'PRAIAS', fds: 'FIM DE SEMANA', parques: 'PARQUES', natureza: 'NATUREZA', passeios: 'PASSEIOS' };
var CORES_CATEGORIA_ = { praia: '#0A6FB5', fds: '#6B3FA0', parques: '#1E8A4C', natureza: '#4F7D1E', passeios: '#C25E12', '': '#55657A' };
var MARCA_FAIXA_ = '━━ ';

function organizarAgendaMenu() {
  var a = SpreadsheetApp.getActive().getSheetByName(ABA_AGENDA);
  if (!a) return;
  organizarAgendaPorCategoria_(a);
  SpreadsheetApp.getActive().setActiveSheet(a);
  SpreadsheetApp.getActive().toast('Agenda separada por categoria. Ao escolher a categoria de uma viagem, ela vai sozinha para o grupo certo.', 'Agenda organizada', 6);
}

// devolve a linha nova da viagem "alvo" (id, ou "#linha" para uma linha ainda sem id)
function organizarAgendaPorCategoria_(a, alvo) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return 0;
  try {
    var m = mapaAgenda_(a);
    if (!m.categoria || !m.id || !m.data) return 0;
    var alvoLinha = (/^#(\d+)$/.exec(alvo || '') || [])[1] ? +alvo.slice(1) : 0;
    // 1) tira as faixas antigas (de baixo para cima)
    var ult = a.getLastRow();
    if (ult < 2) return 0;
    var ids = a.getRange(2, m.id, ult - 1, 1).getDisplayValues(), dts = a.getRange(2, m.data, ult - 1, 1).getDisplayValues();
    for (var i = ids.length - 1; i >= 0; i--) {
      if (!ids[i][0] && String(dts[i][0]).indexOf(MARCA_FAIXA_) === 0) {
        if (alvoLinha && i + 2 < alvoLinha) alvoLinha--;
        a.deleteRow(i + 2);
      }
    }
    ult = a.getLastRow();
    if (ult < 2) return 0;
    var n = ult - 1, nc = a.getLastColumn();
    var v = a.getRange(2, 1, n, nc).getDisplayValues();
    var C = function (r, k) { return m[k] ? String(r[m[k] - 1]).trim() : ''; };
    // 2) chave de ordem: categoria › ativas primeiro › data › destino (linhas vazias no fim)
    var chaves = v.map(function (r, i) {
      var cat = C(r, 'categoria').toLowerCase(), vazia = !C(r, 'id') && !C(r, 'destino') && !C(r, 'data') && !cat;
      var ic = vazia ? 999 : (ORDEM_CATEGORIAS_.indexOf(cat) >= 0 ? ORDEM_CATEGORIAS_.indexOf(cat) : (cat ? 90 : 95));
      var inativa = /^n[aã]o$/i.test(C(r, 'ativo')) ? 1 : 0;
      var f = AUT_.fimDe(C(r, 'data')), ts = f ? f.getTime() : 9e15;
      return ('000' + ic).slice(-3) + '|' + inativa + '|' + ('0000000000000000' + Math.round(ts)).slice(-16) + '|' +
        chaveDestino_(C(r, 'destino')) + '|' + ('00000' + i).slice(-5);
    });
    var marca = chaves.map(function (k, i) { return k; });
    var ordenado = chaves.slice().sort();
    if (ordenado.join() !== chaves.join()) {
      // as contas (fórmula no cabeçalho) saem durante a ordenação e voltam depois
      var fR = m.reservadas ? a.getRange(1, m.reservadas).getFormula() : '', fS = m.restantes ? a.getRange(1, m.restantes).getFormula() : '';
      if (fR) a.getRange(1, m.reservadas).setValue('reservadas');
      if (fS) a.getRange(1, m.restantes).setValue('restantes');
      try {
        a.insertColumnAfter(nc);
        a.getRange(2, nc + 1, n, 1).setValues(chaves.map(function (k) { return [k]; }));
        a.getRange(2, 1, n, nc + 1).sort({ column: nc + 1, ascending: true });
        marca = a.getRange(2, nc + 1, n, 1).getValues().map(function (x) { return x[0]; });
        a.deleteColumn(nc + 1);
      } finally {
        if (fR) a.getRange(1, m.reservadas).setFormula(fR);
        if (fS) a.getRange(1, m.restantes).setFormula(fS);
      }
    }
    // linha nova do alvo
    var linhaAlvo = 0;
    var v2 = a.getRange(2, 1, n, nc).getDisplayValues();
    if (alvo && !alvoLinha) v2.forEach(function (r, i) { if (!linhaAlvo && C(r, 'id') === alvo) linhaAlvo = i + 2; });
    if (alvoLinha) { var antiga = alvoLinha - 2; marca.forEach(function (k, i) { if (+k.slice(-5) === antiga) linhaAlvo = i + 2; }); }
    // 3) faixas: uma antes de cada grupo (de baixo para cima)
    var grupos = [];
    v2.forEach(function (r, i) {
      var cat = C(r, 'categoria').toLowerCase(), vazia = !C(r, 'id') && !C(r, 'destino') && !C(r, 'data') && !cat;
      if (vazia) return;
      var g = ORDEM_CATEGORIAS_.indexOf(cat) >= 0 ? cat : (cat ? cat : '');
      var ultG = grupos[grupos.length - 1];
      if (ultG && ultG.cat === g) ultG.n++; else grupos.push({ cat: g, inicio: i + 2, n: 1, ativas: 0 });
      if (!/^n[aã]o$/i.test(C(r, 'ativo'))) grupos[grupos.length - 1].ativas++;
    });
    for (var g = grupos.length - 1; g >= 0; g--) {
      var gr = grupos[g], lin = gr.inicio;
      a.insertRowBefore(lin);
      if (linhaAlvo >= lin) linhaAlvo++;
      var faixa = a.getRange(lin, 1, 1, a.getLastColumn());
      faixa.clearDataValidations().clearNote().setFontStyle('normal');
      faixa.setBackground(CORES_CATEGORIA_[gr.cat] || '#55657A').setFontColor('#FFFFFF').setFontWeight('bold');
      var nome = gr.cat ? (NOMES_CATEGORIA_[gr.cat] || gr.cat.toUpperCase()) : 'SEM CATEGORIA (escolha na coluna categoria)';
      a.getRange(lin, m.data).setNumberFormat('@').setValue(MARCA_FAIXA_ + nome + '  ·  ' + gr.n + (gr.n === 1 ? ' viagem' : ' viagens') +
        (gr.ativas !== gr.n ? ' (' + gr.ativas + ' no site)' : '')).setFontSize(12);
      a.setRowHeight(lin, 30);
    }
    limparCacheAgenda_();
    try { ajustarAlturasAgenda_(a); } catch (e) { /* segue */ }
    return linhaAlvo;
  } finally { lock.releaseLock(); }
}

// linhas da Agenda sempre com a mesma altura: texto longo (descrição, embarques...) fica numa linha só
// dentro da célula (o texto inteiro aparece ao clicar). As faixas de categoria ficam um pouco mais altas.
var ALTURA_LINHA_AGENDA_ = 24;
function ajustarAlturasAgenda_(a) {
  var m = mapaAgenda_(a), max = a.getMaxRows(), nc = a.getMaxColumns();
  if (max < 2) return;
  a.getRange(2, 1, max - 1, nc).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP).setVerticalAlignment('middle');
  a.setRowHeightsForced(2, max - 1, ALTURA_LINHA_AGENDA_);
  if (m.id && m.data && a.getLastRow() >= 2) {
    var ids = a.getRange(2, m.id, a.getLastRow() - 1, 1).getDisplayValues(), dts = a.getRange(2, m.data, a.getLastRow() - 1, 1).getDisplayValues();
    ids.forEach(function (r, i) { if (!r[0] && String(dts[i][0]).indexOf(MARCA_FAIXA_) === 0) { a.setRowHeightsForced(i + 2, 1, 32); a.getRange(i + 2, m.data).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW); } });
  }
  a.setRowHeightsForced(1, 1, 42);
}

// texto do prazo de quitação no contrato
function textoQuitacao_(lim, pagoEm, dataViagem) {
  if (!(lim instanceof Date)) lim = prazoQuitacao_(pagoEm instanceof Date ? pagoEm : new Date(), dataViagem);
  if (!(lim instanceof Date)) return 'Até o dia do embarque.';
  return 'Até ' + Utilities.formatDate(lim, 'America/Sao_Paulo', 'dd/MM/yyyy') + ' (' + DIAS_ANTES_QUITAR + ' dias antes da viagem). ' +
    'Se o restante não for pago até essa data, a reserva é cancelada automaticamente e a vaga é liberada.';
}

// ======================================================================
// ABA "CONTRATOS E COMPROVANTES": uma linha por reserva, com tudo de pagamento, comprovante e contrato
// num lugar só, e a coluna "O que fazer" dizendo o próximo passo. Atualiza sozinha (a cada 10 minutos,
// quando chega comprovante, quando o cliente assina e quando o Status muda).
// Dá para mexer aqui mesmo: mudar a Situação e marcar "Pix conferido" (vai para a aba Reservas).
// ======================================================================
var ABA_PAINEL = 'Contratos e comprovantes';
var CAB_PAINEL = ['Reserva', 'Cliente', 'Viagem', 'Situação', 'Pagamento', 'Comprovante', 'Pix conferido', 'Contrato', 'O que fazer'];
var PN = {}; CAB_PAINEL.forEach(function (h, i) { PN[h] = i + 1; });   // nº da coluna pelo nome
// tom → seção, cor forte (faixa e destaque) e cor clara (linha)
var SECOES_PAINEL = [
  { tom: 'acao', titulo: 'CONFERIR AGORA', forte: '#C0392B', clara: '#FDECEA' },
  { tom: 'assinar', titulo: 'PENDENTE (contrato, restante ou telefone)', forte: '#B7791F', clara: '#FFF6DB' },
  { tom: 'espera', titulo: 'ESPERANDO O CLIENTE PAGAR', forte: '#2B6CB0', clara: '#EBF3FC' },
  { tom: 'ok', titulo: 'TUDO CERTO', forte: '#2F855A', clara: '#EAF7EF' },
  { tom: 'fora', titulo: 'CANCELADAS OU VENCIDAS', forte: '#718096', clara: '#F4F5F7' }
];

function criarAbaPainel_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ABA_PAINEL);
  if (sh) return sh;
  var res = ss.getSheetByName(ABA_RESERVAS);
  sh = ss.insertSheet(ABA_PAINEL, res ? res.getIndex() : ss.getNumSheets());
  sh.setTabColor('#7A3608');
  return sh;
}

// o próximo passo de cada reserva (usado na aba de contratos e na coluna "O que fazer" da aba Reservas)
function situacaoContrato_(l, temComprov, hoje, leitura) {
  var st = l[2], pago = st === 'Sinal pago' || st === 'Pago', fora = st === 'Cancelada' || st === 'Prazo vencido';
  var total = numero_(l[21]), sinal = numero_(l[22]) || total / 2;
  var assinado = !!l[COL_CT_EM - 1], conferido = l[COL_CONFERIDO - 1] === true, quitar = l[COL_QUITAR - 1];
  var fazer = [], tom = 'ok';
  if (fora) { fazer.push(st === 'Cancelada' ? 'Cancelada' : 'Prazo do pagamento vencido: vaga liberada'); tom = 'fora'; }
  else if (!pago) { fazer.push('Esperando pagar ' + (quitaJa_(l) ? 'o valor total' : 'o sinal') + (l[COL_PRAZO - 1] instanceof Date ? ' até ' + Utilities.formatDate(l[COL_PRAZO - 1], 'America/Sao_Paulo', 'dd/MM HH:mm') : '')); tom = 'espera'; }
  else {
    if (!temComprov) { fazer.push('Falta o comprovante: peça ao cliente ou salve na pasta do Drive'); tom = 'acao'; }
    else if (!conferido) { fazer.push(/⚠/.test(leitura || '') ? 'Comprovante não bate com o valor: conferir no Bradesco antes de marcar ✓' : 'Conferir o Pix no Bradesco e marcar ✓'); tom = 'acao'; }
    if (!assinado) { fazer.push('Contrato não assinado: toque em "Enviar contrato"'); if (tom === 'ok') tom = 'assinar'; }
    if (st === 'Sinal pago' && quitar instanceof Date && Math.round((quitar - hoje) / 86400000) <= 5) {
      fazer.push('Cobrar o restante (' + brl_(total - sinal) + ') até ' + Utilities.formatDate(quitar, 'America/Sao_Paulo', 'dd/MM')); if (tom === 'ok') tom = 'assinar';
    }
  }
  if (!fora && !telBom_(l[12])) { fazer.push('Telefone parece errado: corrija na aba Reservas'); if (tom === 'ok') tom = 'assinar'; }
  if (!fazer.length) fazer.push('Tudo certo ✓');
  return { tom: tom, texto: fazer.join(' · '), pago: pago, fora: fora, total: total, sinal: sinal, assinado: assinado, conferido: conferido, quitar: quitar };
}

function atualizarPainelContratos_() {
  var ss = SpreadsheetApp.getActive(), res = ss.getSheetByName(ABA_RESERVAS);
  if (!res || res.getLastRow() < 2) return 0;
  if (res.getMaxColumns() < CAB_RESERVAS.length) garantirColunasReservas_();
  var sh = criarAbaPainel_();
  var n = res.getLastRow() - 1, larg = CAB_RESERVAS.length;
  var v = res.getRange(2, 1, n, larg).getValues(), dv = res.getRange(2, 1, n, larg).getDisplayValues();
  var rtCt = res.getRange(2, COL_CONTRATO, n, 1).getRichTextValues(), rtPdf = res.getRange(2, COL_CT_PDF, n, 1).getRichTextValues();
  var notasCp = res.getRange(2, COL_COMPROV, n, 1).getNotes();
  var rtCp = res.getRange(2, COL_COMPROV, n, 1).getRichTextValues(), rtCf = res.getRange(2, COL_CONFIRMA, n, 1).getRichTextValues();
  var pessoas = {}, linhas = [];
  v.forEach(function (l) { if (l[1] && l[2] !== 'Cancelada') pessoas[l[1]] = (pessoas[l[1]] || 0) + 1; });
  var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  var colFazer = [], corFazer = [];
  v.forEach(function (l, i) {
    colFazer.push(['']); corFazer.push([null]);
    if (!l[1] || !/^Contratante/.test(l[6])) return;
    var urlCp = rtCp[i][0] && rtCp[i][0].getLinkUrl(), urlPdf = rtPdf[i][0] && rtPdf[i][0].getLinkUrl();
    var urlCt = rtCt[i][0] && rtCt[i][0].getLinkUrl(), urlCf = rtCf[i][0] && rtCf[i][0].getLinkUrl();
    var leitura = String(notasCp[i][0] || '').indexOf(MARCA_LEITURA) === 0 ? String(notasCp[i][0]).split('\n')[0] : '';
    var x = situacaoContrato_(l, !!urlCp, hoje, leitura), sec = SECOES_PAINEL.filter(function (q) { return q.tom === x.tom; })[0];
    colFazer[i] = [x.texto]; corFazer[i] = [sec.clara];
    var st = l[2], pg;
    if (st === 'Pago') pg = 'Quitado ' + brl_(x.total);
    else if (st === 'Sinal pago') pg = 'Sinal pago · falta ' + brl_(x.total - x.sinal) + (x.quitar instanceof Date ? ' até ' + Utilities.formatDate(x.quitar, 'America/Sao_Paulo', 'dd/MM') : '');
    else pg = (quitaJa_(l) ? 'Vai pagar o total ' : 'Vai pagar o sinal ') + brl_(quitaJa_(l) ? x.total : x.sinal);
    var tel = telWa_(l[12]), qtd = pessoas[l[1]] || 1;
    var ctTxt = x.assinado ? 'Assinado ✓ (abrir PDF)' : (x.pago ? 'Enviar contrato' : 'Só depois do pagamento');
    linhas.push({
      tom: x.tom, data: dataDaViagem_(l[5]), sec: sec,
      vals: [l[1], String(l[7]).trim() + (qtd > 1 ? '  +' + (qtd - 1) : ''), l[4] + ' · ' + dv[i][5], st, pg,
        urlCp ? 'Abrir comprovante' + (/✓/.test(leitura) ? ' · valor confere' : /⚠/.test(leitura) ? ' · ⚠ conferir valor' : '') : (x.pago ? 'Falta' : '—'), x.conferido, ctTxt, x.texto],
      links: { 2: tel ? 'https://wa.me/' + tel : '', 6: urlCp || '', 8: x.assinado ? (urlPdf || '') : (x.pago ? (urlCf || urlCt || '') : '') }
    });
  });
  // "O que fazer" também na aba Reservas
  res.getRange(2, COL_FAZER, n, 1).setValues(colFazer).setBackgrounds(corFazer).setFontWeight('bold').setWrap(false);
  // monta a aba em seções
  sh.setFrozenRows(0); sh.setFrozenColumns(0);
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clear(); sh.clearConditionalFormatRules(); sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();
  var nc = CAB_PAINEL.length;
  if (sh.getMaxColumns() < nc) sh.insertColumnsAfter(sh.getMaxColumns(), nc - sh.getMaxColumns());
  if (sh.getMaxColumns() > nc) sh.showColumns(nc + 1, sh.getMaxColumns() - nc);
  var dups = duplicadasRecentes_().filter(function (a) { return a.ts && Date.now() - a.ts < 7 * 86400000; });
  var conta = {}; linhas.forEach(function (x) { conta[x.tom] = (conta[x.tom] || 0) + 1; });
  sh.getRange(1, 1, 1, nc).setBackground('#06284D');
  sh.getRange(1, 1).setValue('CONTRATOS E COMPROVANTES   ' + (conta.acao ? '🔴 ' + conta.acao + ' para conferir   ' : '') + (conta.assinar ? '🟡 ' + conta.assinar + ' pendente(s)   ' : '') +
    (conta.espera ? '🔵 ' + conta.espera + ' esperando pagamento   ' : '') + (conta.ok ? '🟢 ' + conta.ok + ' tudo certo   ' : '') + (dups.length ? '🗑 ' + dups.length + ' duplicada(s) apagada(s)   ' : '') + '·  atualizado ' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM HH:mm'))
    .setFontWeight('bold').setFontSize(12).setFontColor('#FFFFFF').setVerticalAlignment('middle')
    .setNote('Dá para mudar a "Situação" e marcar "Pix conferido" aqui: a aba Reservas é atualizada junto.\nToque no nome do cliente para abrir o WhatsApp dele.\n"Enviar contrato" abre a mensagem de confirmação com o link do contrato.');
  sh.setRowHeight(1, 40);
  sh.getRange(2, 1, 1, nc).setValues([CAB_PAINEL]).setFontWeight('bold').setFontColor('#06284D').setBackground('#DCE6F2').setVerticalAlignment('middle')
    .setBorder(null, null, true, null, null, null, '#06284D', SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sh.getRange(2, PN['Situação']).setNote('Pode mudar aqui: a reserva inteira muda na aba Reservas.');
  sh.getRange(2, PN['Pix conferido']).setNote('Marque depois de ver no app do Bradesco que o Pix entrou.');
  sh.setRowHeight(2, 28);
  var linha = 3, blocos = [];
  SECOES_PAINEL.forEach(function (sec) {
    var grupo = linhas.filter(function (x) { return x.tom === sec.tom; }).sort(function (a, b) { return (a.data || 9e15) - (b.data || 9e15); });
    if (!grupo.length) return;
    blocos.push({ titulo: linha, ini: linha + 1, qtd: grupo.length, sec: sec, grupo: grupo });
    linha += grupo.length + 2;   // título + linhas + uma linha em branco
  });
  var precisa = Math.max(linha, 4);
  if (sh.getMaxRows() < precisa) sh.insertRowsAfter(sh.getMaxRows(), precisa - sh.getMaxRows());
  blocos.forEach(function (b) {
    sh.getRange(b.titulo, 1).setValue(b.sec.titulo + '  (' + b.qtd + ')');
    sh.getRange(b.titulo, 1, 1, nc).setBackground(b.sec.forte).setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
    sh.setRowHeight(b.titulo, 24);
    var r = sh.getRange(b.ini, 1, b.qtd, nc);
    r.setValues(b.grupo.map(function (x) { return x.vals; })).setVerticalAlignment('middle').setWrap(true).setFontSize(10).setFontColor('#1A202C')
      .setBackground('#FFFFFF').setBorder(null, null, true, null, null, true, '#E2E8F0', SpreadsheetApp.BorderStyle.SOLID);
    [2, 6, 8].forEach(function (col) {
      sh.getRange(b.ini, col, b.qtd, 1).setRichTextValues(b.grupo.map(function (x) {
        var t = String(x.vals[col - 1] || ' '), rb = SpreadsheetApp.newRichTextValue().setText(t);
        if (x.links[col]) rb.setLinkUrl(x.links[col]);
        return [rb.build()];
      }));
    });
    sh.getRange(b.ini, 1, b.qtd, 1).setFontWeight('bold').setBackground(b.sec.clara)
      .setBorder(null, true, null, null, null, null, b.sec.forte, SpreadsheetApp.BorderStyle.SOLID_THICK);
    sh.getRange(b.ini, PN['O que fazer'], b.qtd, 1).setBackground(b.sec.clara).setFontWeight('bold').setFontColor(b.sec.forte === '#718096' ? '#4A5568' : b.sec.forte);
    sh.getRange(b.ini, PN['Situação'], b.qtd, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build()).setFontWeight('bold');
    sh.getRange(b.ini, PN['Pix conferido'], b.qtd, 1).insertCheckboxes().setHorizontalAlignment('center');
    sh.getRange(b.ini, PN['Contrato'], b.qtd, 1).setFontWeight('bold');
    for (var k = 0; k < b.qtd; k++) sh.setRowHeight(b.ini + k, 34);
  });
  if (!blocos.length) sh.getRange(3, 1).setValue('Nenhuma reserva ainda.');
  // aviso das reservas duplicadas apagadas nos últimos 7 dias
  if (dups.length) {
    var ld = Math.max(linha, 3);
    if (sh.getMaxRows() < ld + dups.length + 1) sh.insertRowsAfter(sh.getMaxRows(), ld + dups.length + 1 - sh.getMaxRows());
    sh.getRange(ld, 1).setValue('🗑 RESERVAS DUPLICADAS APAGADAS  (' + dups.length + ', últimos 7 dias · cópia na aba escondida "' + ABA_DUPLICADAS + '")');
    sh.getRange(ld, 1, 1, nc).setBackground('#4A5568').setFontColor('#FFFFFF').setFontWeight('bold').setFontSize(10);
    sh.getRange(ld + 1, 1, dups.length, nc).setValues(dups.map(function (a) {
      return [a.apagada, a.nome, a.viagem, 'Apagada', 'Era "' + a.status + '"', '—', false, '—', 'Duplicada de ' + a.mantida + ' (fica esta) · apagada em ' + a.quando];
    })).setBackground('#F4F5F7').setFontColor('#4A5568').setFontSize(10).setVerticalAlignment('middle');
    sh.getRange(ld + 1, PN['Pix conferido'], dups.length, 1).clearContent();
  }
  sh.setFrozenRows(2);   // sem coluna congelada: os títulos das seções aparecem inteiros
  [96, 210, 170, 112, 210, 130, 74, 170, 360].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  if (sh.getMaxColumns() > nc) sh.hideColumns(nc + 1, sh.getMaxColumns() - nc);
  sh.setHiddenGridlines(true);
  return linhas.length;
}

// celular com DDD: 11 números com 9 na frente (ou fixo com 10); aceita o +55 na frente
function telBom_(t) {
  var d = String(t || '').replace(/\D/g, '');
  if (d.length >= 12 && d.indexOf('55') === 0) d = d.slice(2);
  return (d.length === 11 && d.charAt(2) === '9' && +d.slice(0, 2) >= 11) || (d.length === 10 && +d.slice(0, 2) >= 11);
}
// "02/01" ou "30/12 a 01/01" → data da viagem (para ordenar)
function dataDaViagem_(t) {
  var m = /(\d{1,2})\/(\d{1,2})/.exec(String(t || ''));
  if (!m) return null;
  var hoje = new Date(), d = new Date(hoje.getFullYear(), +m[2] - 1, +m[1]);
  if (d - hoje < -60 * 86400000) d.setFullYear(d.getFullYear() + 1);
  return d.getTime();
}

// mexer na aba: Situação e Pix conferido voltam para a aba Reservas
function aoEditarPainel_(sh, range) {
  if (range.getRow() < 3) return;
  var col = range.getColumn();
  if (range.getNumColumns() > 1 || (col !== PN['Situação'] && col !== PN['Pix conferido'])) {
    SpreadsheetApp.getActive().toast('Nesta aba só dá para mudar "Situação" e "Pix conferido". O resto vem da aba Reservas e volta ao normal na próxima atualização.', 'Bora Ali', 7);
    return;
  }
  var res = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  var dados = res.getRange(2, 1, res.getLastRow() - 1, 7).getValues();
  var vals = sh.getRange(range.getRow(), 1, range.getNumRows(), CAB_PAINEL.length).getValues(), feitos = [];
  vals.forEach(function (l) {
    var codigo = l[0];
    if (!/^BA-/.test(codigo)) return;
    var linhaC = 0;
    dados.forEach(function (x, i) { if (!linhaC && x[1] === codigo && /^Contratante/.test(x[6])) linhaC = i + 2; });
    if (!linhaC) return;
    if (col === PN['Pix conferido']) {
      res.getRange(linhaC, COL_CONFERIDO).insertCheckboxes().setValue(l[PN['Pix conferido'] - 1] === true);
    } else {
      var st = l[PN['Situação'] - 1];
      if (STATUS.indexOf(st) < 0) return;
      res.getRange(linhaC, 3).setValue(st);
      aplicarStatusNaReserva_(res, codigo, st);
    }
    feitos.push(codigo);
  });
  limparCacheAgenda_();
  atualizarPainelContratos_();
  if (feitos.length) SpreadsheetApp.getActive().toast(feitos.join(', ') + ': atualizado na aba Reservas.', 'Bora Ali', 5);
}

function abrirPainelContratos() {
  var n = atualizarPainelContratos_();
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_PAINEL);
  SpreadsheetApp.getActive().setActiveSheet(sh);
  SpreadsheetApp.getActive().toast(n + ' reserva(s). Vermelho = conferir agora · amarelo = contrato ou restante pendente · verde = tudo certo.', 'Bora Ali', 8);
}

// =====================================================================
// BANCO DE DADOS (Supabase): cópia das reservas para o cadastro de clientes
// A planilha continua sendo o sistema do dia a dia. A cada 10 minutos (ou pelo menu)
// as linhas da aba Reservas são copiadas para o Supabase, onde os gestores também
// cadastram os clientes antigos (página gestao/clientes.html do site).
// A chave secreta fica guardada no projeto (Propriedades do script), nunca na planilha nem no site.
// =====================================================================
var SUPABASE_URL = 'https://vwndhjoqzecepqbglgbl.supabase.co';
var SUPABASE_LOTE = 300;
var SB_CAMPOS = { 'Recebido em': 'recebido_em', 'Código': 'codigo', 'Status': 'status', 'ID viagem': 'viagem_id',
  'Destino': 'destino', 'Data': 'data_viagem', 'Tipo': 'tipo', 'Nome': 'nome', 'CPF': 'cpf', 'Nascimento': 'nascimento',
  'Telefone': 'telefone', 'E-mail': 'email', 'Embarque': 'embarque', 'Pagamento': 'pagamento',
  'Total da reserva': 'total_reserva', 'Valor do passageiro': 'valor_passageiro', 'Aceita novidades': 'aceita_novidades' };

function chaveSupabase_() { return PropertiesService.getScriptProperties().getProperty('SUPABASE_SECRET_KEY') || ''; }

function configurarSupabase() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Ligar o banco de dados (Supabase)',
    'Cole a chave secreta do projeto (Supabase › Project Settings › API Keys › Secret keys, começa com sb_secret_).\n' +
    'Ela fica guardada em segredo no projeto, fora da planilha. Para desligar, deixe em branco.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var k = r.getResponseText().trim(), props = PropertiesService.getScriptProperties();
  if (!k) { props.deleteProperty('SUPABASE_SECRET_KEY'); ui.alert('Banco de dados desligado. A planilha segue funcionando normalmente.'); return; }
  props.setProperty('SUPABASE_SECRET_KEY', k);
  var t = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/reservas?select=id&limit=1', { muteHttpExceptions: true, headers: { apikey: k } });
  if (t.getResponseCode() !== 200) { ui.alert('A chave não funcionou (erro ' + t.getResponseCode() + '). Confira se copiou a chave secreta inteira.'); return; }
  var res = sincronizarSupabase(true);
  try { puxarClientesSupabase(); } catch (e) { /* segue */ }
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'sincronizarSupabaseAgendado') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('sincronizarSupabaseAgendado').timeBased().everyMinutes(10).create();
  ui.alert('Banco de dados ligado! ' + res.enviadas + ' linhas de reserva copiadas agora.\nOs clientes cadastrados na área da gestão estão na aba "' + ABA_CADASTRADOS + '".\nDaqui pra frente tudo se atualiza sozinho a cada 10 minutos.');
}

function sincronizarSupabaseMenu() {
  if (!chaveSupabase_()) { SpreadsheetApp.getUi().alert('Primeiro use "Ligar o banco de dados" e cole a chave secreta.'); return; }
  var res = sincronizarSupabase(false);
  SpreadsheetApp.getUi().alert(res.erro ? 'Não deu certo: ' + res.erro : 'Pronto! ' + res.enviadas + ' linhas de reserva copiadas para o banco de dados.');
}
function sincronizarSupabaseAgendado() {
  if (!chaveSupabase_()) return;
  sincronizarSupabase(true);
  try { puxarClientesSupabase(); } catch (e) { Logger.log('Supabase clientes: ' + e); }
  try { copiarAgendaDoCrm_(); } catch (e2) { Logger.log('Agenda do CRM: ' + e2); }
}

function numBR_(v) {
  if (typeof v === 'number') return v;
  var s = String(v || '').replace(/[^\d,.\-]/g, '');
  if (!s) return null;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  var n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function linhaParaSupabase_(cab, valores, exibidos, ordem) {
  var o = { ordem: ordem, dados: {} }, tz = Session.getScriptTimeZone();
  cab.forEach(function (h, i) {
    if (!h) return;
    o.dados[h] = exibidos[i];
    var campo = SB_CAMPOS[h];
    if (!campo) return;
    var v = valores[i];
    if (campo === 'recebido_em') o[campo] = v instanceof Date ? v.toISOString() : null;
    else if (campo === 'total_reserva' || campo === 'valor_passageiro') o[campo] = numBR_(v);
    else if (campo === 'aceita_novidades') o[campo] = /^s/i.test(String(v));
    else if (v instanceof Date) o[campo] = Utilities.formatDate(v, tz, campo === 'data_viagem' ? 'dd/MM' : 'dd/MM/yyyy');
    else o[campo] = String(v === null || v === undefined ? '' : v).trim() || null;
  });
  return o;
}

function sincronizarSupabase(silencioso) {
  var k = chaveSupabase_();
  if (!k) return { enviadas: 0, erro: 'chave não configurada' };
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 2) return { enviadas: 0 };
  var rg = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn());
  var val = rg.getValues(), exi = rg.getDisplayValues(), cab = exi[0];
  var iCod = cab.indexOf('Código'), contagem = {}, linhas = [], nl = val.length;
  var rtCp = sh.getRange(1, COL_COMPROV, nl, 1).getRichTextValues(), ntCp = sh.getRange(1, COL_COMPROV, nl, 1).getNotes();
  var rtPdf = sh.getRange(1, COL_CT_PDF, nl, 1).getRichTextValues();
  for (var r = 1; r < nl; r++) {
    var cod = String(val[r][iCod] || '').trim();
    if (!cod) continue;
    contagem[cod] = (contagem[cod] || 0) + 1;
    var o = linhaParaSupabase_(cab, val[r], exi[r], contagem[cod]), nota = String(ntCp[r][0] || '');
    o.dados._comprovante_url = (rtCp[r][0] && rtCp[r][0].getLinkUrl()) || '';
    o.dados._comprovante_leitura = nota.indexOf(MARCA_LEITURA) === 0 ? nota.split('\n')[0].slice(MARCA_LEITURA.length).trim() : '';
    o.dados._comprovantes = (nota.match(/https:\/\/drive\.google\.com\/\S+/g) || []).length;
    o.dados._contrato_url = (rtPdf[r][0] && rtPdf[r][0].getLinkUrl()) || '';
    linhas.push(o);
  }
  var enviadas = 0;
  for (var i = 0; i < linhas.length; i += SUPABASE_LOTE) {
    var lote = linhas.slice(i, i + SUPABASE_LOTE);
    var resp = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/reservas?on_conflict=codigo,ordem', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { apikey: k, Prefer: 'resolution=merge-duplicates,return=minimal' },
      payload: JSON.stringify(lote)
    });
    if (resp.getResponseCode() >= 300) {
      var erro = 'erro ' + resp.getResponseCode() + ': ' + resp.getContentText().slice(0, 300);
      Logger.log('Supabase: ' + erro);
      return { enviadas: enviadas, erro: erro };
    }
    enviadas += lote.length;
  }
  if (!silencioso) SpreadsheetApp.getActive().toast(enviadas + ' linhas copiadas para o banco de dados.', 'Bora Ali', 5);
  return { enviadas: enviadas };
}

// ---------- clientes cadastrados no banco (área da gestão) → aba da planilha ----------
// A aba é refeita a cada atualização: edite os clientes pela página gestao/clientes do site, não aqui.
var ABA_CADASTRADOS = 'Clientes cadastrados';
var CAB_CADASTRADOS = ['Nome', 'CPF', 'Nascimento', 'Endereço', 'CEP', 'Cidade', 'Telefone', 'E-mail',
  'Viagens (qtd.)', 'Viagens feitas', 'Última viagem', 'Total gasto', 'Aceita novidades', 'Observações', 'Cadastrado em', 'Atualizado em'];

function dataBR_(iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : ''; }
function cpfBR_(c) { c = String(c || ''); return c.length === 11 ? c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : c; }

function puxarClientesSupabaseMenu() {
  if (!chaveSupabase_()) { SpreadsheetApp.getUi().alert('Primeiro use "Ligar o banco de dados" e cole a chave secreta.'); return; }
  var n = puxarClientesSupabase();
  SpreadsheetApp.getActive().setActiveSheet(SpreadsheetApp.getActive().getSheetByName(ABA_CADASTRADOS));
  SpreadsheetApp.getUi().alert('Pronto! ' + n + ' clientes cadastrados na aba "' + ABA_CADASTRADOS + '".');
}

function puxarClientesSupabase() {
  var k = chaveSupabase_();
  if (!k) return 0;
  var url = SUPABASE_URL + '/rest/v1/clientes?origem=eq.cadastro&order=nome' +
    '&select=nome,cpf,nascimento,endereco,cep,cidade,telefone,email,aceita_novidades,observacoes,criado_em,atualizado_em,viagens_anteriores(destino,data_viagem,valor)';
  var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { apikey: k } });
  if (resp.getResponseCode() !== 200) throw new Error('erro ' + resp.getResponseCode() + ': ' + resp.getContentText().slice(0, 200));
  var lista = JSON.parse(resp.getContentText()), tz = Session.getScriptTimeZone();
  var linhas = lista.map(function (c) {
    var vs = (c.viagens_anteriores || []).slice().sort(function (a, b) { return String(a.data_viagem || '').localeCompare(String(b.data_viagem || '')); });
    var total = vs.reduce(function (t, v) { return t + (Number(v.valor) || 0); }, 0);
    var ultima = vs.reduce(function (m, v) { return v.data_viagem && v.data_viagem > m ? v.data_viagem : m; }, '');
    return [c.nome || '', cpfBR_(c.cpf), dataBR_(c.nascimento), c.endereco || '', c.cep || '', c.cidade || '', c.telefone || '', c.email || '',
      vs.length, vs.map(function (v) { return v.destino + (v.data_viagem ? ' (' + dataBR_(v.data_viagem) + ')' : ''); }).join('; '),
      dataBR_(ultima), total || '', c.aceita_novidades ? 'Sim' : 'Não', c.observacoes || '',
      c.criado_em ? Utilities.formatDate(new Date(c.criado_em), tz, 'dd/MM/yyyy HH:mm') : '',
      c.atualizado_em ? Utilities.formatDate(new Date(c.atualizado_em), tz, 'dd/MM/yyyy HH:mm') : ''];
  });
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ABA_CADASTRADOS);
  if (!sh) {
    sh = ss.insertSheet(ABA_CADASTRADOS);
    sh.getRange(1, 1, 1, CAB_CADASTRADOS.length).setValues([CAB_CADASTRADOS]).setFontWeight('bold').setBackground('#F47B20').setFontColor('#06284D');
    sh.setFrozenRows(1);
    sh.setColumnWidths(1, CAB_CADASTRADOS.length, 140);
    sh.setColumnWidth(4, 260); sh.setColumnWidth(10, 320);
    sh.getRange(1, 1).setNote('Clientes cadastrados pelos gestores na área da gestão do site (gestao/clientes). ' +
      'Esta aba é refeita sozinha a cada 10 minutos: para incluir ou corrigir um cliente, use a página, não esta aba.');
    sh.getRange('B:C').setNumberFormat('@'); sh.getRange('E:E').setNumberFormat('@'); sh.getRange('K:K').setNumberFormat('@');
    sh.getRange('L:L').setNumberFormat('"R$" #,##0.00');
  }
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, CAB_CADASTRADOS.length).clearContent();
  if (linhas.length) sh.getRange(2, 1, linhas.length, CAB_CADASTRADOS.length).setValues(linhas);
  // cliente antigo novo ou alterado no CRM: o painel dos gestores (Clientes e Inativos) é refeito na hora
  try {
    var props = PropertiesService.getScriptProperties();
    var marca = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(linhas.map(function (x) { return x.slice(0, 14); }))));
    if (props.getProperty('CADASTRADOS_MARCA') !== marca) {
      atualizarClientes(true);
      props.setProperty('CADASTRADOS_MARCA', marca);
    }
  } catch (eCli) { Logger.log('painel de clientes: ' + eCli); }
  return linhas.length;
}


// ======================================================================
// RESERVAS DUPLICADAS: a mesma pessoa (CPF, ou nome + telefone) reservando a mesma viagem com os mesmos
// passageiros mais de uma vez. Fica só uma: a mais adiantada (Pago > Sinal pago > Aguardando > Prazo vencido;
// empate: a que tem comprovante ou contrato assinado; depois, a mais nova, que é o código que o cliente tem).
// As outras são apagadas da aba Reservas, mas antes vão para a aba escondida "Duplicadas apagadas" (dá para
// recuperar), e o aviso aparece na aba "Contratos e comprovantes". Roda a cada nova reserva e a cada 10 minutos.
// ======================================================================
var ABA_DUPLICADAS = 'Duplicadas apagadas';
var PESO_STATUS_DUP = { 'Pago': 4, 'Sinal pago': 3, 'Aguardando sinal': 2, 'Prazo vencido': 1, 'Cancelada': 0 };

function removerDuplicadas_() {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 3) return [];
  var n = sh.getLastRow() - 1, v = sh.getRange(2, 1, n, CAB_RESERVAS.length).getValues();
  var rtCp = sh.getRange(2, COL_COMPROV, n, 1).getRichTextValues();
  // junta as linhas de cada código
  var res = {};
  v.forEach(function (l, i) {
    if (!l[1]) return;
    var r = res[l[1]] = res[l[1]] || { codigo: l[1], linhas: [], nomes: [], c: null, i: -1 };
    r.linhas.push(i + 2); r.nomes.push(normNome_(l[7]));
    if (/^Contratante/.test(l[6])) { r.c = l; r.i = i; }
  });
  var grupos = {};
  Object.keys(res).forEach(function (cod) {
    var r = res[cod], c = r.c;
    if (!c || c[2] === 'Cancelada') return;
    var cpf = String(c[9] || '').replace(/\D/g, ''), tel = String(c[12] || '').replace(/\D/g, '').slice(-8);
    var quem = cpf.length === 11 ? cpf : normNome_(c[7]) + '|' + tel;
    var chave = String(c[3]) + '|' + quem + '|' + r.nomes.slice().sort().join(',');
    (grupos[chave] = grupos[chave] || []).push(r);
  });
  var apagar = [], avisos = [];
  Object.keys(grupos).forEach(function (k) {
    var g = grupos[k];
    if (g.length < 2) return;
    g.forEach(function (r) {
      var c = r.c;
      r.peso = (PESO_STATUS_DUP[c[2]] || 0) * 10 + ((rtCp[r.i][0] && rtCp[r.i][0].getLinkUrl()) || c[COL_CT_EM - 1] ? 5 : 0);
      r.quando = c[0] instanceof Date ? c[0].getTime() : 0;
    });
    g.sort(function (a, b) { return b.peso - a.peso || b.quando - a.quando; });
    var fica = g[0];
    g.slice(1).forEach(function (r) {
      apagar = apagar.concat(r.linhas);
      avisos.push({ ts: Date.now(), quando: Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM HH:mm'), apagada: r.codigo, mantida: fica.codigo,
        nome: String(r.c[7]).trim(), viagem: r.c[4] + ' ' + (r.c[5] instanceof Date ? Utilities.formatDate(r.c[5], 'America/Sao_Paulo', 'dd/MM') : r.c[5]), status: r.c[2] });
    });
  });
  if (!apagar.length) return [];
  // cópia de segurança antes de apagar
  var bk = ss.getSheetByName(ABA_DUPLICADAS);
  if (!bk) {
    bk = ss.insertSheet(ABA_DUPLICADAS);
    bk.getRange(1, 1, 1, CAB_RESERVAS.length + 1).setValues([['Apagada em'].concat(CAB_RESERVAS)]).setFontWeight('bold').setBackground('#718096').setFontColor('#FFFFFF');
    bk.setFrozenRows(1); bk.hideSheet();
  }
  var agora = new Date();
  apagar.sort(function (a, b) { return a - b; });
  var copia = apagar.map(function (ln) { return [agora].concat(v[ln - 2]); });
  bk.getRange(bk.getLastRow() + 1, 1, copia.length, copia[0].length).setValues(copia);
  for (var x = apagar.length - 1; x >= 0; x--) sh.deleteRow(apagar[x]);
  // aviso guardado (os 20 últimos) para a aba de contratos
  var props = PropertiesService.getScriptProperties(), log = [];
  try { log = JSON.parse(props.getProperty('DUPLICADAS_LOG') || '[]'); } catch (e) { log = []; }
  log = avisos.concat(log).slice(0, 20);
  props.setProperty('DUPLICADAS_LOG', JSON.stringify(log));
  try { ss.toast('🗑 Reserva duplicada apagada: ' + avisos.map(function (a) { return a.apagada + ' (ficou ' + a.mantida + ' · ' + a.nome + ')'; }).join(', '), 'Bora Ali', 10); } catch (e) { /* sem tela */ }
  limparCacheAgenda_();
  try { atualizarGrupos_(); } catch (e) { /* segue */ }
  try { atualizarPainelContratos_(); } catch (e) { /* segue */ }
  return avisos;
}

function duplicadasRecentes_() {
  var log = [];
  try { log = JSON.parse(PropertiesService.getScriptProperties().getProperty('DUPLICADAS_LOG') || '[]'); } catch (e) { log = []; }
  return log;
}

function removerDuplicadasMenu() {
  var a = removerDuplicadas_();
  SpreadsheetApp.getActive().toast(a.length ? a.length + ' reserva(s) duplicada(s) apagada(s): ' + a.map(function (x) { return x.apagada + ' → ficou ' + x.mantida; }).join(', ') + '. Cópia na aba escondida "' + ABA_DUPLICADAS + '".'
    : 'Nenhuma reserva duplicada.', 'Bora Ali', 10);
}


// ======================================================================
// CONTRATANTE E ACOMPANHANTES SEMPRE JUNTOS: as linhas de cada reserva ficam em bloco, com o contratante
// em cima e os acompanhantes logo abaixo, na ordem em que as reservas chegaram. Se alguém ordenar ou mover
// linhas e separar uma reserva, a planilha junta de novo (move a linha inteira, com formatação e links).
// ======================================================================
function agruparReservas_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(ABA_RESERVAS);
  if (!sh || sh.getLastRow() < 3) return 0;
  var n = sh.getLastRow() - 1, v = sh.getRange(2, 2, n, 6).getValues();   // B = código, G = tipo
  var atual = v.map(function (l, i) { return { cod: String(l[0] || ''), contr: /^Contratante/.test(l[5]), i: i }; });
  // ordem desejada: reservas na ordem da 1ª linha de cada uma; contratante primeiro
  var ordemCod = [], porCod = {};
  atual.forEach(function (x) {
    var k = x.cod || ('#vazia' + x.i);
    if (!porCod[k]) { porCod[k] = []; ordemCod.push(k); }
    porCod[k].push(x);
  });
  var desejada = [];
  ordemCod.forEach(function (k) {
    var g = porCod[k];
    desejada = desejada.concat(g.filter(function (x) { return x.contr; }), g.filter(function (x) { return !x.contr; }));
  });
  var moves = 0;
  for (var t = 0; t < desejada.length; t++) {
    var pos = atual.indexOf(desejada[t]);
    if (pos === t) continue;
    // a linha sobe para a posição t (as de cima já estão no lugar)
    sh.moveRows(sh.getRange((pos + 2) + ':' + (pos + 2)), t + 2);
    atual.splice(t, 0, atual.splice(pos, 1)[0]);
    moves++;
  }
  return moves;
}
function agruparReservasMenu() {
  var m = agruparReservas_();
  if (m) { try { atualizarPainelContratos_(); } catch (e) { /* segue */ } }
  SpreadsheetApp.getActive().toast(m ? m + ' linha(s) movida(s): cada contratante está junto dos seus acompanhantes.' : 'Tudo certo: cada contratante já está junto dos seus acompanhantes.', 'Bora Ali', 6);
}
