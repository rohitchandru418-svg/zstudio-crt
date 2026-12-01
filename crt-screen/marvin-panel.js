/* ============================================================
   Marvin — chat panel chunk.
   Loaded on first intent. Owns the CRT power-off, the panel,
   the streamed conversation and the session.
   ============================================================ */
(function () {
  if (window.__marvinPanel) return;

  var STORE = 'marvin.session.v2';
  var GREETING = "Hi. I'm Marvin. Tell me what you're trying to build \u2014 or what's slowing your team down.";
  var CHIPS = ['Start a project', 'Quotes take a week', 'Inbox is the queue', 'Reporting is manual'];
  var HUMAN_EMAIL = 'hello@minsky.in';
  /* set to a form endpoint that accepts JSON to capture leads server-side;
     left empty, the form hands off through the visitor's mail client */
  /* the lead API runs beside the site locally, and on its own Render
     service in production (a static site cannot run node) */
  var LEAD_ENDPOINT = /(^|\.)onrender\.com$/.test(location.hostname)
    ? 'https://minsky-leads.onrender.com/api/lead'
    : '/api/lead';

  /* the lead service sleeps when idle; wake it while the visitor answers,
     so the submit lands on a warm instance */
  var warmedAt = 0;
  function warmLeads() {
    if (!LEAD_ENDPOINT || Date.now() - warmedAt < 60000) return;
    warmedAt = Date.now();
    try {
      fetch(LEAD_ENDPOINT.replace(/\/api\/lead$/, '/healthz'), { mode: 'cors' }).catch(function () {});
    } catch (e) {}
  }
  var ENDPOINT = '/api/marvin';

  /* the landing page publishes which print is open and what is in the
     well; Marvin may use that, and nothing else, to open the conversation */
  function readContext() {
    var c = window.__minskyContext;
    if (!c) return null;
    return {
      project: c.project || null,
      lastProject: c.lastProject || null,
      kind: c.kind || null,
      year: c.year || null,
      about: !!c.about,
      blurb: c.blurb || null,
      slot: c.slot || null
    };
  }

  function greetingFor(ctx) {
    if (ctx && ctx.project && !ctx.about) {
      return 'You are reading ' + ctx.project + '. Want the short read on it, or shall we talk about what is slowing your team down?';
    }
    if (ctx && ctx.project && ctx.about) {
      return 'That is the studio in one card. Want to talk about what is slowing your team down?';
    }
    if (ctx && ctx.lastProject) {
      return 'Welcome back. You were reading ' + ctx.lastProject + '. Want to pick that up, or start somewhere else?';
    }
    return GREETING;
  }

  function chipsFor(ctx) {
    var list = CHIPS.slice();
    var proj = ctx && (ctx.project || ctx.lastProject);
    if (proj && !ctx.about) list.unshift('Tell me about ' + proj);
    if (ctx && ctx.slot && ctx.slot !== proj) list.push('What about ' + ctx.slot + '?');
    return list;
  }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  /* ----------------------------------------------------------
     session
     ---------------------------------------------------------- */
  var session = { messages: [], lit: false };

  function loadSession() {
    try {
      /* the v1 transcript was saved before the pane reset; drop it once */
      sessionStorage.removeItem('marvin.session.v1');
      var raw = sessionStorage.getItem(STORE);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (s && Array.isArray(s.messages)) session = s;
    } catch (e) {}
  }

  function saveSession() {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(session));
    } catch (e) {}
  }

  loadSession();

  /* ----------------------------------------------------------
     markup
     ---------------------------------------------------------- */
  var glow = el('div', 'mv-glow');
  glow.setAttribute('aria-hidden', 'true');
  var rim = el('div', 'mv-rim');
  rim.setAttribute('aria-hidden', 'true');

  var panel = el('div', 'mv-panel');

  /* ---- presence: the same character, at panel scale ---- */
  /* ---- two columns: Marvin stays on the left, the chat runs on the right ---- */
  var rail = el('div', 'mv-rail');
  var headId = el('div', 'mv-head__id');

  var face = el('span', 'mv-face');
  face.setAttribute('aria-hidden', 'true');
  var faceBody = el('span', 'marvin__body');
  faceBody.innerHTML = (window.__marvin && window.__marvin.face) ? window.__marvin.face() : '';
  face.appendChild(faceBody);

  var statusWord = el('span', 'mv-head__state', 'idle');
  headId.appendChild(face);
  headId.appendChild(el('span', 'mv-dot'));
  headId.appendChild(el('span', 'mv-head__name', 'Marvin'));
  headId.appendChild(statusWord);
  rail.appendChild(headId);

  rail.appendChild(el('p', 'mv-rail__hint',
    'Ask about a project, a workflow, or where the work gets stuck.'));
  var railMark = el('span', 'mv-rail__mark', 'Minsky');

  var channels = el('div', 'mv-channels');
  channels.setAttribute('role', 'tablist');
  channels.setAttribute('aria-label', 'Marvin channels');
  var chBtns = {};
  [{ n: 1, label: 'Talk' }, { n: 2, label: 'Work' }, { n: 3, label: 'Result' }].forEach(function (c) {
    var b = el('button', 'mv-ch');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', c.n === 1 ? 'true' : 'false');
    b.innerHTML = '<i>0' + c.n + '</i>' + c.label;
    b.disabled = c.n !== 1;
    b.addEventListener('click', function () { if (!b.disabled) setChannel(c.n, true); });
    chBtns[c.n] = b;
    channels.appendChild(b);
  });

  var bar = el('div', 'mv-bar');
  bar.appendChild(channels);
  var newChat = el('button', 'mv-newchat', 'New chat');
  newChat.type = 'button';
  newChat.setAttribute('aria-label', 'Start a new chat');
  newChat.addEventListener('click', function () { resetChat(); });
  bar.appendChild(newChat);

  /* a dedicated exit for touch, where the footer close is far */
  var headClose = el('button', 'mv-head__close');
  headClose.type = 'button';
  headClose.setAttribute('aria-label', 'Close the assistant');
  headClose.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  panel.appendChild(headClose);

  var main = el('div', 'mv-main');
  main.appendChild(bar);

  /* ---- stage: three channels, one tube ---- */
  var body = el('div', 'mv-body');

  var talk = el('div', 'mv-pane mv-pane--talk is-on');
  talk.setAttribute('data-pane', 'talk');
  var talkScroll = el('div', 'mv-pane__scroll');
  talk.appendChild(talkScroll);

  var work = el('div', 'mv-pane');
  work.setAttribute('data-pane', 'work');
  var workScroll = el('div', 'mv-pane__scroll');
  work.appendChild(workScroll);

  var result = el('div', 'mv-pane');
  result.setAttribute('data-pane', 'result');
  work.setAttribute('aria-hidden', 'true');
  result.setAttribute('aria-hidden', 'true');
  var resultScroll = el('div', 'mv-pane__scroll');
  result.appendChild(resultScroll);

  body.appendChild(talk);
  body.appendChild(work);
  body.appendChild(result);

  var greet = el('p', 'mv-greet');
  greet.id = 'mvTitle';
  var greetVis = el('span', null);
  greetVis.setAttribute('aria-hidden', 'true');
  var greetSr = el('span', 'mv-sr', GREETING);
  greet.appendChild(greetVis);
  greet.appendChild(greetSr);

  var log = el('div', 'mv-log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');
  log.setAttribute('aria-relevant', 'additions text');
  log.setAttribute('aria-busy', 'false');

  /* the thread is one block so it can sit against the input even when
     the greeting is hidden and the log is empty */
  var thread = el('div', 'mv-thread');
  thread.appendChild(greet);
  thread.appendChild(log);
  talkScroll.appendChild(thread);

  /* ---- the live line: what he is doing, right now ---- */
  var statusRow = el('div', 'mv-status');
  statusRow.setAttribute('title', 'Stop him');
  statusRow.setAttribute('role', 'status');
  statusRow.setAttribute('aria-live', 'polite');
  var statusText = el('span', 'mv-status__text', 'idle');
  var signal = el('span', 'mv-signal');
  signal.setAttribute('aria-label', 'confidence');
  for (var si = 0; si < 3; si++) signal.appendChild(el('i'));

  var skipBtn = el('button', 'mv-skip', 'Skip');
  skipBtn.type = 'button';
  skipBtn.hidden = true;
  skipBtn.setAttribute('aria-label', 'Skip to the result');
  skipBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (!busy) return;
    if (mind && mind.skip) mind.skip();
    setStatus('skipping to the result', 'work');
  });

  var statusEnd = el('span', 'mv-status__end');
  statusEnd.appendChild(skipBtn);
  statusEnd.appendChild(signal);
  var progressEl = el('span', 'mv-progress');
  progressEl.hidden = true;
  statusRow.appendChild(statusText);
  statusRow.appendChild(progressEl);
  statusRow.appendChild(statusEnd);

  /* ---- chips: rebuilt per turn ---- */
  var chips = el('div', 'mv-chips');

  function setChips(list) {
    chips.textContent = '';
    var items = list || CHIPS;
    items.forEach(function (label) {
      var b = el('button', 'mv-chip');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', function () { send(label); });
      chips.appendChild(b);
    });
    chips.classList.remove('is-gone');
    session.chips = items.slice();
    saveSession();
  }
  setChips(session.chips && session.chips.length ? session.chips : chipsFor(readContext()));

  var inputRow = el('div', 'mv-inputrow');
  var fld = el('div', 'mv-field');
  var measure = el('span', 'mv-measure');
  var input = el('input', 'mv-input');
  input.type = 'text';
  input.placeholder = 'Type a message...';
  input.setAttribute('aria-label', 'Your message to Marvin');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('spellcheck', 'false');
  var caret = el('span', 'mv-caret--input');
  caret.setAttribute('aria-hidden', 'true');
  fld.appendChild(measure);
  fld.appendChild(input);
  fld.appendChild(caret);
  fld.addEventListener('click', function () { input.focus(); });

  var micBtn = el('button', 'mv-mic');
  micBtn.type = 'button';
  micBtn.setAttribute('aria-label', 'Talk to Marvin');
  micBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';

  var sendBtn = el('button', 'mv-send', 'Send');
  sendBtn.type = 'button';

  inputRow.appendChild(fld);
  inputRow.appendChild(micBtn);
  inputRow.appendChild(sendBtn);

  var human = el('button', 'mv-rail__human', 'Talk to a human');
  human.type = 'button';
  human.addEventListener('click', function () { openLead(); });

  var voiceSel = el('select', 'mv-voice');
  voiceSel.setAttribute('aria-label', 'Marvin voice');
  var muteBtn = el('button', 'mv-mute');
  muteBtn.type = 'button';
  muteBtn.setAttribute('aria-pressed', 'false');
  muteBtn.setAttribute('aria-label', 'Mute Marvin');
  muteBtn.setAttribute('title', 'Mute Marvin');
  muteBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z"/><path class="mv-mute__wave" d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/><path class="mv-mute__slash" d="M4.5 4.5l15 15"/></svg>';
  inputRow.insertBefore(muteBtn, sendBtn);

  rail.appendChild(human);
  rail.appendChild(railMark);

  panel.appendChild(rail);
  panel.appendChild(main);
  main.appendChild(body);
  main.appendChild(statusRow);
  main.appendChild(inputRow);
  /* the prompts sit under the composer: the thread stays the only thing
     that scrolls, and a suggestion is never mistaken for an answer */
  main.appendChild(chips);

  var overlay = el('div', 'mv');
  overlay.id = 'mv';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'mvTitle');
  overlay.setAttribute('aria-hidden', 'true');
  var stage = el('div', 'mv-stage');
  stage.appendChild(glow);
  stage.appendChild(panel);
  stage.appendChild(rim);
  overlay.appendChild(stage);

  var line = el('div', 'mv-crtline');
  line.setAttribute('aria-hidden', 'true');
  document.body.appendChild(line);
  /* the chat lives inside the tube, not in a floating sheet over it */
  (document.getElementById('crtScreen') || document.body).appendChild(overlay);

  /* ----------------------------------------------------------
     --pulse, exactly as oryzo drives theirs:
       pulse   = saturate(pulse + dt * .5)          (0 → 1 on open)
       breath  = .5 + .25 * (sin(.25 * t * 2π) + 1) (4 s cycle)
       value   = pulse * breath
     ---------------------------------------------------------- */
  var pulseRatio = 0;
  var pulseRaf = 0;
  var pulseLast = 0;
  var pulseT0 = 0;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---- the rail face mirrors the conversation on the right ---- */
  var railEyes = faceBody ? faceBody.querySelector('.marvin__eyes') : null;
  var railEyesTrack = railEyes ? railEyes.parentNode : null;
  var railEmoteTimer = 0;

  function railEmote(name, ms) {
    if (!faceBody) return;
    clearTimeout(railEmoteTimer);
    faceBody.setAttribute('data-emote', name || '');
    if (name) {
      railEmoteTimer = setTimeout(function () {
        faceBody.setAttribute('data-emote', '');
      }, ms || 1400);
    }
  }

  if (!reduceMQ.matches) {
    var railRaf = 0, rmx = 0, rmy = 0;
    window.addEventListener('pointermove', function (e) {
      rmx = e.clientX; rmy = e.clientY;
      if (!railRaf) railRaf = requestAnimationFrame(function () {
        railRaf = 0;
        if (!railEyesTrack) return;
        var r = face.getBoundingClientRect();
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = rmx - cx, dy = rmy - cy, d = Math.hypot(dx, dy) || 1;
        var reach = Math.min(d / 240, 1) * 2.2;
        railEyesTrack.style.transform =
          'translate(' + (dx / d * reach).toFixed(2) + 'px,' + (dy / d * reach).toFixed(2) + 'px)';
      });
    }, { passive: true });

    (function railBlink() {
      setTimeout(function () {
        if (!document.hidden && railEyes) {
          railEyes.animate(
            [{ transform: 'scaleY(1)' }, { transform: 'scaleY(.08)' }, { transform: 'scaleY(1)' }],
            { duration: 150, easing: 'cubic-bezier(.4,0,.6,1)' }
          );
        }
        railBlink();
      }, 3200 + Math.random() * 2200);
    })();
  }

  function pulseFrame(now) {
    var dt = Math.min(0.05, (now - pulseLast) / 1000);
    pulseLast = now;
    pulseRatio = Math.min(1, pulseRatio + dt * 0.5);

    var t = (now - pulseT0) / 1000;
    var v = pulseRatio * (0.5 + 0.25 * (Math.sin(0.25 * t * Math.PI * 2) + 1));
    overlay.style.setProperty('--pulse', v.toFixed(4));
    pulseRaf = requestAnimationFrame(pulseFrame);
  }

  function pulseStart() {
    pulseCancel();
    pulseT0 = pulseLast = performance.now();
    if (reduceMQ.matches) {
      overlay.style.setProperty('--pulse', '0.75');
      return;
    }
    pulseRaf = requestAnimationFrame(pulseFrame);
  }

  function pulseCancel() {
    if (pulseRaf) { cancelAnimationFrame(pulseRaf); pulseRaf = 0; }
  }

  var isOpen = false;
  var busy = false;
  var trigger = null;
  var dock = null;
  var lastFocus = null;

  /* ----------------------------------------------------------
     the CRT
     ---------------------------------------------------------- */
  function crt() { return document.getElementById('crtContent'); }

  function setChatLayer(on) {
    var set = document.getElementById('crt');
    if (set) set.classList.toggle('is-chat', on);
  }

  function powerOff() {
    var c = crt();
    if (!c) return Promise.resolve();
    if (reduce) {
      c.style.opacity = '0';
      return Promise.resolve();
    }
    return new Promise(function (done) {
      var a = c.animate([
        { transform: 'scale(1,1)', filter: 'brightness(1)', opacity: 1 },
        { transform: 'scale(1,.006)', filter: 'brightness(2.6)', opacity: 1, offset: .42 },
        { transform: 'scale(.008,.006)', filter: 'brightness(3)', opacity: 1, offset: .74 },
        { transform: 'scale(.008,.006)', filter: 'brightness(3)', opacity: 0, offset: 1 }
      ], { duration: 680, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });

      line.animate([
        { opacity: 0, transform: 'translate(-50%,-50%) scaleX(.12)' },
        { opacity: 1, transform: 'translate(-50%,-50%) scaleX(1)', offset: .44 },
        { opacity: 1, transform: 'translate(-50%,-50%) scaleX(.08)', offset: .8 },
        { opacity: 0, transform: 'translate(-50%,-50%) scaleX(0)', offset: 1 }
      ], { duration: 680, easing: 'linear', fill: 'forwards' });

      a.onfinish = function () { done(); };
    });
  }

  function powerOn() {
    var c = crt();
    if (!c) return;
    if (reduce) { c.style.opacity = ''; return; }
    c.animate([
      { transform: 'scale(.008,.006)', opacity: 0, filter: 'brightness(3)' },
      { transform: 'scale(1,.006)', opacity: 1, filter: 'brightness(2.4)', offset: .5 },
      { transform: 'scale(1,1)', opacity: 1, filter: 'brightness(1)', offset: 1 }
    ], { duration: 640, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'forwards' }).onfinish = function () {
      c.style.opacity = '';
      /* release both fills so the page is left with no transform of its own */
      if (c.getAnimations) c.getAnimations().forEach(function (a) { a.cancel(); });
    };
  }

  function panelOn() {
    if (reduce) return;
    panel.animate([
      { transform: 'scaleY(.015)', opacity: 0 },
      { transform: 'scaleY(.015)', opacity: .9, offset: .16 },
      { transform: 'scaleY(.015)', opacity: .25, offset: .26 },
      { transform: 'scaleY(.5)', opacity: .9, offset: .55 },
      { transform: 'scaleY(1)', opacity: 1, offset: 1 }
    ], { duration: 540, easing: 'cubic-bezier(.2,.9,.2,1)' });
  }

  /* ----------------------------------------------------------
     typing
     ---------------------------------------------------------- */
  /* time-based, not tick-based: a throttled timer still lands the
     right character count, so a backgrounded tab catches up instead
     of crawling one character per second */
  function typeInto(node, text, speed) {
    return new Promise(function (done) {
      if (reduce || !(speed > 0)) { node.textContent = text; done(); return; }
      var t0 = performance.now();
      var shown = -1;
      (function step() {
        if (!isOpen) { node.textContent = text; done(); return; }
        var want = Math.min(text.length, Math.floor((performance.now() - t0) / speed));
        if (want !== shown) {
          shown = want;
          node.textContent = text.slice(0, want);
        }
        if (want >= text.length) { done(); return; }
        setTimeout(step, 16);
      })();
    });
  }

  /* responses arrive as finished blocks that lift in one after another.
     Typing character by character reflowed the paragraph on every word and
     then snapped to the final markup; this keeps the structure stable. */
  function revealInto(node, text, speed) {
    return new Promise(function (done) {
      paint(node, text);
      var blocks = Array.prototype.filter.call(node.children, function (b) {
        return b.tagName !== 'BR';
      });
      if (reduce || !(speed > 0) || !blocks.length) { done(); return; }

      var dur = 280;
      var step = Math.min(90, 380 / blocks.length);
      blocks.forEach(function (b, i) {
        b.style.opacity = '0';
        b.style.transform = 'translateY(7px)';
        b.style.transition =
          'opacity ' + dur + 'ms ease ' + (i * step) + 'ms,' +
          'transform ' + dur + 'ms cubic-bezier(.2,.7,.2,1) ' + (i * step) + 'ms';
      });
      node.offsetWidth;
      blocks.forEach(function (b) {
        b.style.opacity = '1';
        b.style.transform = 'none';
      });
      setTimeout(done, dur + step * (blocks.length - 1) + 30);
    });
  }

  /* ----------------------------------------------------------
     the block caret in the input
     ---------------------------------------------------------- */
  function placeCaret() {
    var v = input.value;
    var pos = input.selectionStart == null ? v.length : input.selectionStart;
    measure.textContent = v.slice(0, pos);
    caret.style.transform = 'translate(' + measure.offsetWidth + 'px,-50%)';
    caret.style.visibility = v.length ? 'visible' : 'hidden';
  }

  input.addEventListener('input', placeCaret);
  input.addEventListener('input', function () { if (!busy) railEmote('focus', 1100); });
  input.addEventListener('keyup', placeCaret);
  input.addEventListener('click', placeCaret);
  input.addEventListener('focus', placeCaret);
  input.addEventListener('select', placeCaret);

  /* ----------------------------------------------------------
     open / close
     ---------------------------------------------------------- */
  function renderHistory() {
    log.textContent = '';
    session.messages.forEach(function (m) {
      addLine(m.role, m.text, true);
    });
    scrollEnd();
  }

  function open(opts) {
    if (isOpen) {
      if (opts && opts.intent === 'brief') startBrief();
      return;
    }
    isOpen = true;
    stopTune();
    dock = opts && opts.dock;
    trigger = opts && opts.trigger;
    lastFocus = document.activeElement;

    /* the panel is a walk-up conversation: every open starts clean, so a
       half-finished run or a stale transcript can never come back */
    session.messages = [];
    session.pendingAsk = false;
    session.art = null;
    setChatLayer(true);
    if (dock) dock.classList.add('is-away');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
    document.documentElement.classList.add('mv-lock');

    powerOff().then(function () {
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      panelOn();

      pulseStart();

      if (session.messages.length) {
        greet.style.display = 'none';
        renderHistory();
        setChips(chipsFor(readContext()));
        if (session.art) {
          showArtefact(session.art);
          chBtns[3].disabled = false;
          setStatus('', '');
        }
      } else if (session.greeted) {
        var g2 = greetingFor(readContext());
        greetVis.textContent = g2;
        greetSr.textContent = g2;
        setChips(chipsFor(readContext()));
      } else {
        session.greeted = true;
        var ctx = readContext();
        var g = greetingFor(ctx);
        setChips(chipsFor(ctx));
        typeInto(greetVis, g, 28).then(function () {
          greetSr.textContent = g;
          saveSession();
        });
      }

      var shared = sharedArtefact();
      if (shared) {
        greet.style.display = 'none';
        if (!log.children.length) {
          addLine('marvin', 'This is the brief you were sent. Ask me anything about it.', true);
        }
        showArtefact(shared);
        chBtns[3].disabled = false;
        setChannel(3, true);
        setStatus('shared brief', 'ready');
      }

      setTimeout(function () {
        input.focus({ preventScroll: true });
        placeCaret();
      }, reduce ? 40 : 220);

      /* the mind is a second chunk: the panel works without it */
      loadMind().then(function (m) {
        mind = m;
        m.attach(mindApi);
        syncVoice();
        if (opts && opts.intent === 'brief') {
          setTimeout(function () { startBrief(); }, reduce ? 80 : 600);
        }
        /* ?reel=1 plays one full mission, for reviewing the experience */
        if (/[?&]reel=1/.test(location.search)) {
          session.messages = [];
          session.greeted = true;
          saveSession();
          artefactClear();
          setChips();
          log.textContent = '';
          greet.style.display = 'none';
          var demo = new URLSearchParams(location.search).get('say') ||
            'Our quotes take about a week to go out.';
          setTimeout(function () { send(demo); }, 900);
        }
      }).catch(function (err) {
        if (window.console && console.info) {
          console.info('[marvin] ' + err.message + ' — keeping the scripted responder');
        }
      });
    });
  }

  function close() {
    if (!isOpen) return;
    stopTune();
    isOpen = false;
    if (mind) mind.cancel();
    turnId += 1;
    busy = false;
    sendBtn.disabled = false;
    log.setAttribute('aria-busy', 'false');
    skipBtn.hidden = true;
    overlay.classList.remove('is-thinking');
    session = { messages: [], lit: false, greeted: true };
    log.textContent = '';
    greet.style.display = '';
    greetVis.textContent = '';
    greetSr.textContent = '';
    traceReset();
    artefactClear();
    chBtns[2].disabled = true;
    chBtns[3].disabled = true;
    chBtns[1].setAttribute('aria-selected', 'true');
    chBtns[2].setAttribute('aria-selected', 'false');
    chBtns[3].setAttribute('aria-selected', 'false');
    channelNow = 1;
    shownPane = talk;
    visiblePane = talk;
    showPane(talk);
    saveSession();

    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    pulseCancel();

    setTimeout(function () {
      setChatLayer(false);
      if (dock) dock.classList.remove('is-away');
      if (trigger) {
        trigger.setAttribute('aria-expanded', 'false');
        trigger.focus({ preventScroll: true });
      }
      document.documentElement.classList.remove('mv-lock');
      powerOn();
    }, reduce ? 0 : 300);
  }

  /* focus stays inside the panel */
  overlay.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var f = overlay.querySelectorAll('button, [href], input, [tabindex]:not([tabindex="-1"])');
    var list = Array.prototype.filter.call(f, function (n) {
      return !n.disabled && n.offsetParent !== null;
    });
    if (!list.length) return;
    var first = list[0];
    var last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      close();
    }
  });

  headClose.addEventListener('click', close);

  /* ----------------------------------------------------------
     the log
     ---------------------------------------------------------- */
  function scrollEnd() {
    talkScroll.scrollTop = talkScroll.scrollHeight;
  }

  function addLine(role, text, instant) {
    var p = el('div', 'mv-line mv-line--' + role);
    var vis = el('span', null);
    var sr = el('span', 'mv-sr');
    vis.setAttribute('aria-hidden', 'true');
    if (instant) {
      paint(vis, text);
      sr.textContent = text.replace(/\*\*/g, '');
    }
    p.appendChild(vis);
    p.appendChild(sr);
    log.appendChild(p);
    if (!instant) scrollEnd();
    return { node: p, vis: vis, sr: sr };
  }

  /* a very small markdown-ish renderer: paragraphs, bullets, bold */
  function paint(node, text) {
    node.textContent = '';
    var blocks = text.split(/\n{2,}/);

    blocks.forEach(function (block) {
      var lines = block.split('\n');
      var ul = null;
      var run = [];

      function flush() {
        if (!run.length) return;
        var s = el('p');
        s.innerHTML = run.map(inline).join('<br>');
        node.appendChild(s);
        run = [];
      }

      lines.forEach(function (l) {
        if (/^\s*[-*]\s+/.test(l)) {
          flush();
          if (!ul) { ul = el('ul'); node.appendChild(ul); }
          var li = el('li');
          li.innerHTML = inline(l.replace(/^\s*[-*]\s+/, ''));
          ul.appendChild(li);
        } else {
          ul = null;
          run.push(l);
        }
      });

      flush();
    });
  }

  function inline(s) {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }

  /* ----------------------------------------------------------
     the stage — channels, the live line, the trace, the artefact
     ---------------------------------------------------------- */
  var channelNow = 1;
  var pinned = false;
  var portraitTimer = 0;
  var mind = null;
  var shownPane = talk;
  var visiblePane = talk;
  var tuneToken = 0;
  var tuneAnims = [];

  function paneFor(n) { return n === 2 ? work : n === 3 ? result : talk; }

  function showPane(p) {
    visiblePane = p;
    [talk, work, result].forEach(function (x) {
      x.classList.toggle('is-on', x === p);
      x.setAttribute('aria-hidden', x === p ? 'false' : 'true');
    });
  }

  function stopTune() {
    tuneToken += 1;
    tuneAnims.forEach(function (a) { try { a.cancel(); } catch (e) {} });
    tuneAnims = [];
    body.style.opacity = '';
    showPane(visiblePane);
  }

  /* one clean dissolve: the glass dims, the pane swaps behind the dark,
     then it comes back up — the two panes never show at the same time */
  function setChannel(n, manual) {
    if (manual && n === 1) pinned = true;
    if (n === channelNow && !manual) return;
    channelNow = n;
    var next = paneFor(n);

    Object.keys(chBtns).forEach(function (k) {
      chBtns[k].setAttribute('aria-selected', +k === n ? 'true' : 'false');
    });
    if (chBtns[n]) chBtns[n].disabled = false;

    if (next === visiblePane && next === shownPane) return;

    stopTune();
    var token = tuneToken;
    shownPane = next;

    if (n === 2) workScroll.scrollTop = workScroll.scrollHeight;

    if (reduce || !body.animate) { showPane(next); return; }

    var out = body.animate([
      { opacity: 1 },
      { opacity: 0 }
    ], { duration: 120, easing: 'ease-out', fill: 'forwards' });
    tuneAnims = [out];

    out.finished.then(function () {
      if (token !== tuneToken) return;
      out.cancel();               /* drop the forwards fill or the body stays dark */
      showPane(next);
      var inAnim = body.animate([
        { opacity: 0 },
        { opacity: 1 }
      ], { duration: 200, easing: 'cubic-bezier(.2, .7, .2, 1)' });
      tuneAnims = [inAnim];
      inAnim.finished.then(function () {
        if (token !== tuneToken) return;
        body.style.opacity = '';
        inAnim.cancel();
      }).catch(function () {});
    }).catch(function () {});
  }

  function setStatus(text, tone) {
    statusText.textContent = text;
    statusRow.dataset.tone = tone || '';
    statusWord.textContent = tone === 'work' ? 'working'
      : tone === 'ask' ? 'asking'
      : tone === 'done' ? 'done'
      : tone === 'ready' ? 'ready' : 'idle';
    if (skipBtn) skipBtn.hidden = !(busy && mind && mind.skip && tone === 'work');
    if (progressEl && (tone === 'done' || tone === 'idle')) progressEl.hidden = true;
    overlay.classList.toggle('is-thinking', tone === 'work' || tone === 'ask');
    if (faceBody) {
      clearTimeout(railEmoteTimer);
      if (tone === 'work') faceBody.setAttribute('data-emote', 'think');
      else if (tone === 'ask') faceBody.setAttribute('data-emote', 'ask');
      else if (tone === 'done') {
        faceBody.setAttribute('data-emote', 'happy');
        railEmoteTimer = setTimeout(function () { faceBody.setAttribute('data-emote', ''); }, 1600);
      } else faceBody.setAttribute('data-emote', '');
    }
  }

  function setProgress(done, total) {
    if (!total || total < 2) { progressEl.hidden = true; progressEl.textContent = ''; return; }
    var pct = Math.min(100, Math.round(done / Math.max(total, done) * 100));
    progressEl.textContent = 'requirements ' + pct + '% clear';
    progressEl.hidden = false;
  }

  function setSignal(level, note) {
    signal.dataset.level = level || '';
    signal.title = note || '';
    signal.setAttribute('aria-label', 'confidence: ' + (level || 'unknown') + (note ? ', ' + note : ''));
  }

  function portrait(name, ms) {
    faceBody.setAttribute('data-emote', name || '');
    clearTimeout(portraitTimer);
    if (name && ms) {
      portraitTimer = setTimeout(function () {
        if (faceBody.getAttribute('data-emote') === name) faceBody.setAttribute('data-emote', '');
      }, ms);
    }
  }

  var voiceEl = null;
  var WAVE_FREQ = { ah: 1, ee: 1.55, oh: .68, oo: .6, mm: .3, fv: 1.35, nn: .9 };
  var waveSeed = Math.random() * 6.283;

  /* the voice line is rebuilt from the speech level every frame: a few
     harmonics with an envelope that dies at the edges of the glass */
  function voiceD(level, shape, t) {
    var x0 = 20.5, x1 = 67.5, y = 57.2, n = 22;
    var f = WAVE_FREQ[shape] || 1;
    var amp = level * 6.2;
    var out = '';
    for (var i = 0; i <= n; i += 1) {
      var p = i / n;
      var env = Math.sin(Math.PI * p);
      env = env * env * (3 - 2 * env);
      var ph = t * 9.4 * f + p * Math.PI * 5 * f + waveSeed;
      var v = Math.sin(ph) * .62 + Math.sin(ph * 2.23 + 1.7) * .24 + Math.sin(ph * .53 + .4) * .14;
      out += (i ? 'L' : 'M') + (x0 + (x1 - x0) * p).toFixed(2) + ' ' + (y - v * amp * env).toFixed(2);
    }
    return out;
  }

  function mouth(v, shape) {
    if (!voiceEl) voiceEl = faceBody.querySelector('.m-voice');
    var e = Math.max(0, Math.min(1, v || 0));
    if (voiceEl) {
      voiceEl.setAttribute('d', e > 0.015
        ? voiceD(e, shape, performance.now() / 1000)
        : 'M20.5 57.2L67.5 57.2');
    }
    panel.style.setProperty('--voice', e.toFixed(3));
  }

  function speaking(on) {
    panel.classList.toggle('is-speaking', !!on);
    if (on) {
      faceBody.setAttribute('data-emote', 'speak');
      return;
    }
    if (faceBody.getAttribute('data-emote') === 'speak') faceBody.setAttribute('data-emote', '');
    panel.style.setProperty('--voice', '0');
    if (voiceEl) voiceEl.setAttribute('d', 'M20.5 57.2L67.5 57.2');
  }

  /* ---- the trace ---- */
  var traceEl = null;
  var traceSecs = {};
  var planEls = [];
  var srcCount = 0;
  var rejCount = 0;

  function traceReset() {
    workScroll.textContent = '';
    traceEl = el('div', 'tr');
    workScroll.appendChild(traceEl);
    traceSecs = {};
    planEls = [];
    srcCount = 0;
    rejCount = 0;
  }

  function traceSec(key, title, extra) {
    if (traceSecs[key]) return traceSecs[key];
    var s = el('section', 'tr__sec');
    s.setAttribute('data-key', key);
    var h = el('h4', 'tr__h');
    h.appendChild(document.createTextNode(title));
    if (extra) {
      var sp = el('span', 'tr__h-meta');
      sp.textContent = extra;
      h.appendChild(sp);
    }
    s.appendChild(h);
    traceEl.appendChild(s);
    requestAnimationFrame(function () { s.classList.add('is-in'); });
    traceSecs[key] = s;
    return s;
  }

  var trace = {
    reset: traceReset,
    intent: function (text) {
      var s = traceSec('intent', 'Intent');
      var p = el('p', 'tr__intent');
      p.textContent = text;
      s.appendChild(p);
    },
    plan: function (list) {
      var s = traceSec('plan', 'Plan', list.length + ' steps');
      var ol = el('ol', 'tr__plan');
      list.forEach(function (label, i) {
        var li = el('li', 'stp');
        li.setAttribute('data-state', 'todo');
        var n = el('span', 'stp__n');
        n.textContent = ('0' + (i + 1)).slice(-2);
        var l = el('span', 'stp__l');
        l.textContent = label;
        var g = el('span', 'stp__s', '\u00b7');
        li.appendChild(n); li.appendChild(l); li.appendChild(g);
        ol.appendChild(li);
        planEls.push(li);
      });
      s.appendChild(ol);
    },
    step: function (i, state) {
      var li = planEls[i];
      if (!li) return;
      li.setAttribute('data-state', state);
      li.querySelector('.stp__s').textContent = state === 'done' ? '\u2713' : '\u203a';
    },
    source: function (src, i) {
      var s = traceSec('sources', 'Sources');
      srcCount++;
      if (src.verdict === 'rejected') rejCount++;
      var meta = s.querySelector('.tr__h-meta');
      if (meta) meta.textContent = srcCount + ' read' + (rejCount ? ' \u00b7 ' + rejCount + ' rejected' : '');

      var d = el('details', 'src');
      d.setAttribute('data-verdict', src.verdict);
      var sum = el('summary', 'src__sum');
      var dom = el('span', 'src__d');
      dom.textContent = src.domain + (src.date ? ' \u00b7 ' + src.date : '');
      var v = el('span', 'src__v'); v.textContent = src.verdict === 'rejected' ? 'rejected' : 'used';
      var t = el('span', 'src__t'); t.textContent = src.title;
      sum.appendChild(dom); sum.appendChild(t); sum.appendChild(v);
      d.appendChild(sum);

      var bodyEl = el('div', 'src__body');
      var ex = el('p', 'src__x'); ex.textContent = src.excerpt;
      bodyEl.appendChild(ex);
      if (src.why) {
        var why = el('p', 'src__why');
        why.textContent = 'Dropped: ' + src.why;
        bodyEl.appendChild(why);
      }
      d.appendChild(bodyEl);
      s.appendChild(d);
      if (i === 0) d.open = false;
    },
    note: function (text) {
      var s = traceSec('sources', 'Sources');
      var n = s.querySelector('.tr__note');
      if (!n) { n = el('p', 'tr__note'); s.appendChild(n); }
      n.textContent = text;
    },
    check: function (c, i) {
      var s = traceSec('checks', 'Checks');
      var ul = s.querySelector('.tr__checks');
      if (!ul) { ul = el('ul', 'tr__checks'); s.appendChild(ul); }
      var li = el('li', 'chk');
      li.setAttribute('data-ok', c.ok ? '1' : '0');
      var g = el('span', 'chk__g', c.ok ? '\u2713' : '!');
      var l = el('span', 'chk__l');
      l.textContent = c.label;
      li.appendChild(g); li.appendChild(l);
      if (c.note) {
        var em = el('em', 'chk__n');
        em.textContent = c.note;
        li.appendChild(em);
      }
      ul.appendChild(li);
    },
    gaps: function (list) {
      var s = traceSec('gaps', 'What I still do not know');
      var ul = el('ul', 'tr__gaps');
      list.forEach(function (g) {
        var li = el('li');
        li.textContent = g;
        ul.appendChild(li);
      });
      s.appendChild(ul);
    },
    assumption: function (text) {
      var p = el('p', 'tr__assume');
      var b = el('b', null, 'Assumption');
      p.appendChild(b);
      p.appendChild(document.createTextNode(' ' + text));
      traceEl.appendChild(p);
    },
    revise: function (text) {
      /* after a reload the trace has not been built yet */
      if (!traceEl) traceReset();
      var p = el('p', 'tr__revise');
      var b = el('b', null, 'You asked');
      p.appendChild(b);
      p.appendChild(document.createTextNode(' \u201c' + text + '\u201d \u2014 reopening the plan'));
      traceEl.appendChild(p);
      workScroll.scrollTop = workScroll.scrollHeight;
    }
  };

  /* ---- the artefact ---- */
  function b64encode(str) {
    return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64decode(str) {
    var b = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    return decodeURIComponent(escape(atob(b)));
  }
  function encodeArtefact(a) {
    try { return b64encode(JSON.stringify(a)); } catch (e) { return ''; }
  }
  function sharedArtefact() {
    try {
      var m = new URLSearchParams(location.hash.replace(/^#/, '')).get('m');
      if (!m) return null;
      var a = JSON.parse(b64decode(m));
      return a && a.title ? a : null;
    } catch (e) { return null; }
  }

  /* print the artefact alone, on white, without the CRT around it */
  function printProposal() {
    var host = document.getElementById('mvPrint');
    if (!host) { host = el('div'); host.id = 'mvPrint'; document.body.appendChild(host); }
    host.textContent = '';
    var head = el('header', 'mpp__head');
    head.appendChild(el('p', 'mpp__brand', 'Minsky'));
    head.appendChild(el('p', 'mpp__meta', 'Project brief \u00b7 ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })));
    host.appendChild(head);
    var src = resultScroll.querySelector('.ar');
    if (src) {
      var clone = src.cloneNode(true);
      var drop = clone.querySelectorAll('.ar__lead, .ar__act, .ar__print');
      for (var i = 0; i < drop.length; i++) drop[i].parentNode.removeChild(drop[i]);
      host.appendChild(clone);
    }
    host.appendChild(el('p', 'mpp__foot', 'Minsky \u00b7 hello@minsky.in \u00b7 minsky.in'));
    window.print();
  }

  function toMarkdown(a) {
    var out = ['# ' + a.title, '', a.verdict, ''];
    if (a.estimate) {
      out.push('## Estimate', '');
      out.push(weeksText(a.estimate.weeks) + ' \u00b7 ' + a.estimate.confidence + ' confidence');
      out.push('');
      out.push('- Team: ' + a.estimate.team);
      out.push('- Cost: ' + money(a.estimate.cost));
      out.push('- Depends on: ' + a.estimate.depends.join('; '));
      out.push('');
    }
    if (a.options && a.options.length) {
      out.push('## Three ways', '');
      out.push('| Option | Weeks | Cost |');
      out.push('|---|---|---|');
      a.options.forEach(function (o) {
        out.push('| ' + o.name + ' | ' + weeksText(o.weeks) + ' | ' + money(o.cost) + ' |');
      });
      out.push('');
    }
    if (a.fit) {
      out.push('## Fit', '', a.fit.say);
      if (a.fit.body) out.push('', a.fit.body);
      out.push('');
    }
    if (a.roi) {
      out.push('## Payback', '');
      out.push('About ' + a.roi.saved + ' hours a week saved; pays for itself in roughly ' +
        a.roi.payback[0] + '\u2013' + a.roi.payback[1] + ' months.');
      out.push('');
    }
    if (a.assumptions && a.assumptions.length) {
      out.push('## Assumptions', '');
      a.assumptions.forEach(function (x) { out.push('- ' + x); });
      out.push('');
    }
    (a.sections || []).forEach(function (s) {
      out.push('## ' + s.h, '');
      if (s.kind === 'steps') {
        s.items.forEach(function (it, i) {
          out.push((i + 1) + '. **' + it.t + '** — ' + it.d + (it.owner ? ' _(' + it.owner + ', ' + it.effort + ')_' : ''));
        });
      } else if (s.kind === 'table') {
        out.push('| ' + s.head.join(' | ') + ' |');
        out.push('|' + s.head.map(function () { return '---'; }).join('|') + '|');
        s.rows.forEach(function (r) { out.push('| ' + r.join(' | ') + ' |'); });
      } else if (s.body) {
        out.push(s.body);
      }
      out.push('');
    });
    if (a.scope) {
      out.push('## Scope', '');
      out.push('- Must: ' + a.scope.must.join('; '));
      out.push('- Nice: ' + a.scope.nice.join('; '));
      out.push('- Later: ' + a.scope.later.join('; '));
      out.push('');
    }
    if (a.timeline && a.timeline.length) {
      out.push('## Timeline', '');
      a.timeline.forEach(function (p) { out.push('- ' + p.label + ': ' + p.title); });
      out.push('');
    }
    if (a.gaps && a.gaps.length) {
      out.push('## Open', '');
      a.gaps.forEach(function (g) { out.push('- ' + g); });
      out.push('');
    }
    out.push('— Marvin, Minsky');
    return out.join('\n');
  }

  /* ---- conversion: a brief the visitor can send to a human ---- */
  function saveLead(lead) {
    try {
      var raw = localStorage.getItem('marvin.leads.v1');
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) arr = [];
      arr.unshift(lead);
      localStorage.setItem('marvin.leads.v1', JSON.stringify(arr.slice(0, 20)));
    } catch (e) {}
  }

  function leadText(lead) {
    return [
      'Name: ' + lead.name,
      'Email: ' + lead.email,
      'Company: ' + (lead.company || '\u2014'),
      'Timeline: ' + lead.timeline,
      'Next step: ' + lead.next,
      '',
      lead.message,
      '',
      '---',
      lead.brief
    ].join('\n');
  }

  function leadMailto(lead) {
    return 'mailto:' + HUMAN_EMAIL + '?subject=' +
      encodeURIComponent('Project brief \u2014 ' + (lead.company || lead.name)) +
      '&body=' + encodeURIComponent(leadText(lead).slice(0, 6000));
  }

  function fireLead(lead, sent) {
    try { window.dispatchEvent(new CustomEvent('marvin:lead', { detail: lead })); } catch (e) {}
    if (window.dataLayer) window.dataLayer.push({ event: 'marvin_lead', sent: !!sent, timeline: lead.timeline, next: lead.next });
  }

  function buildLeadBlock(a) {
    var sec = el('section', 'ar__lead');
    var head = el('div', 'ar__lead__head');
    head.appendChild(el('p', 'ar__lead__kicker', 'Next step'));
    head.appendChild(el('h4', 'ar__lead__title', 'Send this brief to Minsky'));
    sec.appendChild(head);
    sec.appendChild(el('p', 'ar__lead__intro', 'Leave a way to reply. We will read it and come back with the one thing we would check first.'));

    var form = el('form', 'lead-form');
    form.noValidate = true;

    var AUTOCOMPLETE = { name: 'name', email: 'email', company: 'organization' };

    function field(labelText, name, type, placeholder, required) {
      var label = el('label', 'lead-field');
      label.appendChild(el('span', 'lead-field__label', labelText + (required ? ' *' : '')));
      var input = el('input', 'lead-field__input');
      input.type = type; input.name = name; input.placeholder = placeholder || '';
      input.autocomplete = AUTOCOMPLETE[name] || 'off';
      if (required) input.required = true;
      label.appendChild(input);
      return { wrap: label, input: input };
    }

    var nameF = field('Your name', 'name', 'text', 'Ada Lovelace', true);
    var emailF = field('Work email', 'email', 'email', 'you@company.com', true);
    var row1 = el('div', 'lead-row');
    row1.appendChild(nameF.wrap); row1.appendChild(emailF.wrap);
    form.appendChild(row1);

    var companyF = field('Company', 'company', 'text', 'Optional');
    form.appendChild(companyF.wrap);

    var msgWrap = el('label', 'lead-field');
    msgWrap.appendChild(el('span', 'lead-field__label', 'What should we look at first?'));
    var msg = el('textarea', 'lead-field__input lead-field__textarea');
    msg.name = 'message';
    msg.rows = 3;
    msg.autocomplete = 'off';
    msg.value = 'I want to talk about ' + a.title + '.';
    msgWrap.appendChild(msg);
    form.appendChild(msgWrap);

    function select(labelText, options) {
      var wrap = el('label', 'lead-field');
      wrap.appendChild(el('span', 'lead-field__label', labelText));
      var sel = el('select', 'lead-field__input');
      options.forEach(function (o) { var op = el('option', null, o); op.value = o; sel.appendChild(op); });
      wrap.appendChild(sel);
      return { wrap: wrap, input: sel };
    }

    var whenF = select('Timeline', ['This month', 'This quarter', 'Just exploring']);
    var nextF = select('Next step', ['Email me', '20-minute call']);
    var row2 = el('div', 'lead-row');
    row2.appendChild(whenF.wrap); row2.appendChild(nextF.wrap);
    form.appendChild(row2);

    var consent = el('label', 'lead-consent');
    var cb = el('input');
    cb.type = 'checkbox'; cb.name = 'consent';
    consent.appendChild(cb);
    consent.appendChild(el('span', null, 'Minsky can reply to this email about the brief.'));
    form.appendChild(consent);

    var submit = el('button', 'ar__btn ar__btn--primary lead-submit', 'Send brief');
    submit.type = 'submit';
    var err = el('p', 'lead-error');
    err.hidden = true;
    var actions = el('div', 'lead-actions');
    actions.appendChild(submit);
    actions.appendChild(err);
    form.appendChild(actions);
    sec.appendChild(form);

    var success = el('div', 'lead-success');
    success.hidden = true;
    sec.appendChild(success);

    function fail(text) {
      err.textContent = text;
      err.hidden = false;
      submit.disabled = false;
      submit.textContent = 'Send brief';
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      err.hidden = true;
      var lead = {
        id: 'lead_' + Date.now().toString(36),
        name: nameF.input.value.trim(),
        email: emailF.input.value.trim(),
        company: companyF.input.value.trim(),
        message: msg.value.trim(),
        timeline: whenF.input.value,
        next: nextF.input.value,
        brief: toMarkdown(a),
        page: readContext(),
        ts: new Date().toISOString()
      };
      if (!lead.name) return fail('Please add your name.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(lead.email)) return fail('That email does not look right.');
      if (!cb.checked) return fail('Please confirm we can reply by email.');

      submit.disabled = true;
      submit.textContent = 'Sending\u2026';
      saveLead(lead);

      function finish(sent) {
        form.hidden = true;
        success.hidden = false;
        success.textContent = '';
        success.appendChild(el('h4', null, sent ? 'Brief sent' : 'Brief ready'));
        success.appendChild(el('p', 'lead-success__text', sent
          ? 'Minsky has the brief. We will reply by email.'
          : 'Open the email draft to send it, or copy the brief into your own mail.'));
        var mail = el('a', 'ar__btn ar__btn--primary', 'Open email draft');
        mail.href = leadMailto(lead);
        var copy = el('button', 'ar__btn', 'Copy brief');
        copy.type = 'button';
        copy.addEventListener('click', function () {
          var md = leadText(lead);
          var done = function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy brief'; }, 1600); };
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(md).then(done, done);
          else done();
        });
        var acts = el('div', 'lead-success__act');
        acts.appendChild(mail);
        acts.appendChild(copy);
        success.appendChild(acts);
        success.appendChild(el('p', 'lead-note', 'Or email ' + HUMAN_EMAIL + ' directly.'));
        fireLead(lead, sent);
      }

      if (LEAD_ENDPOINT) {
        var ctl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = ctl ? setTimeout(function () { ctl.abort(); }, 25000) : 0;
        fetch(LEAD_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(lead),
          signal: ctl ? ctl.signal : undefined
        }).then(function (res) {
          clearTimeout(timer);
          finish(!!res.ok);
        }).catch(function () {
          clearTimeout(timer);
          finish(false);
        });
      } else {
        finish(false);
      }
    });

    return sec;
  }

  function openLead(a) {
    warmLeads();
    var art = a || session.art;
    if (!art) { startBrief(); return; }
    setChannel(3, true);
    var block = resultScroll.querySelector('.ar__lead');
    if (!block) {
      var host = resultScroll.querySelector('.ar');
      if (host) { block = buildLeadBlock(art); host.appendChild(block); }
    }
    if (!block) return;
    block.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    var first = block.querySelector('input');
    if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, reduce ? 0 : 320);
  }

  function startBrief() {
    warmLeads();
    if (!isOpen || busy) return;
    try { window.dispatchEvent(new CustomEvent('marvin:brief_started')); } catch (e) {}
    send('Start a project');
  }

  /* ---- the visual blocks: numbers first, then the words ---- */
  function inr(n) {
    if (n >= 100000) return '\u20b9' + (n / 100000).toFixed(1) + 'L';
    if (n >= 1000) return '\u20b9' + Math.round(n / 1000) + 'k';
    return '\u20b9' + Math.round(n);
  }
  function money(pair) {
    return pair[0] === pair[1] ? inr(pair[0]) : inr(pair[0]) + ' \u2013 ' + inr(pair[1]);
  }
  function weeksText(pair) {
    if (pair[0] === pair[1]) return pair[0] + (pair[0] === 1 ? ' week' : ' weeks');
    return pair[0] + '\u2013' + pair[1] + ' weeks';
  }

  function buildEstimate(e) {
    var sec = el('section', 'ar__est');
    var head = el('div', 'ar__est__head');
    head.appendChild(el('p', 'ar__est__k', 'Estimate'));
    head.appendChild(el('span', 'ar__est__conf', e.confidence + ' confidence'));
    sec.appendChild(head);
    var range = el('p', 'ar__est__range');
    range.appendChild(document.createTextNode(e.weeks[0] === e.weeks[1] ? String(e.weeks[0]) : e.weeks[0] + '\u2013' + e.weeks[1]));
    range.appendChild(el('span', 'ar__est__unit', ' weeks'));
    sec.appendChild(range);
    var grid = el('dl', 'ar__est__grid');
    function cell(k, v) {
      var w = el('div');
      w.appendChild(el('dt', null, k));
      w.appendChild(el('dd', null, v));
      grid.appendChild(w);
    }
    cell('Team', e.team);
    cell('Cost', money(e.cost));
    sec.appendChild(grid);
    if (e.depends && e.depends.length) {
      sec.appendChild(el('p', 'ar__est__dep', 'Depends on: ' + e.depends.join(' \u00b7 ')));
    }
    if (e.illustrative) {
      sec.appendChild(el('p', 'ar__note', 'Illustrative range from our rate card. We confirm it on the call before quoting.'));
    }
    return sec;
  }

  function buildOptions(list) {
    var sec = el('section', 'ar__opts');
    sec.appendChild(el('h4', null, 'Three ways'));
    var grid = el('div', 'ar__opts__grid');
    list.forEach(function (o) {
      var card = el('article', 'ar__opt' + (o.tag === 'recommended' ? ' is-rec' : ''));
      if (o.tag) card.appendChild(el('p', 'ar__opt__tag', o.tag));
      card.appendChild(el('h5', 'ar__opt__t', o.name));
      card.appendChild(el('p', 'ar__opt__meta', weeksText(o.weeks) + ' \u00b7 ' + money(o.cost)));
      card.appendChild(el('p', 'ar__opt__sum', o.summary));
      grid.appendChild(card);
    });
    sec.appendChild(grid);
    return sec;
  }

  function buildScope(s) {
    var sec = el('section', 'ar__scope');
    sec.appendChild(el('h4', null, 'Scope'));
    var grid = el('div', 'ar__scope__grid');
    [['Must', s.must], ['Nice', s.nice], ['Later', s.later]].forEach(function (pair) {
      var col = el('div', 'ar__scope__col');
      col.appendChild(el('h5', null, pair[0]));
      var ul = el('ul');
      pair[1].forEach(function (x) { ul.appendChild(el('li', null, x)); });
      col.appendChild(ul);
      grid.appendChild(col);
    });
    sec.appendChild(grid);
    return sec;
  }

  function buildTimeline(tl) {
    var sec = el('section', 'ar__tl');
    sec.appendChild(el('h4', null, 'Timeline'));
    var ol = el('ol', 'ar__tl__list');
    tl.forEach(function (p) {
      var li = el('li');
      li.appendChild(el('span', 'ar__tl__w', p.label));
      li.appendChild(el('span', 'ar__tl__t', p.title));
      ol.appendChild(li);
    });
    sec.appendChild(ol);
    return sec;
  }

  function buildFit(f) {
    var sec = el('section', 'ar__fit');
    sec.appendChild(el('p', 'ar__fit__say', f.say));
    if (f.title) sec.appendChild(el('h5', null, f.title));
    if (f.body) sec.appendChild(el('p', 'ar__fit__body', f.body));
    if (f.weeks) sec.appendChild(el('p', 'ar__fit__meta', weeksText(f.weeks) + ' \u00b7 ' + money(f.cost)));
    return sec;
  }

  function buildRoi(r) {
    var sec = el('section', 'ar__roi');
    sec.appendChild(el('h4', null, 'Payback'));
    sec.appendChild(el('p', 'ar__roi__body',
      'If this takes about ' + r.hours + ' hours a week today, a 70% cut saves roughly ' + r.saved +
      ' hours a week. At an assumed ' + inr(r.rate) + '/hour that is about ' + inr(r.monthly) +
      ' a month of time, so the build pays for itself in about ' + r.payback[0] + '\u2013' + r.payback[1] + ' months.'));
    return sec;
  }

  function showArtefact(a, focus) {
    resultScroll.textContent = '';
    var art = el('article', 'ar');

    var phead = el('header', 'ar__print');
    phead.appendChild(el('p', 'ar__print__brand', 'Minsky'));
    phead.appendChild(el('p', 'ar__print__meta', 'Project brief \u00b7 ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })));
    art.appendChild(phead);

    var hd = el('header', 'ar__head');
    hd.appendChild(el('p', 'ar__kicker', 'Deliverable'));
    var h = el('h3', 'ar__t'); h.textContent = a.title;
    hd.appendChild(h);
    if (a.meta && a.meta.length) {
      var ul = el('ul', 'ar__meta');
      a.meta.forEach(function (m) { var li = el('li'); li.textContent = m; ul.appendChild(li); });
      hd.appendChild(ul);
    }
    art.appendChild(hd);

    var v = el('p', 'ar__verdict'); v.textContent = a.verdict;
    art.appendChild(v);

    if (a.fit) art.appendChild(buildFit(a.fit));
    if (a.estimate) art.appendChild(buildEstimate(a.estimate));
    if (a.options && a.options.length) art.appendChild(buildOptions(a.options));
    if (a.scope) art.appendChild(buildScope(a.scope));
    if (a.timeline && a.timeline.length) art.appendChild(buildTimeline(a.timeline));
    if (a.roi) art.appendChild(buildRoi(a.roi));

    if (a.assumptions && a.assumptions.length) {
      var as = el('section', 'ar__gaps ar__assume');
      as.appendChild(el('h4', null, 'Assumptions'));
      var aul = el('ul');
      a.assumptions.forEach(function (x) { var li = el('li'); li.textContent = x; aul.appendChild(li); });
      as.appendChild(aul);
      art.appendChild(as);
    }

    (a.sections || []).forEach(function (s) {
      var sec = el('section', 'ar__sec');
      var hh = el('h4'); hh.textContent = s.h; sec.appendChild(hh);

      if (s.kind === 'steps') {
        var ol = el('ol', 'ar__steps');
        s.items.forEach(function (it, i) {
          var li = el('li');
          var n = el('span', 'ar__n'); n.textContent = ('0' + (i + 1)).slice(-2);
          var d = el('div', 'ar__sb');
          var b = el('b'); b.textContent = it.t;
          var p = el('p'); p.textContent = it.d;
          d.appendChild(b); d.appendChild(p);
          li.appendChild(n); li.appendChild(d);
          if (it.owner) {
            var tag = el('span', 'ar__tag');
            tag.textContent = it.owner + ' \u00b7 ' + it.effort;
            li.appendChild(tag);
          }
          ol.appendChild(li);
        });
        sec.appendChild(ol);
      } else if (s.kind === 'table') {
        var tbl = el('table', 'ar__table');
        var thead = el('thead');
        var trh = el('tr');
        s.head.forEach(function (c) { var th = el('th'); th.textContent = c; trh.appendChild(th); });
        thead.appendChild(trh); tbl.appendChild(thead);
        var tb = el('tbody');
        s.rows.forEach(function (r) {
          var tr = el('tr');
          r.forEach(function (c, ci) {
            var td = el(ci === 0 ? 'th' : 'td');
            td.textContent = c;
            tr.appendChild(td);
          });
          tb.appendChild(tr);
        });
        tbl.appendChild(tb);
        var tw = el('div', 'ar__tablewrap');
        tw.appendChild(tbl);
        sec.appendChild(tw);
      } else if (s.body) {
        var p = el('p', 'ar__body'); p.textContent = s.body;
        sec.appendChild(p);
      }
      art.appendChild(sec);
    });

    if (a.gaps && a.gaps.length) {
      var gs = el('section', 'ar__gaps');
      var gh = el('h4', null, 'Open');
      gs.appendChild(gh);
      var gul = el('ul');
      a.gaps.forEach(function (g) { var li = el('li'); li.textContent = g; gul.appendChild(li); });
      gs.appendChild(gul);
      art.appendChild(gs);
    }

    if (a.lead) art.appendChild(buildLeadBlock(a));

    var act = el('footer', 'ar__act');
    var copy = el('button', 'ar__btn', 'Copy');
    copy.type = 'button';
    copy.addEventListener('click', function () {
      var md = toMarkdown(a);
      var done = function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(md).then(done, done);
      else done();
    });

    var dl = el('button', 'ar__btn', 'Download .md');
    dl.type = 'button';
    dl.addEventListener('click', function () {
      var blob = new Blob([toMarkdown(a)], { type: 'text/markdown' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = a.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.md';
      link.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    });

    var linkBtn = el('button', 'ar__btn', 'Copy link');
    linkBtn.type = 'button';
    linkBtn.addEventListener('click', function () {
      var url = location.origin + location.pathname + '#m=' + encodeArtefact(a);
      var done = function () { linkBtn.textContent = 'Link copied'; setTimeout(function () { linkBtn.textContent = 'Copy link'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, done);
      else done();
    });

    var printBtn = el('button', 'ar__btn', 'Print / PDF');
    printBtn.type = 'button';
    printBtn.addEventListener('click', printProposal);

    var send = el('button', 'ar__btn ar__btn--primary', 'Send this brief');
    send.type = 'button';
    send.addEventListener('click', function () { openLead(a); });

    act.appendChild(copy); act.appendChild(dl); act.appendChild(linkBtn); act.appendChild(printBtn); act.appendChild(send);
    art.appendChild(act);

    resultScroll.appendChild(art);
    session.art = a;
    saveSession();

    /* a follow-up appends a section; land on it instead of the top */
    if (typeof focus === 'number') {
      var secs = art.querySelectorAll('.ar__sec');
      if (secs[focus]) {
        resultScroll.scrollTop = secs[focus].getBoundingClientRect().top -
          resultScroll.getBoundingClientRect().top + resultScroll.scrollTop - 16;
        return;
      }
    }
    resultScroll.scrollTop = 0;
  }

  function artefactClear() {
    resultScroll.textContent = '';
    session.art = null;
    saveSession();
  }

  /* ---- the decision card ---- */
  function clarify(spec) {
    session.pendingAsk = true;
    saveSession();
    return new Promise(function (resolve) {
      var card = el('div', 'mv-ask');
      var q = el('p', 'mv-ask__q'); q.textContent = spec.question;
      var why = el('p', 'mv-ask__why'); why.textContent = 'Why it matters: ' + spec.why;
      card.appendChild(q); card.appendChild(why);

      var opts = el('div', 'mv-ask__opts');
      var buttons = [];
      var picked = [];
      var multi = !!spec.multi;

      function mark() {
        buttons.forEach(function (b) {
          b.classList.toggle('is-pick', picked.indexOf(b.dataset.label) !== -1);
        });
        go.disabled = !picked.length;
      }

      function commit(labels, decided) {
        session.pendingAsk = false;
        saveSession();
        card.classList.add('is-done');
        buttons.forEach(function (b) { b.disabled = true; });
        customInput.disabled = true;
        customBtn.disabled = true;
        go.disabled = true;
        card.querySelectorAll('.mv-opt').forEach(function (b) {
          b.classList.toggle('is-pick', labels.indexOf(b.dataset.label) !== -1);
        });
        var summary = (decided ? 'You decide \u2014 ' : 'Chose: ') + labels.join(', ');
        addLine('user', summary, true);
        session.messages.push({ role: 'user', text: summary });
        saveSession();
        document.removeEventListener('keydown', onKey);
        resolve({ labels: labels, decided: !!decided });
      }

      function choose(btn) {
        var label = btn.dataset.label;
        if (btn.dataset.decide) { commit([label], true); return; }
        if (multi) {
          var at = picked.indexOf(label);
          if (at === -1) picked.push(label); else picked.splice(at, 1);
          mark();
          return;
        }
        commit([label], false);
      }

      var autoPick = (new URLSearchParams(location.search).get('pick') || '')
        .split(',').map(function (x) { return parseInt(x, 10); })
        .filter(function (x) { return x > 0; });

      spec.options.forEach(function (o, i) {
        var b = el('button', 'mv-opt');
        b.type = 'button';
        b.dataset.label = o.label;
        var k = el('span', 'mv-opt__k'); k.textContent = String(i + 1);
        var body = el('span', 'mv-opt__b');
        var l = el('b'); l.textContent = o.label;
        var n = el('em'); n.textContent = o.note;
        body.appendChild(l); body.appendChild(n);
        b.appendChild(k); b.appendChild(body);
        b.addEventListener('click', function () { choose(b); });
        buttons.push(b);
        opts.appendChild(b);
      });

      var decide = el('button', 'mv-opt mv-opt--decide');
      decide.type = 'button';
      decide.dataset.label = 'You decide';
      decide.dataset.decide = '1';
      var dk = el('span', 'mv-opt__k', '\u2192');
      var dbody = el('span', 'mv-opt__b');
      var dl = el('b', null, 'You decide');
      var dn = el('em', null, 'I will pick the one that needs the least change, and say why.');
      dbody.appendChild(dl); dbody.appendChild(dn);
      decide.appendChild(dk); decide.appendChild(dbody);
      decide.addEventListener('click', function () { choose(decide); });
      buttons.push(decide);
      opts.appendChild(decide);

      card.appendChild(opts);

      var form = el('form', 'mv-ask__custom');
      var customInput = el('input', 'mv-ask__input');
      customInput.type = 'text';
      customInput.placeholder = 'Something else\u2026';
      customInput.setAttribute('aria-label', 'Another answer');
      var customBtn = el('button', 'mv-ask__use', 'Use');
      customBtn.type = 'submit';
      form.appendChild(customInput); form.appendChild(customBtn);

      var go = el('button', 'mv-ask__go', 'Continue');
      go.type = 'button';
      go.disabled = true;
      go.addEventListener('click', function () { if (picked.length) commit(picked, false); });
      if (multi) card.appendChild(go);

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = customInput.value.trim();
        if (v) commit([v], false);
      });
      card.appendChild(form);

      function onKey(e) {
        if (!isOpen) return;
        if (document.activeElement === customInput) return;
        var n = parseInt(e.key, 10);
        if (n >= 1 && n <= buttons.length) { e.preventDefault(); choose(buttons[n - 1]); }
      }
      document.addEventListener('keydown', onKey);

      log.appendChild(card);
      talkScroll.scrollTop = talkScroll.scrollHeight;
      setTimeout(function () { if (isOpen) customInput.focus({ preventScroll: true }); }, 60);

      /* ?pick=1,2 answers the card for you, so ?reel=1 can play unattended */
      if (autoPick.length) {
        setTimeout(function () {
          autoPick.forEach(function (n) {
            if (buttons[n - 1] && !card.classList.contains('is-done')) choose(buttons[n - 1]);
          });
          if (multi && picked.length) {
            setTimeout(function () {
              if (!card.classList.contains('is-done')) commit(picked, false);
            }, 700);
          }
        }, 2600);
      }
    });
  }

  /* ---- the api the mind talks to ---- */
  function remember(role, text) {
    session.messages.push({ role: role, text: text });
    saveSession();
  }

  var mindApi = {
    reduce: reduce,
    line: function (role, text) { remember(role, text); return addLine(role, text, true); },
    type: function (role, text, speed) {
      var t = addLine(role, '', true);
      return revealInto(t.vis, text, speed == null ? 14 : speed).then(function () {
        t.sr.textContent = text;
        talkScroll.scrollTop = talkScroll.scrollHeight;
        remember(role, text);
      });
    },
    status: setStatus,
    progress: setProgress,
    signal: setSignal,
    channel: function (n) { if (!pinned) setChannel(n, false); },
    portrait: portrait,
    mouth: mouth,
    speaking: speaking,
    chips: setChips,
    trace: trace,
    clarify: clarify,
    artefact: showArtefact,
    artefactGet: function () { return session.art; },
    artefactClear: artefactClear,
    scroll: function () { talkScroll.scrollTop = talkScroll.scrollHeight; }
  };

  var mindPromise = null;

  function loadMind() {
    if (window.__marvinMind) return Promise.resolve(window.__marvinMind);
    if (mindPromise) return mindPromise;
    mindPromise = new Promise(function (resolve, reject) {
      if (!document.querySelector('link[data-marvin-mind]')) {
        var l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = 'marvin-mind.css?v=16';
        l.setAttribute('data-marvin-mind', '');
        document.head.appendChild(l);
      }
      var s = document.createElement('script');
      s.src = 'marvin-mind.js?v=23';
      s.async = true;
      s.onload = function () {
        if (window.__marvinMind) resolve(window.__marvinMind);
        else reject(new Error('mind chunk loaded without export'));
      };
      s.onerror = function () { mindPromise = null; reject(new Error('mind chunk failed')); };
      document.head.appendChild(s);
    });
    return mindPromise;
  }

  /* ----------------------------------------------------------
     the conversation
     ---------------------------------------------------------- */
  function activate() {
    if (session.lit) return;
    session.lit = true;
    saveSession();
  }

  function apiMessages() {
    return session.messages.map(function (m) {
      return { role: m.role === 'user' ? 'user' : 'assistant', content: m.text };
    });
  }

  var turnId = 0;

  function endTurn() {
    busy = false;
    sendBtn.disabled = false;
    log.setAttribute('aria-busy', 'false');
    skipBtn.hidden = true;
    if (isOpen) input.focus({ preventScroll: true });
  }

  function send(text) {
    text = (text == null ? input.value : text).trim();
    if (!text) return;

    /* talking over him stops him — that is the whole point of a voice */
    if (mind) mind.cancel();

    setProgress(0, 0);
    session.pendingAsk = false;
    input.value = '';
    placeCaret();
    chips.classList.add('is-gone');
    greet.style.display = 'none';
    pinned = false;
    chBtns[2].disabled = true;
    chBtns[3].disabled = true;
    setChannel(1, false);

    addLine('user', text, true);
    session.messages.push({ role: 'user', text: text });
    saveSession();
    activate();

    busy = true;
    sendBtn.disabled = true;
    log.setAttribute('aria-busy', 'true');
    skipBtn.hidden = !(mind && mind.skip);

    if (mind) {
      var mine = ++turnId;
      mind.handle(text, readContext()).then(function () { if (mine === turnId) endTurn(); },
                                           function () { if (mine === turnId) endTurn(); });
      return;
    }

    /* a beat before he answers — long enough to read as thought */
    setTimeout(function () { reply(text); }, 400 + Math.round(Math.random() * 500));
  }

  function resetChat() {
    if (mind) mind.cancel();
    turnId += 1;
    busy = false;
    sendBtn.disabled = false;
    log.setAttribute('aria-busy', 'false');
    skipBtn.hidden = true;
    overlay.classList.remove('is-thinking');
    setProgress(0, 0);
    setSignal(null);
    setStatus('', '');
    session = { messages: [], lit: false, greeted: true };
    session.pendingAsk = false;
    log.textContent = '';
    greet.style.display = '';
    greetVis.textContent = '';
    greetSr.textContent = '';
    artefactClear();
    traceReset();
    portrait('');
    chBtns[2].disabled = true;
    chBtns[3].disabled = true;
    pinned = false;
    setChannel(1, false);
    var ctx = readContext();
    setChips(chipsFor(ctx));
    var g = greetingFor(ctx);
    typeInto(greetVis, g, 28).then(function () { greetSr.textContent = g; });
    input.focus({ preventScroll: true });
    placeCaret();
  }

  function reply() {
    var pending = el('div', 'mv-line mv-typing');
    pending.innerHTML = '<i></i><i></i><i></i>';
    log.appendChild(pending);
    scrollEnd();
    overlay.classList.add('is-thinking');

    var target = null;
    var acc = '';
    var dead = false;

    function begin() {
      if (target) return;
      if (pending.parentNode) pending.parentNode.removeChild(pending);
      target = addLine('marvin', '', true);
      scrollEnd();
    }

    function onDelta(chunk) {
      if (dead) return;
      begin();
      acc += chunk;
      target.vis.textContent = acc;
      scrollEnd();
    }

    function finish() {
      if (dead) return;
      dead = true;
      overlay.classList.remove('is-thinking');
      if (pending.parentNode) pending.parentNode.removeChild(pending);
      if (!acc.trim()) {
        acc = localFallback();
        begin();
      }
      if (target) {
        paint(target.vis, acc);
        target.sr.textContent = acc;
      }
      session.messages.push({ role: 'assistant', text: acc });
      saveSession();
      busy = false;
      sendBtn.disabled = false;
      log.setAttribute('aria-busy', 'false');
      skipBtn.hidden = true;
      scrollEnd();
      if (isOpen) input.focus({ preventScroll: true });
    }

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: apiMessages(),
        context: {
          turn: session.messages.filter(function (m) { return m.role === 'user'; }).length,
          page: readContext()
        }
      })
    }).then(function (res) {
      if (!res.ok || !res.body) throw new Error('endpoint ' + res.status);
      var ctype = res.headers.get('content-type') || '';
      if (ctype.indexOf('text/event-stream') !== -1) return readSSE(res, onDelta);
      return readPlain(res, onDelta);
    }).then(finish).catch(function (err) {
      /* no backend in this build: fall back to the scripted consultant */
      if (window.console && console.info) {
        console.info('[marvin] ' + err.message + ' — using the local scripted responder');
      }
      finish();
    });
  }

  function readPlain(res, onDelta) {
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    return (function pump() {
      return reader.read().then(function (r) {
        if (r.done) return;
        if (r.value) onDelta(dec.decode(r.value, { stream: true }));
        return pump();
      });
    })();
  }

  function readSSE(res, onDelta) {
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';
    return (function pump() {
      return reader.read().then(function (r) {
        if (r.done) return;
        buf += dec.decode(r.value, { stream: true });
        var parts = buf.split('\n\n');
        buf = parts.pop();
        parts.forEach(function (ev) {
          ev.split('\n').forEach(function (l) {
            if (l.indexOf('data:') !== 0) return;
            var d = l.slice(5).trim();
            if (!d || d === '[DONE]') return;
            try {
              var j = JSON.parse(d);
              if (j && typeof j.delta === 'string') onDelta(j.delta);
              else if (j && typeof j.text === 'string') onDelta(j.text);
            } catch (e) {
              onDelta(d);
            }
          });
        });
        return pump();
      });
    })();
  }

  /* ----------------------------------------------------------
     the local responder.
     Stand-in only: it keeps the demo honest when /api/marvin is
     not deployed. The real voice comes from the system prompt on
     the server.
     ---------------------------------------------------------- */
  function localFallback() {
    var mine = session.messages.filter(function (m) { return m.role === 'user'; });
    var all = mine.map(function (m) { return m.text; }).join(' ').toLowerCase();
    var turn = mine.length;

    var topic = null;
    if (/email|inbox|mail/.test(all)) topic = 'email';
    else if (/spreadsheet|excel|sheet|tracker/.test(all)) topic = 'spreadsheet';
    else if (/report|dashboard|numbers|metric/.test(all)) topic = 'reporting';
    else if (/client|customer|support|ticket/.test(all)) topic = 'requests';
    else if (/manual|copy|paste|retype/.test(all)) topic = 'manual';

    var seeds = {
      email: {
        reflect: 'So the inbox has become the queue — work arrives as email and gets pushed along from there.',
        insight: 'That usually means the same fact lives in three places by the end of the week: the thread, someone\'s notes, and the sheet nobody updated.',
        question: 'When something changes, how does the rest of the team find out?'
      },
      spreadsheet: {
        reflect: 'It sounds like the spreadsheet has quietly become your production system.',
        insight: 'The cost rarely shows up as errors. It shows up as the hour a day someone spends reconciling two versions of the same list.',
        question: 'Who holds the version everyone else trusts?'
      },
      reporting: {
        reflect: 'You are spending time assembling the numbers rather than reading them.',
        insight: 'When reporting is manual, the first question in a meeting is usually "is this current?" rather than "what does it mean?"',
        question: 'How long does it take to answer a simple question about last month?'
      },
      requests: {
        reflect: 'Requests come in from several directions and land wherever the person happens to be.',
        insight: 'Most of the delay is not the work itself — it is waiting to find out what was actually asked for.',
        question: 'Where do those requests currently land?'
      },
      manual: {
        reflect: 'The same steps are being repeated by hand, and it sounds like nobody is sure how much time they take.',
        insight: 'Manual steps are rarely the expensive part. The expensive part is that they only work while a specific person is available.',
        question: 'What happens to that work when you are away?'
      }
    };

    var s = seeds[topic] || {
      reflect: 'Sounds like the friction is in the handoffs rather than in any one tool.',
      insight: 'Most teams hit this around the point where the work outgrows the way it was first organised — nothing is broken, it just stops scaling.',
      question: 'Where does work most often stall?'
    };

    if (turn === 1) {
      return s.reflect + ' ' + s.insight + ' ' + s.question;
    }

    if (turn === 2) {
      return 'That fits. ' + s.question.replace(/\?$/, '') + ' tends to be where the fix starts, because it decides what is worth automating. ' +
        'If it helps, I can sketch what the first version would look like.';
    }

    if (turn === 3) {
      return 'Based on what you have told me, here is how I would start:\n\n' +
        '- **One intake point**: requests land in a single queue instead of four inboxes, tagged on arrival\n' +
        '- **One shared record**: the facts people currently keep in their heads live in the same place the queue reads from\n' +
        '- **One weekly digest**: the summary writes itself from that record instead of being assembled by hand\n\n' +
        'This typically removes the reconciliation step entirely. The exact scope depends on your workflow and what you already run.';
    }

    if (turn === 4) {
      return 'Similar project: a twelve-person studio was routing client work through a shared inbox and rebuilding the same status sheet every Monday. ' +
        'We built an intake queue with automatic tagging and a shared status view. ' +
        'The Monday sheet disappeared, and the studio stopped asking "where is this?" in stand-up.\n\n' +
        'Want me to send the longer version?';
    }

    return 'Happy to go deeper on any of those pieces, or I can put you in front of the team — ' +
      'they will ask better questions about your setup than I can. ' +
      'You can reach them from the "Talk to a human" link below.';
  }

  /* ----------------------------------------------------------
     wiring
     ---------------------------------------------------------- */
  sendBtn.addEventListener('click', function () { send(); });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      send();
    }
  });

  window.addEventListener('resize', function () {
    if (isOpen) placeCaret();
  });

  /* ----------------------------------------------------------
     voice: the system engine today, any engine later
     ---------------------------------------------------------- */
  function syncVoice() {
    if (!mind) return;
    var v = mind.voice;
    var on = v.on();
    muteBtn.setAttribute('aria-pressed', on ? 'false' : 'true');
    panel.classList.toggle('is-muted', !on);

    voiceSel.textContent = '';
    if (!v.available) {
      /* no engine: no toggle to offer, and every answer lands instantly */
      muteBtn.style.display = 'none';
      return;
    }
    muteBtn.style.display = '';
    var list = v.list().filter(function (vo) { return /^en/i.test(vo.lang); });
    if (!list.length) {
      var o1 = document.createElement('option');
      o1.textContent = 'system voice';
      voiceSel.appendChild(o1);
      return;
    }
    var cur = v.current();
    list.forEach(function (vo) {
      var o = document.createElement('option');
      o.value = vo.voiceURI;
      o.textContent = vo.name.replace(/^(Microsoft|Google)\s+/, '').replace(/ Online.*$/, '');
      if (cur && vo.voiceURI === cur.voiceURI) o.selected = true;
      voiceSel.appendChild(o);
    });
  }

  if (window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = syncVoice;
    window.speechSynthesis.getVoices();
  }

  voiceSel.addEventListener('change', function () {
    if (!mind) return;
    mind.voice.choose(voiceSel.value);
    mind.voice.audition(voiceSel.value);
    setStatus('that is the voice', '');
  });

  var VOICE_KEY = 'marvin.voice.v1';

  function voicePref() {
    try {
      var s = JSON.parse(localStorage.getItem(VOICE_KEY) || 'null');
      return !(s && s.on === false);
    } catch (e) { return true; }
  }

  function paintMute(on) {
    muteBtn.setAttribute('aria-pressed', on ? 'false' : 'true');
    muteBtn.setAttribute('aria-label', on ? 'Mute Marvin' : 'Unmute Marvin');
    muteBtn.setAttribute('title', on ? 'Mute Marvin' : 'Unmute Marvin');
    panel.classList.toggle('is-muted', !on);
  }

  paintMute(voicePref());

  muteBtn.addEventListener('click', function () {
    var on;
    if (mind) {
      on = mind.voice.toggle();
    } else {
      /* the mind chunk is still loading; store the choice it will adopt */
      on = !voicePref();
      try {
        var s = JSON.parse(localStorage.getItem(VOICE_KEY) || '{}') || {};
        s.on = on;
        localStorage.setItem(VOICE_KEY, JSON.stringify(s));
      } catch (e) {}
    }
    paintMute(on);
    setStatus(on ? 'voice on' : 'voice off', '');
  });

  /* ----------------------------------------------------------
     microphone — real recognition where the browser has it,
     an honest explanation where it does not
     ---------------------------------------------------------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var recog = null;

  function stopMic() {
    micBtn.classList.remove('is-live');
    if (recog) { try { recog.stop(); } catch (e) {} }
  }

  function startMic() {
    if (!SR) {
      setStatus('voice input needs Chrome or Edge — type instead', '');
      return;
    }
    if (panel.classList.contains('is-speaking') || busy) {
      if (mind) mind.cancel();
      setStatus('go ahead', '');
    }
    if (!recog) {
      recog = new SR();
      recog.lang = 'en-GB';
      recog.interimResults = true;
      recog.continuous = false;
      recog.maxAlternatives = 1;

      recog.onresult = function (e) {
        var interim = '', final = '';
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var r = e.results[i];
          if (r.isFinal) final += r[0].transcript;
          else interim += r[0].transcript;
        }
        if (interim) setStatus('\u201c' + interim.trim() + '\u201d', '');
        if (final.trim()) { stopMic(); send(final.trim()); }
      };
      recog.onerror = function (e) {
        stopMic();
        setStatus(e.error === 'not-allowed'
          ? 'microphone blocked — allow it in the browser'
          : 'I did not catch that', '');
      };
      recog.onend = function () { micBtn.classList.remove('is-live'); };
    }
    try {
      recog.start();
      micBtn.classList.add('is-live');
      setStatus('listening', 'ask');
    } catch (e) {}
  }

  micBtn.addEventListener('click', function () {
    if (micBtn.classList.contains('is-live')) stopMic();
    else startMic();
  });

  /* the live line doubles as the stop button */
  statusRow.addEventListener('click', function () {
    if (!busy) return;
    if (mind) mind.cancel();
    setStatus('stopped', '');
    endTurn();
  });

  /* typing over him stops the voice, not the work */
  input.addEventListener('input', function () {
    if (mind && panel.classList.contains('is-speaking')) mind.voice.cancel();
  });

  window.__marvinPanel = {
    open: open,
    close: close,
    isOpen: function () { return isOpen; },
    startBrief: startBrief,
    lead: openLead
  };
})();
