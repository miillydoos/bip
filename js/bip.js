/* =====================================================================
   Bip · Assistente interativo por gestos
   Detecta a mão pela webcam (MediaPipe), conta os dedos levantados
   e dispara uma ação do robô para cada número de 1 a 5.
   ===================================================================== */
(() => {
  'use strict';

  // -------------------------------------------------------------------
  //  Configurações
  // -------------------------------------------------------------------
  const CONFIG = {
    mediapipe: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14',
    modeloMao: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    segurarMs: 450,        // tempo segurando o gesto até o robô reagir
    quadrosSuavizar: 5,    // quadros usados para estabilizar a contagem
    limiteDedo: 1.1,       // dedo levantado: ponta mais longe do pulso que a junta do meio
    limitePolegar: 1.0,    // polegar aberto: ponta mais longe do mindinho que a junta
    vozTom: 1.05,
    vozVelocidade: 1.0,
    bpm: 124,
  };

  const CORES = { 1: '#3fd8ff', 2: '#ffb547', 3: '#7c6cff', 4: '#2ee6a6', 5: '#ff4fa3' };
  const PALETA = ['#3fd8ff', '#7c6cff', '#ff4fa3', '#2ee6a6', '#ffffff'];
  const ACENTO_PADRAO = CORES[1];

  // -------------------------------------------------------------------
  //  Conteúdo
  // -------------------------------------------------------------------
  const CURIOSIDADES = [
    { tipo: 'fato', texto: 'Você sabia que o polvo tem três corações e sangue azul?' },
    { tipo: 'fato', texto: 'Você sabia que o primeiro bug de computador registrado foi uma mariposa de verdade, presa dentro de uma máquina em 1947?' },
    { tipo: 'fato', texto: 'Você sabia que um dia em Vênus é mais longo do que um ano em Vênus?' },
    { tipo: 'fato', texto: 'Você sabia que a Estação Espacial Internacional dá uma volta completa na Terra a cada noventa minutos, aproximadamente?' },
    { tipo: 'fato', texto: 'Você sabia que o cérebro humano tem cerca de 86 bilhões de neurônios?' },
    { tipo: 'fato', texto: 'Você sabia que, se o DNA de uma única célula humana fosse esticado, ele mediria cerca de dois metros?' },
    { tipo: 'fato', texto: 'Você sabia que a luz do Sol leva cerca de oito minutos para chegar até a Terra?' },
    { tipo: 'fato', texto: 'Você sabia que os golfinhos dormem com metade do cérebro de cada vez?' },
    { tipo: 'fato', texto: 'Você sabia que as abelhas usam uma dança para indicar às outras a direção das flores?' },
    { tipo: 'pergunta', texto: 'Se você pudesse aprender qualquer habilidade instantaneamente, qual escolheria?' },
    { tipo: 'pergunta', texto: 'Qual tecnologia você acha que vai mudar mais o mundo nos próximos dez anos?' },
    { tipo: 'pergunta', texto: 'Se pudesse conversar com qualquer pessoa da história, quem seria?' },
    { tipo: 'pergunta', texto: 'Qual lugar do mundo você mais gostaria de conhecer?' },
    { tipo: 'pergunta', texto: 'Se você pudesse criar um robô para resolver um problema, que problema seria?' },
  ];

  const PIADAS = [
    { pergunta: 'Qual é o contrário de volátil?', resposta: 'Vem cá, sobrinho.' },
    { pergunta: 'Por que a planta não responde quando a gente fala com ela?', resposta: 'Porque ela é muda.' },
    { pergunta: 'Qual é o animal mais antigo do mundo?', resposta: 'A zebra, porque ainda está em preto e branco.' },
    { pergunta: 'O que o tomate foi fazer no banco?', resposta: 'Tirar extrato.' },
    { pergunta: 'Por que o livro de matemática vivia estressado?', resposta: 'Porque tinha problemas demais.' },
    { pergunta: 'Qual é a fórmula da água benta?', resposta: 'H Deus O.' },
  ];

  const ENIGMAS = [
    { pergunta: 'Quanto mais você tira, maior ele fica.', resposta: 'o buraco' },
    { pergunta: 'Quanto mais seca, mais molhada fica.', resposta: 'a toalha' },
    { pergunta: 'Está sempre à sua frente, mas você nunca consegue ver.', resposta: 'o futuro' },
    { pergunta: 'Tem cidades, mas não tem casas. Tem rios, mas não tem água.', resposta: 'o mapa' },
  ];

  // -------------------------------------------------------------------
  //  Elementos
  // -------------------------------------------------------------------
  const $ = id => document.getElementById(id);
  const robo = $('robo');
  const roboArea = robo.parentElement;
  const roboSvg = robo.querySelector('.robo-anima svg');
  const olhosEl = $('olhos');
  const legenda = $('legenda');
  const legendaTexto = $('legenda-texto');
  const chip = $('chip');
  const efeitos = $('efeitos');
  const video = $('video');
  const canvas = $('desenho');
  const pincel = canvas.getContext('2d');
  const hud = $('hud');
  const numeroEl = $('numero');
  const numeroTextoEl = $('numero-texto');
  const statusEl = $('status');
  const botaoAtivar = $('ativar');
  const bootLista = $('boot');
  const guia = $('guia');
  const botaoFecharGuia = $('botao-fechar-guia');
  const botaoAjuda = $('botao-ajuda');

  // -------------------------------------------------------------------
  //  Utilidades
  // -------------------------------------------------------------------
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const aleatorio = (min, max) => min + Math.random() * (max - min);
  const sortear = lista => lista[Math.floor(Math.random() * lista.length)];
  const jaUsados = {};
  function sortearSemRepetir(chave, lista) {
    const usados = (jaUsados[chave] ||= []);
    if (usados.length >= lista.length) usados.length = 0;
    const escolhido = sortear(lista.filter(item => !usados.includes(item)));
    usados.push(escolhido);
    return escolhido;
  }

  // -------------------------------------------------------------------
  //  Estado visual do robô
  // -------------------------------------------------------------------
  const ESTADOS = ['acenando', 'pensando', 'comemorando', 'rindo', 'dancando', 'agachado', 'propulsor', 'orbitando', 'falando', 'cutucado'];
  const estado = (...nomes) => robo.classList.add(...nomes);
  const tirar = (...nomes) => robo.classList.remove(...nomes);
  const olhos = tipo => { robo.dataset.olhos = tipo; };
  const boca = tipo => { robo.dataset.boca = tipo; };
  const olhar = (dx, dy) => { olhosEl.style.transform = `translate(${dx}px, ${dy}px)`; };
  const acento = cor => roboArea.style.setProperty('--acento', cor);

  function mostrarChip(texto) { chip.textContent = texto; chip.classList.add('visivel'); }
  function esconderChip() { chip.classList.remove('visivel'); }

  let timerLegenda;
  function mostrarLegenda(texto, { grande = false } = {}) {
    clearTimeout(timerLegenda);
    legendaTexto.textContent = texto;
    legendaTexto.classList.toggle('grande', grande);
    legenda.classList.add('visivel');
  }
  function esconderLegenda(atraso = 0) {
    clearTimeout(timerLegenda);
    timerLegenda = setTimeout(() => legenda.classList.remove('visivel'), atraso);
  }

  function resetarRobo() {
    robo.getAnimations().forEach(a => a.cancel());
    tirar(...ESTADOS);
    olhos('normal');
    boca('repouso');
    olhar(0, 0);
    acento(ACENTO_PADRAO);
    esconderChip();
    document.body.classList.remove('festa', 'varrendo');
  }

  // -------------------------------------------------------------------
  //  Voz
  // -------------------------------------------------------------------
  const temVoz = 'speechSynthesis' in window;
  let voz = null;
  function escolherVoz() {
    if (!temVoz) return;
    const todas = speechSynthesis.getVoices();
    const br = todas.filter(v => /^pt[-_]BR/i.test(v.lang));
    const pt = br.length ? br : todas.filter(v => /^pt/i.test(v.lang));
    const preferidas = ['Francisca', 'Thalita', 'Maria', 'Luciana', 'Google'];
    voz = preferidas.map(nome => pt.find(v => v.name.includes(nome))).find(Boolean) || pt[0] || null;
  }
  if (temVoz) {
    escolherVoz();
    speechSynthesis.onvoiceschanged = escolherVoz;
  }

  function falarFrase(frase) {
    return new Promise(resolve => {
      if (!frase) return resolve();
      if (!temVoz) return setTimeout(resolve, 600 + frase.length * 55);
      const limite = setTimeout(resolve, 3000 + frase.length * 120); // se a voz travar
      const u = new SpeechSynthesisUtterance(frase);
      u.lang = 'pt-BR';
      if (voz) u.voice = voz;
      u.pitch = CONFIG.vozTom;
      u.rate = CONFIG.vozVelocidade;
      u.onend = u.onerror = () => { clearTimeout(limite); resolve(); };
      speechSynthesis.speak(u);
    });
  }

  async function falar(texto) {
    mostrarLegenda(texto);
    estado('falando');
    const frases = texto.match(/[^.!?…]+[.!?…]*/g) || [texto];
    for (const frase of frases) await falarFrase(frase.trim());
    tirar('falando');
  }

  // -------------------------------------------------------------------
  //  Áudio sintetizado
  // -------------------------------------------------------------------
  let audio, saidaAudio, bufferRuido;
  function ctx() {
    if (!audio) {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      const compressor = audio.createDynamicsCompressor();
      saidaAudio = audio.createGain();
      saidaAudio.gain.value = .8;
      saidaAudio.connect(compressor).connect(audio.destination);
    }
    return audio;
  }
  const agora = () => ctx().currentTime;
  const freqNota = n => 440 * Math.pow(2, (n - 69) / 12);

  function nota(freq, quando, dur, { tipo = 'sine', vol = .06, ataque = .01, corte, freqFim } = {}) {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, quando);
    if (freqFim) o.frequency.exponentialRampToValueAtTime(freqFim, quando + dur);
    g.gain.setValueAtTime(.0001, quando);
    g.gain.exponentialRampToValueAtTime(vol, quando + ataque);
    g.gain.exponentialRampToValueAtTime(.0001, quando + dur);
    let saida = o;
    if (corte) {
      const filtro = c.createBiquadFilter();
      filtro.type = 'lowpass';
      filtro.frequency.value = corte;
      o.connect(filtro);
      saida = filtro;
    }
    saida.connect(g).connect(saidaAudio);
    o.start(quando);
    o.stop(quando + dur + .02);
  }

  function ruido(quando, dur, { tipo = 'highpass', freq = 6000, freqFim, vol = .05, q = 1, ataque = .005 } = {}) {
    const c = ctx();
    if (!bufferRuido) {
      bufferRuido = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const dados = bufferRuido.getChannelData(0);
      for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
    }
    const fonte = c.createBufferSource();
    fonte.buffer = bufferRuido;
    fonte.loop = true;
    const filtro = c.createBiquadFilter();
    filtro.type = tipo;
    filtro.Q.value = q;
    filtro.frequency.setValueAtTime(freq, quando);
    if (freqFim) filtro.frequency.exponentialRampToValueAtTime(freqFim, quando + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(.0001, quando);
    g.gain.exponentialRampToValueAtTime(vol, quando + ataque);
    g.gain.exponentialRampToValueAtTime(.0001, quando + dur);
    fonte.connect(filtro).connect(g).connect(saidaAudio);
    fonte.start(quando);
    fonte.stop(quando + dur + .05);
  }

  function bumbo(t) {
    const c = ctx();
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + .14);
    g.gain.setValueAtTime(.5, t);
    g.gain.exponentialRampToValueAtTime(.001, t + .2);
    o.connect(g).connect(saidaAudio);
    o.start(t);
    o.stop(t + .22);
  }
  const palmas = t => ruido(t, .16, { tipo: 'bandpass', freq: 1500, vol: .14, q: .7 });

  const sfx = {
    gesto()     { const t = agora(); nota(880, t, .1, { vol: .07 }); nota(1320, t + .09, .14, { vol: .07 }); },
    ligar() {
      const t = agora();
      nota(110, t, 1, { tipo: 'sawtooth', vol: .035, ataque: .35, corte: 1400, freqFim: 880 });
      ruido(t, .9, { tipo: 'bandpass', freq: 300, freqFim: 5000, vol: .05, q: 2, ataque: .5 });
    },
    online() {
      const t = agora();
      [72, 76, 79, 84].forEach((n, i) => nota(freqNota(n), t + i * .07, .8, { tipo: 'triangle', vol: .06 }));
      nota(freqNota(96), t + .3, .6, { vol: .025 });
    },
    tic()       { nota(1200, agora(), .06, { vol: .06 }); },
    ja()        { nota(1760, agora(), .25, { tipo: 'triangle', vol: .1 }); },
    risada()    { const t = agora(); [660, 880, 660, 880].forEach((f, i) => nota(f, t + i * .09, .08, { tipo: 'triangle', vol: .06 })); },
    sucesso()   { const t = agora(); [60, 64, 67, 72].forEach((n, i) => nota(freqNota(n), t + i * .07, .5, { tipo: 'triangle', vol: .07 })); },
    varredura() { nota(400, agora(), 1.2, { vol: .05, freqFim: 1600, ataque: .2 }); },
    decolar()   { ruido(agora(), 1.6, { tipo: 'bandpass', freq: 250, freqFim: 2800, vol: .3, q: .8, ataque: .6 }); },
  };

  // Trilha do modo festa: Lá menor, Fá, Dó, Sol (8 compassos)
  const ACORDES = [
    { raiz: 45, notas: [57, 60, 64, 69] },
    { raiz: 41, notas: [53, 57, 60, 65] },
    { raiz: 48, notas: [55, 60, 64, 67] },
    { raiz: 43, notas: [55, 59, 62, 67] },
  ];
  function tocarMusica() {
    const batida = 60 / CONFIG.bpm;
    const colcheia = batida / 2;
    const compasso = batida * 4;
    const compassos = 8;
    const ARPEJO = [0, 1, 2, 3, 2, 1, 2, 3];
    const BAIXO = [0, 0, 12, 0, 0, 0, 12, 0];
    const t0 = agora() + .08;

    for (let c = 0; c < compassos; c++) {
      const acorde = ACORDES[c % ACORDES.length];
      const inicio = t0 + c * compasso;
      acorde.notas.slice(0, 3).forEach(n =>
        nota(freqNota(n), inicio, compasso * .95, { tipo: 'sawtooth', vol: .018, ataque: .25, corte: 1200 }));
      for (let i = 0; i < 8; i++) {
        const t = inicio + i * colcheia;
        nota(freqNota(acorde.notas[ARPEJO[i]] + 12), t, colcheia * .9, { tipo: 'square', vol: .028, corte: 2600 });
        nota(freqNota(acorde.raiz + BAIXO[i]), t, colcheia * .85, { tipo: 'sawtooth', vol: .09, corte: 500 });
        if (i % 2 === 0) bumbo(t);
        if (i === 2 || i === 6) palmas(t);
        if (i % 2 === 1) ruido(t, .05, { freq: 8000, vol: .03 });
      }
    }
    const fim = t0 + compassos * compasso;
    [57, 60, 64, 69].forEach(n => nota(freqNota(n), fim, 1.2, { tipo: 'sawtooth', vol: .03, corte: 1800 }));
    bumbo(fim);
    return compassos * compasso + .4;
  }

  // -------------------------------------------------------------------
  //  Efeitos visuais
  // -------------------------------------------------------------------
  function particula(classe, quadros, opcoes, cor) {
    const el = document.createElement('div');
    el.className = `particula ${classe}`;
    if (cor) el.style.color = cor;
    efeitos.appendChild(el);
    el.animate(quadros, { fill: 'both', ...opcoes }).onfinish = () => el.remove();
    return el;
  }

  function centroRobo() {
    const r = roboSvg.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height * .5, largura: r.width, altura: r.height };
  }

  function pulsoAneis(quantidade = 2, cor = '#3fd8ff') {
    const c = centroRobo();
    const tamanho = c.altura * .5;
    for (let i = 0; i < quantidade; i++) {
      const el = particula('anel', [
        { transform: `translate(${c.x}px, ${c.y}px) translate(-50%, -50%) scale(.3)`, opacity: .9 },
        { transform: `translate(${c.x}px, ${c.y}px) translate(-50%, -50%) scale(3)`, opacity: 0 },
      ], { duration: 1300, delay: i * 260, easing: 'cubic-bezier(.2,.7,.3,1)' }, cor);
      el.style.width = el.style.height = `${tamanho}px`;
    }
  }

  function explosaoParticulas(quantidade = 50) {
    const c = centroRobo();
    for (let i = 0; i < quantidade; i++) {
      const angulo = aleatorio(0, Math.PI * 2);
      const dist = aleatorio(c.altura * .4, c.altura * 1.1);
      const dx = Math.cos(angulo) * dist, dy = Math.sin(angulo) * dist;
      const confete = Math.random() < .4;
      particula(confete ? 'confete' : 'ponto-luz', [
        { transform: `translate(${c.x}px, ${c.y}px) rotate(0deg) scale(.5)`, opacity: 1 },
        { transform: `translate(${c.x + dx}px, ${c.y + dy}px) rotate(${aleatorio(180, 720)}deg) scale(1)`, opacity: 1, offset: .5 },
        { transform: `translate(${c.x + dx * 1.15}px, ${c.y + dy + 140}px) rotate(${aleatorio(720, 1080)}deg) scale(.8)`, opacity: 0 },
      ], { duration: aleatorio(1300, 2100), easing: 'cubic-bezier(.2,.8,.4,1)' }, sortear(PALETA));
    }
  }

  function particulasSubindo(quantidade = 3) {
    const c = centroRobo();
    for (let i = 0; i < quantidade; i++) {
      const x = c.x + (Math.random() - .5) * c.largura * 1.6;
      const y = c.y + aleatorio(0, c.altura * .4);
      particula('ponto-luz', [
        { transform: `translate(${x}px, ${y}px) scale(.5)`, opacity: 0 },
        { transform: `translate(${x}px, ${y - 40}px) scale(1.2)`, opacity: 1, offset: .2 },
        { transform: `translate(${x + aleatorio(-40, 40)}px, ${y - aleatorio(200, 320)}px) scale(.6)`, opacity: 0 },
      ], { duration: aleatorio(1400, 2200), delay: i * 90, easing: 'ease-out' }, sortear(PALETA));
    }
  }

  function rastrosVelocidade(quantidade = 40) {
    for (let i = 0; i < quantidade; i++) {
      const x = aleatorio(0, innerWidth);
      const altura = aleatorio(60, 180);
      const el = particula('rastro', [
        { transform: `translate(${x}px, ${-altura}px)`, opacity: 0 },
        { transform: `translate(${x}px, ${innerHeight * .4}px)`, opacity: .9, offset: .4 },
        { transform: `translate(${x}px, ${innerHeight + altura}px)`, opacity: 0 },
      ], { duration: aleatorio(500, 900), delay: aleatorio(300, 2600), easing: 'linear' }, sortear(['#3fd8ff', '#ffffff', '#7c6cff']));
      el.style.height = `${altura}px`;
    }
  }

  function linhaVarredura(duracao = 1400) {
    particula('linha-varredura', [
      { transform: 'translateY(-10px)', opacity: 0 },
      { transform: `translateY(${innerHeight * .1}px)`, opacity: 1, offset: .1 },
      { transform: `translateY(${innerHeight * .9}px)`, opacity: 1, offset: .9 },
      { transform: `translateY(${innerHeight + 10}px)`, opacity: 0 },
    ], { duration: duracao, easing: 'ease-in-out' });
  }

  // -------------------------------------------------------------------
  //  Espera por um gesto específico (usado no teste de reflexo)
  // -------------------------------------------------------------------
  let gestoAtual = null;
  let ouvintesGesto = [];
  function aguardarGesto(alvo, limiteMs) {
    return new Promise(resolve => {
      const ouvinte = { alvo, resolve };
      ouvinte.timer = setTimeout(() => {
        ouvintesGesto = ouvintesGesto.filter(o => o !== ouvinte);
        resolve(null);
      }, limiteMs);
      ouvintesGesto.push(ouvinte);
    });
  }
  function notificarGesto(n, instante) {
    ouvintesGesto = ouvintesGesto.filter(o => {
      if (o.alvo !== n) return true;
      clearTimeout(o.timer);
      o.resolve(instante);
      return false;
    });
  }

  // -------------------------------------------------------------------
  //  Ações (1 a 5 dedos)
  // -------------------------------------------------------------------

  // 1 · Apresentação
  async function apresentar() {
    const hora = new Date().getHours();
    const periodo = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
    mostrarChip('Olá');
    estado('acenando');
    olhos('feliz');
    await falar(sortearSemRepetir('apresentacao', [
      `${periodo}! Eu sou o Bip, um assistente interativo controlado por gestos. Mostre de um a cinco dedos e eu respondo.`,
      `${periodo}! Meu nome é Bip. Posso compartilhar curiosidades, contar piadas, dançar e criar animações, tudo pelos seus gestos.`,
      `${periodo}! Aqui é o Bip. Uso a câmera para reconhecer as suas mãos, e as imagens não saem do seu dispositivo.`,
    ]));
    await espera(300);
  }

  // 2 · Curiosidade ou pergunta
  async function curiosidade() {
    const item = sortearSemRepetir('curiosidade', CURIOSIDADES);
    mostrarChip(item.tipo === 'fato' ? 'Curiosidade' : 'Pergunta');
    estado('pensando');
    olhos('foco');
    olhar(5, -5);
    sfx.tic();
    await espera(800);
    tirar('pensando');
    olhos('normal');
    olhar(0, 0);
    await falar(item.texto);
    if (item.tipo === 'pergunta') {
      await espera(500);
      await falar(sortear(['Fica a reflexão.', 'Pense nisso com calma.', 'Adoraria saber a sua resposta.']));
    } else {
      olhos('feliz');
      await espera(900);
    }
  }

  // 3 · Modo festa
  async function modoFesta() {
    mostrarChip('Modo festa');
    olhos('feliz');
    estado('comemorando');
    await falar('Modo festa ativado!');
    esconderLegenda();
    tirar('comemorando');
    document.body.classList.add('festa');
    estado('dancando');
    const duracao = tocarMusica();
    const batidaMs = 60000 / CONFIG.bpm;
    const aneis = setInterval(() => pulsoAneis(1, sortear(PALETA)), batidaMs * 2);
    const luzes = setInterval(() => { particulasSubindo(3); acento(sortear(PALETA)); }, batidaMs);
    await espera(duracao * 1000);
    clearInterval(aneis);
    clearInterval(luzes);
    acento(CORES[3]);
    tirar('dancando');
    document.body.classList.remove('festa');
    estado('comemorando');
    explosaoParticulas(40);
    await falar('Obrigado pela dança!');
  }

  // 4 · Brincadeira: piada, enigma ou teste de reflexo
  async function reagirRisada() {
    estado('rindo');
    olhos('feliz');
    boca('risada');
    sfx.risada();
    await espera(1100);
    tirar('rindo');
    boca('repouso');
  }

  async function contarPiada() {
    const piada = sortearSemRepetir('piada', PIADAS);
    mostrarChip('Piada');
    await falar(piada.pergunta);
    estado('pensando');
    olhos('foco');
    await espera(1400);
    tirar('pensando');
    olhos('normal');
    await falar(piada.resposta);
    await reagirRisada();
  }

  async function desafioEnigma() {
    const enigma = sortearSemRepetir('enigma', ENIGMAS);
    mostrarChip('Enigma');
    await falar(`${enigma.pergunta} O que é?`);
    estado('pensando');
    olhos('foco');
    for (let i = 3; i >= 1; i--) {
      mostrarLegenda(String(i), { grande: true });
      sfx.tic();
      await espera(1000);
    }
    tirar('pensando');
    olhos('feliz');
    await falar(`Resposta: ${enigma.resposta}.`);
    await espera(500);
  }

  async function testeReflexo() {
    mostrarChip('Teste de reflexo');
    olhos('foco');
    await falar('Teste de reflexo! Quando aparecer JÁ, mostre os cinco dedos o mais rápido que puder.');
    for (const n of ['3', '2', '1']) {
      mostrarLegenda(n, { grande: true });
      sfx.tic();
      await espera(700);
    }
    mostrarLegenda('Atenção…', { grande: true });
    await espera(aleatorio(500, 1800));
    if (gestoAtual === 5) {
      olhos('normal');
      await falar('Opa, você mostrou antes da hora! Tente de novo na próxima.');
      return;
    }
    mostrarLegenda('JÁ!', { grande: true });
    sfx.ja();
    const inicio = performance.now();
    const momento = await aguardarGesto(5, 4000);
    if (momento == null) {
      await falar('Tempo esgotado! Na próxima você consegue.');
      return;
    }
    const segundos = (momento - inicio) / 1000;
    olhos('feliz');
    estado('comemorando');
    pulsoAneis(2, CORES[4]);
    const avaliacao = segundos < .7 ? 'Reflexo de piloto!' : segundos < 1.1 ? 'Muito bom!' : 'Dá para melhorar!';
    await falar(`${segundos.toFixed(2).replace('.', ',')} segundos. ${avaliacao}`);
  }

  async function brincadeira() {
    let tipo = sortearSemRepetir('brincadeira', ['piada', 'enigma', 'reflexo']);
    if (tipo === 'reflexo' && !detector) tipo = 'piada';
    if (tipo === 'piada') return contarPiada();
    if (tipo === 'enigma') return desafioEnigma();
    return testeReflexo();
  }

  // 5 · Animação especial
  async function propulsores() {
    mostrarChip('Propulsores');
    olhos('foco');
    await falar('Ativando propulsores.');
    esconderLegenda();
    esconderChip();
    estado('agachado');
    await espera(350);
    tirar('agachado');
    estado('propulsor');
    sfx.decolar();
    rastrosVelocidade(40);
    await robo.animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(-130vh)' },
    ], { duration: 1200, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).finished;
    await espera(1200);
    await robo.animate([
      { transform: 'translateY(-130vh)' },
      { transform: 'translateY(14px)', offset: .82 },
      { transform: 'translateY(0)' },
    ], { duration: 1200, easing: 'ease-out', fill: 'forwards' }).finished;
    tirar('propulsor');
    olhos('feliz');
    sfx.sucesso();
    pulsoAneis(3);
    explosaoParticulas(50);
    await falar('Pouso concluído.');
  }

  async function varredura() {
    mostrarChip('Varredura');
    olhos('scan');
    document.body.classList.add('varrendo');
    sfx.varredura();
    linhaVarredura(1400);
    pulsoAneis(3);
    await falar('Iniciando varredura do ambiente.');
    sfx.varredura();
    linhaVarredura(1400);
    await espera(1500);
    document.body.classList.remove('varrendo');
    olhos('feliz');
    await falar('Varredura concluída. Tudo em ordem por aqui!');
  }

  async function orbita() {
    mostrarChip('Órbita');
    estado('orbitando', 'comemorando');
    olhos('feliz');
    sfx.sucesso();
    robo.animate([
      { transform: 'rotate(0deg) scale(1)' },
      { transform: 'rotate(180deg) scale(1.06)' },
      { transform: 'rotate(360deg) scale(1)' },
    ], { duration: 1600, easing: 'ease-in-out' });
    explosaoParticulas(60);
    await falar('Modo espetáculo!');
    await espera(1400);
    pulsoAneis(2, CORES[3]);
    await falar('Gostou do efeito?');
    await espera(600);
  }

  async function animacaoEspecial() {
    const tipo = sortearSemRepetir('animacao', ['propulsores', 'varredura', 'orbita']);
    if (tipo === 'propulsores') return propulsores();
    if (tipo === 'varredura') return varredura();
    return orbita();
  }

  // Clique ou toque no robô
  async function cutucar() {
    estado('cutucado');
    olhos('feliz');
    sfx.gesto();
    await falar(sortear(['Oi! Estou aqui.', 'Pronto quando você estiver.', 'Mostre um gesto quando quiser.']));
  }

  const ACOES = { 1: apresentar, 2: curiosidade, 3: modoFesta, 4: brincadeira, 5: animacaoEspecial };

  // -------------------------------------------------------------------
  //  Execução: uma ação por vez
  // -------------------------------------------------------------------
  let ocupado = false;
  let iniciado = false;   // o usuário já ativou o Bip
  let pronto = false;     // a inicialização terminou e o robô já está no lugar
  let detector = null;

  // Estado da leitura dos gestos
  let candidato, desde = 0, ultimoDisparado = null, gestoEstavel = null;

  async function rodar(fn) {
    if (ocupado) return;
    ocupado = true;
    try {
      await fn();
    } catch (erro) {
      console.error(erro);
    } finally {
      resetarRobo();
      esconderLegenda(1500);
      // O gesto que estiver na tela ao terminar não dispara de novo sozinho
      ultimoDisparado = gestoEstavel > 0 ? gestoEstavel : null;
      candidato = undefined;
      ocupado = false;
    }
  }

  function executar(n) {
    if (!iniciado) return iniciar();
    if (!pronto || ocupado || guiaAberto() || !ACOES[n]) return;
    sfx.gesto();
    acento(CORES[n]);
    rodar(ACOES[n]);
  }

  // -------------------------------------------------------------------
  //  Câmera e detecção de mãos
  // -------------------------------------------------------------------
  function mostrarStatus(texto, erro = false) {
    if (statusEl.textContent !== texto) statusEl.textContent = texto;
    hud.classList.toggle('erro', erro);
  }

  async function ligarCamera() {
    mostrarStatus('Ligando a câmera…');
    if (!navigator.mediaDevices?.getUserMedia) {
      mostrarStatus('Este navegador não permite usar a câmera aqui. Abra a página por HTTPS.', true);
      return false;
    }
    try {
      const emPe = innerHeight > innerWidth; // celular em pé: pede imagem vertical
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: emPe ? 720 : 1280 },
          height: { ideal: emPe ? 1280 : 720 },
          frameRate: { ideal: 30 },
          facingMode: 'user',
        },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      return true;
    } catch (erro) {
      console.error(erro);
      mostrarStatus(erro.name === 'NotAllowedError'
        ? 'Acesso à câmera negado. Permita a câmera e recarregue a página.'
        : 'Não foi possível ligar a câmera. Feche outros programas que estejam usando ela e recarregue.', true);
      return false;
    }
  }

  async function carregarDetector() {
    mostrarStatus('Carregando o detector de mãos…');
    try {
      const { FilesetResolver, HandLandmarker } = await import(`${CONFIG.mediapipe}/vision_bundle.mjs`);
      const arquivos = await FilesetResolver.forVisionTasks(`${CONFIG.mediapipe}/wasm`);
      const opcoes = delegate => ({
        baseOptions: { modelAssetPath: CONFIG.modeloMao, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: .6,
        minHandPresenceConfidence: .6,
        minTrackingConfidence: .5,
      });
      try {
        detector = await HandLandmarker.createFromOptions(arquivos, opcoes('GPU'));
      } catch {
        detector = await HandLandmarker.createFromOptions(arquivos, opcoes('CPU'));
      }
      mostrarStatus('Mostre a mão para a câmera');
      agendarQuadro();
    } catch (erro) {
      console.error(erro);
      mostrarStatus('Não foi possível carregar o detector de mãos. Verifique a internet.', true);
    }
  }

  // Retorna quais dedos estão levantados: [polegar, indicador, médio, anelar, mindinho]
  function lerDedos(pontos) {
    const w = canvas.width || 640, h = canvas.height || 480;
    const P = pontos.map(p => ({ x: p.x * w, y: p.y * h }));
    const dist = (a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y);
    const palma = dist(0, 9) || 1;
    const polegar = dist(4, 17) > dist(3, 17) * CONFIG.limitePolegar && dist(4, 5) > palma * .4;
    const outros = [[8, 6], [12, 10], [16, 14], [20, 18]]
      .map(([ponta, junta]) => dist(ponta, 0) > dist(junta, 0) * CONFIG.limiteDedo);
    return [polegar, ...outros];
  }

  const LIGACOES = [
    [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
  ];
  const PONTAS = [4, 8, 12, 16, 20];

  function desenharMao(pontos, dedos, cor) {
    const w = canvas.width, h = canvas.height;
    pincel.clearRect(0, 0, w, h);
    if (!pontos) return;
    const e = Math.max(1, w / 640);
    const P = pontos.map(p => [p.x * w, p.y * h]);
    pincel.lineCap = 'round';
    pincel.lineJoin = 'round';

    // Moldura com cantos em volta da mão
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const folga = 18 * e;
    x0 -= folga; y0 -= folga; x1 += folga; y1 += folga;
    const canto = Math.min(26 * e, (x1 - x0) / 3, (y1 - y0) / 3);
    pincel.strokeStyle = cor;
    pincel.lineWidth = 2.5 * e;
    pincel.beginPath();
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      pincel.moveTo(x + dx * canto, y);
      pincel.lineTo(x, y);
      pincel.lineTo(x, y + dy * canto);
    }
    pincel.stroke();

    // Esqueleto
    pincel.lineWidth = 2 * e;
    pincel.strokeStyle = 'rgba(160, 235, 255, .7)';
    pincel.beginPath();
    for (const [a, b] of LIGACOES) { pincel.moveTo(...P[a]); pincel.lineTo(...P[b]); }
    pincel.stroke();

    // Articulações
    pincel.fillStyle = 'rgba(255, 255, 255, .9)';
    pincel.beginPath();
    P.forEach(([x, y], i) => {
      if (PONTAS.includes(i)) return;
      pincel.moveTo(x + 2.6 * e, y);
      pincel.arc(x, y, 2.6 * e, 0, Math.PI * 2);
    });
    pincel.fill();

    // Pontas dos dedos: anel colorido quando o dedo está levantado
    PONTAS.forEach((i, k) => {
      const [x, y] = P[i];
      pincel.beginPath();
      if (dedos[k]) {
        pincel.arc(x, y, 10 * e, 0, Math.PI * 2);
        pincel.lineWidth = 2.5 * e;
        pincel.strokeStyle = cor;
        pincel.stroke();
        pincel.beginPath();
        pincel.arc(x, y, 4.5 * e, 0, Math.PI * 2);
        pincel.fillStyle = cor;
      } else {
        pincel.arc(x, y, 3.5 * e, 0, Math.PI * 2);
        pincel.fillStyle = 'rgba(255, 255, 255, .6)';
      }
      pincel.fill();
    });
  }

  // Estabiliza a contagem usando o valor mais frequente dos últimos quadros
  const historico = [];
  function contagemSuave(n) {
    historico.push(n);
    if (historico.length > CONFIG.quadrosSuavizar) historico.shift();
    const votos = new Map();
    for (const v of historico) votos.set(v, (votos.get(v) || 0) + 1);
    let melhor = n, maior = 0;
    for (const [v, qtd] of votos) if (qtd > maior || (qtd === maior && v === n)) { melhor = v; maior = qtd; }
    return melhor;
  }

  function processarContagem(n, instante) {
    gestoEstavel = n;
    if (n !== candidato) { candidato = n; desde = instante; }
    const tempo = instante - desde;
    const podeDisparar = n >= 1 && !ocupado && n !== ultimoDisparado;

    hud.style.setProperty('--progresso', podeDisparar ? Math.min(1, tempo / CONFIG.segurarMs) : 0);
    hud.style.setProperty('--cor-atual', n ? CORES[n] : 'var(--texto)');
    numeroEl.textContent = n ?? '–';
    numeroTextoEl.textContent = n === 1 ? 'dedo' : 'dedos';

    if (tempo >= CONFIG.segurarMs) {
      if (!n) ultimoDisparado = null;                       // mão abaixada ou fechada: libera repetir
      else if (podeDisparar) { ultimoDisparado = n; executar(n); }
    }

    if (n == null) mostrarStatus('Mostre a mão para a câmera');
    else if (ocupado) mostrarStatus('Aguarde o Bip terminar');
    else if (n === 0) mostrarStatus('Levante de 1 a 5 dedos');
    else if (n === ultimoDisparado) mostrarStatus('Abaixe a mão para repetir');
    else mostrarStatus('Segure o gesto…');
  }

  // A detecção roda a cada quadro novo da câmera
  function agendarQuadro() {
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(quadro);
    else requestAnimationFrame(quadro);
  }

  let ultimoTempoVideo = -1, quadrosSemMao = 0;
  function quadro() {
    agendarQuadro();
    if (!detector || video.readyState < 2 || video.currentTime === ultimoTempoVideo) return;
    ultimoTempoVideo = video.currentTime;

    // O tamanho do vídeo muda ao girar o celular
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

    const instante = performance.now();
    let resultado;
    try { resultado = detector.detectForVideo(video, instante); } catch { return; }

    const pontos = resultado.landmarks?.[0];
    const dedos = pontos ? lerDedos(pontos) : [];
    const bruto = pontos ? dedos.filter(Boolean).length : null;
    gestoAtual = bruto;
    if (bruto != null) notificarGesto(bruto, instante);

    desenharMao(pontos, dedos, bruto ? CORES[bruto] : '#ffffff');
    processarContagem(contagemSuave(bruto), instante);

    // Os olhos do Bip acompanham a mão
    if (pontos) {
      quadrosSemMao = 0;
      if (!robo.classList.contains('pensando')) {
        const centro = pontos[9];
        olhar(((1 - centro.x) - .5) * 16, (centro.y - .5) * 10);
      }
    } else if (++quadrosSemMao === 30 && !robo.classList.contains('pensando')) {
      olhar(0, 0);
    }
  }

  // -------------------------------------------------------------------
  //  Início, guia e controles
  // -------------------------------------------------------------------
  // Uma linha do registro de inicialização: "› Câmera ........ OK"
  function linhaBoot(texto, destaque = false) {
    const li = document.createElement('li');
    const rotulo = document.createElement('span');
    rotulo.textContent = texto;
    li.append(rotulo);
    let situacao = null;
    if (destaque) {
      li.classList.add('destaque');
    } else {
      situacao = document.createElement('b');
      situacao.textContent = '···';
      li.append(document.createElement('i'), situacao);
    }
    bootLista.appendChild(li);
    sfx.tic();
    return {
      aviso(t) { situacao.textContent = t; },
      concluir(t = 'OK', ok = true) {
        situacao.textContent = t;
        li.classList.add(ok ? 'ok' : 'falha');
      },
    };
  }

  // Leva o robô do centro da tela para o lugar de trabalho, com transição suave
  async function moverParaCanto() {
    const antes = roboArea.getBoundingClientRect();
    document.body.classList.remove('ligando');
    document.body.classList.add('iniciado');
    const depois = roboArea.getBoundingClientRect();
    const escala = antes.height / depois.height;
    const animacao = roboArea.animate([
      { transform: `translate(${antes.left - depois.left}px, ${antes.top - depois.top}px) scale(${escala})` },
      { transform: 'none' },
    ], { duration: 1100, easing: 'cubic-bezier(.7, 0, .25, 1)' });
    // Não depende só do fim da animação (aba em segundo plano pode atrasá-la)
    await Promise.race([animacao.finished, espera(1200)]);
  }

  async function iniciar() {
    if (iniciado) return;
    iniciado = true;
    ctx().resume();
    escolherVoz();
    if (temVoz) speechSynthesis.cancel();

    botaoAtivar.hidden = true;
    document.body.classList.add('ligando');
    tirar('dormindo');
    estado('ligando');
    olhos('normal');
    sfx.ligar();
    pulsoAneis(3);

    const camera = ligarCamera(); // o pedido de permissão aparece enquanto o robô liga

    let linha = linhaBoot('Núcleo de energia');
    await espera(450);
    linha.concluir();
    linha = linhaBoot('Visor óptico');
    await espera(380);
    linha.concluir();
    linha = linhaBoot('Síntese de voz');
    await espera(380);
    linha.concluir(temVoz ? 'OK' : 'Indisponível', temVoz);

    const linhaCamera = linhaBoot('Câmera');
    const aviso = setTimeout(() => linhaCamera.aviso('Aguardando permissão'), 1500);
    const cameraOk = await camera;
    clearTimeout(aviso);
    linhaCamera.concluir(cameraOk ? 'OK' : 'Falhou', cameraOk);

    await espera(300);
    linhaBoot('Sistema online', true);
    sfx.online();
    pulsoAneis(2);
    await espera(800);

    tirar('ligando');
    if (cameraOk) document.body.classList.add('camera-ligada');
    await moverParaCanto();
    document.querySelectorAll('.inicial').forEach(el => el.remove());
    pronto = true;

    rodar(acordar);
    if (cameraOk) carregarDetector();
  }

  async function acordar() {
    olhos('feliz');
    estado('comemorando');
    pulsoAneis(2);
    await falar('Olá, eu sou o Bip! Mostre de um a cinco dedos para começar.');
  }

  function abrirGuia() {
    guia.classList.add('aberto');
    guia.setAttribute('aria-hidden', 'false');
    botaoFecharGuia.focus();
  }
  function fecharGuia() {
    guia.classList.remove('aberto');
    guia.setAttribute('aria-hidden', 'true');
  }
  const guiaAberto = () => guia.classList.contains('aberto');

  botaoAtivar.addEventListener('click', iniciar);
  botaoAjuda.addEventListener('click', abrirGuia);
  botaoFecharGuia.addEventListener('click', fecharGuia);
  guia.addEventListener('click', e => { if (e.target === guia) fecharGuia(); });
  robo.addEventListener('click', () => { if (pronto && !ocupado) rodar(cutucar); });

  addEventListener('keydown', e => {
    if (e.key === 'Escape') return fecharGuia();
    if (e.repeat || guiaAberto()) return;
    const n = Number(e.key);
    if (!(n >= 1 && n <= 5)) return;
    if (ouvintesGesto.length) return notificarGesto(n, performance.now());
    executar(n);
  });
})();
