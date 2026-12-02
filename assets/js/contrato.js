/* Página do contrato: mostra o contrato preenchido da reserva e registra a assinatura.
   O link chega ao cliente no WhatsApp junto com a confirmação do sinal (ou do pagamento total):
   /contrato?c=BA-XXXXXX&k=<chave da reserva>   ·   demonstração: /contrato?demo=1 */
(function () {
  'use strict';
  var CONFIG = window.BORA_CONFIG || {};
  var PLANILHA = (CONFIG.planilhaUrl || '').trim();
  var q = new URLSearchParams(location.search);
  var codigo = (q.get('c') || '').toUpperCase().trim();
  var chave = (q.get('k') || '').trim();
  var DEMO = q.get('demo') === '1' || (!codigo && !chave);
  var $ = function (id) { return document.getElementById(id); };
  var WA = 'https://wa.me/5511974882023';
  var dados = null, rabiscou = false;

  function mostra(id) { ['carregando', 'erro', 'contrato'].forEach(function (x) { $(x).hidden = x !== id; }); }
  function erro(txt) {
    $('erro-txt').textContent = txt;
    $('erro-wa').href = WA + '?text=' + encodeURIComponent('Olá! Não consegui abrir o contrato da minha reserva' + (codigo ? ' ' + codigo : '') + '.');
    mostra('erro');
  }
  var MOTIVOS = {
    link: 'Este link não é válido. Use o link completo que chegou no seu WhatsApp.',
    reserva: 'Não encontramos esta reserva. Chame a Bora Ali no WhatsApp.',
    pagamento: 'O contrato fica disponível assim que o pagamento do sinal for confirmado pela Bora Ali.'
  };

  function carregar() {
    if (DEMO) { $('demo-faixa').hidden = false; return Promise.resolve(window.BORA_CONTRATO_DEMO); }
    if (!/^BA-[A-Z0-9]{4,8}$/.test(codigo) || !chave || !PLANILHA) return Promise.resolve({ ok: false, motivo: 'link' });
    return fetch(PLANILHA + (PLANILHA.indexOf('?') < 0 ? '?' : '&') + 'acao=contrato&codigo=' + encodeURIComponent(codigo) + '&k=' + encodeURIComponent(chave))
      .then(function (r) { return r.json(); });
  }

  carregar().then(function (d) {
    if (!d || !d.ok) { erro(MOTIVOS[d && d.motivo] || MOTIVOS.link); return; }
    dados = d; codigo = d.codigo;
    $('folha').innerHTML = d.html;   // texto montado pela planilha, com os dados já escapados
    $('primeiro').textContent = String(d.nome || '').split(' ')[0];
    document.title = 'Contrato ' + d.codigo + ' | Bora Ali Excursões';
    if (d.assinado) jaAssinado(d.assinado);
    mostra('contrato');
    iniciaQuadro();
  }).catch(function () { erro('Não conseguimos carregar agora. Verifique a internet e tente de novo em instantes.'); });

  function jaAssinado(quando) {
    $('form').hidden = true; $('intro').hidden = true;
    $('assinado-topo').hidden = false; $('assinado-em').textContent = quando;
    $('pronto').hidden = false; $('pronto-nome').textContent = String(dados.nome || '').split(' ')[0]; $('pronto-cod').textContent = dados.codigo;
    $('pronto-wa').href = WA + '?text=' + encodeURIComponent('Olá! Assinei o contrato da reserva ' + dados.codigo + '.');
  }

  // ---------- quadro de assinatura ----------
  var cv, cx, desenhando = false, ultimo = null;
  function iniciaQuadro() {
    cv = $('canvas'); if (!cv || cx) return;
    cx = cv.getContext('2d');
    function ajusta() {
      var r = cv.getBoundingClientRect(), dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      var copia = rabiscou ? cv.toDataURL() : null;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.lineWidth = 2.4; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = '#06284D';
      if (copia) { var im = new Image(); im.onload = function () { cx.drawImage(im, 0, 0, r.width, r.height); }; im.src = copia; }
    }
    ajusta();
    window.addEventListener('resize', ajusta);
    function ponto(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault(); desenhando = true; ultimo = ponto(e);
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
      cx.beginPath(); cx.arc(ultimo.x, ultimo.y, 1.1, 0, Math.PI * 2); cx.fillStyle = '#06284D'; cx.fill();
      marca();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!desenhando) return;
      e.preventDefault();
      var p = ponto(e);
      cx.beginPath(); cx.moveTo(ultimo.x, ultimo.y);
      var mx = (ultimo.x + p.x) / 2, my = (ultimo.y + p.y) / 2;
      cx.quadraticCurveTo(ultimo.x, ultimo.y, mx, my); cx.lineTo(p.x, p.y); cx.stroke();
      ultimo = p;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { cv.addEventListener(t, function () { desenhando = false; }); });
    $('limpar').addEventListener('click', function () {
      var r = cv.getBoundingClientRect(); cx.clearRect(0, 0, r.width, r.height); rabiscou = false; $('quadro-dica').hidden = false;
    });
  }
  function marca() { rabiscou = true; $('quadro-dica').hidden = true; }

  // assinatura recortada, em PNG pequeno (vai para o PDF)
  function assinaturaPng() {
    var w = cv.width, h = cv.height, px = cx.getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) return '';
    var m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w, x1 + m); y1 = Math.min(h, y1 + m);
    var esc = Math.min(1, 600 / (x1 - x0), 220 / (y1 - y0));
    var out = document.createElement('canvas');
    out.width = Math.max(1, Math.round((x1 - x0) * esc)); out.height = Math.max(1, Math.round((y1 - y0) * esc));
    out.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  function norm(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function msg(t) { var m = $('msg'); m.textContent = t; m.hidden = !t; if (t) m.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    var img = (document.querySelector('input[name="imagem"]:checked') || {}).value;
    var nome = $('nome').value.replace(/\s+/g, ' ').trim();
    if (!img) return msg('Escolha se autoriza ou não o uso de imagem (cláusula 12).');
    var a = norm(nome).split(' '), b = norm(dados.nome).split(' ');
    if (a.length < 2 || a[0] !== b[0] || a[a.length - 1] !== b[b.length - 1]) { $('nome').focus(); return msg('Digite o nome completo do contratante: ' + dados.nome + '.'); }
    if (!rabiscou) return msg('Faça a sua assinatura no quadro.');
    if (!$('aceite').checked) return msg('Marque que leu e aceita as condições do contrato.');
    var png = assinaturaPng();
    if (!png) return msg('Faça a sua assinatura no quadro.');
    msg('');
    var bt = $('enviar'); bt.disabled = true; bt.textContent = 'Assinando…';
    var envio = DEMO ? new Promise(function (ok) { setTimeout(function () { ok({ ok: true, assinado: agoraTxt() }); }, 700); })
      : fetch(PLANILHA, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ tipo: 'assinatura', codigo: codigo, k: chave, nome: nome, imagem: img, aceite: true, assinatura: png, ua: navigator.userAgent }) })
          .then(function (r) { return r.json(); });
    envio.then(function (r) {
      if (!r || !r.ok) {
        bt.disabled = false; bt.textContent = 'Assinar contrato';
        var t = { nome: 'O nome digitado não confere com o do contratante: ' + dados.nome + '.', assinatura: 'Faça a sua assinatura no quadro e tente de novo.',
          imagem: 'Escolha se autoriza ou não o uso de imagem.', aceite: 'Marque que leu e aceita as condições.' }[r && r.motivo];
        return msg(t || MOTIVOS[r && r.motivo] || 'Não foi possível assinar agora. Tente de novo em instantes.');
      }
      if (r.html) $('folha').innerHTML = r.html;      // versão com a escolha de imagem marcada
      else marcaImagem(img);
      // bloco de assinatura para a cópia do cliente
      $('imp-img').src = png; $('imp-nome').textContent = dados.nome;
      $('imp-local').textContent = 'Salto/SP, ' + dataExtenso() + '.';
      $('imp-reg').textContent = 'Assinado eletronicamente pelo site em ' + (r.assinado || agoraTxt()) + ' · reserva ' + codigo +
        ' · nome digitado: ' + nome + ' · uso de imagem: ' + (img === 'autorizo' ? 'AUTORIZO' : 'NÃO AUTORIZO') + (r.hash ? ' · conferência: ' + r.hash.slice(0, 16) : '');
      $('assinatura-impressa').hidden = false;
      jaAssinado(r.assinado || agoraTxt());
      $('pronto').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }).catch(function () {
      bt.disabled = false; bt.textContent = 'Assinar contrato';
      msg('Sem conexão agora. Verifique a internet e tente de novo.');
    });
  });

  function marcaImagem(img) {
    var p = document.querySelector('.ct-img');
    if (p) p.innerHTML = (img === 'autorizo' ? '(X)' : '( &nbsp;)') + ' AUTORIZO &nbsp; &nbsp; ' + (img === 'nao' ? '(X)' : '( &nbsp;)') + ' NÃO AUTORIZO';
  }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function dataExtenso() { var d = new Date(); return d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear(); }
  function agoraTxt() { var d = new Date(), z = function (n) { return ('0' + n).slice(-2); }; return z(d.getDate()) + '/' + z(d.getMonth() + 1) + '/' + d.getFullYear() + ' às ' + z(d.getHours()) + ':' + z(d.getMinutes()); }

  $('baixar').addEventListener('click', function () { window.print(); });
})();
