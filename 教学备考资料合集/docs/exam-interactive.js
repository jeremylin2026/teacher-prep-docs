/* 备考题库 2867 题 · 交互作答 + 错题集 */
(function(){
  'use strict';

  var params = new URLSearchParams(location.search);
  var docId = params.get('doc') || 'exam800';
  var mode = params.get('mode') === 'wrong' ? 'wrong' : 'normal';
  var readOnly = mode === 'normal' && params.get('view') !== 'quiz';
  var QKEY = 'jy.exam.quiz.v3';
  var QVER = 3;

  var TYPE_NAME = {S:'单选题', M:'多选题', J:'判断题', F:'填空题'};
  function normalizeQuiz(raw){
    var q = {v:QVER, rounds:[[]], attempts:{}, results:{}};
    if(!raw || typeof raw !== 'object' || raw.v !== QVER) return q;
    if(Array.isArray(raw.rounds) && raw.rounds.length) q.rounds = raw.rounds;
    if(raw.attempts && typeof raw.attempts === 'object') q.attempts = raw.attempts;
    else if(raw.answered && typeof raw.answered === 'object'){
      Object.keys(raw.answered).forEach(function(r){
        q.attempts[r] = {};
        (raw.answered[r] || []).forEach(function(id){ q.attempts[r][id] = {ok:true, val:'', ts:0}; });
      });
    }
    if(raw.results && typeof raw.results === 'object') q.results = raw.results;
    return q;
  }
  var quiz = {v:QVER, rounds:[[]], attempts:{}, results:{}};
  try{ quiz = normalizeQuiz(JSON.parse(localStorage.getItem(QKEY) || 'null')); }catch(e){}
  try{ localStorage.removeItem('jy.exam.quiz.v1'); }catch(e){}
  try{ localStorage.removeItem('jy.exam.quiz.v2'); }catch(e){}

  function quizSig(q){
    try{ return JSON.stringify([q.rounds || [], q.attempts || {}, q.results || {}]); }catch(e){ return ''; }
  }
  function post(type, extra){
    try{
      if(!window.parent || window.parent === window) return;
      var msg = {__tabhost:1, type:type, doc:docId};
      if(extra) for(var k in extra) msg[k] = extra[k];
      window.parent.postMessage(msg, '*');
    }catch(e){}
  }
  function save(){
    try{ localStorage.setItem(QKEY, JSON.stringify(quiz)); }catch(e){}
    post('wrong', {quiz:quiz});
  }

  function norm(s){
    return String(s == null ? '' : s).replace(/[\s\u3000]/g,'').replace(/[，,、；;。．\.]/g,'').toLowerCase();
  }
  function choiceKey(s){
    return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z√×✓✗]/g,'').split('').sort().join('');
  }
  function answerParts(a){
    return String(a == null ? '' : a).split(/[\/｜|或]/).map(function(x){return norm(x);}).filter(Boolean);
  }
  function escapeHtml(s){
    return String(s).replace(/[&<>"']/g, function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  /* ---------- 解析题目 ---------- */
  var questions = [];
  [].forEach.call(document.querySelectorAll('.q'), function(el){
    var t = el.dataset.t || '';
    if(!TYPE_NAME[t]) return;
    var ansEl = el.querySelector('.ansline em') || el.querySelector('.fill-ans');
    var expEl = el.querySelector('.exp') || el.querySelector('.fill-exp');
    var qnEl = el.querySelector('.qn');
    var qtEl = el.querySelector('.qt');
    var group = el.closest('.qgroup');
    var h3 = group ? group.querySelector('h3') : null;
    var moduleName = '';
    if(h3){
      moduleName = [].filter.call(h3.childNodes, function(n){
        return n.nodeType === 3 || (n.nodeType === 1 && !/^(n|cnt)$/.test(n.className));
      }).map(function(n){return (n.textContent || '').trim();}).join('').trim();
    }
    questions.push({
      id:(qnEl ? qnEl.textContent.trim() : ''),
      type:t, module:el.dataset.m || '', moduleName:moduleName || '未分类',
      text:qtEl ? qtEl.textContent.trim() : '',
      options:[].map.call(el.querySelectorAll('.qopts span'), function(s){return s.textContent.trim();}),
      answer:ansEl ? ansEl.textContent.trim() : '',
      explanation:expEl ? expEl.innerHTML : '',
      el:el
    });
  });
  var byId = {};
  questions.forEach(function(q){ byId[q.id] = q; });

  /* ---------- 轮次与作答记录 ---------- */
  function currentRound(){
    for(var r=0;r<quiz.rounds.length;r++){
      var arr = quiz.rounds[r] || [];
      var atts = quiz.attempts[r] || {};
      if(arr.length && arr.some(function(id){return !atts[id];})) return r;
    }
    return Math.max(0, quiz.rounds.length - 1);
  }
  function getAttempt(q){
    if(mode === 'wrong') return (quiz.attempts[currentRound()] || {})[q.id] || null;
    return quiz.results[q.id] || null;
  }
  function record(q, val, ok){
    var ts = Date.now();
    quiz.results[q.id] = {ok:ok, val:val, ts:ts};
    if(mode === 'wrong'){
      var r = currentRound();
      if(!quiz.attempts[r]) quiz.attempts[r] = {};
      quiz.attempts[r][q.id] = {ok:ok, val:val, ts:ts};
      if(!ok){
        if(!quiz.rounds[r+1]) quiz.rounds[r+1] = [];
        if(quiz.rounds[r+1].indexOf(q.id) < 0) quiz.rounds[r+1].push(q.id);
      }
    }else if(!ok){
      if(quiz.rounds[0].indexOf(q.id) < 0) quiz.rounds[0].push(q.id);
    }
    save();
    if(mode === 'wrong') afterWrongAnswer(r);
  }
  function afterWrongAnswer(r){
    var arr = quiz.rounds[r] || [];
    var atts = quiz.attempts[r] || {};
    var done = arr.every(function(id){return !!atts[id];});
    if(done && quiz.rounds[r+1] && quiz.rounds[r+1].length) wrongMode();
    else updateWrongHead(r);
  }

  /* ---------- 反馈与锁定 ---------- */
  function showFeedback(q, fb, ok, val, locked, withExplain){
    var head = '<div class="quiz-verdict ' + (ok ? 'ok' : 'bad') + '">' +
      (ok ? '✓ 回答正确' : '✗ 回答错误') + '</div>';
    var yours = locked && val ? '<div class="quiz-yours">你的答案：<b>' + escapeHtml(val) + '</b></div>' : '';
    var explain = withExplain === false ? '' :
      '<div class="quiz-explain"><b>正确答案：</b>' + escapeHtml(q.answer) +
      (q.explanation ? '<br>' + q.explanation : '') + '</div>';
    fb.innerHTML = head + yours + explain;
    q.el.classList.add(ok ? 'answered-ok' : 'answered-bad');
    if(locked) q.el.classList.add('locked');
  }
  function feedbackBox(q){
    var fb = document.createElement('div');
    fb.className = 'quiz-fb';
    q.el.appendChild(fb);
    return fb;
  }
  function submitButton(label){
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiz-submit';
    b.textContent = label;
    return b;
  }
  function lock(it){
    if(it) it.disabled = true;
  }

  /* ---------- 控件 ---------- */
  function buildButtons(q, multi){
    var wrap = document.createElement('div');
    wrap.className = 'quiz-opts';
    var btns = [];
    q.options.forEach(function(text, idx){
      var key = String.fromCharCode(65 + idx);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qopt-btn';
      b.dataset.k = key;
      b.innerHTML = '<span class="k">' + key + '</span><span class="txt">' + escapeHtml(text.replace(/^[A-D][\.、]\s*/,'')) + '</span>';
      wrap.appendChild(b);
      btns.push(b);
    });
    q.el.appendChild(wrap);
    var fb = feedbackBox(q);
    var submit = null;
    if(multi){
      submit = submitButton('确认提交');
      wrap.appendChild(submit);
    }

    function current(){
      return btns.filter(function(b){return b.classList.contains('sel');})
                 .map(function(b){return b.dataset.k;}).join('');
    }
    function grade(){
      var val = current();
      if(!val) return;
      var ok = choiceKey(val) === choiceKey(q.answer);
      btns.forEach(function(b){
        b.classList.remove('right','wrongpick');
        if(choiceKey(q.answer).indexOf(b.dataset.k) >= 0) b.classList.add('right');
        else if(b.classList.contains('sel')) b.classList.add('wrongpick');
      });
      showFeedback(q, fb, ok, val, mode === 'wrong');
      record(q, val, ok);
      if(mode === 'wrong'){ btns.forEach(lock); lock(submit); }
    }
    btns.forEach(function(b){
      b.addEventListener('click', function(){
        if(mode === 'wrong' && getAttempt(q)) return;
        if(multi){ b.classList.toggle('sel'); }
        else { btns.forEach(function(x){x.classList.remove('sel','right','wrongpick');}); b.classList.add('sel'); grade(); }
      });
    });
    if(submit) submit.addEventListener('click', grade);
    restore(q, btns, null, submit);
  }

  function buildJudge(q){
    var wrap = document.createElement('div');
    wrap.className = 'quiz-opts judge';
    var btns = [];
    [['√','正确'],['×','错误']].forEach(function(pair){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'qopt-btn judge-btn';
      b.dataset.k = pair[0];
      b.textContent = pair[1] + ' ' + pair[0];
      wrap.appendChild(b);
      btns.push(b);
    });
    q.el.appendChild(wrap);
    var fb = feedbackBox(q);
    function grade(b){
      var ok = norm(b.dataset.k) === norm(q.answer);
      btns.forEach(function(x){x.classList.remove('sel','right','wrongpick');});
      b.classList.add('sel', ok ? 'right' : 'wrongpick');
      if(!ok){
        btns.forEach(function(x){ if(norm(x.dataset.k) === norm(q.answer)) x.classList.add('right'); });
      }
      showFeedback(q, fb, ok, b.dataset.k, mode === 'wrong');
      record(q, b.dataset.k, ok);
      if(mode === 'wrong') btns.forEach(lock);
    }
    btns.forEach(function(b){
      b.addEventListener('click', function(){
        if(mode === 'wrong' && getAttempt(q)) return;
        grade(b);
      });
    });
    restore(q, btns, null, null);
  }

  function buildFill(q){
    var wrap = document.createElement('div');
    wrap.className = 'quiz-fill';
    var input = document.createElement('input');
    input.type = 'text';
    input.className = 'fillinp';
    input.placeholder = '输入答案';
    input.autocomplete = 'off';
    input.spellcheck = false;
    wrap.appendChild(input);
    var submit = submitButton('确认答案');
    wrap.appendChild(submit);
    q.el.appendChild(wrap);
    var ansBox = document.createElement('div');
    ansBox.className = 'fill-ans';
    ansBox.innerHTML = '<b>参考答案：</b><span>' + escapeHtml(q.answer) + '</span>' +
      (q.explanation ? '<div class="exp">' + q.explanation + '</div>' : '');
    q.el.appendChild(ansBox);
    var fb = feedbackBox(q);
    function grade(){
      var val = input.value.trim();
      if(!val) return;
      var ok = answerParts(q.answer).some(function(a){return a === norm(val);});
      input.classList.add(ok ? 'right' : 'wrongpick');
      showFeedback(q, fb, ok, val, mode === 'wrong', false);
      record(q, val, ok);
      if(mode === 'wrong'){ lock(input); lock(submit); }
    }
    submit.addEventListener('click', grade);
    input.addEventListener('keydown', function(e){ if(e.key === 'Enter') grade(); });
    restore(q, [], input, submit);
  }

  function restore(q, btns, input, submit){
    var a = getAttempt(q);
    if(!a) return;
    var val = String(a.val || '');
    if(q.type === 'F'){
      input.value = val;
    }else{
      var keys = choiceKey(val);
      btns.forEach(function(b){ if(keys.indexOf(b.dataset.k) >= 0) b.classList.add('sel'); });
    }
    var fb = q.el.querySelector('.quiz-fb');
    showFeedback(q, fb, !!a.ok, val, mode === 'wrong', q.type !== 'F');
    if(mode === 'wrong'){
      btns.forEach(lock);
      lock(input);
      lock(submit);
    }
  }

  function setup(q){
    if(readOnly){
      var aw = q.el.querySelector('.answrap');
      if(aw) aw.open = true;
      return;
    }
    var opts = q.el.querySelector('.qopts');
    if(opts) opts.parentNode.removeChild(opts);
    if(q.type === 'F') return;  /* 填空：答案已填在横线上，下方直接展示解析 */
    if(q.type === 'S') buildButtons(q, false);
    else if(q.type === 'M') buildButtons(q, true);
    else if(q.type === 'J') buildJudge(q);
    var ans = q.el.querySelector('.answrap');
    if(ans) ans.parentNode.removeChild(ans);
  }

  /* ---------- 错题集 ---------- */
  var wrongHeadEl = null;
  function updateWrongHead(forcedRound){
    if(!wrongHeadEl) return;
    var r = (typeof forcedRound === 'number') ? forcedRound : currentRound();
    var arr = quiz.rounds[r] || [];
    var atts = quiz.attempts[r] || {};
    var done = arr.filter(function(id){return !!atts[id];}).length;
    var answeredCount = questions.filter(function(q){return !!quiz.results[q.id];}).length;
    wrongHeadEl.innerHTML = '<h1>错题集 · 第 ' + (r+1) + ' 轮</h1>' +
      '<p>共 ' + arr.length + ' 道错题；本轮已完成 ' + done + ' 道。全部题目已作答 ' + answeredCount + ' / ' + questions.length + ' 道。</p>' +
      '<p class="hint-mini">重做仍错的题目会自动进入下一轮错题集。</p>' +
      '<button type="button" class="wrong-reset" id="wrongResetBtn">重置错题集</button>';
    document.getElementById('wrongResetBtn').addEventListener('click', resetWrong);
  }

  function resetWrong(){
    if(!window.confirm('重置后所有错题将隐藏答案，重新作答。确定继续吗？')) return;
    var all = [];
    quiz.rounds.forEach(function(arr){
      (arr || []).forEach(function(id){ if(all.indexOf(id) < 0) all.push(id); });
    });
    all.forEach(function(id){ delete quiz.results[id]; });
    quiz.rounds = [all];
    quiz.attempts = {};
    save();
    wrongMode();
  }

  function wrongMode(){
    var keepY = (window.pageYOffset || document.documentElement.scrollTop || 0);
    var wrap = document.querySelector('.wrap');
    wrap.innerHTML = '';
    var r = currentRound();
    var ids = (quiz.rounds[r] || []).slice();
    wrongHeadEl = document.createElement('div');
    wrongHeadEl.className = 'wrong-head';
    wrap.appendChild(wrongHeadEl);
    updateWrongHead();

    if(!ids.length){
      var empty = document.createElement('div');
      empty.className = 'wrong-empty';
      empty.innerHTML = '<h2>暂无错题</h2><p>先完成全部题目，或当前错题已全部攻克。</p>';
      wrap.appendChild(empty);
      window.scrollTo(0, keepY);
      return;
    }

    var order = {S:0,M:1,J:2,F:3};
    ids.sort(function(a,b){
      var qa=byId[a], qb=byId[b];
      if(!qa || !qb) return 0;
      if(order[qa.type] !== order[qb.type]) return order[qa.type] - order[qb.type];
      return String(a).localeCompare(String(b), 'zh', {numeric:true});
    });

    var lastType = '', lastMod = '', box = null;
    ids.forEach(function(id){
      var q = byId[id];
      if(!q) return;
      var typeKey = TYPE_NAME[q.type];
      var modKey = q.moduleName;
      if(typeKey !== lastType || modKey !== lastMod){
        lastType = typeKey; lastMod = modKey;
        var g = document.createElement('div');
        g.className = 'wrong-group';
        g.innerHTML = '<h2>' + escapeHtml(typeKey) + ' · ' + escapeHtml(modKey) + '</h2>';
        wrap.appendChild(g);
        box = document.createElement('div');
        g.appendChild(box);
      }
      var card = q.el.cloneNode(true);
      box.appendChild(card);
      setup({
        id:q.id, type:q.type, module:q.module, moduleName:q.moduleName,
        text:q.text, options:q.options, answer:q.answer, explanation:q.explanation, el:card
      });
    });
    window.scrollTo(0, keepY);
  }

  function normalMode(){
    questions.forEach(setup);
    var tool = document.querySelector('.card .tools');
    if(tool){
      if(readOnly){
        tool.innerHTML = '<span style="font-size:12px;color:var(--muted)">阅读模式：全部答案与解析已展开，暂不作答；填空题答案已填在横线上。</span>' +
          '<button class="tbtn act2" id="btnQuizMode" type="button">切换到做题模式</button>';
        var b = document.getElementById('btnQuizMode');
        if(b) b.addEventListener('click', function(){
          var u = new URL(location.href);
          u.searchParams.set('view', 'quiz');
          location.href = u.toString();
        });
      }else{
        tool.innerHTML = '<span style="font-size:12px;color:var(--muted)">做题模式：单选/判断点选即判；多选题选好后点「确认提交」；填空题答案已填在横线上，下方附解析。答错的题会进入「错题集」。</span>' +
          '<button class="tbtn act2" id="btnReadMode" type="button">切换到阅读模式</button>';
        var rb = document.getElementById('btnReadMode');
        if(rb) rb.addEventListener('click', function(){
          var u = new URL(location.href);
          u.searchParams.delete('view');
          location.href = u.toString();
        });
      }
    }
  }

  /* ---------- 与外层同步 ---------- */
  window.addEventListener('message', function(e){
    var d = e.data;
    if(!d || d.__tabhost !== 1) return;
    if(d.type === 'syncData' && d.quiz && (d.doc === 'exam800' || d.doc === 'wrong')){
      var incoming = normalizeQuiz(d.quiz);
      var changed = quizSig(incoming) !== quizSig(quiz);
      quiz = incoming;
      try{ localStorage.setItem(QKEY, JSON.stringify(quiz)); }catch(err){}
      if(mode === 'wrong' && changed) wrongMode();
    }
  });

  if(mode === 'wrong') wrongMode(); else normalMode();
  post('wrongReady', {quiz:quiz, mode:mode});
})();
