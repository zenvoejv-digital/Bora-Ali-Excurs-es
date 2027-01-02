/* =========================================================
   Bora Ali Excursões — comportamento do site
   - monta categorias, seções e cards a partir de data.js
   - filtro por mês
   - aba de reserva que envia o cadastro pronto pelo WhatsApp
   - (opcional) envio para planilha Google, agenda e vagas pela planilha
   - Pix copia e cola do sinal, validação de CPF, CEP automático
   ========================================================= */
(function () {
  'use strict';

  var CONFIG = window.BORA_CONFIG || {};
  var MESES = window.BORA_MESES || [];
  var AUT = window.BoraAut || {};
  // viagem cujo último dia já passou não aparece mais no site
  function jaPassou(v) { var f = AUT.fimDe ? AUT.fimDe(v && v.data) : null; return !!f && f < new Date(); }
  var VIAGENS = (window.BORA_VIAGENS || []).filter(function (v) { return !jaPassou(v); });
  var ART = window.BORA_ART || { ICONS: {}, BANDS: {}, SCENES: {} };
  var NUMEROS = (CONFIG.whatsappReservas && CONFIG.whatsappReservas.length) ? CONFIG.whatsappReservas : ['5511974882023'];
  // ATENDENTE FIXO: o cliente fala sempre com o mesmo gestor. O primeiro botão de WhatsApp que ele toca sorteia
  // um número (metade para cada um, na média) e o site guarda: dúvidas, reserva, comprovante e lista de espera vão
  // para esse mesmo número. Na reserva o cliente também pode dizer com quem já está conversando.
  var sorteado = NUMEROS[Math.floor(Math.random() * NUMEROS.length)];
  function atendenteGuardado() {
    try { var n = localStorage.getItem('boraAtendente'); if (n && NUMEROS.indexOf(n) >= 0) return n; } catch (e) {}
    return '';
  }
  function atendente() { return atendenteGuardado() || sorteado; }
  function fixaAtendente(n) {
    if (!n || NUMEROS.indexOf(n) < 0) return;
    try { localStorage.setItem('boraAtendente', n); } catch (e) {}
    atualizaLinksDuvidas();
  }
  function telFmt(n) { var d = String(n).replace(/^55/, ''); return '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4); }
  function waReserva() { var n = atendente(); fixaAtendente(n); return 'https://wa.me/' + n + '?text='; }
  // botões "Dúvidas" do site: vão para o atendente do cliente
  function atualizaLinksDuvidas() {
    var n = atendente();
    Array.prototype.forEach.call(document.querySelectorAll('a[data-wa-duvidas]'), function (a) {
      a.href = 'https://wa.me/' + n + '?text=' + encodeURIComponent('Olá! Vim pelo site da Bora Ali e tenho uma dúvida.');
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('a[href*="wa.me/message/"]'), function (a) {
    a.setAttribute('data-wa-duvidas', '1');
    a.addEventListener('click', function () { fixaAtendente(atendente()); });
  });
  // números do rodapé: quem toca num deles passa a falar com esse
  Array.prototype.forEach.call(document.querySelectorAll('a[href^="https://wa.me/55"]'), function (a) {
    var n = (/wa\.me\/(\d+)/.exec(a.getAttribute('href')) || [])[1];
    if (NUMEROS.indexOf(n) >= 0) a.addEventListener('click', function () { fixaAtendente(n); });
  });
  atualizaLinksDuvidas();
  var MAX_PARCELAS = Math.max(1, Math.min(12, parseInt(CONFIG.maxParcelas, 10) || 10));
  var PIX = CONFIG.pix || {};
  var PLANILHA = (CONFIG.planilhaUrl || '').trim();
  var AVISO_VAGAS = parseInt(CONFIG.avisoVagas, 10) || 10;
  var PRAZO_SINAL_H = Number(CONFIG.prazoSinalHoras) > 0 ? Number(CONFIG.prazoSinalHoras) : 24;
  var ocupadas = {};   // id da viagem -> lugares já reservados (vem da planilha)

  // ---------- modo demonstração: abra o site com ?demo=1 ----------
  // Mostra Pix, vagas e avaliação com dados fictícios, sem enviar nada para a planilha.
  var DEMO = /[?&]demo=1\b/.test(location.search);
  if (DEMO) {
    PIX = { chave: 'demonstracao@boraali.com.br', nome: 'BORA ALI EXCURSOES', cidade: 'SALTO' };
    PLANILHA = '';
    CONFIG.linkAvaliacao = CONFIG.linkAvaliacao || 'https://www.google.com/search?q=Bora+Ali+Excurs%C3%B5es+Salto';
    var demoVagas = { 'olimpia-jan-30': [46, 46], 'ilhabela-jan-02': [46, 40], 'hopi-hari-jan-16': [46, 45], 'campos-do-jordao-fev-21': [46, 42] };
    VIAGENS.forEach(function (v) { if (demoVagas[v.id]) { v.vagas = demoVagas[v.id][0]; ocupadas[v.id] = demoVagas[v.id][1]; } });
    // fotos de exemplo (no site real, vêm das colunas "foto 1" a "foto 5" da aba Agenda)
    VIAGENS.forEach(function (v) {
      if (v.id === 'ilhabela-jan-02') {
        v.fotos = [1, 2, 3].map(function (n) { return location.origin + '/assets/img/demo/exemplo-' + n + '.svg'; });
        v.descricao = 'Exemplo de descrição: saída de madrugada, dia livre na praia e retorno no fim da tarde. Fotos de exemplo; as reais entram pela planilha.';
      }
    });
    var aviso = document.createElement('div');
    aviso.setAttribute('role', 'note');
    aviso.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:40;background:#FFE2C4;color:#7A3608;font:800 13px Inter,sans-serif;letter-spacing:.5px;padding:10px 16px;border-radius:999px;box-shadow:0 6px 20px rgba(6,40,77,.2)';
    aviso.innerHTML = 'DEMONSTRAÇÃO · dados fictícios · <a href="/demo/planilha" style="color:#7A3608">ver a planilha de reservas</a> · <a href="/demo/admin" style="color:#7A3608">painel de clientes</a>';
    document.body.appendChild(aviso);
  }

  // animações das faixas (golfinhos na praia, vapor nas termais, borboletas na natureza...)
  var BAND_FX = {"praia": "<svg class=\"band-fx\" viewBox=\"60 40 760 130\" preserveAspectRatio=\"xMaxYMid meet\" aria-hidden=\"true\" focusable=\"false\"><path class=\"fx-wave1\" d=\"M-200,150 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 q15.0,-6 30.0,0 t30.0,0 V200 H-200 Z\" fill=\"#1B8EDB\" fill-opacity=\".35\"/><g class=\"fx-dolphin fx-d1\"><g><path d=\"M-1,-8 C-4,-13 -8,-15 -13,-15 C-11,-12 -10,-10 -9,-7 Z\" fill=\"#1F5F9E\"/><path d=\"M31,2 C27,-1 23,-2 19,-3 C13,-10 1,-11 -10,-8 C-18,-6 -24,-2 -28,3 L-35,-2 C-34,2 -33,5 -32,6 C-34,8 -36,11 -37,13 L-28,8 C-20,9 -10,10 0,9 C10,8 18,6 24,4 C27,4 30,3 31,2 Z\" fill=\"#2C72B8\"/><path d=\"M24,4 C16,7 2,9 -12,8 C-4,5 10,3 20,2 C22,3 23,3 24,4 Z\" fill=\"#CFE6F7\"/><path d=\"M6,6 C4,11 0,14 -5,16 C-3,11 -1,8 1,6 Z\" fill=\"#1F5F9E\"/><circle cx=\"19\" cy=\"-1\" r=\"1.3\" fill=\"#06284D\"/><path d=\"M17,-3 C19,-5 21,-5 22,-4\" stroke=\"#FFFFFF\" stroke-opacity=\".5\" stroke-width=\"1\" fill=\"none\"/></g></g><g class=\"fx-dolphin fx-d2\"><g transform=\"scale(.8)\"><g><path d=\"M-1,-8 C-4,-13 -8,-15 -13,-15 C-11,-12 -10,-10 -9,-7 Z\" fill=\"#1F5F9E\"/><path d=\"M31,2 C27,-1 23,-2 19,-3 C13,-10 1,-11 -10,-8 C-18,-6 -24,-2 -28,3 L-35,-2 C-34,2 -33,5 -32,6 C-34,8 -36,11 -37,13 L-28,8 C-20,9 -10,10 0,9 C10,8 18,6 24,4 C27,4 30,3 31,2 Z\" fill=\"#2C72B8\"/><path d=\"M24,4 C16,7 2,9 -12,8 C-4,5 10,3 20,2 C22,3 23,3 24,4 Z\" fill=\"#CFE6F7\"/><path d=\"M6,6 C4,11 0,14 -5,16 C-3,11 -1,8 1,6 Z\" fill=\"#1F5F9E\"/><circle cx=\"19\" cy=\"-1\" r=\"1.3\" fill=\"#06284D\"/><path d=\"M17,-3 C19,-5 21,-5 22,-4\" stroke=\"#FFFFFF\" stroke-opacity=\".5\" stroke-width=\"1\" fill=\"none\"/></g></g></g><g transform=\"translate(402,150)\"><g class=\"fx-splash fx-sp-a1\"><circle cx=\"-8\" cy=\"-4\" r=\"2.2\" fill=\"#FFFFFF\"/><circle cx=\"-2\" cy=\"-9\" r=\"2.8\" fill=\"#FFFFFF\"/><circle cx=\"5\" cy=\"-6\" r=\"2\" fill=\"#FFFFFF\"/><circle cx=\"10\" cy=\"-2\" r=\"1.6\" fill=\"#FFFFFF\"/><circle cx=\"-12\" cy=\"0\" r=\"1.6\" fill=\"#FFFFFF\"/></g></g><g transform=\"translate(482,150)\"><g class=\"fx-splash fx-sp-a2\"><circle cx=\"-8\" cy=\"-4\" r=\"2.2\" fill=\"#FFFFFF\"/><circle cx=\"-2\" cy=\"-9\" r=\"2.8\" fill=\"#FFFFFF\"/><circle cx=\"5\" cy=\"-6\" r=\"2\" fill=\"#FFFFFF\"/><circle cx=\"10\" cy=\"-2\" r=\"1.6\" fill=\"#FFFFFF\"/><circle cx=\"-12\" cy=\"0\" r=\"1.6\" fill=\"#FFFFFF\"/></g></g><g transform=\"translate(522,150)\"><g class=\"fx-splash fx-sp-b1\"><circle cx=\"-8\" cy=\"-4\" r=\"2.2\" fill=\"#FFFFFF\"/><circle cx=\"-2\" cy=\"-9\" r=\"2.8\" fill=\"#FFFFFF\"/><circle cx=\"5\" cy=\"-6\" r=\"2\" fill=\"#FFFFFF\"/><circle cx=\"10\" cy=\"-2\" r=\"1.6\" fill=\"#FFFFFF\"/><circle cx=\"-12\" cy=\"0\" r=\"1.6\" fill=\"#FFFFFF\"/></g></g><g transform=\"translate(588,150)\"><g class=\"fx-splash fx-sp-b2\"><circle cx=\"-8\" cy=\"-4\" r=\"2.2\" fill=\"#FFFFFF\"/><circle cx=\"-2\" cy=\"-9\" r=\"2.8\" fill=\"#FFFFFF\"/><circle cx=\"5\" cy=\"-6\" r=\"2\" fill=\"#FFFFFF\"/><circle cx=\"10\" cy=\"-2\" r=\"1.6\" fill=\"#FFFFFF\"/><circle cx=\"-12\" cy=\"0\" r=\"1.6\" fill=\"#FFFFFF\"/></g></g><path class=\"fx-wave2\" d=\"M-200,158 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 q11.5,-5 23.0,0 t23.0,0 V200 H-200 Z\" fill=\"#0A6BB0\" fill-opacity=\".45\"/><g class=\"fx-gull fx-g1\"><path d=\"M0,6 Q6,0 12,6 Q18,0 24,6\" fill=\"none\" stroke=\"#06284D\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></g><g class=\"fx-gull fx-g2\"><g transform=\"scale(.75)\"><path d=\"M0,6 Q6,0 12,6 Q18,0 24,6\" fill=\"none\" stroke=\"#06284D\" stroke-width=\"2.4\" stroke-linecap=\"round\"/></g></g></svg>", "parques": "<svg class=\"band-fx\" viewBox=\"60 40 760 130\" preserveAspectRatio=\"xMaxYMid meet\" aria-hidden=\"true\" focusable=\"false\"><path class=\"fx-steam fx-s1\" d=\"M420,165 C406,140 434,120 420,95 C408,78 430,62 420,45\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\".0\"/><path class=\"fx-steam fx-s2\" d=\"M470,165 C456,140 484,120 470,95 C458,78 480,62 470,45\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\".0\"/><path class=\"fx-steam fx-s3\" d=\"M525,165 C511,140 539,120 525,95 C513,78 535,62 525,45\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\".0\"/><path class=\"fx-steam fx-s4\" d=\"M575,165 C561,140 589,120 575,95 C563,78 585,62 575,45\" fill=\"none\" stroke=\"#FFFFFF\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\".0\"/><circle class=\"fx-bubble fx-b1\" cx=\"440\" cy=\"165\" r=\"5\" fill=\"#FFFFFF\" fill-opacity=\".55\" stroke=\"#14A39A\" stroke-opacity=\".5\"/><circle class=\"fx-bubble fx-b2\" cx=\"500\" cy=\"165\" r=\"4\" fill=\"#FFFFFF\" fill-opacity=\".55\" stroke=\"#14A39A\" stroke-opacity=\".5\"/><circle class=\"fx-bubble fx-b3\" cx=\"545\" cy=\"165\" r=\"6\" fill=\"#FFFFFF\" fill-opacity=\".55\" stroke=\"#14A39A\" stroke-opacity=\".5\"/><circle class=\"fx-bubble fx-b4\" cx=\"600\" cy=\"165\" r=\"3.5\" fill=\"#FFFFFF\" fill-opacity=\".55\" stroke=\"#14A39A\" stroke-opacity=\".5\"/><circle class=\"fx-bubble fx-b5\" cx=\"395\" cy=\"165\" r=\"4\" fill=\"#FFFFFF\" fill-opacity=\".55\" stroke=\"#14A39A\" stroke-opacity=\".5\"/><ellipse class=\"fx-ripple fx-r1\" cx=\"455\" cy=\"160\" rx=\"22\" ry=\"5\" fill=\"none\" stroke=\"#0D7A73\" stroke-width=\"2\"/><ellipse class=\"fx-ripple fx-r2\" cx=\"560\" cy=\"160\" rx=\"22\" ry=\"5\" fill=\"none\" stroke=\"#0D7A73\" stroke-width=\"2\"/></svg>", "natureza": "<svg class=\"band-fx\" viewBox=\"60 40 760 130\" preserveAspectRatio=\"xMaxYMid meet\" aria-hidden=\"true\" focusable=\"false\"><g class=\"fx-butter fx-bt1\"><g transform=\"scale(.9)\"><g class=\"fx-flap\"><path class=\"fx-wl\" d=\"M0,0 C-10,-14 -20,-4 -12,4 C-18,10 -8,16 0,4 Z\" fill=\"#F47B20\"/><path class=\"fx-wr\" d=\"M0,0 C10,-14 20,-4 12,4 C18,10 8,16 0,4 Z\" fill=\"#F9A03F\"/></g><rect x=\"-1\" y=\"-4\" width=\"2\" height=\"12\" rx=\"1\" fill=\"#3A2A12\"/></g></g><g class=\"fx-butter fx-bt2\"><g transform=\"scale(.7)\"><g class=\"fx-flap\"><path class=\"fx-wl\" d=\"M0,0 C-10,-14 -20,-4 -12,4 C-18,10 -8,16 0,4 Z\" fill=\"#F47B20\"/><path class=\"fx-wr\" d=\"M0,0 C10,-14 20,-4 12,4 C18,10 8,16 0,4 Z\" fill=\"#F9A03F\"/></g><rect x=\"-1\" y=\"-4\" width=\"2\" height=\"12\" rx=\"1\" fill=\"#3A2A12\"/></g></g><g class=\"fx-leaf fx-l1\"><path d=\"M0,0 C8,-8 20,-6 24,0 C20,6 8,8 0,0 Z M2,0 L22,0\" fill=\"#6DB33F\" stroke=\"#3F7A1E\" stroke-width=\"1\"/></g><g class=\"fx-leaf fx-l2\"><g transform=\"scale(.8)\"><path d=\"M0,0 C8,-8 20,-6 24,0 C20,6 8,8 0,0 Z M2,0 L22,0\" fill=\"#6DB33F\" stroke=\"#3F7A1E\" stroke-width=\"1\"/></g></g><g class=\"fx-leaf fx-l3\"><g transform=\"scale(.65)\"><path d=\"M0,0 C8,-8 20,-6 24,0 C20,6 8,8 0,0 Z M2,0 L22,0\" fill=\"#6DB33F\" stroke=\"#3F7A1E\" stroke-width=\"1\"/></g></g><g class=\"fx-bird fx-br1\"><path d=\"M0,5 Q5,0 10,5 Q15,0 20,5\" fill=\"none\" stroke=\"#2F4A1C\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g class=\"fx-bird fx-br2\"><g transform=\"scale(.8)\"><path d=\"M0,5 Q5,0 10,5 Q15,0 20,5\" fill=\"none\" stroke=\"#2F4A1C\" stroke-width=\"2\" stroke-linecap=\"round\"/></g></g><g class=\"fx-bird fx-br3\"><g transform=\"scale(.65)\"><path d=\"M0,5 Q5,0 10,5 Q15,0 20,5\" fill=\"none\" stroke=\"#2F4A1C\" stroke-width=\"2\" stroke-linecap=\"round\"/></g></g></svg>", "fds": "<svg class=\"band-fx\" viewBox=\"60 40 760 130\" preserveAspectRatio=\"xMaxYMid meet\" aria-hidden=\"true\" focusable=\"false\"><g class=\"fx-spark fx-sp1\" transform=\"translate(420,70)\"><g class=\"fx-spk\"><path d=\"M0,-8 L2,-2 L8,0 L2,2 L0,8 L-2,2 L-8,0 L-2,-2 Z\" fill=\"#E2A23B\"/></g></g><path d=\"M300,162 H820\" stroke=\"#8A5A12\" stroke-opacity=\".25\" stroke-width=\"10\" stroke-linecap=\"round\"/><path class=\"fx-road\" d=\"M300,162 H820\" stroke=\"#FFFFFF\" stroke-width=\"2\" stroke-dasharray=\"14 12\"/><g class=\"fx-van\"><g transform=\"translate(0,132)\"><g><rect x=\"0\" y=\"0\" width=\"54\" height=\"22\" rx=\"6\" fill=\"#F47B20\"/><rect x=\"38\" y=\"4\" width=\"13\" height=\"9\" rx=\"2\" fill=\"#CDEBFF\"/><rect x=\"6\" y=\"4\" width=\"10\" height=\"8\" rx=\"2\" fill=\"#CDEBFF\"/><rect x=\"20\" y=\"4\" width=\"10\" height=\"8\" rx=\"2\" fill=\"#CDEBFF\"/><circle cx=\"13\" cy=\"23\" r=\"5\" fill=\"#06284D\"/><circle cx=\"42\" cy=\"23\" r=\"5\" fill=\"#06284D\"/></g></g></g><path class=\"fx-trail\" d=\"M360,96 C430,76 500,84 560,64\" fill=\"none\" stroke=\"#0A4D8C\" stroke-opacity=\".45\" stroke-width=\"2\" stroke-dasharray=\"6 7\"/><g class=\"fx-plane\"><g transform=\"translate(-26,-8) scale(.8)\"><path d=\"M0,8 L30,6 L40,0 L44,0 L38,7 L52,7 C56,7 56,10 52,10 L38,10 L44,17 L40,17 L30,11 L0,10 Z\" fill=\"#0A4D8C\"/></g></g><g class=\"fx-spark fx-sp2\" transform=\"translate(500,120)\"><g class=\"fx-spk\"><path d=\"M0,-8 L2,-2 L8,0 L2,2 L0,8 L-2,2 L-8,0 L-2,-2 Z\" fill=\"#E2A23B\"/></g></g><path d=\"M300,162 H820\" stroke=\"#8A5A12\" stroke-opacity=\".25\" stroke-width=\"10\" stroke-linecap=\"round\"/><path class=\"fx-road\" d=\"M300,162 H820\" stroke=\"#FFFFFF\" stroke-width=\"2\" stroke-dasharray=\"14 12\"/><g class=\"fx-van\"><g transform=\"translate(0,132)\"><g><rect x=\"0\" y=\"0\" width=\"54\" height=\"22\" rx=\"6\" fill=\"#F47B20\"/><rect x=\"38\" y=\"4\" width=\"13\" height=\"9\" rx=\"2\" fill=\"#CDEBFF\"/><rect x=\"6\" y=\"4\" width=\"10\" height=\"8\" rx=\"2\" fill=\"#CDEBFF\"/><rect x=\"20\" y=\"4\" width=\"10\" height=\"8\" rx=\"2\" fill=\"#CDEBFF\"/><circle cx=\"13\" cy=\"23\" r=\"5\" fill=\"#06284D\"/><circle cx=\"42\" cy=\"23\" r=\"5\" fill=\"#06284D\"/></g></g></g><path class=\"fx-trail\" d=\"M360,96 C430,76 500,84 560,64\" fill=\"none\" stroke=\"#0A4D8C\" stroke-opacity=\".45\" stroke-width=\"2\" stroke-dasharray=\"6 7\"/><g class=\"fx-plane\"><g transform=\"translate(-26,-8) scale(.8)\"><path d=\"M0,8 L30,6 L40,0 L44,0 L38,7 L52,7 C56,7 56,10 52,10 L38,10 L44,17 L40,17 L30,11 L0,10 Z\" fill=\"#0A4D8C\"/></g></g><g class=\"fx-spark fx-sp3\" transform=\"translate(585,85)\"><g class=\"fx-spk\"><path d=\"M0,-8 L2,-2 L8,0 L2,2 L0,8 L-2,2 L-8,0 L-2,-2 Z\" fill=\"#E2A23B\"/></g></g><path d=\"M300,162 H820\" stroke=\"#8A5A12\" stroke-opacity=\".25\" stroke-width=\"10\" stroke-linecap=\"round\"/><path class=\"fx-road\" d=\"M300,162 H820\" stroke=\"#FFFFFF\" stroke-width=\"2\" stroke-dasharray=\"14 12\"/><g class=\"fx-van\"><g transform=\"translate(0,132)\"><g><rect x=\"0\" y=\"0\" width=\"54\" height=\"22\" rx=\"6\" fill=\"#F47B20\"/><rect x=\"38\" y=\"4\" width=\"13\" height=\"9\" rx=\"2\" fill=\"#CDEBFF\"/><rect x=\"6\" y=\"4\" width=\"10\" height=\"8\" rx=\"2\" fill=\"#CDEBFF\"/><rect x=\"20\" y=\"4\" width=\"10\" height=\"8\" rx=\"2\" fill=\"#CDEBFF\"/><circle cx=\"13\" cy=\"23\" r=\"5\" fill=\"#06284D\"/><circle cx=\"42\" cy=\"23\" r=\"5\" fill=\"#06284D\"/></g></g></g><path class=\"fx-trail\" d=\"M360,96 C430,76 500,84 560,64\" fill=\"none\" stroke=\"#0A4D8C\" stroke-opacity=\".45\" stroke-width=\"2\" stroke-dasharray=\"6 7\"/><g class=\"fx-plane\"><g transform=\"translate(-26,-8) scale(.8)\"><path d=\"M0,8 L30,6 L40,0 L44,0 L38,7 L52,7 C56,7 56,10 52,10 L38,10 L44,17 L40,17 L30,11 L0,10 Z\" fill=\"#0A4D8C\"/></g></g><g class=\"fx-spark fx-sp4\" transform=\"translate(455,135)\"><g class=\"fx-spk\"><path d=\"M0,-8 L2,-2 L8,0 L2,2 L0,8 L-2,2 L-8,0 L-2,-2 Z\" fill=\"#E2A23B\"/></g></g></svg>", "passeios": "<svg class=\"band-fx\" viewBox=\"60 40 760 130\" preserveAspectRatio=\"xMaxYMid meet\" aria-hidden=\"true\" focusable=\"false\"><path class=\"fx-route\" d=\"M330,150 C380,120 400,160 450,140 S520,100 575,118\" fill=\"none\" stroke=\"#8A5A12\" stroke-width=\"3\" stroke-dasharray=\"7 8\" stroke-linecap=\"round\"/><g class=\"fx-pin\" transform=\"translate(575,84)\"><g class=\"fx-pin-b\"><path d=\"M0,0 C-9,0 -14,7 -14,13 C-14,22 0,34 0,34 C0,34 14,22 14,13 C14,7 9,0 0,0 Z\" fill=\"#D62828\"/><circle cx=\"0\" cy=\"13\" r=\"5\" fill=\"#FFFFFF\"/></g></g><g class=\"fx-balloon\"><g transform=\"translate(470,52)\"><g><path d=\"M0,0 C-22,0 -26,26 -10,40 L-6,48 L6,48 L10,40 C26,26 22,0 0,0 Z\" fill=\"#F47B20\"/><path d=\"M0,0 C-8,0 -10,26 -4,46 L4,46 C10,26 8,0 0,0 Z\" fill=\"#FFD23F\"/><path d=\"M-6,48 L-5,56 M6,48 L5,56\" stroke=\"#5A3A12\" stroke-width=\"1.5\"/><rect x=\"-6\" y=\"56\" width=\"12\" height=\"9\" rx=\"2\" fill=\"#8A5A12\"/></g></g></g><g class=\"fx-balloon fx-bal2\"><g transform=\"translate(395,70) scale(.6)\"><g><path d=\"M0,0 C-22,0 -26,26 -10,40 L-6,48 L6,48 L10,40 C26,26 22,0 0,0 Z\" fill=\"#F47B20\"/><path d=\"M0,0 C-8,0 -10,26 -4,46 L4,46 C10,26 8,0 0,0 Z\" fill=\"#FFD23F\"/><path d=\"M-6,48 L-5,56 M6,48 L5,56\" stroke=\"#5A3A12\" stroke-width=\"1.5\"/><rect x=\"-6\" y=\"56\" width=\"12\" height=\"9\" rx=\"2\" fill=\"#8A5A12\"/></g></g></g><g class=\"fx-bird fx-br1\"><path d=\"M0,5 Q5,0 10,5 Q15,0 20,5\" fill=\"none\" stroke=\"#2F4A1C\" stroke-width=\"2\" stroke-linecap=\"round\"/></g><g class=\"fx-bird fx-br2\"><g transform=\"scale(.75)\"><path d=\"M0,5 Q5,0 10,5 Q15,0 20,5\" fill=\"none\" stroke=\"#2F4A1C\" stroke-width=\"2\" stroke-linecap=\"round\"/></g></g></svg>"};

  var CATEGORIAS = [
    { id: 'fins-de-semana', key: 'fds', kicker: 'VIAGENS DE 2 A 4 DIAS', title: 'Fins de semana', subtitle: 'Mais tempo para aproveitar cada destino', band: '#0A4D8C', bandInk: '#FFFFFF', tileBg: '#DCEBFA', tileInk: '#0A4D8C', anim: 'r-zoom' , tileGrad: 'linear-gradient(155deg,#DCEBFA 0%,#F7E4C8 62%,#F2C98E 100%)', tileAcc: '#C8913A' , bandGrad: 'linear-gradient(100deg,#DCEBFA 0%,#F7E4C8 60%,#F2C98E 100%)', bandKicker: '#8A5A12' },
    { id: 'praias', key: 'praia', kicker: 'BATE E VOLTA', title: 'Praias', subtitle: 'Litoral paulista e Rio de Janeiro', band: '#1B8EDB', bandInk: '#06284D', tileBg: '#E2F1FC', tileInk: '#0A6BB0', anim: 'r-up' , tileGrad: 'linear-gradient(180deg,#CDEEFF 0%,#A9E0F5 48%,#FBE6A8 100%)', tileAcc: '#1B8EDB' , bandGrad: 'linear-gradient(100deg,#CDEEFF 0%,#A9E0F5 55%,#FBE6A8 100%)', bandKicker: '#0A6BB0' },
    { id: 'parques', key: 'parques', kicker: 'DIVERSÃO GARANTIDA', title: 'Parques e águas termais', subtitle: 'Brinquedos, piscinas e muita risada', band: '#F47B20', bandInk: '#06284D', tileBg: '#FFEADB', tileInk: '#B4520A', anim: 'r-pop' , tileGrad: 'linear-gradient(160deg,#FFF1D0 0%,#C7F0EA 52%,#9FE3D6 100%)', tileAcc: '#14A39A' , bandGrad: 'linear-gradient(100deg,#FFF1D0 0%,#C7F0EA 55%,#9FE3D6 100%)', bandKicker: '#0D7A73' },
    { id: 'natureza', key: 'natureza', kicker: 'SERRA E MONTANHA', title: 'Natureza', subtitle: 'Mirantes, flores e ar puro', band: '#06284D', bandInk: '#FFFFFF', tileBg: '#E7EEF6', tileInk: '#06284D', anim: 'r-left' , tileGrad: 'linear-gradient(160deg,#FFF0C2 0%,#D8F0BE 50%,#A9DB8C 100%)', tileAcc: '#4E9A2E' , bandGrad: 'linear-gradient(100deg,#FFF0C2 0%,#D8F0BE 55%,#A9DB8C 100%)', bandKicker: '#2F6E16' },
    { id: 'passeios', key: 'passeios', kicker: 'CULTURA, FÉ E COMPRAS', title: 'Passeios', subtitle: 'Zoológico, Aparecida, Serra Negra e mais', band: '#FFF1E6', bandInk: '#06284D', tileBg: '#FFF1E6', tileInk: '#B4520A', anim: 'r-flip' , tileGrad: 'linear-gradient(160deg,#FFE9C4 0%,#EFE3B5 45%,#BFE0B0 100%)', tileAcc: '#B8862C' , bandGrad: 'linear-gradient(100deg,#FFE9C4 0%,#EFE3B5 50%,#BFE0B0 100%)', bandKicker: '#8A5A12' }
  ];

  var PAGAMENTOS = [
    { id: 'pix', label: 'Pix', sub: 'À vista' },
    { id: 'credito', label: 'Cartão de crédito', sub: 'Até ' + MAX_PARCELAS + 'x (com taxa)' },
    { id: 'debito', label: 'Cartão de débito', sub: 'À vista' }
  ];

  // ---------- utilidades ----------
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function brl(v) {
    var p = (Math.round(v * 100) / 100).toFixed(2).split('.');
    return 'R$ ' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1];
  }
  function digits(v) { return String(v || '').replace(/\D/g, ''); }
  function maskCpf(v) {
    var d = digits(v).slice(0, 11), o = d.slice(0, 3);
    if (d.length > 3) o += '.' + d.slice(3, 6);
    if (d.length > 6) o += '.' + d.slice(6, 9);
    if (d.length > 9) o += '-' + d.slice(9, 11);
    return o;
  }
  function maskTel(v) {
    var d = digits(v).slice(0, 11);
    if (!d.length) return '';
    if (d.length <= 2) return '(' + d;
    var rest = d.slice(2), o = '(' + d.slice(0, 2) + ') ';
    if (rest.length > 8) return o + rest.slice(0, 5) + '-' + rest.slice(5);
    if (rest.length > 4) return o + rest.slice(0, 4) + '-' + rest.slice(4);
    return o + rest;
  }
  function fmtDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? m[3] + '/' + m[2] + '/' + m[1] : v;
  }

  function cpfValido(v) {
    var d = digits(v);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (var t = 9; t < 11; t++) {
      var soma = 0;
      for (var i = 0; i < t; i++) soma += +d[i] * (t + 1 - i);
      var dig = (soma * 10) % 11 % 10;
      if (dig !== +d[t]) return false;
    }
    return true;
  }
  function idade(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return null;
    var hoje = new Date(), a = hoje.getFullYear() - +m[1];
    if (hoje.getMonth() + 1 < +m[2] || (hoje.getMonth() + 1 === +m[2] && hoje.getDate() < +m[3])) a--;
    return a;
  }
  function comIdade(iso) {
    // idade no dia do passeio (é ela que define o valor da criança)
    var a = viagemAtual ? idadeNaViagem(iso, viagemAtual) : idade(iso);
    return fmtDate(iso) + (a == null ? '' : ' (' + anosTxt(a) + (a < 12 ? ', criança' : '') + ')');
  }
  function maskCep(v) { var d = digits(v).slice(0, 8); return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d; }
  function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase(); }
  // código curto e único para a reserva, ex.: BA-K3F9Q2
  function gerarCodigo() {
    var t = Date.now().toString(36).toUpperCase().slice(-4);
    var r = Math.floor(Math.random() * 1296).toString(36).toUpperCase();
    return 'BA-' + t + ('00' + r).slice(-2);
  }
  // Pix copia e cola (BR Code do Banco Central) com valor e código da reserva
  // CPF/CNPJ com pontos e traço viram só números (o Pix exige assim)
  function chavePix() {
    var c = String(PIX.chave || '').trim();
    return /^[\d.\/-]+$/.test(c) && /^(\d{11}|\d{14})$/.test(digits(c)) ? digits(c) : c;
  }
  function chavePixTexto() {
    var c = chavePix();
    if (/^\d{14}$/.test(c)) return 'CNPJ ' + c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
    if (/^\d{11}$/.test(c)) return 'CPF ' + c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    return c;
  }
  function pixCopiaECola(valor, txid) {
    function f(id, v) { return id + ('0' + v.length).slice(-2) + v; }
    var chave = chavePix();
    var payload = f('00', '01') +
      f('26', f('00', 'br.gov.bcb.pix') + f('01', chave)) +
      f('52', '0000') + f('53', '986') + f('54', valor.toFixed(2)) + f('58', 'BR') +
      f('59', semAcento(PIX.nome || 'BORA ALI EXCURSOES').slice(0, 25)) +
      f('60', semAcento(PIX.cidade || 'SALTO').slice(0, 15)) +
      f('62', f('05', (txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25))) + '6304';
    var crc = 0xFFFF;
    for (var i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
    return payload + ('000' + crc.toString(16).toUpperCase()).slice(-4);
  }
  // QR Code do Pix (o mesmo código do copia e cola), desenhado em SVG para ficar nítido em qualquer tela
  function qrPix(codigo) {
    if (typeof window.qrcode !== 'function') return '';   // biblioteca não carregou: fica só o copia e cola
    try {
      var q = window.qrcode(0, 'M'); q.addData(codigo, 'Byte'); q.make();
      var n = q.getModuleCount(), borda = 4, d = '';
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.isDark(y, x)) d += 'M' + (x + borda) + ' ' + (y + borda) + 'h1v1h-1z';
      var t = n + borda * 2;
      return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '" role="img" aria-label="QR Code do Pix" shape-rendering="crispEdges"><rect width="' + t + '" height="' + t + '" fill="#FFFFFF"/><path d="' + d + '" fill="#000000"/></svg>';
    } catch (e) { return ''; }
  }
  function vagasRestantes(v) {
    if (typeof v.vagas !== 'number' || !(v.vagas > 0)) return null;
    return Math.max(0, v.vagas - (ocupadas[v.id] || 0));
  }

  var GENERIC_SCENE = '<svg aria-hidden="true" viewBox="0 0 300 128" width="100%" height="128" preserveAspectRatio="xMidYMid slice" style="display: block"><circle class="a-sun" cx="240" cy="40" r="16" fill="#F47B20"></circle><path d="M0 104 Q150 84 300 104 V128 H0 Z" fill="#0A4D8C"></path></svg>';

  // ---------- estado ----------
  var mesAtual = 'todos';

  // ---------- filtro de mês ----------
  function renderMonths() {
    var opts = [{ id: 'todos', label: 'Todos' }].concat(MESES);
    $('month-filter').innerHTML = opts.map(function (m) {
      var on = m.id === mesAtual;
      return '<button type="button" data-month="' + esc(m.id) + '" aria-pressed="' + on + '" style="font-family: inherit; font-weight: ' + (on ? 700 : 600) + '; font-size: 15px; border: none; cursor: pointer; padding: 10px 18px; min-height: 44px; border-radius: 999px; background: ' + (on ? '#0A4D8C' : 'transparent') + '; color: ' + (on ? '#FFFFFF' : '#0A4D8C') + '">' + esc(m.label) + '</button>';
    }).join('');
  }

  function viagensDe(cat) {
    return VIAGENS.filter(function (v) {
      return v.categoria === cat.key && (mesAtual === 'todos' || v.mes === mesAtual);
    });
  }

  // ---------- atalhos de categoria ----------
  function renderTiles() {
    $('category-tiles').innerHTML = CATEGORIAS.map(function (c) {
      var list = viagensDe(c);
      var min = list.length ? Math.min.apply(null, list.map(function (v) { return v.valor; })) : 0;
      var count = list.length === 1 ? '1 viagem' : list.length + ' viagens';
      return '<a class="tile" href="#' + c.id + '" style="--acc: ' + c.tileAcc + '; display: flex; flex-direction: column; gap: 12px; text-decoration: none; color: #0F1B2D; border: 2px solid #E4EDF6; border-radius: 20px; padding: 18px; background: #FFFFFF">' +
        '<span class="tile-img" style="height: 112px; border-radius: 16px; background: ' + c.tileGrad + '; display: flex; align-items: center; justify-content: center; padding: 8px; overflow: hidden">' +
          '<img src="/assets/img/categorias/' + c.key + '.webp" alt="" width="180" height="140" loading="lazy" decoding="async" style="max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain">' +
        '</span>' +
        '<span style="display: flex; flex-direction: column; gap: 2px">' +
        '<span style="font-family: \'Poppins\', sans-serif; font-weight: 600; font-size: 17px">' + esc(c.title) + '</span>' +
        '<span style="font-size: 14px; color: #55657A">' + count + ' · a partir de ' + (list.length ? brl(min) : '—') + '</span>' +
        '</span></a>';
    }).join('');
  }

  // ---------- resumo da viagem (aparece ao passar o mouse no card) ----------
  function cidadesDeEmbarque(v) {
    var l = (v.embarques && v.embarques.length ? v.embarques : (CONFIG.cidadesEmbarque || [])).map(function (e) { return String(e).split('·')[0].trim(); });
    l = l.filter(function (c, i) { return c && l.indexOf(c) === i; });
    return l.length > 1 ? l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1] : (l[0] || '');
  }
  function resumoViagem(v) {
    if (String(v.descricao || '').trim()) return String(v.descricao).trim();
    var partes = [];
    if (v.obs) partes.push(String(v.obs).replace(/\.?$/, '.'));
    if (v.inclusos) partes.push('Inclui: ' + String(v.inclusos).replace(/\.?$/, '.'));
    var cid = cidadesDeEmbarque(v);
    if (cid) partes.push('Embarque em ' + cid + '.');
    if (v.local) partes.push('Destino: ' + v.local + '.');
    return partes.join(' ');
  }

  // ---------- card de viagem ----------
  function cardHTML(v, cat) {
    var idx = VIAGENS.indexOf(v);
    var rest = vagasRestantes(v), esgotado = rest === 0;
    var badge = esgotado
      ? '<span style="font-size: 12px; font-weight: 800; padding: 6px 10px; border-radius: 999px; background: #06284D; color: #FFFFFF">Esgotado</span>'
      : (v.selo ? '<span style="font-size: 12px; font-weight: 700; padding: 6px 10px; border-radius: 999px; background: #F47B20; color: #06284D">' + esc(v.selo) + '</span>' : '');
    var aviso = ''; // a quantidade de vagas fica só no CRM, para os gestores
    var botao = esgotado
      ? '<button type="button" class="btn" data-espera="' + idx + '" aria-label="Entrar na lista de espera de ' + esc(v.destino) + '" style="font-family: inherit; cursor: pointer; background: #FFFFFF; border: 2px solid #0A4D8C; color: #0A4D8C; font-weight: 700; font-size: 14px; padding: 8px 14px; border-radius: 999px; min-height: 44px; display: inline-flex; align-items: center">Lista de espera</button>'
      : '<button type="button" class="btn" data-reservar="' + idx + '" aria-label="Reservar ' + esc(v.destino) + ' em ' + esc(v.data) + '" style="font-family: inherit; border: none; cursor: pointer; background: #F47B20; color: #06284D; font-weight: 700; font-size: 15px; padding: 10px 18px; border-radius: 999px; min-height: 44px; display: inline-flex; align-items: center">Reservar</button>';
    var fotos = v.fotos || [];
    var topo = fotos.length
      ? '<button type="button" class="card-foto" data-fotos="' + idx + '" aria-label="Ver ' + (fotos.length === 1 ? 'a foto' : 'as ' + fotos.length + ' fotos') + ' de ' + esc(v.destino) + '">' +
        '<img class="foto-viagem" src="' + esc(fotos[0]) + '" data-cena="' + esc(v.cena) + '" alt="" loading="lazy" decoding="async"></button>' +
        '<span class="card-foto-n" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="14" rx="3"></rect><circle cx="12" cy="13" r="3.5"></circle><path d="M8 6l1.5-2h5L16 6"></path></svg>' + fotos.length + '</span>'
      : (ART.SCENES[v.cena] || GENERIC_SCENE);
    var local = v.local ? '<span class="card-local"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex: none"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"></path><circle cx="12" cy="9.5" r="2.5"></circle></svg>' + esc(v.local) + '</span>' : '';
    return '<article class="card ' + cat.anim + '" style="border: 1px solid #E4EDF6; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column; background: #FFFFFF">' +
      '<div class="card-topo' + (fotos.length ? ' tem-foto' : '') + '" data-detalhes="' + idx + '" style="position: relative; height: ' + (fotos.length ? 176 : 128) + 'px; background: #E2F1FC; overflow: hidden">' + topo +
      '<div style="position: absolute; top: 12px; left: 12px; right: 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; pointer-events: none">' +
      '<span style="display: inline-flex; align-items: center; gap: 8px; background: #FFFFFF; color: #0A4D8C; box-shadow: 0 2px 8px rgba(6,40,77,0.15); font-weight: 700; font-size: 14px; padding: 7px 12px; border-radius: 999px">' +
      '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"></rect><path d="M3 10h18M8 3v4M16 3v4"></path></svg>' +
      esc(v.data) + ' · ' + esc(v.dia) + '</span>' + badge + '</div>' +
      '</div>' +
      '<div style="padding: 16px 20px 20px; display: flex; flex-direction: column; gap: 16px; flex-grow: 1">' +
      '<div style="display: flex; flex-direction: column; gap: 4px; flex-grow: 1">' +
      '<h3 style="font-family: \'Poppins\', sans-serif; margin: 0; font-weight: 600; font-size: 21px; color: #0F1B2D">' + esc(v.destino) + '</h3>' +
      local + '<span style="font-size: 14px; color: #55657A">' + esc(v.obs) + '</span>' + aviso +
      '<button type="button" class="card-detalhes" data-detalhes="' + idx + '" aria-label="Ver detalhes da viagem para ' + esc(v.destino) + '">Ver detalhes</button></div>' +
      '<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; border-top: 1px solid #E4EDF6; padding-top: 14px">' +
      '<div style="display: flex; flex-direction: column; line-height: 1.15"><span style="font-size: 12px; font-weight: 600; color: #55657A">por pessoa</span>' +
      '<span style="font-family: \'Poppins\', sans-serif; font-weight: 700; font-size: 22px; color: #0A4D8C; white-space: nowrap">' + brl(v.valor) + '</span></div>' +
      botao + '</div></div></article>';
  }

  // ---------- seções ----------
  function renderSections() {
    $('trip-sections').innerHTML = CATEGORIAS.map(function (c) {
      var list = viagensDe(c);
      var cards = list.map(function (v) { return cardHTML(v, c); }).join('');
      var empty = list.length ? '' : '<p style="margin: 0; font-size: 15px; color: #55657A; background: #EEF5FC; border-radius: 16px; padding: 16px 18px">Sem saídas desta categoria no mês escolhido. Troque o mês lá em cima ou chame a gente no WhatsApp.</p>';
      return '<section id="' + c.id + '" style="max-width: 1240px; margin: 0 auto; padding: 64px 24px 8px; display: flex; flex-direction: column; gap: 24px; scroll-margin-top: 80px">' +
        '<div class="band-box" style="background: ' + c.bandGrad + '; color: #06284D; border-radius: 28px; overflow: hidden; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 0 clamp(16px, 3vw, 36px) 0 clamp(24px, 4vw, 44px); min-height: 170px">' +
        (BAND_FX[c.key] || '') +
        '<div class="band-txt" style="flex: 999 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 6px; padding: 28px 0">' +
        '<span style="font-size: 13px; font-weight: 800; letter-spacing: 1.5px; color: ' + c.bandKicker + '">' + esc(c.kicker) + '</span>' +
        '<h2 style="font-family: \'Poppins\', sans-serif; margin: 0; font-weight: 700; font-size: clamp(28px, 3.4vw, 40px); line-height: 1.1">' + esc(c.title) + '</h2>' +
        '<span style="font-size: 16px; color: #33445A">' + esc(c.subtitle) + '</span></div>' +
        '<div class="band-art" style="flex: 0 1 260px; height: 170px; display: flex; align-items: center; justify-content: center; padding: 10px 0">' +
        '<img class="band-img" src="/assets/img/categorias/' + c.key + '.webp" alt="" width="220" height="160" loading="lazy" decoding="async" style="max-width: 100%; max-height: 150px; width: auto; height: auto; object-fit: contain"></div></div>' +
        '<div class="cards-grade" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px">' + cards + '</div>' + empty +
        '</section>';
    }).join('');
  }

  // selo do topo ("Agenda janeiro e fevereiro 2027") e ano do rodapé acompanham a agenda
  function renderSelo() {
    var el = $('agenda-meses'), ano = $('ano-rodape');
    if (ano) ano.textContent = new Date().getFullYear();
    if (!el) return;
    var nomes = MESES.filter(function (m) { return VIAGENS.some(function (v) { return v.mes === m.id; }); })
      .map(function (m) { return String(m.label).toLowerCase(); });
    var anos = {}; VIAGENS.forEach(function (v) { anos[dataDaViagem(v).getFullYear()] = 1; });
    var listaAnos = Object.keys(anos).sort();
    if (!nomes.length) { el.textContent = 'Agenda de viagens'; return; }
    var txt = nomes.length === 1 ? nomes[0] : nomes.length <= 3 ? nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1] : nomes[0] + ' a ' + nomes[nomes.length - 1];
    el.textContent = 'Agenda ' + txt + (listaAnos.length ? ' ' + listaAnos.join('/') : '');
  }
  function renderAll() { renderMonths(); renderTiles(); renderSections(); renderSelo(); }

  $('month-filter').addEventListener('click', function (e) {
    var b = e.target.closest('[data-month]');
    if (!b) return;
    mesAtual = b.getAttribute('data-month');
    renderAll();
  });

  // =========================================================
  // Aba de reserva
  // =========================================================
  var booking = $('booking');
  var viagemAtual = null;
  var pax = 1, pagamento = '', parcelas = 1, lastFocus = null;
  // pagar agora: só o sinal (50%) ou o valor total (já fica quitado)
  // MODO LOJA: aparelho da Bora Ali (aberto pelo botão "Nova reserva na loja" do CRM, ?loja=1)
  var MODO_LOJA = false;
  try {
    if (/[?&]loja=1\b/.test(location.search)) localStorage.setItem('boraLoja', '1');
    if (/[?&]loja=0\b/.test(location.search)) localStorage.removeItem('boraLoja');
    MODO_LOJA = localStorage.getItem('boraLoja') === '1';
  } catch (e) { MODO_LOJA = /[?&]loja=1\b/.test(location.search); }
  function naLoja() { return MODO_LOJA && $('bk-origem') && $('bk-origem').value === 'loja'; }
  var quitar = false;
  function valorAgora() { return quitar ? total() : total() / 2; }
  // faltando 10 dias ou menos para a viagem: sem sinal, só o valor total, e no site somente no Pix
  var DIAS_SO_TOTAL = 10;
  function diasAteViagem(v) {
    if (!v) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.dataIda || ''), d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : dataDaViagem(v);
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    return Math.round((d - hoje) / 86400000);
  }
  function soValorTotal(v) { var n = diasAteViagem(v); return n != null && n <= DIAS_SO_TOTAL; }
  if ($('bk-origem')) $('bk-origem').addEventListener('change', function () { if (viagemAtual) updateSummary(); });
  document.querySelectorAll('input[name="bk-quanto"]').forEach(function (r) {
    r.addEventListener('change', function () { quitar = soValorTotal(viagemAtual) || (this.value === 'total' && this.checked); updateSummary(); });
  });
  var acomps = [];   // dados de cada acompanhante

  // ---------- pontos de embarque: mesmo formato em todas as viagens (cópia de lib/embarques.ts do CRM) ----------
  var PONTOS_PADRAO = [
    { cidade: 'Sorocaba', ponto: 'Terminal SP', rua: 'Rua Leopoldo Machado, 259', chaves: ['leopoldo machado', 'terminal sao paulo', 'terminal sp'] },
    { cidade: 'Itu', ponto: 'Cidade Nova', rua: 'Rodovia Waldomiro Corrêa de Camargo, 53', chaves: ['waldomiro', 'cidade nova'] },
    { cidade: 'Itu', ponto: 'Tenda', rua: 'Avenida Nove de Julho, 897', chaves: ['nove de julho', 'tenda'] },
    { cidade: 'Salto', ponto: 'Rodoviária', rua: 'Rua Barão do Rio Branco, 1821', chaves: ['barao do rio branco', 'rodoviari'] },
    { cidade: 'Indaiatuba', ponto: 'Rodoviária Nova', rua: 'Rua dos Indaiás, 1791', chaves: ['indaias', 'rodoviaria nova', 'rodoviario novo', 'rodoviaria'] },
    { cidade: 'Campinas', ponto: 'Largo do Pará', rua: 'Avenida Aquidabã, 221', chaves: ['aquidaba', 'largo do para'] }
  ];
  function semAcentoMin(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  var MINUSC = { de: 1, da: 1, 'do': 1, das: 1, dos: 1, e: 1, a: 1, o: 1 };
  function capitalizar(t) {
    if (/[a-zà-ÿ]/.test(t)) return t;
    return t.toLowerCase().split(/\s+/).map(function (w, i) {
      if (w.length === 2 && /^[a-z]{2}$/.test(w) && !MINUSC[w]) return w.toUpperCase();
      return i > 0 && MINUSC[w] ? w : w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }
  function normalizarEmbarque(linha) {
    var partes = String(linha || '').split(/\s*[·•|;]\s*|\s+[.\-–]\s+|\s+[.]\s*(?=\d{1,2}[:h])/).map(function (p) { return p.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    if (!partes.length) return '';
    var hora = '', h = /^(\d{1,2})\s*(?:[:h]\s*(\d{2})?)$/i.exec(partes[partes.length - 1]);
    if (h && partes.length > 1) { hora = ('0' + h[1]).slice(-2) + ':' + (h[2] || '00'); partes.pop(); }
    var conhecida = PONTOS_PADRAO.map(function (p) { return p.cidade; }).filter(function (c) { return semAcentoMin(partes[0]).indexOf(semAcentoMin(c) + ' ') === 0; })[0];
    if (conhecida) partes.splice(0, 1, conhecida, partes[0].slice(conhecida.length).trim());
    var cidade = capitalizar(partes[0]), resto = partes.slice(1).map(capitalizar), busca = semAcentoMin(resto.join(' '));
    var padrao = PONTOS_PADRAO.filter(function (p) { return semAcentoMin(p.cidade) === semAcentoMin(cidade) && p.chaves.some(function (c) { return busca.indexOf(c) >= 0; }); })[0];
    var saida = padrao ? [padrao.cidade, padrao.ponto, padrao.rua] : [cidade].concat(resto);
    if (hora) saida.push(hora);
    return saida.join(' · ');
  }
  function normalizarEmbarques(l) { return (l || []).map(normalizarEmbarque).filter(Boolean); }
  CONFIG.cidadesEmbarque = normalizarEmbarques(CONFIG.cidadesEmbarque);

  // cidades de embarque
  function opcoesEmbarque(sel) {
    var lista = (viagemAtual && viagemAtual.embarques && viagemAtual.embarques.length) ? viagemAtual.embarques : (CONFIG.cidadesEmbarque || []);
    // "cidade · ponto · rua · horário": a reserva guarda só "cidade · ponto" (como sempre); o horário aparece na opção
    return '<option value="">Selecione</option>' + lista.map(function (c) {
      var p = String(c).split('·').map(function (x) { return x.trim(); }).filter(Boolean);
      var val = p.slice(0, 2).join(' · '), hora = p.length > 2 && /^\d{1,2}[:h]\d{0,2}$/i.test(p[p.length - 1]) ? p[p.length - 1] : '';
      return '<option value="' + esc(val) + '"' + (val === sel ? ' selected' : '') + '>' + esc(val + (hora ? ' · ' + hora : '')) + '</option>';
    }).join('');
  }
  $('bk-emb').innerHTML = opcoesEmbarque('');
  // "só transporte" (ex.: Hopi Hari para aniversariante, PcD e idoso)
  function opcoesTipo(v, sel) {
    var st = v && v.soTransporte; if (!st) return '';
    return '<option value="">Transporte + ingresso (' + brl(v.valor) + ')</option>' + st.motivos.map(function (m) {
      return '<option value="' + esc(m) + '"' + (m === sel ? ' selected' : '') + '>Só transporte (' + brl(st.valor) + ') · ' + esc(m) + '</option>';
    }).join('');
  }
  function aplicaTipo(v, p, tipo) {
    var st = v && v.soTransporte;
    if (!st || !tipo || p.pendente || p.valor === 0) return p;
    return { valor: st.valor, rotulo: 'só transporte · ' + tipo };
  }

  // ---------- crianças: preço pela idade no dia do passeio ----------
  var ISENTA_ATE = (CONFIG.criancaIsentaAte == null) ? 4 : +CONFIG.criancaIsentaAte;
  function dataDaViagem(v) {
    var m = /(\d{1,2})(?:\D+\d{1,2})?\/(\d{1,2})/.exec(v ? v.data : '');
    if (!m) return new Date();
    var ano = +CONFIG.anoAgenda || (AUT.anoDe ? AUT.anoDe(+m[1], +m[2]) : new Date().getFullYear());
    return new Date(ano, +m[2] - 1, +m[1]);
  }
  function idadeNaViagem(iso, v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return null;
    var d = dataDaViagem(v), a = d.getFullYear() - +m[1];
    if (d.getMonth() + 1 < +m[2] || (d.getMonth() + 1 === +m[2] && d.getDate() < +m[3])) a--;
    return a;
  }
  // devolve { valor, rotulo } de um passageiro
  function anosTxt(n) { return n === 0 ? 'menos de 1 ano' : n + (n === 1 ? ' ano' : ' anos'); }
  // bebê: meses completos no dia da viagem ("4 meses")
  function mesesNaViagem(iso, v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return null;
    var d = dataDaViagem(v), meses = (d.getFullYear() - +m[1]) * 12 + (d.getMonth() + 1 - +m[2]);
    if (d.getDate() < +m[3]) meses--;
    return meses >= 0 && meses < 12 ? meses : null;
  }
  function idadeTxt(iso, v) {
    var id = idadeNaViagem(iso, v);
    if (id !== 0) return id == null ? '' : anosTxt(id);
    var ms = mesesNaViagem(iso, v);
    return ms == null ? 'menos de 1 ano' : ms === 0 ? 'recém-nascido' : ms + (ms === 1 ? ' mês' : ' meses');
  }
  function isentaDe(cri) { return cri.isentaAte != null && cri.isentaAte !== '' ? +cri.isentaAte : ((cri.faixas || []).length ? -1 : ISENTA_ATE); }
  function precoPassageiro(v, idade) {
    var cri = v.criancas || {}, faixas = cri.faixas || [], i;
    if (idade == null || idade < 0) return { valor: v.valor, rotulo: 'preencha a data de nascimento', pendente: true };
    if (idade <= isentaDe(cri)) return { valor: 0, rotulo: 'isento (' + anosTxt(idade) + ', no colo)', infantil: true, colo: true };
    for (i = 0; i < faixas.length; i++) {
      var f = faixas[i];
      if (idade < f.de || idade > f.ate) continue;
      if (f.percentual != null) return { valor: Math.round(v.valor * (100 - f.percentual)) / 100, rotulo: 'criança com ' + f.percentual + '% de desconto (' + anosTxt(idade) + ')', infantil: true };
      return { valor: +f.valor || 0, rotulo: +f.valor ? 'tarifa infantil (' + anosTxt(idade) + ')' : 'isento (' + anosTxt(idade) + ')', infantil: true };
    }
    var dc = CONFIG.descontoCriancas;
    if (!faixas.length && dc && dc.percentual > 0 && idade >= dc.de && idade <= dc.ate) {
      return { valor: Math.round(v.valor * (100 - dc.percentual)) / 100, rotulo: 'criança com ' + dc.percentual + '% de desconto (' + idade + ' anos)', infantil: true };
    }
    return { valor: v.valor, rotulo: idade < 12 ? 'criança, valor integral (' + idade + ' anos)' : 'valor integral' };
  }
  function regraCriancas(v) {
    var cri = v.criancas || {}, faixas = cri.faixas || [];
    var partes = [], ate = isentaDe(cri);
    if (ate === 0) partes.push('Bebês com menos de 1 ano viajam no colo e não pagam.');
    else if (ate > 0) partes.push('Crianças de até ' + anosTxt(ate) + ' viajam no colo e não pagam.');
    faixas.forEach(function (f) {
      var quem = f.de === f.ate ? 'Com ' + anosTxt(f.de) : 'De ' + f.de + ' a ' + anosTxt(f.ate);
      partes.push(quem + ': ' + (f.percentual != null ? f.percentual + '% de desconto' : (+f.valor ? brl(+f.valor) : 'não paga')) + '.');
    });
    var dc = CONFIG.descontoCriancas;
    if (!faixas.length && dc && dc.percentual > 0) partes.push('De ' + dc.de + ' a ' + dc.ate + ' anos: ' + dc.percentual + '% de desconto.');
    if (cri.aviso) partes.push(cri.aviso);
    return partes.filter(Boolean).join(' ') + ' A idade conta no dia do passeio.';
  }
  // lugares no ônibus que a reserva usa: criança de colo (isenta) não ocupa
  function lugaresDaReserva() { return precosDaReserva().filter(function (p, i) { return i === 0 || !p.colo; }).length; }
  function precosDaReserva() {
    var v = viagemAtual; if (!v) return [];
    var lista = [comNiver(aplicaTipo(v, { valor: v.valor, rotulo: 'contratante' }, $('bk-tipo').value), $('bk-nasc').value, v)];
    acomps.forEach(function (a) { lista.push(precoAcomp(v, a)); });
    return lista;
  }
  function precoAcomp(v, a) { return comNiver(aplicaTipo(v, precoPassageiro(v, idadeNaViagem(a.nasc, v)), a.tipo), a.nasc, v); }
  // aniversário no mês do passeio: desconto automático no valor dessa pessoa
  function comNiver(p, nasc, v) {
    // quem já vai "só transporte" (ex.: entrada grátis de aniversário no parque) não soma os dois benefícios
    if (!p || p.pendente || !(p.valor > 0) || /^só transporte/.test(p.rotulo) || !niverNoMes(nasc, v)) return p;
    var pct = NIVER_PCT, cheio = p.valor;
    return { valor: Math.round(cheio * (100 - pct)) / 100, rotulo: p.rotulo + ' · 🎂 ' + pct + '% de aniversário', infantil: p.infantil, niver: true, cheio: cheio };
  }
  function total() { return precosDaReserva().reduce(function (s, p) { return s + p.valor; }, 0); }
  function resumoPassageiros() {
    var ps = precosDaReserva(), pag = 0, isentos = 0, infantis = 0;
    var soT = 0;
    ps.forEach(function (p) { if (p.valor === 0) isentos++; else if (/^só transporte/.test(p.rotulo)) soT++; else if (p.infantil) infantis++; else pag++; });
    var t = pag ? [pag + (pag === 1 ? ' pagante' : ' pagantes')] : [];
    if (infantis) t.push(infantis + (infantis === 1 ? ' infantil' : ' infantis'));
    if (isentos) t.push(isentos + (isentos === 1 ? ' isento' : ' isentos'));
    if (soT) t.push(soT + ' só transporte');
    return t.join(' · ');
  }

  // desconto de aniversariante (contratante ou acompanhante): a reserva é paga somente no Pix
  function temNiver() { return precosDaReserva().some(function (p) { return p.niver; }); }
  // viagem a 10 dias ou menos também é só Pix à vista (na loja física a equipe recebe de qualquer forma)
  function soPix() { return temNiver() || (soValorTotal(viagemAtual) && !naLoja()); }
  function renderPays() {
    var travado = soPix();
    $('bk-so-pix').hidden = !travado;
    $('bk-so-pix').textContent = temNiver() ? '🎂 Com o desconto de aniversariante, o pagamento desta reserva é somente no Pix.' : 'Faltando 10 dias ou menos para a viagem, o pagamento é somente no Pix, à vista.';
    $('bk-pays').innerHTML = PAGAMENTOS.filter(function (p) { return !travado || p.id === 'pix'; }).map(function (p) {
      var on = p.id === pagamento;
      return '<button type="button" data-pay="' + p.id + '" aria-pressed="' + on + '" style="font-family: inherit; cursor: pointer; text-align: left; border: 2px solid ' + (on ? '#F47B20' : '#E4EDF6') + '; background: ' + (on ? '#FFF1E6' : '#FFFFFF') + '; color: #0F1B2D; border-radius: 14px; padding: 12px 14px; min-height: 64px; display: flex; flex-direction: column; gap: 2px"><span style="font-weight: 700; font-size: 15px">' + p.label + '</span><span style="font-size: 13px; color: #55657A">' + p.sub + '</span></button>';
    }).join('');
  }

  function renderParcelas() {
    var html = '';
    for (var n = 1; n <= MAX_PARCELAS; n++) {
      var on = n === parcelas;
      html += '<button type="button" data-parc="' + n + '" aria-pressed="' + on + '" style="font-family: inherit; cursor: pointer; border: 2px solid ' + (on ? '#0A4D8C' : '#E4EDF6') + '; background: ' + (on ? '#0A4D8C' : '#FFFFFF') + '; color: ' + (on ? '#FFFFFF' : '#0F1B2D') + '; border-radius: 12px; padding: 8px 6px; min-height: 56px; display: flex; flex-direction: column; align-items: center; gap: 2px"><span style="font-weight: 800; font-size: 16px">' + n + 'x</span><span style="font-size: 12px;' + (on ? '' : ' color: #55657A;') + '">' + brl(total() / n) + '</span></button>';
    }
    $('bk-parc-opts').innerHTML = html;
  }

  function blankAcomp() { return { nome: '', cpf: '', rg: '', nasc: '', dif: false, emb: '', tipo: '', vinc: '', rNome: '', rVinc: '', rCpf: '', rRg: '', rTel: '', rNasc: '', rEmail: '' }; }

  // ---------- menor de idade: autorização do responsável (assets/js/autorizacao.js) ----------
  var AUT = window.BoraAut;
  var VINCULOS = AUT.VINCULOS;
  function ehMenor(a, v) { var id = idadeNaViagem(a.nasc, v); return id != null && id >= 0 && id < 18; }
  var precisaResp = AUT.precisaResp;
  function opcoesSel(mapa, sel) {
    return '<option value="">Selecione</option>' + Object.keys(mapa).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(mapa[k]) + '</option>';
    }).join('');
  }
  var VINC_RESP = {}; AUT.PAPEIS.forEach(function (p) { VINC_RESP[p] = p; });
  function exigeFirma(a, v) { return AUT.exigeFirma(a, idadeNaViagem(a.nasc, v)); }
  function textoAutorizacao(a, f, v) { return AUT.texto(a, f, idadeNaViagem(a.nasc, v)); }
  function reservaAut(codigo, v, f) {
    return { codigo: codigo, ano: dataDaViagem(v).getFullYear(), v: { destino: v.destino, data: v.data, dia: v.dia },
      f: { nome: f.nome, rg: f.rg, cpf: f.cpf, tel: f.tel, nasc: f.nasc, email: f.email, embarque: f.embarque, cidade: f.cidade, saude: f.saude, emgNome: f.emgNome, emgTel: f.emgTel } };
  }
  var ultimaReserva = null, ultimosAcomps = [];

  // contratante menor de idade: quadro com os dados do responsável
  $('bk-cr-com').innerHTML = '<option value="">Selecione</option>' + Object.keys(AUT.VIAJA_COM).map(function (k) {
    return '<option value="' + k + '">' + esc(AUT.VIAJA_COM[k]) + '</option>';
  }).join('');
  // nascimento (maior de 18) e e-mail do responsável
  function faltaNascEmail(a, suf) {
    var out = [];
    suf = suf || '';
    if (!a.rNasc) out.push('data de nascimento' + suf);
    else { var ir = idade(a.rNasc); if (ir == null || ir < 18) out.push('data de nascimento' + suf + ' (precisa ter 18 anos ou mais)'); }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.rEmail || '')) out.push('e-mail' + suf);
    return out;
  }
  function textoResp(a) {
    return a.rNome + ' (' + a.rVinc + ') - nasc. ' + AUT.dataBr(a.rNasc) + ' - CPF ' + a.rCpf + ' - RG ' + a.rRg + ' - Tel. ' + a.rTel + ' - ' + a.rEmail;
  }
  function contratanteMenor() { var id = idadeNaViagem($('bk-nasc').value, viagemAtual); return id != null && id >= 0 && id < 18; }
  function dadosContratanteMenor(f) {
    return { contratante: true, nome: f.nome, nasc: f.nasc, rg: f.rg, cpf: f.cpf, dif: false, emb: f.embarque, vinc: $('bk-cr-com').value,
      rNome: $('bk-cr-nome').value.trim(), rVinc: $('bk-cr-papel').value, rCpf: $('bk-cr-cpf').value, rRg: $('bk-cr-rg').value.trim(), rTel: $('bk-cr-tel').value,
      rNasc: $('bk-cr-nasc').value, rEmail: $('bk-cr-email').value.trim() };
  }
  function adultosDaReserva(v) {
    return acomps.filter(function (a) { var id = idadeNaViagem(a.nasc, v); return id != null && id >= 18; }).map(function (a) { return a.nome.trim(); });
  }
  function syncContratanteMenor() {
    var on = !!viagemAtual && contratanteMenor();
    $('bk-cmenor').hidden = !on;
    var com = $('bk-cr-com').value, id = idadeNaViagem($('bk-nasc').value, viagemAtual);
    $('bk-cr-dica').textContent = !on ? '' :
      com === 'junto' ? 'Adicione o responsável como acompanhante, mais abaixo, com o mesmo CPF.' :
      com === 'acomp' ? 'Adicione o adulto como acompanhante, mais abaixo.' + (id < 16 ? ' Se ele não for avô/avó, tio(a) ou irmão(ã), a autorização precisa de firma reconhecida em cartório.' : '') :
      com === 'sozinho' ? (id < 16 ? 'Menor de 16 anos sem adulto conhecido: a autorização precisa de firma reconhecida em cartório.' : 'O responsável assina a autorização e ela é entregue no embarque.') : '';
  }
  ['input', 'change'].forEach(function (ev) {
    $('bk-nasc').addEventListener(ev, syncContratanteMenor);
    $('bk-cr-com').addEventListener(ev, syncContratanteMenor);
  });
  $('bk-cr-cpf').addEventListener('input', function (e) { e.target.value = maskCpf(e.target.value); });
  $('bk-cr-tel').addEventListener('input', function (e) { e.target.value = maskTel(e.target.value); });
  $('bk-cr-cpf').addEventListener('blur', function () { checaCpf($('bk-cr-cpf'), null); });
  $('bk-cr-nasc').max = new Date().toISOString().slice(0, 10);
  function imprimirAutorizacoes(lista) {
    if (!ultimaReserva) return;
    AUT.imprimir(lista.map(function (a) { return [ultimaReserva, a]; }));
  }


  function syncAcomps() {
    pax = acomps.length + 1;
    $('bk-add-label').textContent = acomps.length ? 'Adicionar outro acompanhante' : 'Adicionar acompanhante';
    var F = '<div style="display: flex; flex-direction: column; min-width: 0">';
    var G = '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px">';
    $('bk-acomps').innerHTML = acomps.map(function (a, i) {
      var n = i + 1, id = 'bk-a' + n + '-';
      return '<div style="border: 1.5px solid #D6E4F2; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 12px; background: #F7FAFE">' +
        '<div style="display: flex; justify-content: space-between; align-items: center; gap: 12px"><span style="font-family: \'Poppins\', sans-serif; font-weight: 600; font-size: 16px; color: #0A4D8C">Acompanhante ' + n + '</span>' +
        '<button type="button" data-remove="' + i + '" aria-label="Remover acompanhante ' + n + '" style="font-family: inherit; border: none; background: transparent; color: #B4520A; font-weight: 700; font-size: 14px; cursor: pointer; min-height: 44px; padding: 0 4px">Remover</button></div>' +
        F + '<label class="f-label" for="' + id + 'nome">Nome completo *</label><input id="' + id + 'nome" data-a="' + i + '" data-k="nome" class="f-input" type="text" value="' + esc(a.nome) + '"></div>' +
        G + F + '<label class="f-label" for="' + id + 'cpf">CPF *</label><input id="' + id + 'cpf" data-a="' + i + '" data-k="cpf" class="f-input" type="text" inputmode="numeric" placeholder="000.000.000-00" value="' + esc(a.cpf) + '"></div>' +
        F + '<label class="f-label" for="' + id + 'rg">RG (opcional)</label><input id="' + id + 'rg" data-a="' + i + '" data-k="rg" class="f-input" type="text" placeholder="00.000.000-0" value="' + esc(a.rg) + '"></div></div>' +
        F + '<label class="f-label" for="' + id + 'nasc">Data de nascimento *</label><input id="' + id + 'nasc" data-a="' + i + '" data-k="nasc" class="f-input" type="date" value="' + esc(a.nasc) + '"></div>' +
        (viagemAtual && viagemAtual.soTransporte ? F + '<label class="f-label" for="' + id + 'tipo">Ingresso</label><select id="' + id + 'tipo" data-a="' + i + '" data-k="tipo" class="f-input">' + opcoesTipo(viagemAtual, a.tipo) + '</select></div>' : '') +
        '<div id="' + id + 'menor" hidden style="border: 1.5px solid #F47B20; background: #FFF8F1; border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 12px">' +
          '<span style="font-weight: 700; font-size: 15px; color: #7A3608">Menor de idade: precisa de autorização do responsável</span>' +
          '<span class="f-hint" style="margin: 0">Depois de enviar a reserva, o site gera a autorização preenchida para imprimir. O responsável assina e ela é entregue no embarque.</span>' +
          F + '<label class="f-label" for="' + id + 'vinc">Quem fez a reserva (contratante) é *</label><select id="' + id + 'vinc" data-a="' + i + '" data-k="vinc" class="f-input">' + opcoesSel(VINCULOS, a.vinc) + '</select></div>' +
          '<div id="' + id + 'resp"' + (precisaResp(a) ? '' : ' hidden') + ' style="display: flex; flex-direction: column; gap: 12px">' +
            '<span style="font-weight: 700; font-size: 14px; color: #33445A">Pai, mãe ou responsável legal que vai assinar</span>' +
            G + F + '<label class="f-label" for="' + id + 'rnome">Nome completo *</label><input id="' + id + 'rnome" data-a="' + i + '" data-k="rNome" class="f-input" type="text" value="' + esc(a.rNome) + '"></div>' +
            F + '<label class="f-label" for="' + id + 'rvinc">É o(a) *</label><select id="' + id + 'rvinc" data-a="' + i + '" data-k="rVinc" class="f-input">' + opcoesSel(VINC_RESP, a.rVinc) + '</select></div></div>' +
            G + F + '<label class="f-label" for="' + id + 'rcpf">CPF *</label><input id="' + id + 'rcpf" data-a="' + i + '" data-k="rCpf" class="f-input" type="text" inputmode="numeric" placeholder="000.000.000-00" value="' + esc(a.rCpf) + '"></div>' +
            F + '<label class="f-label" for="' + id + 'rrg">RG *</label><input id="' + id + 'rrg" data-a="' + i + '" data-k="rRg" class="f-input" type="text" value="' + esc(a.rRg) + '"></div>' +
            F + '<label class="f-label" for="' + id + 'rtel">Telefone *</label><input id="' + id + 'rtel" data-a="' + i + '" data-k="rTel" class="f-input" type="tel" inputmode="tel" placeholder="(11) 90000-0000" value="' + esc(a.rTel) + '"></div></div>' +
            G + F + '<label class="f-label" for="' + id + 'rnasc">Data de nascimento *</label><input id="' + id + 'rnasc" data-a="' + i + '" data-k="rNasc" class="f-input" type="date" value="' + esc(a.rNasc) + '"></div>' +
            F + '<label class="f-label" for="' + id + 'remail">E-mail *</label><input id="' + id + 'remail" data-a="' + i + '" data-k="rEmail" class="f-input" type="email" inputmode="email" placeholder="nome@email.com" value="' + esc(a.rEmail) + '"></div></div>' +
          '</div>' +
        '</div>' +
        '<span id="' + id + 'preco" aria-live="polite" style="align-self: flex-start; font-size: 13px; font-weight: 700; padding: 5px 10px; border-radius: 999px; background: #EEF5FC; color: #0A4D8C"></span>' +
        '<span id="' + id + 'niver" hidden style="align-self: flex-start; font-size: 13px; font-weight: 700; padding: 6px 12px; border-radius: 999px; background: #FFF1E6; color: #7A3608; border: 1.5px dashed #F47B20"></span>' +
        '<label for="' + id + 'dif" style="display: flex; gap: 10px; align-items: center; font-size: 15px; color: #33445A; cursor: pointer; min-height: 44px">' +
        '<input id="' + id + 'dif" data-a="' + i + '" data-k="dif" type="checkbox"' + (a.dif ? ' checked' : '') + ' style="width: 22px; height: 22px; margin: 0; flex: none; accent-color: #0A4D8C"><span>Vai embarcar em outro local</span></label>' +
        '<div id="' + id + 'emb-wrap"' + (a.dif ? '' : ' hidden') + '>' + F + '<label class="f-label" for="' + id + 'emb">Ponto de embarque *</label><select id="' + id + 'emb" data-a="' + i + '" data-k="emb" class="f-input">' + opcoesEmbarque(a.emb) + '</select></div></div>' +
        '</div>';
    }).join('');
  }

  // ---------- aniversariante do mês do passeio: desconto automático ----------
  var NIVER = CONFIG.descontoAniversario || {};
  var NIVER_PCT = +NIVER.percentual || 10;
  function niverNoMes(iso, v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return !!(NIVER.ativo && m && v && +m[2] === dataDaViagem(v).getMonth() + 1);
  }
  function niverTexto(nome) { return '🎂 ' + (nome ? nome + ' faz' : 'Você faz') + ' aniversário no mês do passeio: ' + NIVER_PCT + '% de desconto no Pix, já aplicado no valor!'; }
  function syncNiver() {
    var on = !!viagemAtual && niverNoMes($('bk-nasc').value, viagemAtual);
    $('bk-niver').hidden = !on;
    if (on) {
      var p = precosDaReserva()[0];
      $('bk-niver').textContent = niverTexto('') + (p && p.niver ? ' Você paga ' + brl(p.valor) + ' em vez de ' + brl(p.cheio) + '.' : '');
    }
    updateSummary();
  }
  ['input', 'change'].forEach(function (ev) { $('bk-nasc').addEventListener(ev, syncNiver); });
  function precoChips() {
    acomps.forEach(function (a, i) {
      var nv = $('bk-a' + (i + 1) + '-niver');
      if (nv) { var onN = niverNoMes(a.nasc, viagemAtual); nv.hidden = !onN; if (onN) nv.textContent = niverTexto(a.nome.trim().split(/\s+/)[0] || 'Acompanhante'); }
      var mn = $('bk-a' + (i + 1) + '-menor'); if (mn) mn.hidden = !ehMenor(a, viagemAtual);
      var el = $('bk-a' + (i + 1) + '-preco'); if (!el) return;
      var p = precoAcomp(viagemAtual, a);
      el.textContent = p.pendente ? 'Valor: ' + brl(p.valor) + ' (informe a data de nascimento)' : (p.valor === 0 ? 'Não paga · ' + p.rotulo : brl(p.valor) + ' · ' + p.rotulo);
      el.style.background = p.valor === 0 ? '#E6F4EA' : p.infantil ? '#FFF1E6' : '#EEF5FC';
      el.style.color = p.valor === 0 ? '#1E5B37' : p.infantil ? '#7A3608' : '#0A4D8C';
    });
  }

  function updateSummary() {
    if (soPix()) { pagamento = 'pix'; parcelas = 1; }
    $('bk-parc-wrap').hidden = pagamento !== 'credito';
    precoChips();
    var economia = precosDaReserva().reduce(function (s, p) { return s + (p.niver ? p.cheio - p.valor : 0); }, 0);
    $('bk-sum-left').textContent = (pax === 1 ? '1 passageiro' : pax + ' passageiros') + ' (' + resumoPassageiros() + ')' +
      (economia > 0 ? ' · 🎂 desconto de aniversário: −' + brl(economia) : '');
    var nomes = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito' };
    $('bk-pay-label').textContent = pagamento === 'credito'
      ? parcelas + 'x de aprox. ' + brl(total() / parcelas)
      : (pagamento ? nomes[pagamento] : 'Escolha o pagamento');
    $('bk-total').textContent = brl(total());
    $('bk-sinal').textContent = brl(valorAgora());
    $('bk-agora-label').textContent = quitar ? 'Pagar agora: valor total' : 'Pagar agora: sinal (50%)';
    $('bk-opt-sinal').textContent = brl(total() / 2);
    $('bk-opt-resto').textContent = brl(total() - total() / 2);
    $('bk-opt-total').textContent = brl(total());
    var soTotal = soValorTotal(viagemAtual);
    if (soTotal) quitar = true;
    document.querySelectorAll('input[name="bk-quanto"]').forEach(function (r) {
      r.checked = (r.value === 'total') === quitar;
      if (r.value === 'sinal') { r.disabled = soTotal; r.closest('label').hidden = soTotal; }
    });
    var avisoTotal = $('bk-so-total');
    if (avisoTotal) {
      var dias = diasAteViagem(viagemAtual);
      avisoTotal.hidden = !soTotal;
      avisoTotal.textContent = soTotal ? (dias <= 0 ? 'A viagem é hoje' : 'Faltam ' + dias + (dias === 1 ? ' dia' : ' dias') + ' para a viagem') + ': o pagamento é do valor total' + (soPix() ? ', à vista, somente no Pix' : ', à vista no Pix ou no cartão') + ' (sem a opção de sinal).' : '';
    }
    $('bk-sinal-terms').textContent = brl(total() / 2);
    renderPays();
    if (pagamento === 'credito') renderParcelas();
  }

  function clearMessages() { $('bk-error').hidden = true; }

  function openBooking(v) {
    viagemAtual = v;
    pax = 1; pagamento = ''; parcelas = 1; acomps = []; quitar = soValorTotal(v);
    // mantém os dados pessoais já digitados; limpa o resto
    $('bk-obs').value = ''; $('bk-saude').value = '';
    $('bk-form').hidden = false; $('bk-done').hidden = true;
    if ($('bk-esgotado')) $('bk-esgotado').hidden = true;
    $('bk-done').classList.remove('esgotou'); $('bk-done-title').textContent = 'Reserva enviada!';
    if ($('bk-loja')) $('bk-loja').hidden = !MODO_LOJA;
    syncAcomps();
    $('bk-ok').checked = false; $('bk-news').checked = false;
    clearMessages();
    $('bk-trip-name').textContent = v.destino;
    $('bk-hero-quando').textContent = [v.data, v.dia].filter(Boolean).join(' · ');
    $('bk-hero-local').textContent = v.local || '';
    $('bk-hero-local').hidden = !v.local;
    $('bk-i-quando').textContent = [v.data, v.dia].filter(Boolean).join(' · ');
    $('bk-i-onde').textContent = v.local || v.destino;
    $('bk-i-saida').textContent = cidadesDeEmbarque(v) || 'Combinar no WhatsApp';
    $('bk-i-obs').textContent = v.obs || '';
    // "Sobre a viagem" (editável no CRM) na tela de reserva
    var sobre = String(v.descricao || '').trim() || resumoViagem(v);
    $('bk-desc').innerHTML = sobre ? '<strong class="bk-sobre-tit">Sobre a viagem</strong>' + esc(sobre) : '';
    $('bk-desc').hidden = !sobre;
    montaHero(v);
    if ($('bk-atendente')) {
      $('bk-atendente').innerHTML = '<option value="">Ainda não falei com ninguém</option>' +
        NUMEROS.map(function (n) { return '<option value="' + n + '">Sim, com o ' + telFmt(n) + '</option>'; }).join('');
      $('bk-atendente').value = atendenteGuardado();
    }
    $('bk-fotos').hidden = !(v.fotos && v.fotos.length);
    $('bk-fotos').textContent = v.fotos && v.fotos.length > 1 ? 'Ver as ' + v.fotos.length + ' fotos' : 'Ver a foto';
    $('bk-emb').innerHTML = opcoesEmbarque($('bk-emb').value);
    $('bk-trip-price').textContent = brl(v.valor);
    $('bk-kids').textContent = regraCriancas(v) + (v.soTransporte ? ' ' + v.soTransporte.aviso : '');
    syncContratanteMenor();
    syncNiver();
    $('bk-tipo-wrap').hidden = !v.soTransporte;
    $('bk-tipo').innerHTML = opcoesTipo(v, '');
    updateSummary();
    lastFocus = document.activeElement;
    booking.hidden = false;
    document.body.classList.add('no-scroll');
    var drawer = booking.querySelector('[role="dialog"]');
    drawer.scrollTop = 0;
    setTimeout(function () { $('bk-nome').focus(); }, 50);
  }

  // ---------- foto em destaque no topo da reserva (passa sozinha) ----------
  var heroTimer = null;
  function montaHero(v) {
    clearInterval(heroTimer); heroTimer = null;
    var hero = $('bk-hero'), fotos = (v.fotos || []).filter(fotoUrlOk);
    hero.classList.toggle('sem-foto', !fotos.length);
    hero.disabled = !fotos.length;
    hero.setAttribute('aria-label', fotos.length ? 'Ver ' + (fotos.length === 1 ? 'a foto' : 'as ' + fotos.length + ' fotos') + ' de ' + v.destino : v.destino);
    if (!fotos.length) {
      $('bk-hero-fotos').innerHTML = ART.SCENES[v.cena] || GENERIC_SCENE;
      $('bk-hero-pontos').innerHTML = ''; $('bk-hero-n').hidden = true;
      return;
    }
    $('bk-hero-fotos').innerHTML = fotos.map(function (u, k) {
      return '<img src="' + esc(u) + '" alt="" decoding="async"' + (k ? ' loading="lazy"' : '') + ' class="' + (k ? '' : 'ativa') + '">';
    }).join('');
    $('bk-hero-n').hidden = fotos.length < 2;
    $('bk-hero-n').textContent = fotos.length + ' fotos';
    $('bk-hero-pontos').innerHTML = fotos.length > 1 ? fotos.map(function (u, k) { return '<i' + (k ? '' : ' class="on"') + '></i>'; }).join('') : '';
    var imgs = $('bk-hero-fotos').querySelectorAll('img');
    Array.prototype.forEach.call(imgs, function (im) {
      im.addEventListener('error', function () {
        var m = /googleusercontent\.com\/d\/([\w-]+)/.exec(im.src);
        if (m && !im.getAttribute('data-tentou')) { im.setAttribute('data-tentou', '1'); im.src = 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200'; return; }
        im.setAttribute('data-falhou', '1');
      });
    });
    if (imgs.length < 2 || !podePassar) return;
    var i = 0;
    heroTimer = setInterval(function () {
      if (booking.hidden) { clearInterval(heroTimer); return; }
      var n = imgs.length, t = 0;
      do { i = (i + 1) % n; t++; } while (t < n && imgs[i].getAttribute('data-falhou'));
      Array.prototype.forEach.call(imgs, function (im, j) { im.classList.toggle('ativa', j === i); });
      Array.prototype.forEach.call($('bk-hero-pontos').children, function (p, j) { p.className = j === i ? 'on' : ''; });
    }, 3200);
  }
  $('bk-hero').addEventListener('click', function () { if (viagemAtual && viagemAtual.fotos && viagemAtual.fotos.length) abrirGaleria(viagemAtual, 0, this); });

  function closeBooking() {
    clearInterval(heroTimer); heroTimer = null;
    booking.hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  $('trip-sections').addEventListener('click', function (e) {
    var g = e.target.closest('[data-fotos]');
    if (g) { abrirGaleria(VIAGENS[+g.getAttribute('data-fotos')], 0, g); return; }
    var dt = e.target.closest('[data-detalhes]');
    if (dt) { abrirGaleria(VIAGENS[+dt.getAttribute('data-detalhes')], 0, dt); return; }
    var b = e.target.closest('[data-reservar]');
    if (b) { openBooking(VIAGENS[+b.getAttribute('data-reservar')]); return; }
    var w = e.target.closest('[data-espera]');
    if (w) {
      var v = VIAGENS[+w.getAttribute('data-espera')];
      window.open(waReserva() + encodeURIComponent('Olá! A excursão para ' + v.destino + ' (' + v.data + ') está esgotada no site. Quero entrar na lista de espera, caso abra uma vaga.'), '_blank', 'noopener');
    }
  });

  booking.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { closeBooking(); return; }
    var p = e.target.closest('[data-pay]');
    if (p) { pagamento = p.getAttribute('data-pay'); clearMessages(); updateSummary(); return; }
    var q = e.target.closest('[data-parc]');
    if (q) { parcelas = +q.getAttribute('data-parc'); clearMessages(); updateSummary(); }
  });

  booking.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeBooking();
  });

  // teclado do celular mostra "Próximo" no lugar do Enter
  $('bk-form').addEventListener('focusin', function (e) {
    var t = e.target;
    if ((t.tagName === 'INPUT' || t.tagName === 'SELECT') && !t.hasAttribute('enterkeyhint')) t.setAttribute('enterkeyhint', 'next');
  });
  // Enter passa para o próximo campo do cadastro (caixa de texto já escrita continua quebrando linha; botões continuam clicando)
  $('bk-form').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    var t = e.target, tag = t.tagName;
    if (tag === 'BUTTON' || tag === 'A') return;
    if (tag === 'TEXTAREA' && t.value.trim()) return; // com texto, Enter quebra linha; vazio, pula
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') return;
    if (tag === 'INPUT' && /^(button|submit|file|reset)$/.test(t.type)) return;
    e.preventDefault();
    var campos = Array.prototype.filter.call(
      $('bk-form').querySelectorAll('input, select, textarea'),
      function (c) {
        if (c.disabled || c.readOnly || c.type === 'hidden' || c.type === 'file' || c.tabIndex < 0) return false;
        return !!(c.offsetWidth || c.offsetHeight || c.getClientRects().length);
      });
    // um grupo de opções (radio) conta como um campo só
    var vistos = {}, lista = [];
    campos.forEach(function (c) {
      if (c.type === 'radio') { if (vistos[c.name]) return; vistos[c.name] = 1; }
      lista.push(c);
    });
    var i = lista.indexOf(t);
    if (i < 0 && t.type === 'radio') i = lista.findIndex(function (c) { return c.type === 'radio' && c.name === t.name; });
    var prox = lista[i + 1];
    if (prox) {
      prox.focus();
      if (prox.select && /^(text|tel|email|search|number)$/.test(prox.type) && prox.value) try { prox.select(); } catch (err) { /* campo sem seleção */ }
    } else {
      // último campo: leva até o botão de enviar, sem enviar sozinho
      $('bk-submit').focus();
      $('bk-submit').scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  });

  $('bk-add-acomp').addEventListener('click', function () {
    if (acomps.length >= 19) return;
    acomps.push(blankAcomp()); syncAcomps(); clearMessages(); updateSummary();
    var novo = $('bk-a' + acomps.length + '-nome'); if (novo) novo.focus();
  });
  $('bk-acomps').addEventListener('click', function (e) {
    var b = e.target.closest('[data-remove]');
    if (!b) return;
    acomps.splice(+b.getAttribute('data-remove'), 1); syncAcomps(); clearMessages(); updateSummary();
  });
  // campos dos acompanhantes
  $('bk-acomps').addEventListener('input', function (e) {
    var el = e.target, i = el.getAttribute('data-a'), k = el.getAttribute('data-k');
    if (i == null || k === 'dif') return;
    if (k === 'cpf' || k === 'rCpf') el.value = maskCpf(el.value);
    if (k === 'rTel') el.value = maskTel(el.value);
    acomps[+i][k] = el.value;
    if (k === 'vinc') $('bk-a' + (+i + 1) + '-resp').hidden = !precisaResp(acomps[+i]);
    if (k === 'nasc' || k === 'tipo') updateSummary();
  });
  $('bk-acomps').addEventListener('focusout', function (e) {
    var el = e.target;
    if (el.getAttribute && /^r?[cC]pf$/.test(el.getAttribute('data-k') || '')) checaCpf(el, null);
  });
  $('bk-acomps').addEventListener('change', function (e) {
    var el = e.target, i = el.getAttribute('data-a');
    if (i == null || el.getAttribute('data-k') !== 'dif') return;
    acomps[+i].dif = el.checked;
    $('bk-a' + (+i + 1) + '-emb-wrap').hidden = !el.checked;
  });
  $('bk-tipo').addEventListener('change', function () { clearMessages(); updateSummary(); });
  $('bk-cpf').addEventListener('input', function (e) { e.target.value = maskCpf(e.target.value); });
  $('bk-tel').addEventListener('input', function (e) { e.target.value = maskTel(e.target.value); });
  $('bk-emg-tel').addEventListener('input', function (e) { e.target.value = maskTel(e.target.value); });
  // aviso de CPF inválido ao sair do campo
  function checaCpf(input, msgEl) {
    var d = digits(input.value);
    var ruim = d.length === 11 && !cpfValido(d);
    input.setAttribute('aria-invalid', ruim ? 'true' : 'false');
    input.style.borderColor = ruim ? '#D9480F' : '';
    if (msgEl) { msgEl.textContent = ruim ? 'Esse CPF não parece válido. Confira os números.' : ''; msgEl.style.color = ruim ? '#B4520A' : ''; }
  }
  $('bk-cpf').addEventListener('blur', function () { checaCpf($('bk-cpf'), $('bk-cpf-msg')); });

  // CLIENTE QUE JÁ VIAJOU: com CPF ou RG + data de nascimento certos, busca o cadastro e a última reserva
  // e preenche só os campos que ainda estão vazios (nada do que a pessoa digitou é trocado).
  var SUPA = (CONFIG.supabaseUrl || '').trim(), SUPA_KEY = (CONFIG.supabaseKey || '').trim(), ultimaBusca = {};
  function consultaCadastro(doc, nasc, onde, pronto) {
    if (!SUPA || !SUPA_KEY || !/^\d{4}-\d{2}-\d{2}$/.test(nasc)) return;
    var d = String(doc || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
    if (/^\d{11}$/.test(d) ? !cpfValido(d) : d.length < 5) return;
    var chave = d + '|' + nasc;
    if (ultimaBusca[onde] === chave || ultimaBusca[onde + ':ok'] === nasc) return;
    ultimaBusca[onde] = chave;
    fetch(SUPA + '/rest/v1/rpc/buscar_cadastro', {
      method: 'POST', headers: { apikey: SUPA_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_doc: d, p_nascimento: nasc })
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (x) { if (x && x.status === 'ok') ultimaBusca[onde + ':ok'] = nasc; if (x) pronto(x); })
      .catch(function () { /* sem internet ou banco fora: segue o preenchimento normal */ });
  }
  function preenche(campos) {
    var n = 0;
    Object.keys(campos).forEach(function (id) {
      var el = $(id);
      if (el && campos[id] && !String(el.value || '').trim()) { el.value = campos[id]; el.dispatchEvent(new Event('input', { bubbles: true })); n++; }
    });
    return n;
  }
  function buscarCadastro() {
    var msg = $('bk-nasc-msg'), nasc = $('bk-nasc').value;
    var cpf = digits($('bk-cpf').value), rg = $('bk-rg').value;
    var doc = cpfValido(cpf) ? cpf : rg;
    consultaCadastro(doc, nasc, 'contratante', function (d) {
      if (d.status === 'limite') { msg.textContent = 'Não conseguimos buscar seu cadastro agora. Preencha os dados normalmente.'; msg.style.color = '#B4520A'; return; }
      if (d.status !== 'ok') return;
      if (d.cep && !$('bk-cep').value.trim()) ultimoCep = digits(d.cep); // não busca o CEP de novo por cima
      var n = preenche({ 'bk-nome': d.nome, 'bk-cpf': d.cpf && maskCpf(d.cpf), 'bk-rg': d.rg, 'bk-tel': d.telefone && maskTel(d.telefone), 'bk-email': d.email,
        'bk-cep': d.cep && maskCep(d.cep), 'bk-rua': d.rua, 'bk-num': d.numero, 'bk-comp': d.complemento, 'bk-bairro': d.bairro,
        'bk-cidade': d.cidade, 'bk-emg-nome': d.emg_nome, 'bk-emg-tel': d.emg_tel && maskTel(d.emg_tel) });
      // mesmo ponto de embarque da última viagem, se ele existir nesta
      var emb = $('bk-emb');
      if (emb && !emb.value && d.embarque) {
        var alvo = [].filter.call(emb.options, function (o) { return o.value && semAcentoMin(o.value) === semAcentoMin(d.embarque); })[0];
        if (alvo) { emb.value = alvo.value; emb.dispatchEvent(new Event('change', { bubbles: true })); n++; }
      }
      var primeiro = capitalizar(String(d.nome || '').split(/\s+/)[0]);
      if (n) { msg.textContent = 'Que bom te ver de novo' + (primeiro ? ', ' + primeiro : '') + '! Preenchemos seus dados: confira antes de enviar.'; msg.style.color = '#1E5B37'; }
      updateSummary();
    });
  }
  $('bk-cpf').addEventListener('blur', buscarCadastro);
  $('bk-rg').addEventListener('blur', buscarCadastro);
  $('bk-nasc').addEventListener('change', buscarCadastro);
  $('bk-nasc').addEventListener('blur', buscarCadastro);
  // acompanhante que já viajou: CPF ou RG + nascimento preenchem nome, CPF e RG dele
  $('bk-acomps').addEventListener('focusout', function (e) {
    var el = e.target, i = el.getAttribute && el.getAttribute('data-a'), k = el.getAttribute && el.getAttribute('data-k');
    if (i == null || ['cpf', 'rg', 'nasc'].indexOf(k) < 0) return;
    var id = 'bk-a' + (+i + 1) + '-';
    var cpf = digits(($(id + 'cpf') || {}).value), rg = ($(id + 'rg') || {}).value, nasc = ($(id + 'nasc') || {}).value;
    consultaCadastro(cpfValido(cpf) ? cpf : rg, nasc, 'a' + i, function (d) {
      if (d.status !== 'ok' || !acomps[+i]) return;
      var campos = { nome: d.nome, cpf: d.cpf && maskCpf(d.cpf), rg: d.rg };
      Object.keys(campos).forEach(function (c) {
        var inp = $(id + c);
        if (inp && campos[c] && !String(inp.value || '').trim()) { inp.value = campos[c]; acomps[+i][c] = campos[c]; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      });
      updateSummary();
    });
  });
  // CEP: preenche rua, bairro e cidade automaticamente (ViaCEP)
  var ultimoCep = '';
  $('bk-cep').addEventListener('input', function (e) {
    e.target.value = maskCep(e.target.value);
    var cep = digits(e.target.value);
    if (cep.length !== 8 || cep === ultimoCep) return;
    ultimoCep = cep;
    var msg = $('bk-cep-msg'); msg.textContent = 'Buscando endereço…'; msg.style.color = '';
    fetch('https://viacep.com.br/ws/' + cep + '/json/').then(function (r) { return r.json(); }).then(function (d) {
      if (!d || d.erro) { msg.textContent = 'CEP não encontrado. Preencha o endereço abaixo.'; msg.style.color = '#B4520A'; return; }
      if (d.logradouro) $('bk-rua').value = d.logradouro;
      if (d.bairro) $('bk-bairro').value = d.bairro;
      if (d.localidade) $('bk-cidade').value = d.localidade + '/' + d.uf;
      msg.textContent = 'Endereço encontrado. Confira e informe o número.';
      $('bk-num').focus();
    }).catch(function () { msg.textContent = 'Não deu para buscar o CEP agora. Preencha o endereço abaixo.'; msg.style.color = '#B4520A'; });
  });
  booking.addEventListener('input', clearMessages);

  function lerFormulario() {
    return {
      nome: $('bk-nome').value.trim(), cpf: $('bk-cpf').value, rg: $('bk-rg').value.trim(),
      nasc: $('bk-nasc').value, tel: $('bk-tel').value, email: $('bk-email').value.trim(),
      cep: $('bk-cep').value, rua: $('bk-rua').value.trim(), num: $('bk-num').value.trim(),
      comp: $('bk-comp').value.trim(), bairro: $('bk-bairro').value.trim(), cidade: $('bk-cidade').value.trim(),
      emgNome: $('bk-emg-nome').value.trim(), emgTel: $('bk-emg-tel').value,
      embarque: $('bk-emb').value, saude: $('bk-saude').value.trim(), obs: $('bk-obs').value.trim(),
      ok: $('bk-ok').checked, novidades: $('bk-news').checked
    };
  }
  // acompanhantes para o resumo do WhatsApp: idade, criança de colo isenta ou o valor de cada um
  function linhasAcomps(v) {
    if (!acomps.length) return [];
    return ['Acompanhantes (' + acomps.length + '):'].concat(acomps.map(function (a) {
      var id = idadeNaViagem(a.nasc, v), p = precoAcomp(v, a) || {};
      var nome = String(a.nome || '').trim() + (id != null && id < 18 ? ' (' + idadeTxt(a.nasc, v) + ')' : '');
      if (p.pendente) return '• ' + nome + ' · valor a confirmar';
      if (!(p.valor > 0)) return '• ' + nome + ' · criança de colo, isenta pela idade';
      return '• ' + nome + ' · ' + (p.infantil ? 'criança, ' : '') + brl(p.valor) + (p.niver ? ' (com desconto de aniversário)' : '');
    }));
  }
  function enderecoTexto(f) {
    return f.rua + ', ' + f.num + (f.comp ? ' - ' + f.comp : '') + ' - ' + f.bairro + ', ' + f.cidade + ' - CEP ' + f.cep;
  }

  var ultimoEnvio = 0;   // evita reserva duplicada por clique duplo no "Enviar"
  $('bk-submit').addEventListener('click', function () {
    if (Date.now() - ultimoEnvio < 15000) return;
    var f = lerFormulario();
    var miss = [];
    if (f.nome.split(/\s+/).length < 2) miss.push('nome completo');
    if (!cpfValido(f.cpf)) miss.push(digits(f.cpf).length === 11 ? 'CPF válido' : 'CPF');
    if (!f.nasc) miss.push('data de nascimento');
    else if (contratanteMenor()) {
      var cm = dadosContratanteMenor(f), faltaR = [];
      if (cm.rNome.split(/\s+/).length < 2) faltaR.push('nome');
      if (!cm.rVinc) faltaR.push('se é mãe, pai ou tutor');
      if (!cpfValido(cm.rCpf)) faltaR.push('CPF');
      if (!cm.rRg) faltaR.push('RG');
      if (digits(cm.rTel).length < 10) faltaR.push('telefone');
      faltaR = faltaR.concat(faltaNascEmail(cm));
      if (!cm.vinc) faltaR.push('com quem o menor vai viajar');
      if (faltaR.length) miss.push('responsável pelo contratante menor (' + faltaR.join(', ') + ')');
      else if (cm.vinc === 'junto' && !acomps.some(function (a) { return digits(a.cpf) === digits(cm.rCpf); })) miss.push('adicionar o responsável como acompanhante (com o mesmo CPF)');
      else if (cm.vinc === 'acomp' && !adultosDaReserva(viagemAtual).length) miss.push('um acompanhante maior de idade (o contratante é menor)');
    }
    if (digits(f.tel).length < 10) miss.push('telefone');
    if (digits(f.cep).length !== 8) miss.push('CEP');
    if (!f.rua || !f.num || !f.bairro || !f.cidade) miss.push('endereço (rua, número, bairro e cidade)');
    if (!f.embarque) miss.push('cidade de embarque');
    acomps.forEach(function (a, i) {
      var faltam = [];
      if (a.nome.trim().split(/\s+/).length < 2) faltam.push('nome completo');
      // RG do acompanhante é opcional (o do contratante e o do responsável por menor continuam obrigatórios)
      if (!cpfValido(a.cpf)) faltam.push(digits(a.cpf).length === 11 ? 'CPF válido' : 'CPF');
      if (!a.nasc) faltam.push('nascimento');
      else if (idadeNaViagem(a.nasc, viagemAtual) < 0) faltam.push('data de nascimento válida');
      if (a.dif && !a.emb.trim()) faltam.push('local de embarque');
      if (ehMenor(a, viagemAtual)) {
        if (!a.vinc) faltam.push('quem é o contratante para o menor');
        else if (precisaResp(a)) {
          if (a.rNome.trim().split(/\s+/).length < 2) faltam.push('nome do responsável');
          if (!a.rVinc) faltam.push('se o responsável é mãe, pai ou tutor');
          if (!cpfValido(a.rCpf)) faltam.push('CPF do responsável');
          if (!a.rRg.trim()) faltam.push('RG do responsável');
          if (digits(a.rTel).length < 10) faltam.push('telefone do responsável');
          faltam = faltam.concat(faltaNascEmail(a, ' do responsável'));
        }
      }
      if (faltam.length) miss.push('acompanhante ' + (i + 1) + ' (' + faltam.join(', ') + ')');
    });
    if (!pagamento) miss.push('forma de pagamento');
    if (!f.ok) miss.push('aceite das condições');
    var lugares = vagasRestantes(viagemAtual), precisa = lugaresDaReserva();
    if (lugares === 0 || (lugares != null && precisa > lugares)) {
      $('bk-error').textContent = lugares === 0
        ? 'Esta viagem acabou de esgotar. Fale com a Bora Ali no WhatsApp para entrar na lista de espera.'
        : 'Não há lugares suficientes nesta data para ' + precisa + ' passageiros. Diminua o número de acompanhantes ou fale com a Bora Ali no WhatsApp.';
      $('bk-error').hidden = false;
      $('bk-error').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (miss.length) {
      $('bk-error').textContent = 'Falta preencher: ' + miss.join('; ') + '.';
      $('bk-error').hidden = false;
      $('bk-error').scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    ultimoEnvio = Date.now();
    var v = viagemAtual, codigo = gerarCodigo(), sinal = total() / 2, aPagar = valorAgora(), quitou = quitar;
    var oQue = quitou ? 'o valor total' : 'o sinal';
    var prazoSinal = new Date(Date.now() + PRAZO_SINAL_H * 3600000);
    var nomes = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito' };
    var pagTxt = pagamento === 'credito'
      ? 'Cartão de crédito em ' + parcelas + 'x (aprox. ' + brl(total() / parcelas) + ' cada, mais a taxa do cartão)'
      : nomes[pagamento];
    var lines = [
      '*NOVA RESERVA - BORA ALI EXCURSÕES*',
      '*Código:* ' + codigo, '',
      '*Destino:* ' + v.destino,
      '*Data:* ' + v.data + ' (' + v.dia + ')',
      '*Valor por pessoa:* ' + brl(v.valor),
      '*Passageiros:* ' + pax + ' (' + resumoPassageiros() + ')',
      '*Total:* ' + brl(total()), '',
      '*CONTRATANTE*',
      'Nome: ' + f.nome,
      'RG: ' + f.rg,
      'CPF: ' + f.cpf,
      'Nascimento: ' + comIdade(f.nasc),
      'Endereço: ' + enderecoTexto(f),
      'Telefone: ' + f.tel
    ];
    var cMenor = contratanteMenor() ? dadosContratanteMenor(f) : null;
    if (cMenor) {
      lines.push('*Contratante menor de idade (' + idadeNaViagem(f.nasc, v) + ' anos na viagem)*',
        'Responsável legal: ' + textoResp(cMenor),
        'Viaja com: ' + AUT.VIAJA_COM[cMenor.vinc].toLowerCase(),
        'Autorização: ' + textoAutorizacao(cMenor, f, v));
    }
    if ($('bk-tipo').value && v.soTransporte) lines.push('Valor: ' + brl(precosDaReserva()[0].valor) + ' - ' + precosDaReserva()[0].rotulo);
    if (f.email) lines.push('E-mail: ' + f.email);
    lines.push('Embarque: ' + f.embarque);
    if (f.emgNome || f.emgTel) lines.push('Contato de emergência: ' + [f.emgNome, f.emgTel].filter(Boolean).join(' - '));
    acomps.forEach(function (a, i) {
      var pp = precoAcomp(v, a);
      lines.push('', '*ACOMPANHANTE ' + (i + 1) + '*',
        'Nome: ' + a.nome.trim(), 'RG: ' + (a.rg.trim() || 'não informado'), 'CPF: ' + a.cpf, 'Nascimento: ' + comIdade(a.nasc),
        'Valor: ' + (pp.valor === 0 ? 'não paga - ' + pp.rotulo : brl(pp.valor) + ' - ' + pp.rotulo),
        'Embarque: ' + (a.dif ? a.emb.trim() : 'mesmo do contratante (' + f.embarque + ')'));
      if (ehMenor(a, v)) {
        lines.push('Menor de idade: contratante é ' + VINCULOS[a.vinc].toLowerCase());
        if (precisaResp(a)) lines.push('Responsável legal: ' + textoResp({ rNome: a.rNome.trim(), rVinc: a.rVinc, rNasc: a.rNasc, rCpf: a.rCpf, rRg: a.rRg.trim(), rTel: a.rTel, rEmail: a.rEmail.trim() }));
        lines.push('Autorização: ' + textoAutorizacao(a, f, v));
      }
    });
    var niver = [];
    if (niverNoMes(f.nasc, v)) niver.push(f.nome + ' (' + AUT.dataBr(f.nasc).slice(0, 5) + ')');
    acomps.forEach(function (a) { if (niverNoMes(a.nasc, v)) niver.push(a.nome.trim() + ' (' + AUT.dataBr(a.nasc).slice(0, 5) + ')'); });
    if (niver.length) lines.push('', '*🎂 ANIVERSARIANTE DO MÊS:* ' + niver.join(', '), 'Desconto de ' + NIVER_PCT + '% de aniversário já aplicado no valor de cada aniversariante.');
    if (f.saude) lines.push('', '*Necessidades / saúde:* ' + f.saude);
    lines.push('', '*PAGAMENTO*',
      'Forma: ' + pagTxt,
      quitou ? 'Vou pagar agora: *valor total ' + brl(aPagar) + '* (já fica quitado)' : 'Vou pagar agora: *sinal de 50% ' + brl(sinal) + '* (o restante até 10 dias antes da viagem)',
      'Prazo para pagar ' + oQue + ': ' + ateQuando(prazoSinal) + ' (depois disso a vaga é liberada)',
      '',
      '_Reserva realizada mediante sinal de 50% do valor. Em caso de cancelamento, não haverá estorno. Pagamento concluído antes do passeio._');
    if (f.obs) lines.push('', '*Observações:* ' + f.obs);
    lines.push('', 'Aceita receber novidades: ' + (f.novidades ? 'Sim' : 'Não'));

    var escolhido = $('bk-atendente') ? $('bk-atendente').value : '';
    var numero = NUMEROS.indexOf(escolhido) >= 0 ? escolhido : atendente();
    fixaAtendente(numero);
    var link = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(lines.join('\n'));
    // aviso curto para a Bora Ali no WhatsApp (os dados completos vão para o CRM)
    linkResumo = 'https://wa.me/' + numero + '?text=' + encodeURIComponent([
      '*Nova reserva pelo site*',
      'Nome: ' + f.nome,
      'Código: ' + codigo,
      'WhatsApp: ' + f.tel,
      'Viagem: ' + v.destino + ' · ' + [v.data, v.dia].filter(Boolean).join(' ')
    ].concat(linhasAcomps(v), [
      'Valor: ' + brl(total()),
      'Pagamento: ' + (pagamento === 'credito' ? 'Cartão de crédito em ' + parcelas + 'x' : nomes[pagamento]) +
        (quitou ? ' · valor total agora (' + brl(aPagar) + ')' : ' · sinal de 50% agora (' + brl(sinal) + '), restante até 10 dias antes')
    ]).join('\n'));
    linkCompleto = link;
    reservaNaLoja = naLoja();
    // na loja a equipe já está com o cliente: não abre o WhatsApp da Bora Ali
    if (!reservaNaLoja) window.open(linkResumo, '_blank', 'noopener');
    // envia para a planilha ANTES de abrir o WhatsApp: no celular, abrir o app pode pausar a página
    if (PLANILHA) {
      var dados = {
        tipo: 'reserva', codigo: codigo, atendente: numero, origem: naLoja() ? 'loja' : 'site',
        viagem: { id: v.id, destino: v.destino, data: v.data, dia: v.dia, valor: v.valor },
        contratante: {
          nome: f.nome, rg: f.rg, cpf: f.cpf, nascimento: fmtDate(f.nasc), idade: idade(f.nasc), telefone: f.tel, email: f.email,
          endereco: enderecoTexto(f), cep: f.cep, cidade: f.cidade, embarque: f.embarque,
          emergenciaNome: f.emgNome, emergenciaTelefone: f.emgTel, valor: precosDaReserva()[0].valor,
          autorizacao: cMenor ? 'Menor: autorização ' + textoAutorizacao(cMenor, f, v) : '',
          menor: cMenor ? { vinculo: cMenor.vinc, responsavel: { nome: cMenor.rNome, papel: cMenor.rVinc, cpf: cMenor.rCpf, rg: cMenor.rRg, telefone: cMenor.rTel, nascimento: AUT.dataBr(cMenor.rNasc), email: cMenor.rEmail } } : null
        },
        acompanhantes: acomps.map(function (a) {
          return { nome: a.nome.trim(), rg: a.rg.trim(), cpf: a.cpf, nascimento: fmtDate(a.nasc), idade: idade(a.nasc),
            valor: precoAcomp(v, a).valor,
            autorizacao: ehMenor(a, v) ? 'Menor: autorização ' + textoAutorizacao(a, f, v) : '',
            menor: ehMenor(a, v) ? { vinculo: a.vinc, responsavel: precisaResp(a) ? { nome: a.rNome.trim(), papel: a.rVinc, cpf: a.rCpf, rg: a.rRg.trim(), telefone: a.rTel, nascimento: AUT.dataBr(a.rNasc), email: a.rEmail.trim() } : null } : null,
            embarque: a.dif ? a.emb.trim() : f.embarque };
        }),
        pagamento: { forma: nomes[pagamento], parcelas: pagamento === 'credito' ? parcelas : 1, total: total(), sinal: sinal, quitar: quitou, agora: aPagar },
        saude: f.saude, observacoes: f.obs, aceitaNovidades: f.novidades, prazoSinal: prazoSinal.toISOString()
      };
      // a reserva vai só para o CRM (que repassa para a planilha); se ele falhar, direto para a planilha.
      // O WhatsApp com a reserva só aparece se nenhum dos dois responder.
      var corpo = JSON.stringify(dados);
      var enviar = function (url) {
        return fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: corpo, keepalive: corpo.length < 60000 })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.esgotado) { var e = new Error('esgotado'); e.esgotado = true; throw e; } if (!d || !d.ok) throw new Error('sem ok'); return d; });
      };
      var RESERVA_CRM = (CONFIG.reservaUrl || '').trim();
      var tentar = function () {
        return RESERVA_CRM ? enviar(RESERVA_CRM).catch(function (e) { if (e && e.esgotado) throw e; return enviar(PLANILHA); }) : enviar(PLANILHA);
      };
      situacaoEnvio('enviando');
      tentar()
        .catch(function (e) { if (e && e.esgotado) throw e; return new Promise(function (ok) { setTimeout(ok, 4000); }).then(tentar); })
        .then(function (d) {
          ocupadas[v.id] = (ocupadas[v.id] || 0) + precisa;
          situacaoEnvio('ok');
          atualizaSinal({ link: d.link || '', prazo: d.prazo ? new Date(d.prazo) : null, k: d.k || '' });
        })
        .catch(function (e) { if (e && e.esgotado) { situacaoEnvio(''); reservaEsgotada(v); } else situacaoEnvio('falhou'); });
    } else situacaoEnvio('falhou');

    // modo demonstração: guarda a reserva neste navegador para aparecer em /demo/planilha
    if (DEMO) {
      try {
        var agora = new Date(), hora = ('0' + agora.getDate()).slice(-2) + '/' + ('0' + (agora.getMonth() + 1)).slice(-2) + ' ' +
          ('0' + agora.getHours()).slice(-2) + ':' + ('0' + agora.getMinutes()).slice(-2);
        var rDemo = reservaAut(codigo, v, f); rDemo.adultos = adultosDaReserva(v);
        var linhasDemo = [{ hora: hora, codigo: codigo, destino: v.destino, data: v.data, tipo: 'Contratante', nome: f.nome, status: 'Aguardando sinal', prazo: prazoSinal.toISOString(), telefone: f.tel,
          embarque: f.embarque, pagamento: pagamento === 'credito' ? 'Crédito ' + parcelas + 'x' : nomes[pagamento], total: brl(total()), sinal: brl(sinal) }];
        if (cMenor) linhasDemo[0].aut = { r: rDemo, a: cMenor, entregue: false };
        acomps.forEach(function (a) {
          var id = idade(a.nasc);
          var linhaA = { hora: hora, codigo: codigo, destino: v.destino, data: v.data, tipo: 'Acompanhante', status: 'Aguardando sinal',
            nome: a.nome.trim() + (id != null && id < 12 ? ' (' + id + ' anos)' : ''), embarque: a.dif ? a.emb.trim() : f.embarque, pagamento: '', total: '', sinal: '' };
          if (ehMenor(a, v)) linhaA.aut = { r: rDemo, a: Object.assign({}, a), entregue: false };
          linhasDemo.push(linhaA);
        });
        var guardadas = JSON.parse(localStorage.getItem('boraDemoReservas') || '[]');
        localStorage.setItem('boraDemoReservas', JSON.stringify(linhasDemo.concat(guardadas).slice(0, 60)));
      } catch (err) { /* navegador sem armazenamento: só não aparece na planilha de demonstração */ }
    }
    $('bk-demo-planilha').hidden = !DEMO;
    $('bk-demo-planilha').href = '/demo/planilha?busca=' + encodeURIComponent(codigo);

    // tela de reserva concluída
    $('bk-code').textContent = codigo; $('bk-code2').textContent = codigo;
    ultimaReserva = reservaAut(codigo, v, f); ultimaReserva.adultos = adultosDaReserva(v);
    ultimosAcomps = (cMenor ? [cMenor] : []).concat(acomps.filter(function (a) { return ehMenor(a, v); }).map(function (a) { return Object.assign({}, a); }));
    var menores = ultimosAcomps;
    $('bk-aut').hidden = !menores.length;
    $('bk-aut-list').innerHTML = menores.map(function (a, n) {
      return '<button type="button" data-aut="' + n + '" class="btn" style="font-family: inherit; cursor: pointer; border: none; background: #F47B20; color: #06284D; font-weight: 800; font-size: 15px; padding: 12px 18px; border-radius: 999px; min-height: 48px">Imprimir autorização de ' + esc(a.nome.trim().split(/\s+/)[0]) + (exigeFirma(a, v) ? ' (firma reconhecida)' : '') + '</button>';
    }).join('') + (menores.length > 1 ? '<button type="button" data-aut="todas" class="btn" style="font-family: inherit; cursor: pointer; border: 2px solid #F47B20; background: #FFFFFF; color: #7A3608; font-weight: 800; font-size: 15px; padding: 10px 18px; border-radius: 999px; min-height: 48px">Imprimir todas</button>' : '');
    var temPix = !!String(PIX.chave || '').trim();
    $('bk-pix-block').hidden = !temPix; $('bk-pix-none').hidden = temPix;
    $('bk-done-sinal').textContent = brl(aPagar); $('bk-done-sinal2').textContent = brl(aPagar);
    $('bk-pix-o-que').textContent = quitou ? 'Pague o valor total de' : 'Pague o sinal de';
    $('bk-none-o-que').textContent = quitou ? 'O valor total é de' : 'O sinal é de';
    $('bk-passo1').textContent = (quitou ? 'Pague o valor total' : 'Pague o sinal de 50%') + ' pelo Pix (QR Code ou copia e cola) antes do contador zerar. O Pix cai direto na conta da Bora Ali no Bradesco.';
    $('bk-passo3').textContent = quitou ? 'Pronto: a viagem fica paga. O horário de embarque chega pelo WhatsApp.' : 'O restante é pago até 10 dias antes da viagem. O horário de embarque chega pelo WhatsApp.';
    if (temPix) {
      var codPix = pixCopiaECola(aPagar, codigo);
      $('bk-pix-code').value = codPix; $('bk-pix-key').textContent = chavePixTexto();
      $('bk-pix-qr').innerHTML = qrPix(codPix); $('bk-pix-qr').hidden = !$('bk-pix-qr').innerHTML;
      $('bk-pix-cartao').hidden = pagamento === 'pix';
    }
    $('bk-copy').textContent = 'Copiar código Pix';
    $('bk-pix-demo').hidden = !DEMO;
    $('bk-comprovante').href = 'https://wa.me/' + (numero || atendente()) + '?text=' + encodeURIComponent('Olá! Paguei ' + oQue + ' (' + brl(aPagar) + ') da reserva ' + codigo + ' (' + v.destino + ', ' + v.data + '). Segue o comprovante do Pix.');
    zeraAnexo();
    $('bk-form').hidden = true; $('bk-done').hidden = false;
    booking.querySelector('[role="dialog"]').scrollTop = 0;
    $('bk-done-title').focus();
    iniciaSinal({ codigo: codigo, destino: v.destino, sinal: aPagar, quitar: quitou, prazo: prazoSinal, link: DEMO ? '#demo' : '', status: 'Aguardando sinal' });
    guardaNoCarrinho({ codigo: codigo, destino: v.destino, data: v.data, dia: v.dia, pax: pax, total: total(), sinal: sinal, agora: aPagar, quitar: quitou,
      forma: nomes[pagamento] + (pagamento === 'credito' ? ' ' + parcelas + 'x' : ''), prazo: prazoSinal.toISOString(), link: DEMO ? '' : '',
      status: 'Aguardando sinal', wa: numero, nome: String(f.nome || '').trim().split(/\s+/)[0], criadaEm: new Date().toISOString() });
  });

  // ---------- COMPROVANTE: o cliente anexa a foto ou o PDF do Pix e a reserva é confirmada na hora ----------
  var MAX_PDF = 6 * 1024 * 1024;
  function lerArquivo(file) {
    return new Promise(function (ok, erro) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = erro; fr.readAsDataURL(file); });
  }
  // foto do celular: reduz para no máximo 1600 px e manda em JPEG (fica leve e rápido)
  function prepararComprovante(file) {
    if (!file) return Promise.reject(new Error('vazio'));
    if (file.type === 'application/pdf') {
      if (file.size > MAX_PDF) return Promise.reject(new Error('grande'));
      return lerArquivo(file);
    }
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic)$/i.test(file.name || '')) return Promise.reject(new Error('tipo'));
    return lerArquivo(file).then(function (url) {
      return new Promise(function (ok) {
        var im = new Image();
        im.onload = function () {
          var esc = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
          var c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * esc); c.height = Math.round(im.naturalHeight * esc);
          var x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
          ok(c.toDataURL('image/jpeg', 0.85));
        };
        im.onerror = function () { ok(file.size <= MAX_PDF ? url : ''); };   // formato que o navegador não abre: vai como está
        im.src = url;
      });
    }).then(function (url) { if (!url) throw new Error('grande'); return url; });
  }
  var MOTIVOS_ANEXO = {
    tipo: 'Esse arquivo não é foto nem PDF. Tire um print do comprovante e anexe a imagem.',
    grande: 'O arquivo é grande demais. Tire um print do comprovante e anexe a imagem.',
    link: 'Não conseguimos ligar este comprovante à sua reserva. Envie pelo WhatsApp.',
    reserva: 'Não encontramos esta reserva. Envie o comprovante pelo WhatsApp.',
    cancelada: 'Esta reserva foi cancelada. Fale com a Bora Ali no WhatsApp.'
  };
  function enviarComprovante(codigo, k, file, parte) {
    return prepararComprovante(file).then(function (arquivo) {
      if (DEMO) {
        try {
          var l = JSON.parse(localStorage.getItem('boraDemoReservas') || '[]');
          l.forEach(function (r) { if (r.codigo === codigo) { r.status = 'Sinal pago'; if (r.tipo === 'Contratante') r.pagoEm = new Date().toISOString(); } });
          localStorage.setItem('boraDemoReservas', JSON.stringify(l));
        } catch (e) {}
        return new Promise(function (ok) { setTimeout(function () { ok({ ok: true, status: 'Sinal pago', contrato: '/contrato?demo=1' }); }, 900); });
      }
      if ((!PLANILHA && !CRM_URL) || !k) return { ok: false, motivo: 'link' };
      var opc = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ tipo: 'comprovante', codigo: codigo, k: k, arquivo: arquivo, nome: file.name || '', parte: parte || '' }) };
      var daPlanilha = function () { return fetch(PLANILHA, opc).then(function (r) { return r.json(); }); };
      // 1º o CRM (o comprovante fica guardado lá); sem resposta, a planilha
      return CRM_URL ? fetch(CRM_URL + '/api/publico/comprovante', opc).then(function (r) { return r.json(); }).catch(function () { return PLANILHA ? daPlanilha() : { ok: false }; }) : daPlanilha();
    });
  }
  function zeraAnexo() {
    $('bk-anexo-btn').style.opacity = ''; $('bk-anexo-btn').style.pointerEvents = '';
    $('bk-anexo-txt').textContent = 'Já paguei: anexar o comprovante';
    $('bk-anexo-msg').textContent = 'Foto (print) ou PDF do comprovante do Pix ou do cartão: a sua reserva é confirmada na hora, sem sair desta página.';
    $('bk-comp-box').classList.remove('feito');
    $('bk-anexo-msg').style.color = '';
    $('bk-contrato').hidden = true; $('bk-anexo-file').value = '';
  }
  $('bk-anexo-file').addEventListener('change', function () { processarAnexo(this.files && this.files[0]); });
  // arrastar, colar (Ctrl+V / botão) ou tocar na área: tudo cai no mesmo envio
  var drop = $('bk-drop');
  drop.addEventListener('click', function () { $('bk-anexo-file').click(); });
  drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('bk-anexo-file').click(); } });
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('sobre'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('sobre'); }); });
  drop.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) processarAnexo(f); });
  function arquivoDoClipboard(itens) {
    for (var i = 0; itens && i < itens.length; i++) {
      var it = itens[i];
      if (it.kind === 'file' && (/^image\//.test(it.type) || it.type === 'application/pdf')) return it.getAsFile();
    }
    return null;
  }
  document.addEventListener('paste', function (e) {
    if (booking.hidden || $('bk-done').hidden || !sinalAtual) return;
    var f = arquivoDoClipboard(e.clipboardData && e.clipboardData.items);
    if (f) { e.preventDefault(); processarAnexo(f); }
  });
  // botão "Colar": navegadores que deixam ler a imagem copiada (Chrome, Edge, Safari)
  if (navigator.clipboard && navigator.clipboard.read && window.ClipboardItem) {
    $('bk-colar').hidden = false;
    $('bk-colar').addEventListener('click', function () {
      navigator.clipboard.read().then(function (itens) {
        for (var i = 0; i < itens.length; i++) {
          var tipo = itens[i].types.filter(function (t) { return /^image\//.test(t) || t === 'application/pdf'; })[0];
          if (tipo) return itens[i].getType(tipo).then(function (blob) {
            processarAnexo(new File([blob], 'comprovante-colado.' + (tipo === 'application/pdf' ? 'pdf' : (tipo.split('/')[1] || 'png')), { type: tipo }));
          });
        }
        $('bk-anexo-msg').textContent = 'Não há imagem copiada. Tire um print do comprovante, copie e toque em colar de novo, ou anexe o arquivo.';
        $('bk-anexo-msg').style.color = '#8A1C1C';
      }).catch(function () {
        $('bk-anexo-msg').textContent = 'O navegador não deixou colar. Anexe o arquivo ou use Ctrl+V.';
        $('bk-anexo-msg').style.color = '#8A1C1C';
      });
    });
  }
  function processarAnexo(file) {
    var st = sinalAtual;
    if (!file || !st) return;
    var btn = $('bk-anexo-btn'), msg = $('bk-anexo-msg');
    btn.style.opacity = '.7'; btn.style.pointerEvents = 'none';
    $('bk-anexo-txt').textContent = 'Enviando o comprovante…'; msg.style.color = '';
    msg.textContent = 'Só um instante, não feche esta página.';
    var fim = function (txt, erro) {
      btn.style.opacity = ''; btn.style.pointerEvents = '';
      $('bk-anexo-txt').textContent = erro ? 'Tentar de novo: anexar o comprovante' : 'Anexar outro comprovante';
      msg.textContent = txt; msg.style.color = erro ? '#8A1C1C' : '#14532D';
      $('bk-anexo-file').value = '';
    };
    enviarComprovante(st.codigo, st.k, file, st.quitar ? 'total' : 'sinal').then(function (r) {
      if (!r || !r.ok) { fim(MOTIVOS_ANEXO[r && r.motivo] || 'Não conseguimos enviar agora. Tente de novo ou mande pelo WhatsApp.', true); return; }
      // o CRM lê o valor: se não bater com o sinal nem com o total, a equipe confere antes de confirmar
      if (r.status && r.status !== 'Pago' && r.status !== 'Sinal pago') { fim('Comprovante recebido ✓ A Bora Ali confere o valor e confirma a sua reserva pelo WhatsApp.', false); return; }
      atualizaSinal({ status: r.status || 'Sinal pago', ct: r.contrato || '' });
      fim('Comprovante recebido ✓ Reserva confirmada: ' + (r.status === 'Pago' ? 'paga' : 'sinal pago') + '. A Bora Ali confere o pagamento e manda a confirmação no WhatsApp.', false);
      $('bk-comp-box').classList.add('feito');
      if (r.contrato) { $('bk-contrato').href = r.contrato; $('bk-contrato').hidden = false; }
    }).catch(function (e) {
      fim(MOTIVOS_ANEXO[e && e.message] || 'Sem conexão agora. Tente de novo ou mande pelo WhatsApp.', true);
    });
  }

  // ---------- SINAL: prazo do link de pagamento, contador e confirmação automática ----------
  var sinalAtual = null, sinalTimer = null, sinalPoll = null;
  function duas(n) { return ('0' + n).slice(-2); }
  function ateQuando(d) { return 'até ' + duas(d.getDate()) + '/' + duas(d.getMonth() + 1) + ' às ' + duas(d.getHours()) + ':' + duas(d.getMinutes()); }
  function contador(ms) {
    if (ms <= 0) return '00:00:00';
    var s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return (d ? d + 'd ' : '') + duas(h) + ':' + duas(m) + ':' + duas(s % 60);
  }
  function guardaPendente(st) {
    try {
      if (!st || st.status !== 'Aguardando sinal' || DEMO) localStorage.removeItem('boraSinalPendente');
      else localStorage.setItem('boraSinalPendente', JSON.stringify({ codigo: st.codigo, destino: st.destino, sinal: st.sinal, quitar: !!st.quitar, prazo: st.prazo.toISOString(), link: st.link }));
    } catch (e) { /* sem armazenamento: só não aparece o aviso ao voltar */ }
  }
  function statusDemo(codigo) {
    try { var l = JSON.parse(localStorage.getItem('boraDemoReservas') || '[]'); for (var i = 0; i < l.length; i++) if (l[i].codigo === codigo && l[i].tipo === 'Contratante') return l[i]; } catch (e) {}
    return null;
  }
  function consultaStatus(st, pronto) {
    if (DEMO) { var r = statusDemo(st.codigo); if (r) pronto({ status: r.status || 'Aguardando sinal', prazo: r.prazo ? new Date(r.prazo) : null }); return; }
    if (!PLANILHA && !CRM_URL) return;
    var daPlanilhaSt = function () { return fetch(PLANILHA + (PLANILHA.indexOf('?') < 0 ? '?' : '&') + 'acao=status&codigo=' + encodeURIComponent(st.codigo)).then(function (r) { return r.json(); }); };
    (CRM_URL ? fetch(CRM_URL + '/api/publico/status?codigo=' + encodeURIComponent(st.codigo)).then(function (r) { return r.json(); }).catch(daPlanilhaSt) : daPlanilhaSt())
      .then(function (d) { if (d && d.ok) pronto({ status: d.status, prazo: d.prazo ? new Date(d.prazo) : null, link: d.link }); })
      .catch(function () {});
  }
  function pintaSinal() {
    var st = sinalAtual; if (!st) return;
    var box = $('bk-sinalbox'), resta = st.prazo - Date.now();
    var pago = st.status === 'Sinal pago' || st.status === 'Pago';
    var vencido = !pago && (st.status === 'Prazo vencido' || st.status === 'Cancelada' || resta <= 0);
    box.style.background = pago ? '#1E5B37' : vencido ? '#7A3608' : '#06284D';
    $('bk-sinal-titulo').textContent = pago ? (st.status === 'Pago' ? 'Reserva confirmada e paga!' : 'Reserva confirmada!') : vencido ? 'Prazo para pagar encerrado' : 'Pague ' + (st.quitar ? 'o valor total de ' : 'o sinal de ') + brl(st.sinal) + ' para garantir a sua vaga';
    $('bk-cont').textContent = pago ? (st.status === 'Pago' ? 'Tudo pago ✓' : 'Sinal pago ✓') : contador(resta);
    $('bk-cont-ate').textContent = pago || vencido ? '' : 'restam · ' + ateQuando(st.prazo);
    // pago ou com o prazo encerrado: tira o QR Code para ninguém pagar de novo (ou pagar uma vaga já liberada)
    $('bk-pix-block').hidden = pago || vencido || !String(PIX.chave || '').trim();
    var temLink = !!st.link && !pago && !vencido;
    $('bk-paylink').hidden = !temLink;
    $('bk-paylink').href = st.link && st.link !== '#demo' ? st.link : '#';
    $('bk-paylink').textContent = 'Pagar ' + (st.quitar ? 'o valor total de ' : 'o sinal de ') + brl(st.sinal) + ' pelo link' + (st.link === '#demo' ? ' (demonstração)' : '');
    $('bk-demo-pagar').hidden = !DEMO || pago || vencido;
    $('bk-sinal-status').textContent = pago
      ? 'Recebemos o seu comprovante e a sua vaga está garantida. A Bora Ali confere o Pix e manda a confirmação no WhatsApp.'
      : vencido
        ? 'A vaga pode ter sido liberada. Se você já pagou, anexe o comprovante abaixo ou mande no WhatsApp com o código ' + st.codigo + '.'
        : (st.link ? 'Pelo link (Pix ou cartão), a confirmação é automática e esta tela atualiza sozinha.'
          : (String(PIX.chave || '').trim() ? 'Pague pelo QR Code abaixo e anexe o comprovante aqui mesmo: a reserva é confirmada na hora.' : 'A Bora Ali manda os dados para pagamento no WhatsApp. Pague e mande o comprovante.') +
            (PLANILHA ? ' Quando a Bora Ali confirmar, esta tela atualiza sozinha.' : ''));
    if (pago || vencido) { clearInterval(sinalTimer); clearInterval(sinalPoll); }
    guardaPendente(pago || vencido ? null : st);
  }
  // situação do registro da reserva (tela final): enviando, ok ou falhou (aí mostra o WhatsApp como reserva)
  var linkResumo = '', linkCompleto = '', reservaNaLoja = false;
  function situacaoEnvio(estado) {
    var el = $('bk-envio'); if (!el) return;
    el.className = 'bk-envio' + (estado === 'ok' ? ' ok' : estado === 'falhou' ? ' falhou' : '');
    el.hidden = !estado;
    el.textContent = estado === 'ok' && reservaNaLoja ? 'Reserva da loja registrada ✓ Abra no CRM para marcar o pagamento recebido e mandar o contrato para o WhatsApp do cliente.'
      : estado === 'ok' ? 'Reserva registrada ✓ Abrimos o WhatsApp da Bora Ali com o resumo da reserva: toque em enviar. Agora é só pagar e enviar o comprovante aqui embaixo.'
      : estado === 'falhou' ? 'Não conseguimos registrar a reserva pela internet. Toque no botão abaixo para enviar a reserva completa pelo WhatsApp.'
      : 'Registrando a sua reserva…';
    // falhou: manda a reserva completa; senão, reabre o resumo curto
    $('bk-reopen').hidden = !estado;
    $('bk-reopen').href = estado === 'falhou' ? linkCompleto : linkResumo;
    $('bk-reopen').textContent = estado === 'falhou' ? 'Enviar a reserva pelo WhatsApp' : 'Abrir o WhatsApp de novo';
    // na loja: atalho para a reserva no CRM (pagamento recebido + contrato para o cliente)
    if (reservaNaLoja && estado !== 'falhou' && CRM_URL) {
      $('bk-reopen').hidden = estado !== 'ok';
      $('bk-reopen').href = CRM_URL + '/reservas/' + encodeURIComponent($('bk-code').textContent || '');
      $('bk-reopen').textContent = 'Abrir no CRM e enviar o contrato';
    }
  }
  // a viagem lotou enquanto o cliente preenchia: não pede pagamento, oferece lista de espera
  function reservaEsgotada(v) {
    ocupadas[v.id] = Math.max(ocupadas[v.id] || 0, v.vagas || 0);
    var box = $('bk-esgotado'); if (!box) return;
    box.hidden = false;
    $('bk-esgotado-wa').href = waReserva() + encodeURIComponent('Olá! Tentei reservar ' + v.destino + ' (' + v.data + ') e o site avisou que esgotou. Quero entrar na lista de espera.');
    $('bk-done').classList.add('esgotou');
    $('bk-done-title').textContent = 'Viagem esgotada';
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    try { renderAll(); } catch (err) { /* só redesenha os cartões */ }
  }
  function atualizaSinal(novo) {
    if (!sinalAtual) return;
    if (novo.link) sinalAtual.link = novo.link;
    if (novo.prazo && !isNaN(novo.prazo)) sinalAtual.prazo = novo.prazo;
    if (novo.status) sinalAtual.status = novo.status;
    if (novo.k) sinalAtual.k = novo.k;
    if (novo.ct) sinalAtual.ct = novo.ct;
    mudaNoCarrinho(sinalAtual.codigo, { status: sinalAtual.status, link: sinalAtual.link === '#demo' ? '' : sinalAtual.link, prazo: sinalAtual.prazo.toISOString(), k: sinalAtual.k, ct: sinalAtual.ct });
    pintaSinal();
  }
  function iniciaSinal(st) {
    sinalAtual = st;
    clearInterval(sinalTimer); clearInterval(sinalPoll);
    sinalTimer = setInterval(pintaSinal, 1000);
    sinalPoll = setInterval(function () { consultaStatus(sinalAtual, atualizaSinal); }, 15000);
    pintaSinal();
  }
  $('bk-paylink').addEventListener('click', function (e) {
    if (sinalAtual && sinalAtual.link === '#demo') { e.preventDefault(); $('bk-sinal-status').textContent = 'Na versão final, este botão abre a página de pagamento do banco (Pix ou cartão). Use "Simular pagamento aprovado" para ver a confirmação.'; }
  });
  $('bk-demo-pagar').addEventListener('click', function () {
    if (!sinalAtual) return;
    try {
      var l = JSON.parse(localStorage.getItem('boraDemoReservas') || '[]');
      l.forEach(function (r) { if (r.codigo === sinalAtual.codigo) { r.status = 'Sinal pago'; if (r.tipo === 'Contratante') r.pagoEm = new Date().toISOString(); } });
      localStorage.setItem('boraDemoReservas', JSON.stringify(l));
    } catch (e) {}
    atualizaSinal({ status: 'Sinal pago' });
  });
  // a planilha de demonstração (outra aba) mudou o status
  window.addEventListener('storage', function (e) {
    if (e.key === 'boraDemoReservas' && sinalAtual && DEMO) consultaStatus(sinalAtual, atualizaSinal);
  });

  // aviso no topo quando o cliente volta ao site com sinal pendente
  (function () {
    var p = null;
    try { p = JSON.parse(localStorage.getItem('boraSinalPendente') || 'null'); } catch (e) {}
    if (!p || DEMO) return;
    var st = { codigo: p.codigo, destino: p.destino, sinal: p.sinal, quitar: !!p.quitar, prazo: new Date(p.prazo), link: p.link, status: 'Aguardando sinal' };
    if (!(st.prazo - Date.now() > 0)) { guardaPendente(null); return; }
    var ban = $('sinal-banner'), t;
    function pinta() {
      var resta = st.prazo - Date.now();
      if (resta <= 0 || st.status !== 'Aguardando sinal') { ban.hidden = true; clearInterval(t); guardaPendente(null); return; }
      $('sinal-banner-txt').textContent = 'Reserva ' + st.codigo + ' (' + st.destino + '): faltam ' + contador(resta) + ' para pagar ' + (st.quitar ? 'o valor total de ' : 'o sinal de ') + brl(st.sinal) + '.';
      $('sinal-banner-pagar').hidden = !st.link;
      if (st.link) $('sinal-banner-pagar').href = st.link;
    }
    ban.hidden = false; pinta(); t = setInterval(pinta, 1000);
    consultaStatus(st, function (d) { if (d.status) st.status = d.status; if (d.link) st.link = d.link; pinta(); });
    $('sinal-banner-fechar').addEventListener('click', function () { ban.hidden = true; clearInterval(t); });
  })();

  // ---------- CARRINHO: as reservas feitas neste aparelho ----------
  var CHAVE_CARRINHO = DEMO ? 'boraMinhasReservasDemo' : 'boraMinhasReservas';
  var carrinho = $('carrinho'), carTimer = null, carPoll = null, carVolta = null;
  function lerCarrinho() { try { var l = JSON.parse(localStorage.getItem(CHAVE_CARRINHO) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function salvaCarrinho(l) { try { localStorage.setItem(CHAVE_CARRINHO, JSON.stringify(l.slice(0, 12))); } catch (e) {} contaCarrinho(); }
  function guardaNoCarrinho(r) { salvaCarrinho([r].concat(lerCarrinho().filter(function (x) { return x.codigo !== r.codigo; }))); }
  function mudaNoCarrinho(codigo, novo) {
    var l = lerCarrinho(), mudou = false;
    l.forEach(function (r) {
      if (r.codigo !== codigo) return;
      if (novo.status && novo.status !== r.status) { r.status = novo.status; mudou = true; }
      if (novo.link && novo.link !== r.link) { r.link = novo.link; mudou = true; }
      if (novo.prazo && novo.prazo !== r.prazo) { r.prazo = novo.prazo; mudou = true; }
      if (novo.k && novo.k !== r.k) { r.k = novo.k; mudou = true; }
      if (novo.ct && novo.ct !== r.ct) { r.ct = novo.ct; mudou = true; }
      ['total', 'sinal', 'restante', 'quitarAte'].forEach(function (c) { if (novo[c] != null && novo[c] !== '' && novo[c] !== r[c]) { r[c] = novo[c]; mudou = true; } });
    });
    if (mudou) { salvaCarrinho(l); if (!carrinho.hidden) pintaCarrinho(); }
  }
  function restanteDe(r) { return r.restante != null && !isNaN(r.restante) ? +r.restante : Math.round(((+r.total || 0) - (+r.sinal || 0)) * 100) / 100; }
  function dataCurta(d) { return isNaN(d) ? '' : duas(d.getDate()) + '/' + duas(d.getMonth() + 1) + '/' + d.getFullYear(); }
  function situacao(r) {
    var resta = new Date(r.prazo) - Date.now();
    if (r.status === 'Pago') return 'pago';
    if (r.status === 'Sinal pago') return 'sinal';
    if (r.status === 'Cancelada') return 'cancelada';
    if (r.status === 'Prazo vencido' || !(resta > 0)) return 'vencido';
    return 'aguardando';
  }
  var ROTULO_SIT = { aguardando: 'Aguardando sinal', sinal: 'Sinal pago · vaga garantida', pago: 'Pago', vencido: 'Prazo encerrado', cancelada: 'Cancelada' };
  function contaCarrinho() {
    var l = lerCarrinho(), abertas = l.filter(function (r) { return situacao(r) === 'aguardando'; }).length;
    $('cart-n').hidden = !l.length;
    $('cart-n').textContent = l.length;
    $('cart-n').classList.toggle('pendente', abertas > 0);
    $('cart-btn').setAttribute('aria-label', 'Minhas reservas' + (l.length ? ': ' + l.length + (l.length === 1 ? ' reserva' : ' reservas') + (abertas ? ', ' + abertas + ' aguardando o sinal' : '') : ''));
  }
  function waDe(r, texto) { return 'https://wa.me/' + (r.wa || atendente()) + '?text=' + encodeURIComponent(texto); }
  // QR Code e copia e cola dentro do cartão da reserva
  function codigoPixDe(r, doRestante) { return pixCopiaECola(doRestante ? restanteDe(r) : (r.agora || r.sinal), r.codigo + (doRestante ? 'R' : '')); }
  function pixNoCartao(r, doRestante, aberto) {
    var cod = codigoPixDe(r, doRestante), qr = qrPix(cod);
    if (!qr) return '';
    return '<details class="car-pix"' + (aberto ? ' open' : '') + '><summary>QR Code do Pix ' + (doRestante ? 'do restante' : r.quitar ? 'do valor total' : 'do sinal') + '</summary>' +
      '<div class="pix-qr">' + qr + '</div><p class="pix-dica">No app do banco: <strong>Pix › Ler QR Code</strong>. No celular, use o código abaixo em <strong>Pix › Copia e cola</strong>.</p>' +
      '<code class="car-pix-cod">' + esc(cod) + '</code></details>';
  }
  function pintaCarrinho() {
    var l = lerCarrinho(), temPix = !!String(PIX.chave || '').trim();
    if (!l.length) {
      $('car-lista').innerHTML = '<div class="car-vazio"><svg aria-hidden="true" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"></path><circle cx="10" cy="20" r="1.4"></circle><circle cx="17" cy="20" r="1.4"></circle></svg>' +
        '<strong>Você ainda não fez reservas neste aparelho.</strong><span>Escolha um destino e reserve em poucos minutos.</span></div>';
      return;
    }
    $('car-lista').innerHTML = l.map(function (r, i) {
      var sit = situacao(r), prazo = new Date(r.prazo);
      var acoes = '';
      if (sit === 'aguardando') {
        var oq = r.quitar ? 'do valor total' : 'do sinal';
        if (r.link) acoes += '<a class="car-btn principal" href="' + esc(r.link) + '" target="_blank" rel="noopener">Pagar pelo link</a>';
        if (temPix) acoes += '<button type="button" class="car-btn' + (r.link ? '' : ' principal') + '" data-car-pix="' + i + '">Copiar Pix ' + oq + ' (' + brl(r.agora || r.sinal) + ')</button>';
        if (r.k || DEMO) acoes += '<button type="button" class="car-btn principal" data-car-anexo="' + i + '">Já paguei: anexar comprovante</button>';
        acoes += '<a class="car-btn" href="' + esc(waDe(r, 'Olá! Paguei ' + (r.quitar ? 'o valor total' : 'o sinal') + ' da reserva ' + r.codigo + ' (' + r.destino + ', ' + r.data + '). Segue o comprovante.')) + '" target="_blank" rel="noopener">' + (r.k || DEMO ? 'Enviar pelo WhatsApp' : 'Já paguei: enviar comprovante') + '</a>';
      } else if (sit === 'vencido') {
        if (r.k || DEMO) acoes += '<button type="button" class="car-btn" data-car-anexo="' + i + '">Já paguei: anexar comprovante</button>';
        acoes += '<a class="car-btn" href="' + esc(waDe(r, 'Olá! O prazo do sinal da reserva ' + r.codigo + ' (' + r.destino + ', ' + r.data + ') encerrou. Ainda tem vaga?')) + '" target="_blank" rel="noopener">Falar com a Bora Ali</a>' +
          '<button type="button" class="car-btn leve" data-car-tirar="' + i + '">Tirar da lista</button>';
      } else if (sit === 'cancelada') {
        // reserva perdida volta com o comprovante certo (o CRM lê o valor e confere se ainda tem vaga)
        if (r.k || DEMO) acoes += '<button type="button" class="car-btn" data-car-anexo="' + i + '">Já paguei: anexar comprovante</button>';
        acoes += '<a class="car-btn" href="' + esc(waDe(r, 'Olá! A reserva ' + r.codigo + ' (' + r.destino + ', ' + r.data + ') foi cancelada, mas eu paguei. Ainda tem vaga?')) + '" target="_blank" rel="noopener">Falar com a Bora Ali</a>' +
          '<button type="button" class="car-btn leve" data-car-tirar="' + i + '">Tirar da lista</button>';
      } else {
        var ct = r.ct || (r.k ? '/contrato?c=' + encodeURIComponent(r.codigo) + '&k=' + encodeURIComponent(r.k) : '');
        if (sit === 'sinal') {
          // falta o restante: Pix do restante e comprovante separado do sinal
          if (temPix) acoes += '<button type="button" class="car-btn principal" data-car-pix="' + i + '" data-parte="restante">Copiar Pix do restante (' + brl(restanteDe(r)) + ')</button>';
          if (r.k || DEMO) acoes += '<button type="button" class="car-btn principal" data-car-anexo="' + i + '" data-parte="restante">Já paguei o restante: anexar comprovante</button>';
          acoes += '<a class="car-btn" href="' + esc(waDe(r, 'Olá! Paguei o restante (' + brl(restanteDe(r)) + ') da reserva ' + r.codigo + ' (' + r.destino + ', ' + r.data + '). Segue o comprovante.')) + '" target="_blank" rel="noopener">Enviar o comprovante do restante pelo WhatsApp</a>';
        }
        if (ct) acoes += '<a class="car-btn' + (sit === 'sinal' ? '' : ' principal') + '" href="' + esc(ct) + '" target="_blank" rel="noopener">Abrir e assinar o contrato</a>';
        acoes += '<a class="car-btn" href="' + esc(waDe(r, 'Olá! Tenho a reserva ' + r.codigo + ' (' + r.destino + ', ' + r.data + '). Gostaria de falar sobre ela.')) + '" target="_blank" rel="noopener">Falar sobre a reserva</a>';
      }
      var aviso = sit === 'aguardando'
        ? '<p class="car-prazo"><span>Pague ' + (r.quitar ? 'o valor total ' : 'o sinal ') + ateQuando(prazo) + '</span><strong data-car-cont="' + i + '">' + contador(prazo - Date.now()) + '</strong></p>'
        : sit === 'pago' ? '<p class="car-ok">Tudo pago. Boa viagem!</p>'
        : sit === 'sinal' ? '<p class="car-ok">Recebemos o sinal: a sua vaga está garantida.</p>' +
          '<div class="car-restante"><span>Falta pagar o restante</span><strong>' + brl(restanteDe(r)) + '</strong>' +
          '<small>' + (r.quitarAte ? 'até ' + dataCurta(new Date(r.quitarAte)) + ' (10 dias antes da viagem). Se não for pago até essa data, a reserva é cancelada.' : 'até 10 dias antes da viagem.') + ' Pague pelo Pix e anexe o comprovante aqui: a reserva fica quitada na hora.</small></div>'
        : sit === 'vencido' ? '<p class="car-alerta">O prazo do sinal acabou e a vaga pode ter sido liberada. Se você já pagou, mande o comprovante.</p>' : '';
      return '<article class="car-item' + (i === 0 ? ' ultima' : '') + '">' +
        (i === 0 ? '<span class="car-ultima">Última reserva</span>' : '') +
        '<div class="car-linha"><span class="car-sit ' + sit + '">' + (sit === 'aguardando' && r.quitar ? 'Aguardando pagamento' : ROTULO_SIT[sit]) + '</span><span class="car-cod">' + esc(r.codigo) + '</span></div>' +
        '<h3>' + esc(r.destino) + '</h3>' +
        '<p class="car-meta">' + esc([r.data, r.dia].filter(Boolean).join(' · ')) + ' · ' + (r.pax === 1 ? '1 passageiro' : r.pax + ' passageiros') + (r.nome ? ' · ' + esc(r.nome) : '') + '</p>' +
        '<div class="car-valores"><span>Total <strong>' + brl(r.total) + '</strong></span>' + (r.quitar ? '<span>Pagamento <strong>valor total</strong></span>' : '<span>Sinal <strong>' + brl(r.sinal) + '</strong></span>') + (r.forma ? '<span>' + esc(r.forma) + '</span>' : '') + '</div>' +
        aviso + (temPix && sit === 'aguardando' ? pixNoCartao(r, false, i === 0) : temPix && sit === 'sinal' && restanteDe(r) > 0 ? pixNoCartao(r, true, false) : '') + '<div class="car-acoes">' + acoes + '</div><span class="car-copiado" data-car-copiado="' + i + '" aria-live="polite"></span></article>';
    }).join('');
  }
  function conferirCarrinho() {
    lerCarrinho().forEach(function (r) {
      var sit = situacao(r);
      if (CRM_URL && r.k && !DEMO && (sit === 'aguardando' || sit === 'sinal')) {
        fetch(CRM_URL + '/api/publico/status?codigo=' + encodeURIComponent(r.codigo) + '&k=' + encodeURIComponent(r.k)).then(function (x) { return x.json(); }).then(function (d) {
          if (!d || !d.ok) return;
          var novo = { status: d.status, prazo: d.prazo || '' };
          if (d.total != null) { novo.total = d.total; novo.sinal = d.sinal; novo.restante = d.restante; novo.quitarAte = d.quitarAte || ''; }
          mudaNoCarrinho(r.codigo, novo);
        }).catch(function () {});
        return;
      }
      if (sit === 'aguardando' || sit === 'sinal' || sit === 'vencido') consultaStatus({ codigo: r.codigo }, function (d) {
        mudaNoCarrinho(r.codigo, { status: d.status, link: d.link, prazo: d.prazo && !isNaN(d.prazo) ? d.prazo.toISOString() : '' });
      });
    });
  }
  function abrirCarrinho(origem) {
    carVolta = origem || document.activeElement;
    pintaCarrinho(); carrinho.hidden = false; document.body.classList.add('no-scroll');
    conferirCarrinho();
    clearInterval(carTimer); clearInterval(carPoll);
    carTimer = setInterval(function () {
      var l = lerCarrinho();
      carrinho.querySelectorAll('[data-car-cont]').forEach(function (el) {
        var r = l[+el.getAttribute('data-car-cont')]; if (!r) return;
        var resta = new Date(r.prazo) - Date.now();
        if (resta <= 0) { pintaCarrinho(); contaCarrinho(); } else el.textContent = contador(resta);
      });
    }, 1000);
    carPoll = setInterval(conferirCarrinho, 15000);
    setTimeout(function () { carrinho.querySelector('.car-x').focus(); }, 30);
  }
  function fecharCarrinho() {
    carrinho.hidden = true; clearInterval(carTimer); clearInterval(carPoll);
    if (booking.hidden && gl.hidden) document.body.classList.remove('no-scroll');
    if (carVolta && carVolta.focus) carVolta.focus();
  }
  $('cart-btn').addEventListener('click', function () { abrirCarrinho(this); });
  $('bk-ver-carrinho').addEventListener('click', function () { closeBooking(); abrirCarrinho($('cart-btn')); });
  $('sinal-banner-ver').addEventListener('click', function () { abrirCarrinho($('cart-btn')); });
  $('car-mais').addEventListener('click', function () {
    fecharCarrinho(); if (!booking.hidden) closeBooking();
    var t = $('destinos'); if (t) t.scrollIntoView({ behavior: 'smooth' });
  });
  carrinho.addEventListener('click', function (e) {
    if (e.target.closest('[data-car-fechar]')) { fecharCarrinho(); return; }
    var px = e.target.closest('[data-car-pix]');
    if (px) {
      var r = lerCarrinho()[+px.getAttribute('data-car-pix')]; if (!r) return;
      var doRestante = px.getAttribute('data-parte') === 'restante';
      var cod = codigoPixDe(r, doRestante), aviso = carrinho.querySelector('[data-car-copiado="' + px.getAttribute('data-car-pix') + '"]');
      var ok = function () { aviso.textContent = 'Pix copia e cola copiado! No app do banco, escolha Pix › Copia e cola. Depois mande o comprovante.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(cod).then(ok, function () { aviso.textContent = cod; });
      else aviso.textContent = cod;
      return;
    }
    var an = e.target.closest('[data-car-anexo]');
    if (an) { anexoCarrinho = +an.getAttribute('data-car-anexo'); anexoParte = an.getAttribute('data-parte') || ''; $('car-anexo-file').value = ''; $('car-anexo-file').click(); return; }
    var tr = e.target.closest('[data-car-tirar]');
    if (tr) { var l = lerCarrinho(); l.splice(+tr.getAttribute('data-car-tirar'), 1); salvaCarrinho(l); pintaCarrinho(); }
  });
  carrinho.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); fecharCarrinho(); }
    else if (e.key === 'Tab') {
      var foc = [].filter.call(carrinho.querySelectorAll('button, a[href]'), function (b) { return b.offsetParent; });
      var a = foc[0], z = foc[foc.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  // comprovante anexado pelo carrinho
  var anexoCarrinho = -1, anexoParte = '';
  $('car-anexo-file').addEventListener('change', function () {
    var file = this.files && this.files[0], r = lerCarrinho()[anexoCarrinho], i = anexoCarrinho;
    if (!file || !r) return;
    var aviso = function () { return carrinho.querySelector('[data-car-copiado="' + i + '"]'); };
    var parte = anexoParte === 'restante' ? 'restante' : (r.quitar ? 'total' : 'sinal');
    var botao = carrinho.querySelector('[data-car-anexo="' + i + '"]');
    if (botao) { botao.disabled = true; botao.textContent = 'Enviando o comprovante…'; }
    enviarComprovante(r.codigo, r.k, file, parte).then(function (res) {
      if (!res || !res.ok) {
        if (botao) { botao.disabled = false; botao.textContent = 'Tentar de novo: anexar comprovante'; }
        if (aviso()) aviso().textContent = MOTIVOS_ANEXO[res && res.motivo] || 'Não conseguimos enviar agora. Tente de novo ou mande pelo WhatsApp.';
        return;
      }
      mudaNoCarrinho(r.codigo, { status: res.status || 'Sinal pago', ct: res.contrato || '' });
      if (sinalAtual && sinalAtual.codigo === r.codigo) atualizaSinal({ status: res.status || 'Sinal pago', ct: res.contrato || '' });
      pintaCarrinho();
      if (aviso()) aviso().textContent = parte === 'restante' ? 'Comprovante do restante recebido ✓ Reserva quitada. A Bora Ali confere o Pix.' : 'Comprovante recebido ✓ Sua vaga está garantida.';
    }).catch(function (e) {
      if (botao) { botao.disabled = false; botao.textContent = 'Tentar de novo: anexar comprovante'; }
      if (aviso()) aviso().textContent = MOTIVOS_ANEXO[e && e.message] || 'Sem conexão agora. Tente de novo ou mande pelo WhatsApp.';
    });
  });
  contaCarrinho();
  // ao abrir o site, confere se alguma reserva pendente já foi confirmada
  if (lerCarrinho().some(function (r) { var s = situacao(r); return s === 'aguardando' || s === 'sinal'; })) setTimeout(conferirCarrinho, 1500);

  // link "pagar o restante" mandado pela Bora Ali no WhatsApp: ?pagar=BA-XXXXXX&k=chave
  setTimeout(function () {
    var m = /[?&]pagar=(BA-[A-Z0-9]{4,8})\b/i.exec(location.search), mk = /[?&]k=([A-Za-z0-9_-]{8,})/.exec(location.search);
    if (!m || !mk || !CRM_URL) return;
    var codigo = m[1].toUpperCase(), k = mk[1], pedeTotal = /[?&]valor=total\b/.test(location.search);
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    fetch(CRM_URL + '/api/publico/status?codigo=' + encodeURIComponent(codigo) + '&k=' + encodeURIComponent(k)).then(function (x) { return x.json(); }).then(function (d) {
      if (!d || !d.ok || d.total == null) return;
      var velho = lerCarrinho().filter(function (r) { return r.codigo === codigo; })[0] || {};
      // "Cobrar valor inteiro" do CRM: reserva ainda sem sinal passa a pedir o valor total (Pix e comprovante do total)
      if (pedeTotal && (d.status === 'Aguardando sinal' || d.status === 'Prazo vencido')) d.quitar = true;
      guardaNoCarrinho(Object.assign({}, velho, { codigo: codigo, destino: d.destino || velho.destino || '', data: d.data || velho.data || '', dia: velho.dia || '',
        pax: d.pax || velho.pax || 1, total: d.total, sinal: d.sinal, agora: d.quitar ? d.total : d.sinal, quitar: !!d.quitar, forma: d.forma || velho.forma || '',
        prazo: d.prazo || velho.prazo || new Date().toISOString(), status: d.status, k: k, nome: d.nome || velho.nome || '', restante: d.restante, quitarAte: d.quitarAte || '',
        wa: velho.wa || '', criadaEm: velho.criadaEm || new Date().toISOString() }));
      abrirCarrinho($('cart-btn'));
    }).catch(function () {});
  }, 0);   // espera o resto do script (CRM_URL é definido mais abaixo)

  $('bk-aut-list').addEventListener('click', function (e) {
    var b = e.target.closest('[data-aut]'); if (!b || !ultimaReserva) return;
    var menores = ultimosAcomps;
    var k = b.getAttribute('data-aut');
    imprimirAutorizacoes(k === 'todas' ? menores : [menores[+k]]);
  });
  $('bk-copy').addEventListener('click', function () {
    var ta = $('bk-pix-code'), btn = this;
    function ok() { btn.textContent = 'Código copiado!'; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(ok, function () { ta.select(); document.execCommand('copy'); ok(); });
    else { ta.select(); document.execCommand('copy'); ok(); }
  });
  $('bk-new').addEventListener('click', function () { closeBooking(); var t = $('destinos'); if (t) t.scrollIntoView({ behavior: 'smooth' }); });

  // ---------- link de avaliação no rodapé ----------
  if (CONFIG.linkAvaliacao) { $('link-avaliacao').href = CONFIG.linkAvaliacao; $('link-avaliacao').hidden = false; }

  // ---------- fotos da viagem (até 5, vindas da planilha) ----------
  // foto do Google Drive que não abrir: tenta o outro endereço do Drive; se nada abrir, volta a ilustração
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || !/\b(foto-viagem|gl-foto)\b/.test(img.className)) return;
    var m = /googleusercontent\.com\/d\/([\w-]+)/.exec(img.src);
    if (m && !img.getAttribute('data-tentou')) { img.setAttribute('data-tentou', '1'); img.setAttribute('data-orig', img.src); img.src = 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1600'; return; }
    if (/gl-foto/.test(img.className)) {
      img.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 250"><rect width="400" height="250" fill="#0A4D8C"/><text x="200" y="132" text-anchor="middle" font-family="Arial" font-size="20" fill="#DCE9F7">Foto indisponível</text></svg>');
      return;
    }
    if (/foto-viagem/.test(img.className)) {
      var btn = img.closest('.card-foto'), topo = btn && btn.parentNode;
      var vv = btn && VIAGENS[+btn.getAttribute('data-fotos')];
      if (vv && vv.fotos) vv.fotos = vv.fotos.filter(function (u) { return u !== img.getAttribute('src') && u.indexOf(img.getAttribute('data-orig') || '\u0000') !== 0; });
      if (topo) { var n = topo.querySelector('.card-foto-n'); if (n) n.remove(); btn.outerHTML = ART.SCENES[img.getAttribute('data-cena')] || GENERIC_SCENE; topo.style.height = '128px'; }
    }
  }, true);

  // ---------- movimento ao rolar a página: faixas entram deslizando e mexem com paralaxe ----------
  (function () {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.documentElement.classList.add('mov-rolagem');
    var vistos = typeof IntersectionObserver === 'function' ? new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('na-tela');
        vistos.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }) : null;
    var faixas = [], pedido = false;
    function observa() {
      faixas = Array.prototype.slice.call(document.querySelectorAll('.band-box'));
      if (vistos) document.querySelectorAll('.band-box:not(.na-tela)').forEach(function (el) { vistos.observe(el); });
      else document.querySelectorAll('.band-box').forEach(function (el) { el.classList.add('na-tela'); });
      agenda();
    }
    function mexe() {
      pedido = false;
      var h = window.innerHeight || 800;
      faixas.forEach(function (b) {
        var r = b.getBoundingClientRect();
        if (r.bottom < -100 || r.top > h + 100) return;
        // -1 quando a faixa entra por baixo, 0 no meio da tela, 1 quando sai por cima
        var p = ((h / 2) - (r.top + r.height / 2)) / (h / 2 + r.height / 2);
        b.style.setProperty('--p', Math.max(-1.2, Math.min(1.2, p)).toFixed(3));
      });
    }
    function agenda() { if (!pedido) { pedido = true; requestAnimationFrame(mexe); } }
    window.addEventListener('scroll', agenda, { passive: true });
    window.addEventListener('resize', agenda);
    // as seções são redesenhadas quando muda o mês ou chega a planilha: observa de novo
    var alvo = document.getElementById('trip-sections');
    if (alvo && typeof MutationObserver === 'function') new MutationObserver(observa).observe(alvo, { childList: true });
    observa();
  })();

  // ---------- fotos do card passam sozinhas com o mouse em cima ----------
  var PASSA_MS = 1300;
  function fotoUrlOk(u) { return u && !/^data:/.test(u); }
  function iniciaPassagem(btn) {
    if (btn._passa) return;
    var v = VIAGENS[+btn.getAttribute('data-fotos')];
    var fotos = (v && v.fotos || []).filter(fotoUrlOk);
    if (fotos.length < 2) return;
    var capa = btn.querySelector('img.foto-viagem');
    if (!btn._camadas) {
      btn._camadas = [capa];
      for (var k = 1; k < fotos.length; k++) {
        var im = document.createElement('img');
        im.className = 'foto-extra'; im.alt = ''; im.decoding = 'async'; im.src = fotos[k];
        im.addEventListener('error', function () {
          var me = this, m = /googleusercontent\.com\/d\/([\w-]+)/.exec(me.src);
          if (m && !me.getAttribute('data-tentou')) { me.setAttribute('data-tentou', '1'); me.src = 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1200'; return; }
          me.setAttribute('data-falhou', '1');
        });
        btn.appendChild(im); btn._camadas.push(im);
      }
      var pts = document.createElement('span');
      pts.className = 'card-pontos'; pts.setAttribute('aria-hidden', 'true');
      pts.innerHTML = btn._camadas.map(function () { return '<i></i>'; }).join('');
      btn.appendChild(pts); btn._pontos = pts;
    }
    btn._i = 0; marcaPassagem(btn);
    btn.classList.add('passando');
    btn._passa = setInterval(function () {
      var n = btn._camadas.length, tent = 0;
      do { btn._i = (btn._i + 1) % n; tent++; }
      while (tent < n && btn._camadas[btn._i].getAttribute('data-falhou'));
      marcaPassagem(btn);
    }, PASSA_MS);
  }
  function marcaPassagem(btn) {
    btn._camadas.forEach(function (im, j) { im.classList.toggle('ativa', j === btn._i); });
    if (btn._pontos) Array.prototype.forEach.call(btn._pontos.children, function (p, j) { p.className = j === btn._i ? 'on' : ''; });
  }
  function paraPassagem(btn) {
    if (!btn._passa) return;
    clearInterval(btn._passa); btn._passa = null;
    btn._i = 0; marcaPassagem(btn);
    btn.classList.remove('passando');
  }
  var podePassar = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (podePassar) {
    document.addEventListener('mouseover', function (e) {
      var btn = e.target.closest && e.target.closest('.card-foto');
      if (btn && !btn.contains(e.relatedTarget)) iniciaPassagem(btn);
    });
    document.addEventListener('mouseout', function (e) {
      var btn = e.target.closest && e.target.closest('.card-foto');
      if (btn && !btn.contains(e.relatedTarget)) paraPassagem(btn);
    });
    document.addEventListener('focusin', function (e) { if (e.target.classList && e.target.classList.contains('card-foto')) iniciaPassagem(e.target); });
    document.addEventListener('focusout', function (e) { if (e.target.classList && e.target.classList.contains('card-foto')) paraPassagem(e.target); });
  }

  var gl = document.createElement('div');
  gl.id = 'galeria'; gl.className = 'galeria'; gl.hidden = true;
  gl.innerHTML = '<div class="gl-box" role="dialog" aria-modal="true" aria-labelledby="gl-tit">' +
    '<div class="gl-top"><div style="min-width: 0"><h3 id="gl-tit"></h3><p id="gl-meta"></p></div>' +
    '<button type="button" class="gl-fechar" data-gl-fechar aria-label="Fechar fotos"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></div>' +
    '<div class="gl-corpo"><div class="gl-midia"><div class="gl-palco"><img id="gl-img" class="gl-foto" alt="">' +
    '<button type="button" class="gl-seta gl-ant" data-gl="-1" aria-label="Foto anterior"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"></path></svg></button>' +
    '<button type="button" class="gl-seta gl-prox" data-gl="1" aria-label="Próxima foto"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"></path></svg></button>' +
    '<span id="gl-cont" aria-live="polite"></span></div>' +
    '<div id="gl-mini" class="gl-mini"></div></div>' +
    '<div class="gl-lado"><p id="gl-desc"></p><div id="gl-info" class="gl-info"></div></div></div>' +
    '<div class="gl-acoes"><div style="display: flex; flex-direction: column; line-height: 1.15"><span style="font-size: 12px; font-weight: 600; color: #55657A">por pessoa</span><span id="gl-preco"></span></div>' +
    '<button type="button" id="gl-reservar" class="btn">Reservar</button></div></div>';
  document.body.appendChild(gl);
  var glViagem = null, glI = 0, glVolta = null;
  function mostraFoto(i) {
    var f = glViagem.fotos, n = f.length;
    glI = (i + n) % n;
    var img = $('gl-img'); img.removeAttribute('data-tentou');
    img.src = f[glI]; img.alt = 'Foto ' + (glI + 1) + ' de ' + n + ' de ' + glViagem.destino;
    $('gl-cont').textContent = n > 1 ? (glI + 1) + ' / ' + n : '';
    gl.querySelectorAll('.gl-seta').forEach(function (b) { b.hidden = n < 2; });
    gl.querySelectorAll('[data-gl-i]').forEach(function (b, k) { b.setAttribute('aria-current', k === glI ? 'true' : 'false'); });
  }
  // ---------- detalhes da viagem: tudo o que está cadastrado no CRM ----------
  var DIAS_SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  function dataLonga(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return '';
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return m[3] + '/' + m[2] + ' (' + DIAS_SEM[d.getDay()] + ')';
  }
  function textoCriancas(v) {
    var c = v.criancas || {}, ate = c.isentaAte != null && c.isentaAte !== '' ? +c.isentaAte : ISENTA_ATE, l = [];
    if (ate >= 0) l.push('Até ' + ate + (ate === 1 ? ' ano' : ' anos') + ' não paga (no colo).');
    (c.faixas || []).forEach(function (f) { l.push('De ' + f.de + ' a ' + f.ate + ' anos: ' + (f.percentual != null ? f.percentual + '% do valor' : brl(+f.valor || 0)) + '.'); });
    if (c.aviso) l.push(String(c.aviso));
    return l.join(' ');
  }
  function infoViagem(v) {
    var linha = function (rot, val, multi) {
      return val ? '<div class="gl-item"><dt>' + rot + '</dt><dd' + (multi ? ' class="gl-multi"' : '') + '>' + val + '</dd></div>' : '';
    };
    var datas = v.dataIda ? (v.dataVolta ? 'Ida ' + dataLonga(v.dataIda) + ' · volta ' + dataLonga(v.dataVolta) : dataLonga(v.dataIda)) : [v.data, v.dia].filter(Boolean).join(' · ');
    var pontos = (v.embarques && v.embarques.length ? v.embarques : (CONFIG.cidadesEmbarque || []));
    var rest = vagasRestantes(v);
    // pontos de embarque agrupados por cidade: marcador só na cidade; ponto/rua em outra letra, embaixo
    var porCidade = [], idxCidade = {};
    pontos.forEach(function (p) {
      var partes = String(p).split('·').map(function (x) { return x.trim(); }).filter(Boolean);
      var cid = partes[0] || '', resto = partes.slice(1);
      if (!(cid in idxCidade)) { idxCidade[cid] = porCidade.length; porCidade.push({ cidade: cid, locais: [] }); }
      if (resto.length) porCidade[idxCidade[cid]].locais.push({ ponto: resto[0], extra: resto.slice(1).join(' · ') });
    });
    var listaEmbarque = '<ul class="gl-pontos">' + porCidade.map(function (g) {
      return '<li><strong class="gl-cidade">' + esc(g.cidade) + '</strong>' + g.locais.map(function (l) {
        return '<span class="gl-ponto">' + esc(l.ponto) + (l.extra ? '<span class="gl-extra">' + esc(l.extra) + '</span>' : '') + '</span>';
      }).join('') + '</li>';
    }).join('') + '</ul>';
    var horarios = [
      '<span class="gl-linha"><b>Saída:</b> ' + esc(v.horarioSaida || 'horário confirmado pelo WhatsApp antes da viagem') + '</span>',
      v.horarioRetorno ? '<span class="gl-linha"><b>Retorno previsto:</b> ' + esc(v.horarioRetorno) + '</span>' : ''
    ].join('');
    var html = '<dl>' +
      linha('Data', esc(datas)) +
      linha('Serviços inclusos na viagem', esc(v.inclusos || 'Transporte rodoviário de ida e volta.'), true) +
      linha('Horários de saída', horarios) +
      linha('Pontos de embarque', listaEmbarque) +
      linha('Não inclui', esc(v.naoInclusos || ''), true) +
      linha('Crianças', esc(textoCriancas(v))) +
      (v.grupoMinimo ? linha('Grupo mínimo', 'A saída é confirmada com pelo menos ' + v.grupoMinimo + ' passageiros.') : '') +
      (rest === 0 ? '<div class="gl-item gl-vagas"><dt>Esgotado</dt><dd>Não há mais lugares nesta data. Entre na lista de espera pelo WhatsApp.</dd></div>' : '') +
      linha('Sobre a viagem', esc(v.descricao || ''), true) +
      linha('Curiosidades', esc(v.curiosidades || ''), true) +
      '</dl>';
    return html;
  }
  function abrirGaleria(v, i, origem) {
    if (!v) return;
    var temFotos = !!(v.fotos && v.fotos.length);
    glViagem = v; glVolta = origem || document.activeElement;
    $('gl-tit').textContent = v.destino;
    $('gl-meta').textContent = [v.data, v.dia, v.local].filter(Boolean).join(' · ');
    $('gl-desc').hidden = true;
    $('gl-info').innerHTML = infoViagem(v);
    gl.querySelector('.gl-palco').hidden = !temFotos;
    gl.querySelector('.gl-corpo').classList.toggle('com-fotos', temFotos);
    gl.querySelector('.gl-fechar').setAttribute('aria-label', 'Fechar detalhes');
    $('gl-preco').textContent = brl(v.valor);
    var esg = vagasRestantes(v) === 0;
    $('gl-reservar').textContent = esg ? 'Lista de espera' : 'Reservar';
    $('gl-mini').innerHTML = temFotos && v.fotos.length > 1 ? v.fotos.map(function (u, k) {
      return '<button type="button" data-gl-i="' + k + '" aria-label="Ver foto ' + (k + 1) + '"><img class="gl-foto" src="' + esc(u) + '" alt="" loading="lazy"></button>';
    }).join('') : '';
    gl.hidden = false; document.body.classList.add('no-scroll');
    if (temFotos) mostraFoto(i || 0); else $('gl-cont').textContent = '';
    iniciaPasseio();
    gl.querySelector('.gl-box').scrollTop = 0;
    setTimeout(function () { gl.querySelector('.gl-fechar').focus(); }, 30);
  }
  // fotos passando sozinhas na janela de detalhes (para ao mexer nas setas/miniaturas e recomeça)
  var passeio = null, semMovimento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function iniciaPasseio() {
    clearInterval(passeio); passeio = null;
    if (semMovimento || !glViagem || !glViagem.fotos || glViagem.fotos.length < 2) return;
    passeio = setInterval(function () { if (!gl.hidden && !document.hidden) mostraFoto(glI + 1); }, 4000);
  }
  function fecharGaleria() {
    clearInterval(passeio); passeio = null;
    gl.hidden = true;
    if (booking.hidden) document.body.classList.remove('no-scroll');
    if (glVolta && glVolta.focus) glVolta.focus();
  }
  gl.addEventListener('click', function (e) {
    if (e.target === gl || e.target.closest('[data-gl-fechar]')) { fecharGaleria(); return; }
    var s = e.target.closest('[data-gl]'); if (s) { mostraFoto(glI + +s.getAttribute('data-gl')); iniciaPasseio(); return; }
    var t = e.target.closest('[data-gl-i]'); if (t) { mostraFoto(+t.getAttribute('data-gl-i')); iniciaPasseio(); return; }
    if (e.target.closest('#gl-reservar')) {
      var v = glViagem; fecharGaleria();
      if (vagasRestantes(v) === 0) window.open(waReserva() + encodeURIComponent('Olá! A excursão para ' + v.destino + ' (' + v.data + ') está esgotada no site. Quero entrar na lista de espera, caso abra uma vaga.'), '_blank', 'noopener');
      else if (booking.hidden) openBooking(v);
    }
  });
  gl.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); fecharGaleria(); }
    else if (e.key === 'ArrowRight') { mostraFoto(glI + 1); iniciaPasseio(); }
    else if (e.key === 'ArrowLeft') { mostraFoto(glI - 1); iniciaPasseio(); }
    else if (e.key === 'Tab') {
      var foc = [].filter.call(gl.querySelectorAll('button'), function (b) { return !b.hidden && b.offsetParent; });
      var a = foc[0], z = foc[foc.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  });
  var toqueX = null;
  gl.querySelector('.gl-palco').addEventListener('pointerdown', function (e) { toqueX = e.clientX; });
  gl.querySelector('.gl-palco').addEventListener('pointerup', function (e) {
    if (toqueX == null) return; var dx = e.clientX - toqueX; toqueX = null;
    if (Math.abs(dx) > 40 && glViagem.fotos.length > 1) mostraFoto(glI + (dx < 0 ? 1 : -1));
  });
  $('bk-fotos').addEventListener('click', function () { abrirGaleria(viagemAtual, 0, this); });

  // ---------- agenda e vagas pela planilha ----------
  function slugMes(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
  // Agenda: 1º o CRM (onde a equipe cadastra), a planilha fica de reserva.
  // Vagas ocupadas: o maior número entre as duas fontes (a reserva nova chega primeiro na planilha).
  var AGENDA_CRM = (CONFIG.agendaUrl || '').trim();
  var CRM_URL = (CONFIG.crmUrl || '').trim().replace(/\/+$/, '');
  function lerJson(url) {
    return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  // A planilha conta também as crianças de colo; o CRM diz quantas são (colo) para descontar.
  var ocupCrm = {}, ocupPlanilha = {}, coloCrm = {}, agendaDoCrm = false;
  function juntarOcupadas() {
    var juntas = {};
    Object.keys(ocupCrm).concat(Object.keys(ocupPlanilha)).forEach(function (k) {
      juntas[k] = Math.max(+ocupCrm[k] || 0, (+ocupPlanilha[k] || 0) - (+coloCrm[k] || 0));
    });
    ocupadas = juntas;
  }
  function carregarPlanilha() {
    if (!PLANILHA && !AGENDA_CRM) return;
    // o CRM responde rápido: mostra a agenda dele assim que chega
    if (AGENDA_CRM) lerJson(AGENDA_CRM).then(function (d) {
      if (!d || !d.ok || !d.viagens || !d.viagens.length) return;
      agendaDoCrm = true;
      ocupCrm = d.ocupadas || {}; coloCrm = d.colo || {};
      aplicarAgenda(d);
    });
    // a planilha só completa as vagas (ou vira a agenda, se o CRM não responder)
    if (PLANILHA) lerJson(PLANILHA + (PLANILHA.indexOf('?') < 0 ? '?' : '&') + 'acao=agenda').then(function (d) {
      if (!d || !d.ok) return;
      ocupPlanilha = d.ocupadas || {};
      if (agendaDoCrm) { juntarOcupadas(); renderAll(); return; }
      aplicarAgenda(d);
    });
  }
  function aplicarAgenda(d) {
    try {
      juntarOcupadas();
      if (d.viagens && d.viagens.length) {
        var meses = [], vistos = {};
        var base = {};
        (window.BORA_VIAGENS || []).forEach(function (b) { base[b.id] = b; });
        VIAGENS = d.viagens.filter(function (v) { return !jaPassou(v); }).map(function (v) {
          var label = String(v.mes || '').trim(), id = slugMes(label);
          if (label && !vistos[id]) { vistos[id] = 1; meses.push({ id: id, label: label }); }
          var b = base[String(v.id)] || {};
          var lista = function (x) { return (Array.isArray(x) ? x : []).map(String).filter(Boolean); };
          var cri = b.criancas;
          if (v.criancas) {
            cri = { isentaAte: (v.criancas.isentaAte === '' || v.criancas.isentaAte == null) ? ISENTA_ATE : +v.criancas.isentaAte,
              faixas: (v.criancas.faixas || []).filter(function (f) { return f && +f.ate >= +f.de; }).map(function (f) {
                return f.percentual != null ? { de: +f.de, ate: +f.ate, percentual: +f.percentual } : { de: +f.de, ate: +f.ate, valor: +f.valor || 0 };
              }),
              aviso: String(v.criancas.aviso || '') };
          }
          return { id: String(v.id), data: String(v.data), dia: String(v.dia || ''), destino: String(v.destino),
            categoria: String(v.categoria || 'passeios'), valor: Number(v.valor) || 0, obs: String(v.obs || ''),
            selo: String(v.selo || ''), mes: id, cena: String(v.cena || b.cena || ''),
            vagas: (v.vagas === '' || v.vagas == null) ? null : Number(v.vagas),
            local: v.local !== undefined ? String(v.local || '') : (b.local || ''),
            embarques: normalizarEmbarques(v.embarques !== undefined ? lista(v.embarques) : (b.embarques || [])),
            fotos: lista(v.fotos).filter(function (u) { return /^https:\/\//i.test(u); }).slice(0, 5),
            descricao: v.descricao !== undefined ? String(v.descricao || '') : (b.descricao || ''),
            inclusos: String(v.inclusos || b.inclusos || ''), naoInclusos: String(v.naoInclusos || b.naoInclusos || ''),
            grupoMinimo: +v.grupoMinimo || b.grupoMinimo || null,
            curiosidades: String(v.curiosidades || b.curiosidades || ''),
            horarioSaida: String(v.horarioSaida || b.horarioSaida || ''), horarioRetorno: String(v.horarioRetorno || b.horarioRetorno || ''),
            dataIda: String(v.dataIda || ''), dataVolta: String(v.dataVolta || ''),
            criancas: cri, soTransporte: b.soTransporte };
        });
        MESES = meses;
        if (mesAtual !== 'todos' && !vistos[mesAtual]) mesAtual = 'todos';
      }
      renderAll();
    } catch (e) { /* agenda com problema: fica a que já estava na tela */ }
  }

  // ---------- PESQUISAR VIAGEM: destino, cidade, mês, data ou tipo (praia, parque...) ----------
  var buscaEl = document.createElement('div');
  buscaEl.id = 'busca'; buscaEl.className = 'busca'; buscaEl.hidden = true;
  buscaEl.innerHTML = '<div class="busca-box" role="dialog" aria-modal="true" aria-labelledby="busca-tit">' +
    '<div class="busca-topo"><h3 id="busca-tit">Pesquisar viagem</h3>' +
    '<button type="button" class="gl-fechar" data-busca-fechar aria-label="Fechar pesquisa"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg></button></div>' +
    '<label class="busca-campo"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-3.5-3.5"></path></svg>' +
    '<span class="sr-only">Destino, cidade, mês ou tipo de viagem</span><input id="busca-q" type="search" autocomplete="off" placeholder="Ex.: Ilhabela, praia, janeiro, Carnaval"></label>' +
    '<p id="busca-info" class="busca-info" aria-live="polite"></p><ul id="busca-lista" class="busca-lista"></ul></div>';
  document.body.appendChild(buscaEl);
  var buscaVolta = null;
  function textoDaViagem(v) {
    var cat = CATEGORIAS.filter(function (c) { return c.key === v.categoria; })[0];
    var mes = MESES.filter(function (m) { return m.id === v.mes; })[0];
    return semAcentoMin([v.destino, v.local, v.obs, v.selo, v.data, v.dia, cat && cat.title, cat && cat.key, mes && mes.label, v.curiosidades].join(' '));
  }
  function pintaBusca() {
    var q = semAcentoMin($('busca-q').value), termos = q.split(' ').filter(Boolean);
    var achadas = VIAGENS.filter(function (v) { var t = textoDaViagem(v); return termos.every(function (x) { return t.indexOf(x) >= 0; }); });
    $('busca-info').textContent = !termos.length ? 'Próximas viagens (' + VIAGENS.length + ')' : achadas.length ? achadas.length + (achadas.length === 1 ? ' viagem encontrada' : ' viagens encontradas') : 'Nenhuma viagem encontrada. Tente outro nome ou chame a gente no WhatsApp.';
    $('busca-lista').innerHTML = achadas.slice(0, 40).map(function (v) {
      var i = VIAGENS.indexOf(v), esg = vagasRestantes(v) === 0, f = (v.fotos || [])[0];
      return '<li class="busca-item">' +
        (f ? '<img src="' + esc(f) + '" alt="" loading="lazy">' : '<span class="busca-sem-foto" aria-hidden="true"></span>') +
        '<div class="busca-txt"><strong>' + esc(v.destino) + '</strong><span>' + esc([v.data, v.dia, v.local].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="busca-preco">' + brl(v.valor) + ' <small>por pessoa</small>' + (esg ? ' · <b>Esgotado</b>' : '') + '</span></div>' +
        '<div class="busca-acoes"><button type="button" class="card-detalhes" data-busca-det="' + i + '">Ver detalhes</button>' +
        '<button type="button" class="busca-reservar" data-busca-res="' + i + '">' + (esg ? 'Lista de espera' : 'Reservar') + '</button></div></li>';
    }).join('');
  }
  function abrirBusca(origem) {
    buscaVolta = origem || document.activeElement;
    buscaEl.hidden = false; document.body.classList.add('no-scroll');
    pintaBusca();
    setTimeout(function () { $('busca-q').focus(); }, 30);
  }
  function fecharBusca() {
    buscaEl.hidden = true;
    if (booking.hidden && gl.hidden) document.body.classList.remove('no-scroll');
    if (buscaVolta && buscaVolta.focus) buscaVolta.focus();
  }
  $('busca-btn').addEventListener('click', function () { abrirBusca(this); });
  $('busca-q').addEventListener('input', pintaBusca);
  buscaEl.addEventListener('click', function (e) {
    if (e.target === buscaEl || e.target.closest('[data-busca-fechar]')) { fecharBusca(); return; }
    var d = e.target.closest('[data-busca-det]');
    if (d) { var vd = VIAGENS[+d.getAttribute('data-busca-det')]; fecharBusca(); abrirGaleria(vd, 0, $('busca-btn')); return; }
    var r = e.target.closest('[data-busca-res]');
    if (r) {
      var v = VIAGENS[+r.getAttribute('data-busca-res')]; fecharBusca();
      if (vagasRestantes(v) === 0) window.open(waReserva() + encodeURIComponent('Olá! A excursão para ' + v.destino + ' (' + v.data + ') está esgotada no site. Quero entrar na lista de espera, caso abra uma vaga.'), '_blank', 'noopener');
      else openBooking(v);
    }
  });
  buscaEl.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); fecharBusca(); } });
  document.addEventListener('keydown', function (e) {
    // "/" abre a pesquisa (fora de campos de texto)
    if (e.key === '/' && buscaEl.hidden && !/input|textarea|select/i.test((e.target.tagName || '')) && booking.hidden && gl.hidden) { e.preventDefault(); abrirBusca($('busca-btn')); }
  });

  renderAll();
  carregarPlanilha();
})();
