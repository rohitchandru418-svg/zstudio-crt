/* ============================================================
   Marvin — the mind.
   Stage 1 of the AI-native chat: the whole loop (intent → plan →
   research → verify → gaps → clarify → execute → deliver) is
   real as an experience. The reasoning content is scripted; the
   voice, the states, the trace and the artefacts are not.

   Loaded by marvin-panel.js after the panel chunk. If it fails
   to load, the panel keeps its old scripted responder.
   ============================================================ */
(function () {
  if (window.__marvinMind) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var api = null;
  var runId = 0;
  var fast = /[?&]fast=1/.test(location.search);
  var pending = [];

  function alive(id) { return id === runId; }
  function wait(ms) {
    return new Promise(function (r) {
      /* muted: no voice to wait for, so the answer lands immediately */
      if (reduce || fast || !Voice.on()) { r(); return; }
      var entry = { r: function () { clearTimeout(t); r(); } };
      var t = setTimeout(function () {
        var at = pending.indexOf(entry);
        if (at !== -1) pending.splice(at, 1);
        r();
      }, ms);
      pending.push(entry);
    });
  }

  /* end the staged run early without throwing the work away: every
     pending pause resolves, and the loop walks straight to the result */
  function skip() {
    fast = true;
    if (Voice) Voice.cancel();
    pending.splice(0).forEach(function (e) { e.r(); });
  }

  /* ----------------------------------------------------------
     voice — the browser's own speech engine, behind an interface
     a real TTS can replace later without touching the UI.
     ---------------------------------------------------------- */
  var Voice = (function () {
    var synth = window.speechSynthesis || null;
    var STORE = 'marvin.voice.v1';
    var cfg = { on: true, uri: '', rate: 0.98, pitch: 0.88 };
    var mouthRaf = 0, mouthLevel = 0, speaking = false;
    var visTimer = 0, visShape = 'ah', activePart = '';

    try {
      var saved = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (saved && typeof saved === 'object') {
        cfg.on = saved.on !== false;
        cfg.uri = saved.uri || '';
        if (typeof saved.rate === 'number') cfg.rate = saved.rate;
        if (typeof saved.pitch === 'number') cfg.pitch = saved.pitch;
      }
    } catch (e) {}

    function save() {
      try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {}
    }

    var PREFER = [
      'Google UK English Male', 'Daniel', 'Microsoft Ryan', 'Microsoft Guy',
      'Alex', 'Google US English', 'Microsoft David'
    ];

    function voices() { return synth ? synth.getVoices() : []; }

    function current() {
      var list = voices();
      if (!list.length) return null;
      if (cfg.uri) {
        for (var i = 0; i < list.length; i++) if (list[i].voiceURI === cfg.uri) return list[i];
      }
      for (var p = 0; p < PREFER.length; p++) {
        for (var j = 0; j < list.length; j++) {
          if (list[j].name === PREFER[p]) return list[j];
        }
      }
      for (var k = 0; k < list.length; k++) if (/^en/i.test(list[k].lang)) return list[k];
      return list[0];
    }

    /* the mouth is driven by the word boundaries: each word runs through
       its own vowels and consonants, and the level decays between words */
    function shapeFor(ch) {
      ch = (ch || '').toLowerCase();
      if ('a\u00e0\u00e1\u00e2\u00e4'.indexOf(ch) >= 0) return 'ah';
      if ('e\u00e9\u00e8\u00ea\u00ef\u00ec\u00edy'.indexOf(ch) >= 0) return 'ee';
      if ('o\u00f3\u00f2\u00f4\u00f6'.indexOf(ch) >= 0) return 'oh';
      if ('u\u00fa\u00f9\u00fb\u00fcw'.indexOf(ch) >= 0) return 'oo';
      if ('mbp'.indexOf(ch) >= 0) return 'mm';
      if ('fv'.indexOf(ch) >= 0) return 'fv';
      if ('tdnl'.indexOf(ch) >= 0) return 'nn';
      return 'ah';
    }

    function tick(strength, shape) {
      mouthLevel = Math.min(1, strength == null ? 0.7 : strength);
      if (shape) visShape = shape;
      if (mouthRaf) return;
      (function decay() {
        mouthLevel *= 0.86;
        if (api) api.mouth(mouthLevel, visShape);
        if (mouthLevel > 0.04) mouthRaf = requestAnimationFrame(decay);
        else { mouthRaf = 0; if (api) api.mouth(0, 'mm'); }
      })();
    }

    function visemeRun(text, total) {
      var chars = String(text).toLowerCase().replace(/[^a-z0-9]/g, '').split('');
      if (!chars.length) return;
      clearTimeout(visTimer);
      var i = 0;
      var step = Math.max(56, Math.min(110, (total || 320) / chars.length));
      (function next() {
        if (!speaking) return;
        var shape = shapeFor(chars[i]);
        var energy = shape === 'mm' ? 0.18
          : shape === 'fv' ? 0.3
          : shape === 'nn' ? 0.52
          : 0.7 + 0.28 * ((i * 3) % 5) / 4;
        tick(energy, shape);
        i += 1;
        if (i < chars.length) visTimer = setTimeout(next, step);
        else visTimer = setTimeout(function () { if (speaking) tick(0.22, 'mm'); }, step * 1.5);
      })();
    }

    function chunks(text) {
      var out = text.match(/[^.!?…]+[.!?…]+["')\]]*|[^.!?…]+$/g) || [text];
      return out.map(function (s) { return s.trim(); }).filter(Boolean);
    }

    function speak(text, hooks) {
      hooks = hooks || {};
      if (!synth || !cfg.on || !text) { if (hooks.end) hooks.end(); return; }
      cancel();
      var v = current();
      var parts = chunks(text);
      var done = 0;
      speaking = true;
      if (api) api.speaking(true);

      parts.forEach(function (part, i) {
        var u = new SpeechSynthesisUtterance(part);
        if (v) u.voice = v;
        u.rate = cfg.rate;
        u.pitch = cfg.pitch;
        u.volume = 1;
        if (hooks.start && i === 0) hooks.start();
        u.onboundary = function (e) {
          if (e && typeof e.charIndex === 'number') {
            var word = part.slice(e.charIndex).match(/^[^\s]+/);
            if (word) {
              var letters = word[0].replace(/[^a-z0-9]/gi, '').length;
              visemeRun(word[0], Math.max(160, letters * 66));
            }
          } else {
            tick(0.9, null);
          }
        };
        u.onstart = function () {
          activePart = part;
          setTimeout(function () {
            if (!speaking || activePart !== part) return;
            var letters = part.replace(/[^a-z0-9]/gi, '').length;
            visemeRun(part, Math.max(900, letters * 66));
          }, 320);
        };
        u.onend = function () {
          done++;
          clearTimeout(visTimer);
          if (done >= parts.length) {
            speaking = false;
            if (api) { api.speaking(false); api.mouth(0, 'mm'); }
            if (hooks.end) hooks.end();
          } else {
            setTimeout(function () { tick(0.3, 'mm'); }, 90);
          }
        };
        u.onerror = u.onend;
        synth.speak(u);
      });
    }

    function cancel() {
      if (!synth) return;
      speaking = false;
      activePart = '';
      clearTimeout(visTimer);
      try { synth.cancel(); } catch (e) {}
      if (api) { api.speaking(false); api.mouth(0, 'mm'); }
    }

    return {
      available: !!synth,
      on: function () { return cfg.on && !!synth; },
      toggle: function () {
        cfg.on = !cfg.on;
        save();
        if (!cfg.on) cancel();
        return cfg.on;
      },
      list: voices,
      current: current,
      choose: function (uri) { cfg.uri = uri; save(); },
      audition: function (uri) {
        var was = cfg.uri;
        if (uri) cfg.uri = uri;
        var v = current();
        cfg.uri = was;
        if (!synth) return;
        cancel();
        var u = new SpeechSynthesisUtterance('The numbers are rebuilt three times. That is the whole problem.');
        if (v) u.voice = v;
        u.rate = cfg.rate; u.pitch = cfg.pitch;
        synth.speak(u);
      },
      speak: speak,
      cancel: cancel
    };
  })();

  /* ----------------------------------------------------------
     the rate card and the rules that turn answers into numbers.
     The model writes the narrative; it never invents a week count
     or a price. Replace the card below with Minsky's real project
     history and the ranges become real; until then every artefact
     that shows a number says it is illustrative.
     ---------------------------------------------------------- */
  var RATES = {
    currency: 'INR',
    dayRate: 9000,       /* blended, per person-day */
    daysPerWeek: 5,
    loadedHour: 1000     /* what an hour of the client's time is worth, for ROI */
  };

  var BASE = {
    'A website or app': { weeks: [6, 8], team: [['design', 1], ['frontend', 1], ['backend', 1], ['QA', 0.5]] },
    'An internal tool': { weeks: [5, 7], team: [['design', 1], ['full-stack', 1], ['backend', 1], ['QA', 0.5]] },
    'An AI workflow':   { weeks: [3, 5], team: [['lead', 1], ['backend', 1], ['design', 0.5]] },
    'Something else':   { weeks: [6, 10], team: [['lead', 1], ['design', 1], ['build', 1]] }
  };

  var DEPENDS = {
    'A website or app': ['Who owns the content and the data', 'One person who can say yes'],
    'An internal tool': ['Who uses it every day', 'Which system holds the source of truth'],
    'An AI workflow': ['The current process, written down', 'The one number you want to move'],
    'Something else': ['The one real user', 'The first thing you would cut']
  };

  var SCOPE = {
    'A website or app': {
      must: ['One path through the core job', 'Sign-in and one role', 'One real data source', 'Empty and error states'],
      nice: ['A second role', 'Search and filters', 'Email notifications'],
      later: ['Admin console', 'Analytics dashboard', 'Third-party integrations']
    },
    'An internal tool': {
      must: ['The one daily workflow', 'The source-of-truth record', 'Who can change what', 'An export'],
      nice: ['Bulk actions', 'Saved views', 'An audit trail'],
      later: ['Custom reporting', 'A mobile view', 'Single sign-on']
    },
    'An AI workflow': {
      must: ['The process, step by step', 'One input source', 'A human check before anything sends', 'A before and after number'],
      nice: ['A second input source', 'A review queue', 'A weekly summary'],
      later: ['More channels', 'A tuned model', 'Self-serve settings']
    },
    'Something else': {
      must: ['One user, one job', 'One screen', 'One real example', 'A way to measure it'],
      nice: ['A second user', 'History', 'Notifications'],
      later: ['Settings', 'Dashboards', 'Integrations']
    }
  };

  var OPTION_COPY = {
    'A website or app': [
      ['Use an existing tool', 'A site builder or a template, set up properly. Cheapest and fastest, and fine when the job is standard.'],
      ['Build it custom', 'The smallest version that does your job exactly. More work, less compromise.'],
      ['Hybrid', 'Existing tools at the edges, custom where it matters. Usually the best value.']
    ],
    'An internal tool': [
      ['Use what you own', 'A spreadsheet plus one automation. Fastest, cheapest, and honest about its limits.'],
      ['Build it custom', 'One workflow, one screen, one source of truth.'],
      ['Hybrid', 'Keep the spreadsheet as the record, build the thin layer on top.']
    ],
    'An AI workflow': [
      ['Off-the-shelf automation', 'n8n, Zapier or a tool your team already pays for. Fastest to value.'],
      ['Build it custom', 'A workflow tuned to your process and your data.'],
      ['Hybrid', 'An off-the-shelf runner, a custom step where your process is different.']
    ],
    'Something else': [
      ['Start with what exists', 'Use an existing tool before building anything.'],
      ['Build it custom', 'A small system for the one job that hurts.'],
      ['Hybrid', 'Existing tools, with one custom piece at the core.']
    ]
  };

  function inr(n) {
    if (n >= 100000) return '\u20b9' + (n / 100000).toFixed(1) + 'L';
    if (n >= 1000) return '\u20b9' + Math.round(n / 1000) + 'k';
    return '\u20b9' + Math.round(n);
  }

  function money(pair) {
    return inr(pair[0]) + ' \u2013 ' + inr(pair[1]);
  }

  function teamSize(team) {
    return team.reduce(function (n, r) { return n + r[1]; }, 0);
  }

  function teamLine(team) {
    return team.map(function (r) { return r[1] + ' ' + r[0]; }).join(' \u00b7 ');
  }

  function phasesFor(weeks) {
    var hi = weeks[1];
    if (hi <= 4) {
      return [
        { label: 'Week 1', title: 'One job, one user' },
        { label: 'Week 2', title: 'The thinnest path' },
        { label: 'Weeks 3\u20134', title: 'A real user tries it' }
      ];
    }
    return [
      { label: 'Week 1', title: 'One job, one user' },
      { label: 'Weeks 2\u20133', title: 'The thinnest path' },
      { label: 'Weeks 4\u20135', title: 'Real users, real data' },
      { label: hi <= 6 ? 'Week ' + hi : 'Weeks 6\u2013' + hi, title: 'Harden and hand over' }
    ];
  }

  function estimateBrief(thing, stage, when, hours) {
    var base = BASE[thing] || BASE['Something else'];
    var weeks = [base.weeks[0], base.weeks[1]];
    var confidence = 'medium';

    if (stage === 'An idea') { weeks[0] += 1; weeks[1] += 1; confidence = 'low'; }
    else if (stage === 'Live, but stuck') { weeks[1] += 1; }
    if (thing === 'Something else') confidence = 'low';

    var size = teamSize(base.team);
    var cost = [
      Math.round(weeks[0] * size * RATES.daysPerWeek * RATES.dayRate),
      Math.round(weeks[1] * size * RATES.daysPerWeek * RATES.dayRate)
    ];

    var copy = OPTION_COPY[thing] || OPTION_COPY['Something else'];
    var quick = [1, 2];
    var quickCost = [
      Math.round(quick[0] * 1.5 * RATES.daysPerWeek * RATES.dayRate),
      Math.round(quick[1] * 1.5 * RATES.daysPerWeek * RATES.dayRate)
    ];
    var hybrid = [Math.max(2, Math.round(weeks[0] * 0.6)), Math.max(3, Math.round(weeks[1] * 0.8))];
    var hybridCost = [
      Math.round(hybrid[0] * size * 0.7 * RATES.daysPerWeek * RATES.dayRate),
      Math.round(hybrid[1] * size * 0.7 * RATES.daysPerWeek * RATES.dayRate)
    ];

    var options = [
      { name: copy[0][0], summary: copy[0][1], weeks: quick, cost: quickCost, tag: when === 'This month' ? 'recommended' : 'fastest' },
      { name: copy[1][0], summary: copy[1][1], weeks: weeks, cost: cost, tag: when === 'This month' ? 'full build' : 'recommended' },
      { name: copy[2][0], summary: copy[2][1], weeks: hybrid, cost: hybridCost, tag: 'best value' }
    ];

    var fit = null;
    if (when === 'This month' && weeks[0] > 4) {
      fit = {
        say: 'A full build in one month is not realistic, so I will not quote one.',
        title: 'What one month can buy',
        body: 'A two-week slice: one job, one user, something real to try. Then a decision with evidence instead of a guess.',
        weeks: [2, 2],
        cost: [
          Math.round(2 * Math.max(1.5, size - 1) * RATES.daysPerWeek * RATES.dayRate),
          Math.round(2 * Math.max(1.5, size - 1) * RATES.daysPerWeek * RATES.dayRate)
        ]
      };
    } else if (when === 'Just exploring') {
      fit = {
        say: 'Nothing here needs a decision yet. Take the brief, and the one number to watch.',
        title: 'No commitment',
        body: 'Read it, share it with whoever has to say yes, and come back when the shape is clear.',
        weeks: null,
        cost: null
      };
    }

    var roi = null;
    if (thing === 'An AI workflow' && hours) {
      var h = parseFloat(hours);
      if (h > 0) {
        var saved = Math.round(h * 0.7 * 10) / 10;
        var monthly = Math.round(saved * 4.33 * RATES.loadedHour);
        roi = {
          hours: h,
          saved: saved,
          monthly: monthly,
          rate: RATES.loadedHour,
          payback: [Math.max(1, Math.round(cost[0] / monthly)), Math.max(1, Math.round(cost[1] / monthly))]
        };
      }
    }

    return {
      weeks: weeks,
      confidence: confidence,
      team: base.team,
      teamLine: teamLine(base.team),
      cost: cost,
      options: options,
      scope: SCOPE[thing] || SCOPE['Something else'],
      timeline: phasesFor(weeks),
      depends: DEPENDS[thing] || DEPENDS['Something else'],
      fit: fit,
      roi: roi,
      illustrative: true
    };
  }

  /* ----------------------------------------------------------
     the missions.
     Each one is a complete loop, written the way the real
     intelligence would be prompted — the shape stays, only the
     content is canned.
     ---------------------------------------------------------- */
  var MISSIONS = [
    {
      id: 'quotes',
      label: 'Quotes',
      keywords: ['quote', 'quotes', 'proposal', 'estimate', 'pricing', 'price', 'tender'],
      match: /quote|proposal|estimate|pricing|price|tender/i,
      intent: 'The quote is not slow to write. It is slow because three people rebuild the same numbers for it.',
      commit: 'I will trace where those numbers come from, check what your tools can give me, and come back with the shortest fix. Say stop if I have the wrong problem.',
      plan: ['Map where the numbers live', 'Check what your tools can export', 'Draft the shortest fix', 'Cost the change'],
      research: [
        { domain: 'support.google.com', date: '2025', title: 'IMPORTRANGE — Sheets function reference',
          excerpt: 'Imports a range from another spreadsheet. Refreshes when the file opens, then every 30 minutes while it is open.',
          verdict: 'used' },
        { domain: 'developers.pipedrive.com', date: '2025', title: 'Deals API — custom fields',
          excerpt: 'Custom fields come back under a 40-character hash, not their label, so the mapping has to be written down once.',
          verdict: 'used' },
        { domain: 'zapier.com', date: '2023', title: 'How to automate quotes from a spreadsheet',
          excerpt: 'A 2023 walkthrough built on a pricing page and a form that no longer exist.',
          verdict: 'rejected', why: 'two years old, and both tools it names have changed' }
      ],
      researchSay: 'Three pages. The third one is two years old, so I am ignoring it.',
      checks: [
        { label: 'Both sources agree the numbers can be read without a human', ok: true },
        { label: 'Volume is inside the export limit', ok: true, note: 'about 40 quotes a month against a 10M-cell ceiling' },
        { label: 'Your deal fields are standard', ok: false, note: 'I cannot see your account, so this stays open' }
      ],
      verifySay: 'Two agree. One thing I cannot check from here.',
      gaps: ['Whether your Pipedrive fields are custom', 'Who owns the price list today'],
      clarify: {
        question: 'Where do the numbers live today?',
        why: 'It decides whether the second step is a morning or a week.',
        options: [
          { label: 'Google Sheets', note: 'Cheapest. One import, no API, no mapping.' },
          { label: 'Pipedrive', note: 'Reads live, but custom fields need a mapping written down.' },
          { label: 'Both', note: 'Two sources to reconcile. I would still collapse them into one.' }
        ],
        apply: function (art, res) {
          var pick = res.labels[0];
          if (pick === 'Pipedrive') {
            art.verdict = 'Keep Pipedrive as the source. The quote reads one deal instead of rebuilding a table, and nothing is copied twice.';
            art.meta = ['3 steps', 'about two days', 'Pipedrive stays'];
            art.sections = [
              { h: 'What changes', kind: 'steps', items: [
                { t: 'Map the custom fields once', d: 'The forty-character hashes get readable names in one config file.', owner: 'me', effort: 'one day' },
                { t: 'Read the deal, not the table', d: 'The quote pulls its deal by id. No export, no copy, no drift.', owner: 'me', effort: 'one day' },
                { t: 'Lock the price fields', d: 'Two people can edit them, and every edit is logged.', owner: 'you', effort: 'a morning' }
              ] },
              { h: 'Why this order', kind: 'text', body: 'The mapping comes first because every later step depends on readable names. The read replaces the copy, and the lock is what stops the table coming back.' }
            ];
            if (art.more) delete art.more['What if we stay in Pipedrive?'];
          } else if (pick === 'Both') {
            art.verdict = 'Use the sheet for prices and Pipedrive for the deal. One mapping, one read, and the two never drift because only one of them owns each fact.';
            art.meta = ['4 steps', 'about three days', 'one mapping'];
            art.sections = [
              { h: 'What changes', kind: 'steps', items: [
                { t: 'Prices stay in the sheet', d: 'The price list has one owner and one tab. Pipedrive reads it; nobody retypes it.', owner: 'you', effort: 'half a day' },
                { t: 'The deal stays in Pipedrive', d: 'The quote reads the deal by id, including the custom fields it needs.', owner: 'me', effort: 'one day' },
                { t: 'One mapping, written down', d: 'The forty-character field hashes get readable names in one config file.', owner: 'me', effort: 'one day' },
                { t: 'A check before send', d: 'The total is compared with the sheet, and the quote stops if they disagree.', owner: 'Marvin', effort: 'two days' }
              ] },
              { h: 'Why this order', kind: 'text', body: 'Each source keeps the fact it is best at. The mapping is what lets the two meet without a copy, and the check is the safety net.' }
            ];
            if (art.more) delete art.more['What if we stay in Pipedrive?'];
          }
        }
      },
      artefact: {
        title: 'Quoting without the rebuild',
        verdict: 'The quote is slow because the numbers are rebuilt three times. Take the rebuilding out and a quote takes minutes, not days.',
        meta: ['4 steps', 'about a week', 'no new tools'],
        sections: [
          { h: 'What changes', kind: 'steps', items: [
            { t: 'One price sheet', d: 'The list moves to a single Sheet the team edits in place. Everything else reads from it.', owner: 'you', effort: 'half a day' },
            { t: 'One read', d: 'The quote pulls the row it needs instead of copying the whole table in.', owner: 'you', effort: 'one day' },
            { t: 'One place to fix a price', d: 'Editing the sheet changes every future quote. Nothing is retyped.', owner: 'you', effort: 'half a day' },
            { t: 'A check before send', d: 'The total is compared with the sheet, and the quote stops if they disagree.', owner: 'Marvin', effort: 'two days' }
          ] },
          { h: 'Why this order', kind: 'text',
            body: 'Steps one and two remove the copying. Step three is what stops it coming back. Step four is the safety net, and it is only worth building once the first three exist.' }
        ],
        gaps: ['Whether your deal fields are custom — step two changes if they are'],
        followups: ['Cost it properly', 'What if we stay in Pipedrive?', 'Show me step one'],
        more: {
          'Cost it properly': {
            say: 'Two days of your time, two of mine, and nothing new to buy. That is the whole cost.',
            meta: ['2 days yours', '2 days mine', 'no licence'],
            section: { h: 'What it costs', kind: 'table',
              head: ['Item', 'Who', 'Time', 'Money'],
              rows: [
                ['Move the price list', 'you', 'half a day', '\u2014'],
                ['Write the row lookup', 'me', 'one day', '\u2014'],
                ['The pre-send check', 'me', 'two days', '\u2014'],
                ['Any new licence', 'nobody', '\u2014', '\u00a30']
              ] }
          },
          'What if we stay in Pipedrive?': {
            say: 'Then Pipedrive stays the source and the quote reads one deal from it. A little more setup, and no sheet to keep in sync.',
            verdict: 'Keep Pipedrive as the source. The quote reads one deal instead of rebuilding a table, and nothing is copied twice.',
            meta: ['3 steps', 'about two days', 'Pipedrive stays'],
            replace: [
              { h: 'What changes', kind: 'steps', items: [
                { t: 'Map the custom fields once', d: 'The forty-character hashes get readable names in one config file.', owner: 'me', effort: 'one day' },
                { t: 'Read the deal, not the table', d: 'The quote pulls its deal by id. No export, no copy, no drift.', owner: 'me', effort: 'one day' },
                { t: 'Lock the price fields', d: 'Two people can edit them, and every edit is logged.', owner: 'you', effort: 'a morning' }
              ] },
              { h: 'Why this order', kind: 'text',
                body: 'The mapping comes first because every later step depends on readable names. The read replaces the copy, and the lock is what stops the table coming back.' }
            ]
          },
          'Show me step one': {
            say: 'Step one is the whole trick: one sheet, one owner, one place to fix a price.',
            section: { h: 'Step one, in detail', kind: 'steps', items: [
              { t: 'Copy every price into one tab', d: 'One row per product, one column per tier. Nothing else lives there.', owner: 'you', effort: 'two hours' },
              { t: 'Delete the other copies', d: 'Every duplicate becomes a read from this tab. A copy is a bug waiting to happen.', owner: 'you', effort: 'two hours' },
              { t: 'Name an owner', d: 'One person can change a price. Everyone else can read it.', owner: 'you', effort: '\u2014' }
            ] }
          }
        }
      }
    },

    {
      id: 'inbox',
      label: 'The inbox',
      keywords: ['email', 'emails', 'inbox', 'mail', 'ticket', 'tickets', 'request', 'requests', 'support', 'queue'],
      match: /email|inbox|mail|ticket|request|support|queue/i,
      intent: 'The inbox has become the queue. Work arrives as email and then lives in three heads.',
      commit: 'I will map what actually arrives, where it lands, and what a single intake would have to carry. Then I will build the first version.',
      plan: ['List what arrives', 'Find where each thing lands today', 'Design one intake', 'Build the first version'],
      research: [
        { domain: 'developers.google.com', date: '2025', title: 'Gmail API — threads and labels',
          excerpt: 'A thread can carry labels, and a label can drive a filter. No mailbox rebuild needed to start.',
          verdict: 'used' },
        { domain: 'notion.so', date: '2025', title: 'Database properties and views',
          excerpt: 'One database can hold every request with a status property, and show a different view per lane.',
          verdict: 'used' },
        { domain: 'reddit.com', date: '2024', title: 'How we fixed our inbox',
          excerpt: 'An anecdote about one team, with no method you could repeat.',
          verdict: 'rejected', why: 'a story, not a method' }
      ],
      researchSay: 'Two usable sources. One story I am not going to build on.',
      checks: [
        { label: 'Both tools can carry the fields the intake needs', ok: true },
        { label: 'Nothing here needs a server of its own', ok: true },
        { label: 'Nobody has to change how they email you', ok: false, note: 'they will have to, slightly — flagged below' }
      ],
      verifySay: 'It holds together, with one honest cost.',
      gaps: ['Who triages the intake each morning', 'Whether invoices must stay in the inbox for audit'],
      clarify: {
        question: 'Which of these actually arrive by email?',
        why: 'It decides how many lanes the intake needs. Two lanes is a filter; five is a system.',
        multi: true,
        options: [
          { label: 'Client requests', note: 'Usually the ones with a deadline attached.' },
          { label: 'Invoices', note: 'Often kept for audit — may need to stay put.' },
          { label: 'Internal approvals', note: 'Short-lived, and easy to lose in a thread.' },
          { label: 'Support tickets', note: 'Already has a home? Then it does not need a lane.' }
        ],
        apply: function (art, res) {
          var map = { 'Client requests': 'Client request', 'Invoices': 'Invoice', 'Internal approvals': 'Approval', 'Support tickets': 'Support' };
          var keep = {};
          res.labels.forEach(function (l) { if (map[l]) keep[map[l]] = true; });
          var lanes = Object.keys(keep);
          if (lanes.length && !res.decided) {
            art.sections[0].rows = art.sections[0].rows.filter(function (r) { return keep[r[0]]; });
            art.title = 'One intake, ' + (lanes.length === 1 ? 'one lane' : lanes.length + ' lanes');
            art.meta = [lanes.length + (lanes.length === 1 ? ' lane' : ' lanes'), 'about two weeks', 'Gmail + Notion'];
            art.verdict = 'One intake, ' + lanes.length + (lanes.length === 1 ? ' lane' : ' lanes') + ', and the inbox goes back to being a mailbox.';
          }
        }
      },
      artefact: {
        title: 'One intake, four lanes',
        verdict: 'One intake, one status page, and the inbox goes back to being a mailbox.',
        meta: ['3 steps', 'about two weeks', 'Gmail + Notion'],
        sections: [
          { h: 'The intake', kind: 'table',
            head: ['Lane', 'Arrives as', 'Lands in', 'Owner'],
            rows: [
              ['Client request', 'a labelled email', 'Requests database', 'whoever is on triage'],
              ['Invoice', 'forwarded', 'Finance folder', 'finance'],
              ['Approval', 'a form link', 'Approvals view', 'the approver'],
              ['Support', 'unchanged', 'existing helpdesk', 'support']
            ] },
          { h: 'What changes for people', kind: 'text',
            body: 'Nobody learns a new tool. They keep emailing. The difference is that the message now carries a label, and the label decides where it lands.' }
        ],
        gaps: ['Whether invoices must stay in the inbox for audit'],
        followups: ['Build the intake rules', 'What does triage look like?', 'What if we skip Notion?'],
        more: {
          'Build the intake rules': {
            say: 'Four rules, written as filters. They are the whole system, and you can change any of them in a minute.',
            section: { h: 'The rules', kind: 'table',
              head: ['When', 'Then', 'Lane'],
              rows: [
                ['Subject contains \u201cquote\u201d', 'label Quote, add to Requests', 'Client request'],
                ['Sender is on the supplier list', 'label Invoice, move to Finance', 'Invoice'],
                ['Message carries an approval link', 'label Approval, add to Approvals', 'Approval'],
                ['Anything else', 'leave it alone', 'Support']
              ] }
          },
          'What does triage look like?': {
            say: 'Nine minutes a day. Read the new rows, fix the labels, close what is done. That is the entire routine.',
            section: { h: 'The morning triage', kind: 'steps', items: [
              { t: 'Read what arrived overnight', d: 'Only the intake view, not the inbox. Everything is already labelled.', owner: 'whoever is on triage', effort: 'five minutes' },
              { t: 'Fix the two rules that were wrong', d: 'A misfiled message is a rule change, not a one-off fix.', owner: 'whoever is on triage', effort: 'two minutes' },
              { t: 'Close what is finished', d: 'Status moves to done. The owner sees it without a second email.', owner: 'whoever is on triage', effort: 'two minutes' }
            ] }
          },
          'What if we skip Notion?': {
            say: 'Then the intake lands in a Sheet. Fewer views, same labels, and one less tool to pay for.',
            section: { h: 'If we skip Notion', kind: 'steps', items: [
              { t: 'One tab, six columns', d: 'Received, from, lane, owner, status, age. Nothing else.', owner: 'you', effort: 'an hour' },
              { t: 'The same four filters', d: 'Gmail labels write the row. The Sheet never needs a formula.', owner: 'me', effort: 'two days' }
            ] }
          }
        }
      }
    },

    {
      id: 'reporting',
      label: 'Reporting',
      keywords: ['report', 'reports', 'dashboard', 'metric', 'metrics', 'numbers', 'weekly', 'monday', 'kpi'],
      match: /report|dashboard|metric|numbers|weekly|monday|kpi/i,
      intent: 'You spend the week assembling the numbers instead of reading them.',
      commit: 'I will compare the two ways to build this, price them honestly, and tell you which one I would pick. If I cannot verify something, I will say so.',
      plan: ['List what the report has to answer', 'Price the two approaches', 'Check the claims', 'Recommend one'],
      research: [
        { domain: 'metabase.com', date: '2025', title: 'Models and questions',
          excerpt: 'A model is a saved, curated query. Questions sit on top of it, so the definition of a number lives in one place.',
          verdict: 'used' },
        { domain: 'support.google.com', date: '2025', title: 'QUERY function',
          excerpt: 'SQL-like selection over a Sheet range. Enough for a weekly report at your size.',
          verdict: 'used' },
        { domain: 'looker.com', date: '2025', title: 'Pricing',
          excerpt: 'No public price. The page routes to a sales call.',
          verdict: 'rejected', why: 'cannot verify a number that is not published' }
      ],
      researchSay: 'Two usable. The third has no price on it, so I will not pretend to know one.',
      checks: [
        { label: 'Both approaches read the same source', ok: true },
        { label: 'The weekly report fits in a Sheet', ok: true, note: 'four questions, one table each' },
        { label: 'Cost of the hosted option', ok: false, note: 'the two sources disagree by an order of magnitude' }
      ],
      verifySay: 'That is a thin signal, and I would rather say so than round it up.',
      gaps: ['Seat count on the hosted option', 'Whether finance will accept a nightly refresh'],
      clarify: {
        question: 'How fresh do the numbers need to be?',
        why: 'Live is a different build from daily. Most weekly reports do not need live.',
        options: [
          { label: 'Live', note: 'Adds a sync job and a failure mode. Only worth it if people act hourly.' },
          { label: 'Daily', note: 'One refresh at 6am. The report is always yesterday, and nobody minds.' },
          { label: 'Weekly', note: 'Cheapest. The number is stable and the build is a morning.' }
        ],
        apply: function (art, res) {
          var pick = res.labels[0];
          if (pick === 'Live') {
            art.verdict = 'Live is a different build: one sync job, one failure mode, and a report that is only as good as the job. Only worth it if people act hourly.';
            art.meta = ['sync job', 'about two weeks', 'one more failure mode'];
            art.sections[1].body = 'Add the sync job only if someone acts on an hourly number. At a weekly cadence it buys you a failure mode you have to watch, not an answer.';
          } else if (pick === 'Daily') {
            art.verdict = 'One refresh at 6am. The report is always yesterday, and nobody minds. That is the build I would pick.';
            art.meta = ['one refresh', 'about two days', 'yesterday is fine'];
            art.sections[1].body = 'A single 6am refresh is enough for a weekly report. It costs an hour to wire and it fails loudly, not silently.';
          }
        }
      },
      artefact: {
        title: 'Two ways to stop assembling the report',
        verdict: 'Start with the sheet, not the tool. At your volume a hosted dashboard buys you a login, not an answer.',
        meta: ['comparison', 'signal: thin', 'one open question'],
        sections: [
          { h: 'The two options', kind: 'table',
            head: ['', 'Sheet + QUERY', 'Hosted dashboard'],
            rows: [
              ['Build time', 'one morning', 'two to three weeks'],
              ['Running cost', 'nothing', 'unknown — no public price'],
              ['Failure mode', 'someone breaks a formula', 'the sync silently stops'],
              ['Ceiling', 'about 50k rows', 'none that matters'],
              ['Who can change it', 'you', 'whoever has a licence']
            ] },
          { h: 'What I would do', kind: 'text',
            body: 'Build the weekly report in the sheet first. It answers the four questions, and it costs a morning. If you outgrow 50k rows, that is a good problem and the migration is a week, not a rewrite.' }
        ],
        gaps: ['Seat count on the hosted option', 'Whether finance will accept a nightly refresh'],
        followups: ['Write the queries', 'What would change your mind?', 'Show me the cost model'],
        more: {
          'Write the queries': {
            say: 'Four questions, four queries, one tab each. None of them needs a tool.',
            section: { h: 'The four questions', kind: 'table',
              head: ['Question', 'Reads', 'Refreshes'],
              rows: [
                ['What came in this week?', 'the intake tab, by date', 'on open'],
                ['What is still open?', 'status \u2260 done', 'on open'],
                ['Where is it slowest?', 'age, grouped by lane', 'daily'],
                ['What changed since Monday?', 'this week against last', 'Mondays 6am']
              ] }
          },
          'What would change your mind?': {
            say: 'Three things would move me off the sheet. None of them is true at forty rows a week.',
            section: { h: 'When I would change my answer', kind: 'table',
              head: ['Signal', 'Threshold', 'Then'],
              rows: [
                ['Rows', 'over 50,000', 'move to a database'],
                ['People editing', 'more than five', 'move to a tool with permissions'],
                ['Freshness needed', 'hourly', 'add a sync job']
              ] }
          },
          'Show me the cost model': {
            say: 'A morning to build, nothing to run, and one person who knows the formulas. That is the honest total.',
            meta: ['one morning', 'no licence', 'one owner'],
            section: { h: 'What it costs', kind: 'table',
              head: ['Item', 'Time', 'Money'],
              rows: [
                ['Write the four queries', 'one morning', '\u2014'],
                ['Wire the Monday refresh', 'an hour', '\u2014'],
                ['Licence', '\u2014', '\u00a30'],
                ['The hidden cost', 'one owner who knows it', '\u2014']
              ] }
          }
        }
      }
    },

    {
      id: 'brief',
      label: 'Start a project',
      keywords: ['project', 'projects', 'build', 'building', 'website', 'site', 'app', 'application', 'mvp', 'product', 'platform', 'tool', 'system', 'automation', 'ai', 'hire', 'partner', 'brief', 'start', 'redesign', 'launch'],
      match: /project|build|website|site|app|mvp|product|platform|tool|system|automation|\bai\b|hire|partner|brief|start|redesign|launch/i,
      intent: 'You are not shopping for a pair of hands. You want a team that can find the smallest thing worth building, and ship it.',
      commit: 'I will ask three short questions, then write a brief you can send to a human. No pitch deck, no discovery call first.',
      plan: ['Understand the outcome', 'Scope the smallest useful version', 'Name the first risk', 'Write the first two weeks'],
      research: [
        { domain: 'minsky.in', date: '2026', title: 'How Minsky works',
          excerpt: 'A human lead decides at every step. Agents do the parts that should be fast. You see the work as it happens.',
          verdict: 'used' },
        { domain: 'minsky.in', date: '2026', title: 'Selected work',
          excerpt: 'Filmster, AI Readiness, FaMeTN CRM, COORD, Petition Management, TNGSS — systems people actually use.',
          verdict: 'used' }
      ],
      researchSay: 'Two things I can stand behind: how we work, and what we have shipped.',
      checks: [
        { label: 'There is a user and an outcome', ok: true },
        { label: 'The first version fits in weeks, not quarters', ok: true },
        { label: 'One person can say yes', ok: false, note: 'not named yet, so this stays open' }
      ],
      verifySay: 'The shape is clear. The one thing I cannot see is who says yes.',
      gaps: ['The one number that proves it works', 'Who has to say yes'],
      clarifies: [
        {
          key: 'thing',
          question: 'What are you trying to build?',
          why: 'It changes the first two weeks more than anything else.',
          options: [
            { label: 'A website or app', note: 'A product people use directly.' },
            { label: 'An internal tool', note: 'A system your team runs on.' },
            { label: 'An AI workflow', note: 'A process you want to make faster or cheaper.' },
            { label: 'Something else', note: 'Tell me in your own words.' }
          ],
          decideWhy: 'I will assume a small product with one real user, and say so in the brief.'
        },
        {
          key: 'stage',
          question: 'Where are you now?',
          why: 'An idea, a prototype, and a live system need different first steps.',
          options: [
            { label: 'An idea', note: 'Nothing built yet.' },
            { label: 'A prototype', note: 'Something exists, but it is not real yet.' },
            { label: 'Live, but stuck', note: 'It works, but it is slow or fragile.' }
          ],
          decideWhy: 'I will assume a prototype and start by finding what is not real yet.'
        },
        {
          key: 'when',
          question: 'When do you want it live?',
          why: 'It decides whether we scope a sprint or a roadmap.',
          options: [
            { label: 'This month', note: 'A two-week sprint, fixed scope.' },
            { label: 'This quarter', note: 'A six-week build with one checkpoint.' },
            { label: 'Just exploring', note: 'A short read, no commitment.' }
          ],
          decideWhy: 'I will recommend a two-week sprint, because it answers the most for the least.'
        },
        {
          key: 'hours',
          question: 'How many hours a week does this take today?',
          why: 'It is the number that decides whether the build pays for itself.',
          when: function (a) {
            return !!(a.thing && a.thing.labels && /AI workflow/i.test(a.thing.labels[0]));
          },
          options: [
            { label: '5 hours', note: 'About an hour a day.' },
            { label: '10 hours', note: 'A few hours a week for one person.' },
            { label: '20 hours', note: 'Half a person, most weeks.' },
            { label: '40 hours', note: 'A full person, every week.' }
          ],
          decideWhy: 'I will assume 10 hours a week, and say so.'
        }
      ],
      artefact: {
        title: 'A first brief',
        verdict: 'The fastest way to find out is to build the smallest version a real user can try.',
        meta: ['2-week sprint', 'one decision-maker', 'fixed scope'],
        sections: [],
        gaps: ['The one number that proves it works', 'Who has to say yes'],
        followups: ['What would the first version include?', 'How would we start?', 'Who would work on it?'],
        more: {
          'What would the first version include?': {
            say: 'One path, one user, one outcome. Everything else is a later conversation.',
            section: { h: 'The first version', kind: 'text',
              body: 'One real user, one job, one screen. No settings, no dashboard, no admin until someone asks for it twice.' }
          },
          'How would we start?': {
            say: 'A 20-minute call, then a two-week sprint with a fixed scope. You see the work as it happens.',
            section: { h: 'The first week', kind: 'text',
              body: 'Day one: the one job and the one user. Day two: the thinnest path through it. Day three: something a real person can try. Then we watch, cut, and decide what is worth keeping.' }
          },
          'Who would work on it?': {
            say: 'A human lead and a small agent team. One person owns the decision, and you can see the work as it happens.',
            section: { h: 'The team', kind: 'text',
              body: 'A human lead sets the direction and makes the calls. Agents do the parts that should be fast: research, drafts, checks, the repetitive build. You are not handed a status report; you see the work.' }
          }
        },
        lead: true
      },
      build: function (art, text, ans) {
        function pick(res, fallback) {
          if (!res || !res.labels || !res.labels.length) return fallback;
          return res.decided ? fallback : res.labels[0];
        }
        function said(res, fallback) {
          if (!res || !res.labels || !res.labels.length) return 'I assumed: ' + fallback + '.';
          return res.decided ? 'You left it to me: ' + fallback + '.' : 'You said: ' + res.labels[0] + '.';
        }
        var thing = pick(ans.thing, 'A small product');
        var stage = pick(ans.stage, 'A prototype');
        var when = pick(ans.when, 'This quarter');
        var heard = (text && text.replace(/[^a-z0-9 ]+/gi, ' ').trim().toLowerCase() !== 'start a project')
          ? text
          : 'You want to start something new.';

        var weeks = {
          'An idea': [
            { t: 'One workflow, end to end', d: 'Pick the one job the product exists for and write it down as five steps.', owner: 'you', effort: 'an hour' },
            { t: 'The thinnest interface', d: 'One screen that does the job. No settings, no dashboard.', owner: 'Marvin', effort: 'three days' },
            { t: 'A real user tries it', d: 'One person outside the team uses it while you watch.', owner: 'you', effort: 'a morning' },
            { t: 'Decide what to keep', d: 'Cut what they ignored. Keep what they asked for twice.', owner: 'both', effort: 'an hour' }
          ],
          'A prototype': [
            { t: 'Find what is not real', d: 'The part that is still a mock or a manual step.', owner: 'you', effort: 'an hour' },
            { t: 'Make it real for one user', d: 'One path, one user, no fallback.', owner: 'Marvin', effort: 'three days' },
            { t: 'Three users, one week', d: 'Watch where they hesitate. That is the next build.', owner: 'you', effort: 'a week' },
            { t: 'Cut the rest', d: 'Remove everything not on the path they actually took.', owner: 'both', effort: 'a day' }
          ],
          'Live, but stuck': [
            { t: 'Name the constraint', d: 'The one thing that makes the system slow or fragile.', owner: 'you', effort: 'an hour' },
            { t: 'Fix the constraint', d: 'Not the symptom. The one change that removes the wait.', owner: 'Marvin', effort: 'three days' },
            { t: 'Measure the change', d: 'One number before and after. No vanity metrics.', owner: 'both', effort: 'a day' },
            { t: 'Choose the next constraint', d: 'Fix one at a time, in order.', owner: 'you', effort: 'an hour' }
          ]
        };
        var steps = weeks[stage] || weeks['A prototype'];
        var hoursLabel = (ans.hours && ans.hours.labels && !ans.hours.decided)
          ? ans.hours.labels[0] : (ans.hours && ans.hours.decided ? '10 hours' : null);
        var est = estimateBrief(thing, stage, when, hoursLabel);

        art.meta = [thing, stage, when];
        art.estimate = {
          weeks: est.weeks,
          confidence: est.confidence,
          team: est.teamLine,
          cost: est.cost,
          depends: est.depends,
          illustrative: est.illustrative
        };
        art.options = est.options;
        art.scope = est.scope;
        art.timeline = est.timeline;
        art.fit = est.fit;
        art.roi = est.roi;
        art.sections = [
          { h: 'What I heard', kind: 'text',
            body: heard + ' You are at: ' + stage.toLowerCase() + '. You want it live: ' + when.toLowerCase() + '.' },
          { h: 'The first two weeks', kind: 'steps', items: steps },
          { h: 'The first risk', kind: 'text',
            body: 'The first risk is not the build. It is building something nobody uses. That is why the first version is one user and one job, not a platform.' },
          { h: 'What I need from you', kind: 'text',
            body: 'One decision-maker, one real example, and two hours in week one. I can work with those three.' },
          { h: 'How we work', kind: 'text',
            body: 'A human lead decides at every step. Agents do the parts that should be fast. You see the work as it happens, not a status report.' },
          { h: 'What happens next', kind: 'text',
            body: 'Send this brief to Minsky. We will reply with the one thing we would check first, and a time to talk.' }
        ];
        art.assumptions = [
          said(ans.thing, 'a small product'),
          said(ans.stage, 'a prototype'),
          said(ans.when, 'a two-week sprint')
        ];
        if (hoursLabel) art.assumptions.push(said(ans.hours, '10 hours a week'));
        art.assumptions.push('Still open: One person can say yes — not named yet.');
      }
    },

    {
      id: 'general',
      label: 'Something else',
      keywords: [],
      match: /.*/,
      intent: 'Something in the handoffs is costing you time, and it is not the tools.',
      commit: 'I will narrow it to the one place it hurts, ask you the question that changes the answer, and then write the fix.',
      plan: ['Find where the work stops', 'Ask the one question that matters', 'Write the fix', 'Cost it'],
      research: [
        { domain: 'minsky.in', date: 'internal', title: 'Notes from twelve intake projects',
          excerpt: 'In eleven of twelve, the delay was waiting for information, not waiting for work.',
          verdict: 'used' },
        { domain: 'asana.com', date: '2024', title: 'The anatomy of work index',
          excerpt: 'Knowledge workers report roughly 60% of time on coordination rather than the task itself.',
          verdict: 'used' }
      ],
      researchSay: 'The pattern is consistent. The wait is almost never the work.',
      checks: [
        { label: 'Both sources point at coordination, not tooling', ok: true },
        { label: 'This fits what you described', ok: true }
      ],
      verifySay: 'That is a strong signal, as far as it goes.',
      gaps: ['Which handoff costs the most', 'Who is allowed to unblock it'],
      clarify: {
        question: 'Where does the work most often stop?',
        why: 'The fix is different for each one, and I would rather build the right one.',
        options: [
          { label: 'Waiting on a person', note: 'Fix is a queue with a visible owner.' },
          { label: 'Waiting on information', note: 'Fix is one shared record instead of three.' },
          { label: 'Waiting on a decision', note: 'Fix is a default, so silence stops blocking.' },
          { label: 'It does not stop, it is just slow', note: 'Fix is removing a step, not adding one.' }
        ],
        apply: function (art, res) {
          var pick = res.labels[0];
          var steps = art.sections[0].items;
          var by = {
            'Waiting on a person': [steps[0], steps[1], steps[2]],
            'Waiting on information': [steps[1], steps[0], steps[2]],
            'Waiting on a decision': [steps[2], steps[0], steps[1]],
            'It does not stop, it is just slow': [
              { t: 'Find the step nobody reads', d: 'Every handoff has one. Watch a real item move and mark the step that changes nothing.', owner: 'you', effort: 'half a day' },
              { t: 'Delete it', d: 'Remove the step and the fields it demanded. If nothing breaks in two weeks, it was never load-bearing.', owner: 'you', effort: 'a morning' }
            ]
          };
          if (by[pick]) {
            art.sections[0].items = by[pick];
            var slow = pick === 'It does not stop, it is just slow';
            art.meta = slow ? ['2 steps', 'about two days', 'no new tools'] : ['3 steps', 'about a week', 'no new tools'];
            art.verdict = slow
              ? 'The work is not waiting. It is carrying a step that no longer earns its place. Find it, then delete it.'
              : 'The work is not slow. The waiting is. One visible queue and one shared record remove most of it.';
          }
        }
      },
      artefact: {
        title: 'The shortest fix for a stalled handoff',
        verdict: 'The work is not slow. The waiting is. One visible queue and one shared record remove most of it.',
        meta: ['3 steps', 'about a week', 'no new tools'],
        sections: [
          { h: 'What changes', kind: 'steps', items: [
            { t: 'Name the queue', d: 'Every open item sits in one list with an owner and an age.', owner: 'you', effort: 'half a day' },
            { t: 'Name the record', d: 'The facts people ask for live where the queue can read them.', owner: 'you', effort: 'one day' },
            { t: 'Name the default', d: 'If nobody answers in two days, the item moves on a stated assumption.', owner: 'you', effort: 'a morning' }
          ] },
          { h: 'Why it works', kind: 'text',
            body: 'None of these add a tool. They remove the two things that actually cost time: finding out what was asked, and finding out who is holding it.' }
        ],
        gaps: ['Which handoff costs the most — tell me and I will reorder this'],
        followups: ['Reorder it for me', 'What does the queue look like?', 'Who should own it?'],
        more: {
          'Reorder it for me': {
            say: 'Record first, then the queue, then the default. You cannot show an age you never recorded.',
            replace: { h: 'What changes', kind: 'steps', items: [
              { t: 'The record', d: 'The facts people keep asking for, written once, where the queue can read them.', owner: 'you', effort: 'one day' },
              { t: 'The queue', d: 'One list, one owner, one age per item. It only works if the record exists.', owner: 'you', effort: 'half a day' },
              { t: 'The default', d: 'Silence moves the item on a stated assumption after two days.', owner: 'you', effort: 'a morning' }
            ] }
          },
          'What does the queue look like?': {
            say: 'Six columns. If a column does not change a decision, it does not belong.',
            section: { h: 'The queue', kind: 'table',
              head: ['Column', 'Holds', 'Filled by'],
              rows: [
                ['Item', 'one line, in the asker\u2019s words', 'whoever receives it'],
                ['Owner', 'one name, never a team', 'the receiver'],
                ['Age', 'days since it arrived', 'the tool'],
                ['Waiting on', 'a person, a fact, or a decision', 'the owner'],
                ['Next step', 'the one action that unblocks it', 'the owner'],
                ['Default', 'what happens if nobody answers', 'the owner']
              ] }
          },
          'Who should own it?': {
            say: 'One person, fifteen minutes a day. A rota is fine, a committee is not.',
            section: { h: 'Who owns what', kind: 'table',
              head: ['Role', 'Owns', 'Time'],
              rows: [
                ['Triage owner', 'the queue and its ages', '15 min a day'],
                ['Record owner', 'the shared facts', 'an hour a week'],
                ['Default setter', 'the stated assumptions', 'a review a quarter']
              ] }
          }
        }
      }
    }
  ];

  var pageCtx = null;
  var chosen = null;
  var answers = {};
  var currentText = '';

  /* what usually breaks, by the kind of project the visitor opened */
  var KIND_NOTES = {
    'Product studio': 'The studio is the product here. The risk is the handoff between the work and the story of the work.',
    'AI Platform': 'The model is the easy part. The ground truth and the review step are where the time goes.',
    'CRM': 'The same record arriving twice under two spellings. One dedupe rule and one owner fix most of it.',
    'Grievance Redressal': 'Duplicate petitions and a clock nobody owns. The fix is one record and one SLA.',
    'Digital ID System': 'The edge cases are the system. Verification, revocation, and the one person who never got a card.',
    'Mobile App': 'The schedule changes faster than the app. One source for the agenda, one owner for the last edit.',
    'Website': 'The launch is easy. The content owner after launch decides whether it stays good.'
  };

  function projectMission(ctx) {
    var title = ctx.project;
    var kind = String(ctx.kind || '').split('\u00b7')[0].trim();
    var risk = KIND_NOTES[kind] || 'The handoff between the people who make the thing and the people who ship it.';
    var blurb = ctx.blurb || 'The brief is on the card.';
    return {
      id: 'project',
      label: 'About ' + title,
      match: /.*/,
      intent: 'You are looking at ' + title + '. ' + risk,
      commit: 'I will read the brief, name the one risk I would check first, and leave a short next step. Say stop if I have the wrong project.',
      plan: ['Read the brief', 'Name the first risk', 'Write the next step', 'Say what I need from you'],
      research: [
        { domain: 'minsky.in', date: ctx.year || 'now', title: title + ' \u2014 project note', excerpt: blurb, verdict: 'used' },
        { domain: 'minsky.in', date: 'internal', title: 'Handoff checklist', excerpt: 'Every project that slipped had one thing in common: nobody owned the handoff.', verdict: 'used' }
      ],
      researchSay: 'One note from the project, one from the pattern.',
      checks: [
        { label: 'The brief names the user and the outcome', ok: true },
        { label: 'The handoff owner is named', ok: false, note: 'not in the brief, so this stays open' }
      ],
      verifySay: 'The brief is clear on the what. It is quiet on the who.',
      gaps: ['Who owns the handoff after launch', 'What the first month has to prove'],
      artefact: {
        title: 'A read on ' + title,
        verdict: risk,
        meta: [ctx.year || '', kind, 'one open question'].filter(Boolean),
        sections: [
          { h: 'What the brief says', kind: 'text', body: blurb },
          { h: 'The first risk', kind: 'text', body: risk },
          { h: 'The next step', kind: 'steps', items: [
            { t: 'Name the handoff owner', d: 'One person, named in the brief, who is allowed to say no to a late change.', owner: 'you', effort: 'a meeting' },
            { t: 'Write the first-month test', d: 'One number that proves it works, and the date it is read.', owner: 'you', effort: 'an hour' },
            { t: 'Walk one real case end to end', d: 'Before the build grows, follow a single item through every hand it touches.', owner: 'you', effort: 'half a day' }
          ] },
          { h: 'What I need from you', kind: 'text', body: 'The brief, one real example, and the name of the person who owns the handoff. I can work with those three.' }
        ],
        gaps: ['Who owns the handoff after launch'],
        followups: [],
        more: {}
      }
    };
  }

  function score(m, text) {
    var s = 0;
    if (m.match && m.match.test(text)) s += 2;
    var seen = {};
    (m.keywords || []).forEach(function (k) {
      if (seen[k]) return;
      if (text.indexOf(k) !== -1) { seen[k] = true; s += 1; }
    });
    return s;
  }

  function negated(m, text) {
    var k = (m.keywords || [])[0];
    if (!k) return false;
    var re = new RegExp("\\b(no|not|never|without|do not|does not|don't|doesn't)\\b(?:(?!\\b(?:but|and|however)\\b)[^.,]){0,18}\\b" + k + "\\w*\\b", 'i');
    return re.test(text);
  }

  function pick(text, ctx) {
    var t = norm(text);
    var list = [];
    for (var i = 0; i < MISSIONS.length; i++) {
      var m = MISSIONS[i];
      if (m.id === 'general') continue;
      var s = score(m, t);
      if (negated(m, t)) s -= 5;
      if (s > 0) list.push({ m: m, s: s });
    }
    list.sort(function (a, b) { return b.s - a.s; });

    var proj = ctx && (ctx.project || ctx.lastProject);
    if (proj) {
      var title = norm(proj);
      var about = /^(this|it|that|the project|the card|build notes|tell me about (this|it)|what about this)\b/.test(t) ||
                  (title && t.indexOf(title) !== -1);
      if (about && (!list.length || list[0].s < 3)) {
        return projectMission({
          project: proj,
          kind: ctx.kind,
          year: ctx.year,
          blurb: ctx.blurb,
          about: ctx.about
        });
      }
    }

    if (!list.length) return MISSIONS[MISSIONS.length - 1];
    if (list[0].s >= 3) {
      if (list[1] && list[1].s >= 3 && list[0].s - list[1].s <= 1) {
        return { ambiguous: [list[0].m, list[1].m] };
      }
      return list[0].m;
    }
    if (list[1] && list[1].s >= 2 && list[0].s - list[1].s <= 1) {
      return { ambiguous: [list[0].m, list[1].m] };
    }
    return list[0].m;
  }

  /* a follow-up continues the artefact you are looking at instead of
     starting a new mission — the chips promise exactly that */
  var last = null;
  var STORE = 'marvin.mind.v1';

  /* the transcript and the artefact survive a reload; so must the
     follow-ups that belong to them, or a restored chip starts a
     different mission */
  function saveLast() {
    try {
      if (!last) sessionStorage.removeItem(STORE);
      else sessionStorage.setItem(STORE, JSON.stringify({ id: last.mission.id, used: last.used }));
    } catch (e) {}
  }

  function restoreLast() {
    try {
      var raw = sessionStorage.getItem(STORE);
      if (!raw) return;
      var saved = JSON.parse(raw);
      var m = null;
      for (var i = 0; i < MISSIONS.length; i++) if (MISSIONS[i].id === saved.id) m = MISSIONS[i];
      if (!m) return;
      var art = api.artefactGet ? api.artefactGet() : null;
      if (!art) return;
      last = { mission: m, artefact: art, more: art.more || m.artefact.more || {}, used: saved.used || {}, focus: null };
    } catch (e) {}
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function followupFor(text) {
    if (!last || !last.more) return null;
    var want = norm(text);
    for (var k in last.more) if (norm(k) === want) return { key: k, spec: last.more[k] };
    return null;
  }

  function followupLabels() {
    if (!last || !last.more) return [];
    return Object.keys(last.more).filter(function (k) { return !last.used[k]; });
  }

  function follow(fu, id) {
    var spec = fu.spec;
    api.status('revising the plan', 'work');
    api.portrait('think');
    api.channel(2);
    if (api.trace.revise) api.trace.revise(fu.key);
    return wait(420).then(function () {
      if (!alive(id)) return;
      api.status('rewriting that part', 'work');
      return say(spec.say);
    }).then(function () {
      if (!alive(id)) return;
      return speak(spec.say);
    }).then(function () {
      if (!alive(id)) return;
      var art = last.artefact;
      if (spec.verdict) art.verdict = spec.verdict;
      if (spec.meta) art.meta = spec.meta;
      if (spec.replace) {
        var focus = -1;
        [].concat(spec.replace).forEach(function (rep) {
          var at = -1;
          art.sections.forEach(function (sec, i) { if (sec.h === rep.h) at = i; });
          if (at === -1) { art.sections.push(rep); at = art.sections.length - 1; }
          else art.sections[at] = rep;
          if (focus === -1) focus = at;
        });
        last.focus = focus;
      } else if (spec.section) {
        art.sections.push(spec.section);
        last.focus = art.sections.length - 1;
      }
      last.used[fu.key] = true;
      saveLast();
      api.artefact(art, last.focus);
      api.channel(3);
      api.status('done', 'done');
      api.portrait('happy', 1800);
      api.chips(followupLabels());
    }).then(function () {
      if (!alive(id)) return;
      api.status('', '');
      api.portrait('');
    }).catch(function (err) {
      if (window.console && console.warn) console.warn('[marvin] follow-up error', err);
      if (alive(id)) api.status('something broke on my side', '');
    });
  }

  /* ----------------------------------------------------------
     the loop
     ---------------------------------------------------------- */
  function say(text) { return api.type('marvin', text, (fast || !Voice.on()) ? 0 : 12); }

  function speak(text) {
    if (fast || !Voice.on()) return Promise.resolve();
    return new Promise(function (done) {
      Voice.speak(text, { end: done });
      setTimeout(done, Math.min(14000, 900 + text.length * 62));
    });
  }

  function intentPhase(m, id) {
    if (!alive(id)) return;
    api.channel(1);
    api.status('reading the request', 'work');
    api.portrait('think');
    api.signal(null);
    return say(m.intent).then(function () {
      if (!alive(id)) return;
      api.trace.intent(m.intent);
      return speak(m.intent);
    }).then(function () {
      if (!alive(id)) return;
      return wait(420);
    }).then(function () {
      if (!alive(id)) return;
      return say(m.commit);
    }).then(function () {
      if (!alive(id)) return;
      return speak(m.commit);
    });
  }

  function planPhase(m, id) {
    if (!alive(id)) return;
    api.status('committing to a plan', 'work');
    api.trace.plan(m.plan);
    api.channel(2);
    api.portrait('think');
    return wait(700);
  }

  function researchPhase(m, id) {
    if (!alive(id)) return;
    api.portrait('scan');
    var p = Promise.resolve();
    m.research.forEach(function (src, i) {
      p = p.then(function () {
        if (!alive(id)) return;
        api.status('reading ' + src.domain, 'work');
        api.trace.source(src, i);
        return wait(src.verdict === 'rejected' ? 900 : 1150);
      });
    });
    return p.then(function () {
      if (!alive(id)) return;
      if (api.trace.note) api.trace.note('Illustrative sources for this walkthrough \u2014 no live browsing.');
      var rej = m.research.filter(function (s) { return s.verdict === 'rejected'; }).length;
      if (rej) api.status('dropping a source that does not hold up', 'work');
      return m.researchSay ? speak(m.researchSay) : null;
    });
  }

  function verifyPhase(m, id) {
    if (!alive(id)) return;
    api.portrait('squint');
    api.status('checking what I found', 'work');
    var p = Promise.resolve();
    m.checks.forEach(function (c, i) {
      p = p.then(function () {
        if (!alive(id)) return;
        api.trace.check(c, i);
        return wait(760);
      });
    });
    return p.then(function () {
      if (!alive(id)) return;
      var failed = m.checks.filter(function (c) { return !c.ok; }).length;
      api.signal(failed ? 'thin' : 'strong', failed ? failed + ' open' : 'all clear');
      return speak(m.verifySay);
    });
  }

  function gapsPhase(m, id) {
    if (!alive(id)) return;
    api.trace.gaps(m.gaps);
    api.status('naming what I still do not know', 'work');
    return wait(560);
  }

  function clarifyPhase(m, id) {
    var base = m.clarifies || (m.clarify ? [m.clarify] : []);
    if (!alive(id) || !base.length) return;
    var fixed = base.filter(function (c) { return !c.when; }).length;
    var asked = 0;

    function askOne(c, label) {
      if (!alive(id)) return Promise.resolve();
      api.portrait('ask');
      api.status(label, 'ask');
      api.channel(1);
      return say(c.question).then(function () {
        if (!alive(id)) return;
        return speak(c.question);
      }).then(function () {
        if (!alive(id)) return;
        return api.clarify(c);
      }).then(function (res) {
        if (!alive(id) || !res) return;
        if (c.key) answers[c.key] = res;
        chosen = res;
        asked++;
        if (api.progress) api.progress(asked, fixed);
        api.portrait('think');
        api.channel(2);
        api.trace.assumption(res.decided ? res.labels[0] + ' \u2014 my call' : res.labels.join(', '));
        if (res.decided) {
          return say('You left it to me. ' + (c.decideWhy || 'I picked the option that needs the least change, and I will flag it if it stops fitting.'))
            .then(function () { return speak('I picked the one that needs the least change.'); });
        }
      });
    }

    var i = 0;
    function next() {
      while (i < base.length) {
        var c = base[i++];
        if (c.when && !c.when(answers)) continue;
        var label = c.when
          ? 'one more question'
          : (fixed > 1 ? 'question ' + (asked + 1) + ' of ' + fixed : 'one question, then I build');
        return askOne(c, label).then(next);
      }
      return Promise.resolve();
    }
    return next();
  }

  function executePhase(m, id) {
    if (!alive(id)) return;
    api.portrait('focus');
    api.status('building it', 'work');
    api.channel(2);
    var p = Promise.resolve();
    m.plan.forEach(function (_, i) {
      p = p.then(function () {
        if (!alive(id)) return;
        api.trace.step(i, 'run');
        return wait(520).then(function () {
          if (!alive(id)) return;
          api.trace.step(i, 'done');
        });
      });
    });
    return p;
  }

  function deliverPhase(m, id) {
    if (!alive(id)) return;
    api.status('done', 'done');
    /* a copy, so a follow-up can grow this artefact without mutating
       the mission definition for the next visitor */
    var art = JSON.parse(JSON.stringify(m.artefact));
    if (m.build) m.build(art, currentText, answers);
    if (chosen && m.clarify && m.clarify.apply) m.clarify.apply(art, chosen);
    if (!m.build) addAssumptions(art, m, chosen);
    last = {
      mission: m,
      artefact: art,
      more: art.more || {},
      used: {},
      focus: null
    };
    delete art.more;
    saveLast();
    api.artefact(last.artefact);
    api.channel(3);
    api.portrait('happy', 2200);
    return wait(420).then(function () {
      if (!alive(id)) return;
      var thin = art.meta && /thin/.test(art.meta.join(' '));
      api.signal(thin ? 'thin' : 'strong', thin ? 'thin, and said so' : 'strong');
      return speak(art.verdict);
    }).then(function () {
      if (!alive(id)) return;
      api.chips(followupLabels());
      api.portrait('');
    });
  }

  function play(mission, id) {
    return Promise.resolve()
      .then(function () { return intentPhase(mission, id); })
      .then(function () { return planPhase(mission, id); })
      .then(function () { return researchPhase(mission, id); })
      .then(function () { return verifyPhase(mission, id); })
      .then(function () { return gapsPhase(mission, id); })
      .then(function () { return clarifyPhase(mission, id); })
      .then(function () { return executePhase(mission, id); })
      .then(function () { return deliverPhase(mission, id); });
  }

  function addAssumptions(art, m, res) {
    var list = [];
    if (res && res.labels && res.labels.length) {
      list.push(res.decided
        ? 'You left the choice to me: ' + res.labels[0] + '.'
        : 'You said: ' + res.labels.join(', ') + '.');
    }
    (m.checks || []).forEach(function (c) {
      if (!c.ok) list.push('Still open: ' + c.label + (c.note ? ' \u2014 ' + c.note : '') + '.');
    });
    if (list.length) art.assumptions = list;
  }

  function withContext(m, ctx) {
    if (!ctx || !ctx.project || m.id !== 'general') return m;
    var c = {};
    for (var k in m) c[k] = m[k];
    c.intent = 'You were looking at ' + ctx.project + '. ' + m.intent;
    return c;
  }

  function intentClarify(list, id) {
    api.portrait('ask');
    api.status('one thing, then I know which way to go', 'ask');
    var q = 'Two of those sound close. Which is the one costing you time?';
    return say(q).then(function () {
      if (!alive(id)) return;
      return speak(q);
    }).then(function () {
      if (!alive(id)) return;
      return api.clarify({
        question: q,
        why: 'The fix is different for each one, and I would rather build the right one.',
        options: list.map(function (m) { return { label: m.label || m.id, note: m.intent }; })
      });
    }).then(function (res) {
      if (!alive(id) || !res) return;
      var pickM = list[0];
      list.forEach(function (m) { if (res.labels.indexOf(m.label || m.id) !== -1) pickM = m; });
      return play(pickM, id);
    });
  }

  /* ----------------------------------------------------------
     public
     ---------------------------------------------------------- */
  function handle(text, ctx) {
    pageCtx = ctx || null;
    chosen = null;
    answers = {};
    currentText = text;
    var fu = followupFor(text);
    if (fu) {
      var fid = ++runId;
      Voice.cancel();
      return Promise.resolve().then(function () { return follow(fu, fid); });
    }
    var id = ++runId;
    Voice.cancel();
    last = null;
    saveLast();
    api.trace.reset();
    api.artefactClear();
    api.channel(1);
    api.status('thinking', 'work');
    api.portrait('think');
    api.signal(null);
    var mission = pick(text, pageCtx);
    var run = mission && mission.ambiguous
      ? intentClarify(mission.ambiguous, id)
      : play(withContext(mission, pageCtx), id);
    return run.then(function () {
      if (alive(id)) api.status('', '');
    }).catch(function (err) {
      if (window.console && console.warn) console.warn('[marvin] mind error', err);
      if (alive(id)) api.status('something broke on my side', '');
    });
  }

  function cancel() {
    runId++;
    Voice.cancel();
  }

  window.__marvinMind = {
    attach: function (a) { api = a; restoreLast(); },
    handle: handle,
    cancel: cancel,
    skip: skip,
    voice: Voice,
    missions: MISSIONS
  };
})();
