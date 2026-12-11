/* Bora Ali Excursões — pedido de orçamento → CRM (crm.boraaliexcursoes.com.br)
 * - guarda de onde o visitante veio (UTMs / gclid / fbclid / referência) por 30 dias
 * - anti-spam: campo oculto + Cloudflare Turnstile (carregado só quando o formulário aparece)
 * - se o envio falhar, oferece o WhatsApp com a mensagem já escrita
 */
(function () {
  'use strict';

  var API = 'https://crm.boraaliexcursoes.com.br/api/publico/orcamentos';
  var TURNSTILE_SITE_KEY = '0x4AAAAAAGrZ_C2U7-5HEQ4Y';
  var WHATS = '5511974882023';
  var CHAVE_ORIGEM = 'boraali_origem';
  var TRINTA_DIAS = 30 * 24 * 60 * 60 * 1000;

  // ---------- origem da visita (roda em toda página) ----------
  function lerOrigem() {
    try {
      var o = JSON.parse(localStorage.getItem(CHAVE_ORIGEM) || 'null');
      if (o && Date.now() - o.t < TRINTA_DIAS) return o.d;
    } catch (e) { /* sem localStorage */ }
    return {};
  }

  function guardarOrigem() {
    var q = new URLSearchParams(location.search), d = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (k) {
      var v = q.get(k); if (v) d[k] = v.slice(0, 150);
    });
    if (!d.utm_source && q.get('gclid')) { d.utm_source = 'google'; d.utm_medium = 'cpc'; }
    if (!d.utm_source && q.get('fbclid')) { d.utm_source = 'facebook'; d.utm_medium = 'social'; }
    if (!d.utm_source && document.referrer) {
      try {
        var h = new URL(document.referrer).hostname.replace(/^www\./, '');
        if (h && h !== location.hostname.replace(/^www\./, '')) {
          var social = /instagram|facebook|fb\.|t\.co|twitter|tiktok|whatsapp|linkedin|youtube/.test(h);
          var busca = /google\.|bing\.|yahoo\.|duckduckgo/.test(h);
          d.utm_source = h.split('.').slice(-3, -1).join('.') || h;
          d.utm_medium = busca ? 'organic' : social ? 'social' : 'referral';
        }
      } catch (e) { /* referência inválida */ }
    }
    if (d.utm_source) {
      try { localStorage.setItem(CHAVE_ORIGEM, JSON.stringify({ t: Date.now(), d: d })); } catch (e) { /* ok */ }
    }
  }
  guardarOrigem();

  var form = document.getElementById('orc-form');
  if (!form) return;

  var $ = function (id) { return document.getElementById(id); };
  var btn = $('orc-enviar'), erroBox = $('orc-erro'), feito = $('orc-feito');
  var widgetId = null, token = '', turnstileFalhou = false;

  // ---------- Turnstile, carregado quando o formulário chega perto da tela ----------
  window.boraOrcTurnstile = function () {
    if (!window.turnstile || widgetId !== null) return;
    widgetId = window.turnstile.render('#orc-turnstile', {
      sitekey: TURNSTILE_SITE_KEY,
      language: 'pt-br',
      appearance: 'interaction-only',
      theme: 'light',
      callback: function (t) { token = t; turnstileFalhou = false; if (!erroBox.hidden && /robô/.test(erroBox.textContent)) limparErros(); },
      'expired-callback': function () { token = ''; },
      'error-callback': function () { token = ''; turnstileFalhou = true; return true; }
    });
  };
  function carregarTurnstile() {
    if (document.getElementById('cf-turnstile-js')) return;
    var s = document.createElement('script');
    s.id = 'cf-turnstile-js';
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=boraOrcTurnstile';
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { carregarTurnstile(); io.disconnect(); }
    }, { rootMargin: '400px' });
    io.observe(form);
  } else { carregarTurnstile(); }
  form.addEventListener('focusin', carregarTurnstile, { once: true });

  // ---------- máscara simples de telefone ----------
  $('orc-tel').addEventListener('input', function (e) {
    var d = e.target.value.replace(/\D/g, '').slice(0, 11);
    e.target.value = d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3')
      : d.length > 6 ? d.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3')
      : d.length > 2 ? d.replace(/(\d{2})(\d{0,5})/, '($1) $2') : d;
  });

  // data mínima = hoje
  var hoje = new Date(); hoje.setMinutes(hoje.getMinutes() - hoje.getTimezoneOffset());
  $('orc-data').min = hoje.toISOString().slice(0, 10);

  var CAMPOS = { nome: 'orc-nome', telefone: 'orc-tel', email: 'orc-email', cidade: 'orc-cidade',
    destino: 'orc-destino', data_viagem: 'orc-data', num_pessoas: 'orc-pessoas', mensagem: 'orc-msg' };

  function limparErros() {
    erroBox.hidden = true; erroBox.innerHTML = '';
    Object.keys(CAMPOS).forEach(function (k) { $(CAMPOS[k]).removeAttribute('aria-invalid'); });
  }

  function linkWhats(d) {
    var linhas = ['Olá! Quero um orçamento de viagem.', 'Nome: ' + d.nome];
    if (d.destino) linhas.push('Destino: ' + d.destino);
    if (d.data_viagem) linhas.push('Data: ' + d.data_viagem.split('-').reverse().join('/'));
    if (d.num_pessoas) linhas.push('Pessoas: ' + d.num_pessoas);
    if (d.mensagem) linhas.push(d.mensagem);
    return 'https://wa.me/' + WHATS + '?text=' + encodeURIComponent(linhas.join('\n'));
  }

  function mostrarErro(msg, d) {
    erroBox.innerHTML = '';
    var p = document.createElement('span'); p.textContent = msg; erroBox.appendChild(p);
    if (d) {
      var a = document.createElement('a');
      a.href = linkWhats(d); a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'Enviar pelo WhatsApp';
      a.style.cssText = 'display:inline-block;margin-left:8px;color:#0A4D8C;font-weight:700';
      erroBox.appendChild(a);
    }
    erroBox.hidden = false;
  }

  var NOMES = { nome: 'nome', telefone: 'WhatsApp', email: 'e-mail', cidade: 'cidade', destino: 'destino',
    data_viagem: 'data', num_pessoas: 'número de pessoas', mensagem: 'mensagem' };

  function lerDados() {
    return {
      nome: $('orc-nome').value.trim(),
      telefone: $('orc-tel').value.trim(),
      email: $('orc-email').value.trim(),
      cidade: $('orc-cidade').value.trim(),
      destino: $('orc-destino').value.trim(),
      data_viagem: $('orc-data').value,
      num_pessoas: $('orc-pessoas').value,
      mensagem: $('orc-msg').value.trim(),
      aceita_novidades: $('orc-news').checked,
      consentimento_lgpd: $('orc-ok').checked,
      website: $('orc-website').value,
      pagina: location.pathname
    };
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    limparErros();
    var d = lerDados();

    var faltando = [];
    if (d.nome.length < 2) faltando.push('nome');
    if (d.telefone.replace(/\D/g, '').length < 10) faltando.push('telefone');
    if (faltando.length) {
      faltando.forEach(function (k) { $(CAMPOS[k]).setAttribute('aria-invalid', 'true'); });
      $(CAMPOS[faltando[0]]).focus();
      mostrarErro('Preencha seu nome e um WhatsApp com DDD.');
      return;
    }
    if (d.data_viagem && d.data_viagem < $('orc-data').min) {
      $('orc-data').setAttribute('aria-invalid', 'true'); $('orc-data').focus();
      mostrarErro('A data da viagem precisa ser de hoje em diante.');
      return;
    }
    if (!d.consentimento_lgpd) { $('orc-ok').focus(); mostrarErro('Para enviar, marque que autoriza o uso dos dados para o orçamento.'); return; }
    if (!token) {
      if (turnstileFalhou || !window.turnstile) {
        mostrarErro('Não conseguimos confirmar o envio por aqui. Mande pelo WhatsApp que a gente responde:', d);
        if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
      } else {
        carregarTurnstile();
        mostrarErro('Aguarde um instante: estamos confirmando que você não é um robô. Depois toque em enviar de novo.');
      }
      return;
    }

    var o = lerOrigem();
    Object.keys(o).forEach(function (k) { d[k] = o[k]; });
    d.cf_turnstile_response = token;

    btn.disabled = true; btn.textContent = 'Enviando...';

    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (res) {
        if (res.s === 201) {
          form.hidden = true; feito.hidden = false;
          $('orc-feito-nome').textContent = d.nome.split(' ')[0];
          $('orc-feito-whats').href = linkWhats(d);
          feito.focus();
          if (window.gtag) window.gtag('event', 'generate_lead', { form: 'orcamento' });
          if (window.fbq) window.fbq('track', 'Lead');
          return;
        }
        if (res.s === 422 && res.j && res.j.campos) {
          res.j.campos.forEach(function (k) { if (CAMPOS[k]) $(CAMPOS[k]).setAttribute('aria-invalid', 'true'); });
          mostrarErro('Confira: ' + res.j.campos.map(function (k) { return NOMES[k] || k; }).join(', ') + '.');
        } else if (res.s === 429) {
          mostrarErro('Muitos envios seguidos. Espere um minuto ou mande pelo WhatsApp:', d);
        } else {
          mostrarErro('Não conseguimos enviar agora. Mande pelo WhatsApp que a gente responde:', d);
        }
        throw new Error('envio');
      })
      .catch(function (e) {
        if (!e || e.message !== 'envio') mostrarErro('Sem conexão com o servidor. Mande pelo WhatsApp que a gente responde:', d);
        if (window.turnstile && widgetId !== null) { window.turnstile.reset(widgetId); token = ''; }
      })
      .then(function () { btn.disabled = false; btn.textContent = 'Pedir orçamento'; });
  });
})();
