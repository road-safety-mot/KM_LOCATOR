/* قائمة الإعدادات: التبويبات + كلمة السر + المستخدمون + الخروج التلقائي + الرابط المباشر */
(function(){
  var B=window.KMBridge;if(!B)return;
  var $=function(id){return document.getElementById(id)};
  var sb=B.sb();
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function toast(m,t){var el=$('toast');if(!el)return;el.className='toast '+(t||'info');$('toastText').textContent=m;el.hidden=false;setTimeout(function(){el.hidden=true;},4000);}
  var tab='acc',cfg={idle:{owner:0,engineer:0,observer:0}},users=[],openId=null,busy=false;
  var params=new URLSearchParams(location.search),GO=params.get('go'),goDone=false;

  // ---------- التبويبات ----------
  function tabsFor(){
    var on=!!B.user(),d=[['acc','الحساب']];
    if(on){d.push(['files','رفع ملف'],['trk','المسارات']);}
    if(on&&B.isAdmin())d.push(['usr','المستخدمون']);
    if(on&&B.isOwner())d.push(['gen','إعدادات عامة']);
    return d;
  }
  function showTab(t){
    var d=tabsFor();if(!d.some(function(x){return x[0]===t;}))t='acc';
    tab=t;var h='';
    d.forEach(function(x){h+='<button type="button" class="wtab'+(x[0]===t?' on':'')+'" data-t="'+x[0]+'">'+x[1]+'</button>';});
    $('sTabs').innerHTML=h;$('sTabs').hidden=d.length<2;
    [].forEach.call(document.querySelectorAll('#routesModal [data-pane]'),function(p){p.hidden=p.dataset.pane!==t;});
    if(t==='files'){renderRoads();if(window.KMNotes)KMNotes.render();}
    if(t==='usr')loadUsers();
    if(t==='gen')renderGen();
  }
  $('sTabs').addEventListener('click',function(e){var b=e.target.closest('.wtab');if(b)showTab(b.dataset.t);});

  // ---------- كلمة السر ----------
  function myMsg(m,c){var el=$('myPwMsg');el.hidden=!m;el.className='fb '+(c||'info');el.textContent=m||'';}
  $('newPwBtn').addEventListener('click',async function(){
    var pw=$('newPw').value;if(pw.length<8){myMsg('كلمة السر 8 أحرف على الأقل.','err');return;}
    var r=await sb.auth.updateUser({password:pw});
    if(r.error){myMsg('تعذّر الحفظ: '+r.error.message,'err');return;}
    $('newPw').value='';myMsg('✔ تم تغيير كلمة السر.','ok');
  });
  $('forgotBtn').addEventListener('click',async function(){
    var u=$('loginUser').value.trim().toLowerCase(),er=$('lockErr');er.hidden=false;er.className='fb err';
    if(u.indexOf('@')<1){er.textContent='اكتب إيميلك في خانة اسم المستخدم أولاً. المراقب يطلب من المهندس أو المدير تغيير كلمة سره.';return;}
    var r=await sb.auth.resetPasswordForEmail(u,{redirectTo:location.origin+location.pathname});
    if(r.error){er.textContent='تعذّر الإرسال: '+r.error.message;return;}
    er.className='fb ok';er.textContent='أُرسل رابط تغيير كلمة السر إلى إيميلك.';
  });
  sb.auth.onAuthStateChange(function(ev){
    if(ev==='PASSWORD_RECOVERY'){
      $('routesModal').hidden=false;showTab('acc');$('myPw').hidden=false;
      myMsg('اكتب كلمة السر الجديدة ثم احفظ.','info');
    }
  });

  // ---------- المستخدمون ----------
  async function call(body){
    var r=await sb.functions.invoke('km-users',{body:body});
    if(r.error){
      var m=r.error.message||'تعذّر الاتصال';
      try{if(r.error.context&&r.error.context.json){var j=await r.error.context.json();if(j&&j.error)m=j.error;}}catch(e){}
      if(/Failed to send|FunctionsFetch|fetch/i.test(m))m='دالة km-users غير منشورة أو لا يمكن الوصول لها. راجع خطوات النشر.';
      return {error:m};
    }
    if(r.data&&r.data.error)return {error:r.data.error};
    return {data:r.data};
  }
  var RL={engineer:'مهندس',observer:'مراقب'};
  function usrMsg(m,c){var el=$('usrMsg');if(!el)return;el.hidden=!m;el.className='fb '+(c||'info');el.textContent=m||'';}
  function renderUsers(){
    var owner=B.isOwner(),h='';
    h+='<div class="wcard"><b>إضافة مستخدم</b>';
    if(owner)h+='<label class="l">النوع</label><select id="uRole"><option value="observer">مراقب (فريق)</option><option value="engineer">مهندس</option></select>';
    else h+='<input type="hidden" id="uRole" value="observer">';
    h+='<label class="l">الاسم الظاهر</label><input id="uName" placeholder="مثل: محمد أحمد">'+
      '<div id="uObs"><label class="l">رقم الفريق</label><input id="uTeam" type="number" min="1" class="ltr" value="1">'+
      '<label class="l">اسم الدخول (إنجليزي صغير بدون مسافات)</label><input id="uLogin" class="ltr" autocapitalize="none" placeholder="mohammed1"></div>'+
      '<div id="uEng" hidden><label class="l">الإيميل (للدخول واستعادة كلمة السر)</label><input id="uMail" type="email" class="ltr" autocapitalize="none"></div>'+
      '<label class="l">كلمة السر (8 أحرف فأكثر)</label><input id="uPw" type="text" class="ltr" autocomplete="off">'+
      '<button class="btn em full" id="uAdd" type="button" style="margin-top:8px">إنشاء الحساب</button></div>';
    h+='<div class="fb info" id="usrMsg" hidden></div>';
    if(!users.length)h+='<div class="fb info">لا يوجد مستخدمون بعد.</div>';
    users.forEach(function(u){
      var op=openId===u.id;
      h+='<div class="wcard" data-uid="'+esc(u.id)+'"><div class="wc-h"><b>'+esc(u.full_name||'')+'</b><span class="wst">'+(RL[u.role]||u.role)+(u.team_no?' · فريق '+u.team_no:'')+'</span></div>'+
        '<div class="wc-s ltr">'+esc(u.email)+'</div>'+
        '<button class="btn lt sm" data-a="u-open">'+(op?'إغلاق':'إدارة')+'</button>';
      if(op){
        h+='<div class="stack" style="margin-top:8px"><label class="l">الاسم</label><input class="eName" value="'+esc(u.full_name||'')+'">'+
          (u.role==='observer'?'<label class="l">رقم الفريق</label><input class="eTeam ltr" type="number" min="1" value="'+(u.team_no||1)+'">':'')+
          '<label class="l">كلمة سر جديدة (اتركها فارغة بدون تغيير)</label><input class="ePw ltr" type="text" autocomplete="off">'+
          '<div class="wrow2"><button class="btn em sm" data-a="u-save">حفظ</button><button class="btn lt sm" style="color:var(--red)" data-a="u-del">حذف الحساب</button></div></div>';
      }
      h+='</div>';
    });
    $('usrBox').innerHTML=h;syncRole();
  }
  function syncRole(){var r=$('uRole')&&$('uRole').value;if(!$('uObs'))return;$('uObs').hidden=r!=='observer';$('uEng').hidden=r!=='engineer';}
  async function loadUsers(){
    $('usrBox').innerHTML='<div class="fb info">جاري التحميل...</div>';
    var r=await call({action:'list'});
    if(r.error){$('usrBox').innerHTML='<div class="fb err">'+esc(r.error)+'</div>';return;}
    users=r.data.users||[];renderUsers();
  }
  $('usrBox').addEventListener('change',function(e){if(e.target.id==='uRole')syncRole();});
  $('usrBox').addEventListener('click',async function(e){
    if(busy)return;
    if(e.target.id==='uAdd'){
      var role=$('uRole').value,body={action:'create',role:role,full_name:$('uName').value.trim(),password:$('uPw').value};
      if(role==='observer'){body.team_no=$('uTeam').value;body.username=$('uLogin').value.trim().toLowerCase();}else body.email=$('uMail').value.trim();
      busy=true;var r=await call(body);busy=false;
      if(r.error){usrMsg(r.error,'err');return;}
      await loadUsers();usrMsg('✔ تم إنشاء الحساب.','ok');return;
    }
    var b=e.target.closest('button[data-a]');if(!b)return;
    var card=b.closest('[data-uid]');if(!card)return;var id=card.dataset.uid,a=b.dataset.a;
    if(a==='u-open'){openId=openId===id?null:id;renderUsers();return;}
    if(a==='u-save'){
      var body2={action:'update',id:id,full_name:card.querySelector('.eName').value.trim()};
      var t=card.querySelector('.eTeam');if(t)body2.team_no=t.value;
      var pw=card.querySelector('.ePw').value;if(pw)body2.password=pw;
      busy=true;var r2=await call(body2);busy=false;
      if(r2.error){usrMsg(r2.error,'err');return;}
      openId=null;await loadUsers();usrMsg('✔ تم الحفظ.','ok');return;
    }
    if(a==='u-del'){
      if(!confirm('حذف هذا الحساب نهائياً؟ الأعمال التي أضافها تبقى محفوظة.'))return;
      busy=true;var r3=await call({action:'delete',id:id});busy=false;
      if(r3.error){usrMsg(r3.error,'err');return;}
      openId=null;await loadUsers();usrMsg('✔ تم الحذف.','ok');
    }
  });

  // ---------- دليل أسماء الطرق (رقم الطريق -> الاسم) ----------
  function parseRoads(aoa){
    var rows=(aoa||[]).filter(function(r){return r&&r.some(function(c){return String(c).trim()!=='';});});
    if(!rows.length)return [];
    var hd=rows[0].map(function(c){return String(c).replace(/[\s\u200e\u200f]/g,'');});
    var hi=hd.findIndex(function(c){return c.indexOf('رقمالطريق')>=0;});
    if(hi<0)hi=hd.findIndex(function(c){return /رقم/.test(c)&&!/عقد/.test(c);});
    var hn=hd.findIndex(function(c){return c.indexOf('اسمالطريق')>=0;});
    if(hn<0)hn=hd.findIndex(function(c){return /اسم/.test(c);});
    var hasHdr=hi>=0&&hn>=0&&hi!==hn,nc=0,mc=1;
    if(hasHdr){nc=hi;mc=hn;}
    var body=hasHdr?rows.slice(1):rows,out={};
    body.forEach(function(r){
      var n=String(r[nc]==null?'':r[nc]).trim(),m=String(r[mc]==null?'':r[mc]).trim();
      if(!n||!m)return;
      var ex={};
      if(hasHdr)rows[0].forEach(function(h,i){var k=String(h).trim(),v=r[i];if(i===nc||i===mc||!k||v==null||String(v).trim()==='')return;ex[k]=typeof v==='number'?v:String(v).trim();});
      out[B.nz(n)]={road_number:B.nz(n).replace(/\.0$/,''),road_name:m,extra:ex};
    });
    return Object.keys(out).map(function(k){return out[k];});
  }
  function roadsMsg(m,c){var el=$('roadsMsg');if(!el)return;el.hidden=!m;el.className='fb '+(c||'info');el.textContent=m||'';}
  var RL_LIST=[],roadQ='',roadOpen=false;
  async function renderRoads(keepMsg){
    var box=$('roadsBox');if(!B.user()||!B.isAdmin()){box.hidden=true;return;}
    box.hidden=false;
    var r=await B.sb().from('km_road_names').select('road_number,road_name');
    RL_LIST=(r.data||[]).slice().sort(function(a,b){return String(a.road_number).localeCompare(String(b.road_number),undefined,{numeric:true});});
    var prev=$('roadsMsg')&&!$('roadsMsg').hidden?[$('roadsMsg').textContent,$('roadsMsg').className]:null;
    var h='<div class="wrow2"><b class="grow">أسماء الطرق ('+RL_LIST.length+')</b>'+
      '<button type="button" class="btn lt sm" id="roadsPick">رفع ملف</button>'+
      '<button type="button" class="btn lt sm" data-a="rn-toggle">'+(roadOpen?'إخفاء':'إدارة / إضافة')+'</button></div>'+
      '<input type="file" id="roadsFile" accept=".xlsx,.xls,.csv" hidden><div class="fb info" id="roadsMsg" hidden></div>';
    if(roadOpen){
      var q=roadQ.trim(),shown=q?RL_LIST.filter(function(x){return (x.road_number+' '+x.road_name).indexOf(q)>=0;}):RL_LIST;
      h+='<div class="fb info" style="font-size:.75rem">الملف: عمودان «رقم الطريق» و«اسم الطريق» على الأقل. بقية الأعمدة (السرعة، النوع، رقم العقد...) تُحفظ مخفية.</div>'+
        '<div class="wrow2"><div style="width:80px"><input id="rnNum" class="ltr" placeholder="الرقم"></div><div class="grow"><input id="rnName" placeholder="اسم الطريق"></div><button type="button" class="btn em sm" data-a="rn-add">إضافة</button></div>';
      if(RL_LIST.length>6)h+='<input id="rnSearch" placeholder="بحث" value="'+esc(roadQ)+'">';
      h+='<div style="max-height:260px;overflow:auto" class="stack">';
      shown.forEach(function(x){
        h+='<div class="wrow2" data-rn="'+esc(x.road_number)+'"><b class="ltr" style="min-width:36px">'+esc(x.road_number)+'</b><div class="grow"><input class="rnEdit" value="'+esc(x.road_name)+'"></div>'+
          '<button type="button" class="btn lt sm" data-a="rn-save">حفظ</button><button type="button" class="btn lt sm" style="color:var(--red)" data-a="rn-del">حذف</button></div>';
      });
      if(!shown.length)h+='<div class="fb info">'+(RL_LIST.length?'لا نتائج.':'لا توجد أسماء بعد.')+'</div>';
      h+='</div>';
      if(RL_LIST.length)h+='<button type="button" class="btn lt sm" style="color:var(--red);align-self:flex-start" data-a="rn-all">حذف كل الأسماء</button>';
    }
    box.innerHTML=h;
    if(keepMsg&&prev){var el=$('roadsMsg');el.hidden=false;el.textContent=prev[0];el.className=prev[1];}
    var sr=$('rnSearch');if(sr&&roadQ){sr.focus();sr.setSelectionRange(roadQ.length,roadQ.length);}
  }
  $('roadsBox').addEventListener('input',function(e){if(e.target.id==='rnSearch'){roadQ=e.target.value;clearTimeout(renderRoads.t);renderRoads.t=setTimeout(function(){renderRoads(true);},250);}});
  $('roadsBox').addEventListener('click',async function(e){
    if(e.target.id==='roadsPick'){$('roadsFile').click();return;}
    var b=e.target.closest('button[data-a]');if(!b)return;var a=b.dataset.a,sb2=B.sb(),res;
    if(a==='rn-toggle'){roadOpen=!roadOpen;await renderRoads();return;}
    if(a==='rn-add'){
      var n=B.nz($('rnNum').value).replace(/\.0$/,''),m=$('rnName').value.trim();
      if(!n||!m){roadsMsg('اكتب رقم الطريق واسمه.','err');return;}
      res=await sb2.from('km_road_names').upsert([{road_number:n,road_name:m}],{onConflict:'road_number'});
      if(res.error){roadsMsg('تعذّر الحفظ: '+res.error.message,'err');return;}
      await B.reloadRoadNames();await renderRoads();roadsMsg('✔ تم الحفظ.','ok');return;
    }
    var card=b.closest('[data-rn]'),num=card?card.dataset.rn:'';
    if(a==='rn-save'){
      var nm=card.querySelector('.rnEdit').value.trim();if(!nm){roadsMsg('الاسم فارغ. استخدم حذف لإزالته.','err');return;}
      res=await sb2.from('km_road_names').update({road_name:nm}).eq('road_number',num);
      if(res.error){roadsMsg('تعذّر الحفظ: '+res.error.message,'err');return;}
      await B.reloadRoadNames();roadsMsg('✔ تم حفظ اسم الطريق '+num+'.','ok');return;
    }
    if(a==='rn-del'){
      if(!confirm('حذف اسم الطريق '+num+'؟'))return;
      res=await sb2.from('km_road_names').delete().eq('road_number',num);
      if(res.error){roadsMsg('تعذّر الحذف: '+res.error.message,'err');return;}
      await B.reloadRoadNames();await renderRoads();roadsMsg('✔ تم الحذف.','ok');return;
    }
    if(a==='rn-all'){
      if(!confirm('حذف كل أسماء الطرق ('+RL_LIST.length+')؟ يمكنك رفع الملف من جديد بعدها.'))return;
      res=await sb2.from('km_road_names').delete().neq('road_number','');
      if(res.error){roadsMsg('تعذّر الحذف: '+res.error.message,'err');return;}
      await B.reloadRoadNames();await renderRoads();roadsMsg('✔ تم حذف كل الأسماء.','ok');
    }
  });
  $('roadsBox').addEventListener('change',async function(e){
    if(e.target.id!=='roadsFile')return;
    var f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
    if(!window.XLSX){roadsMsg('مكتبة قراءة Excel لم تُحمَّل. تأكد من الاتصال بالإنترنت وحدّث الصفحة.','err');return;}
    try{
      var wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
      var items=parseRoads(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:''}));
      if(!items.length){roadsMsg('لم أجد صفوفاً فيها رقم الطريق واسمه. تأكد من وجود عمودين.','err');return;}
      var note='',r=await B.sb().from('km_road_names').upsert(items,{onConflict:'road_number'});
      if(r.error&&/extra/i.test(r.error.message||'')){
        r=await B.sb().from('km_road_names').upsert(items.map(function(x){return {road_number:x.road_number,road_name:x.road_name};}),{onConflict:'road_number'});
        note=' (الأعمدة الإضافية لم تُحفظ: شغّل km_roads_v2.sql ثم أعد الرفع)';
      }
      if(r.error){roadsMsg('تعذّر الحفظ: '+r.error.message+' (هل شغّلت km_roads.sql؟)','err');return;}
      await B.reloadRoadNames();await renderRoads();roadsMsg('✔ تم حفظ '+items.length+' اسم طريق.'+note,note?'info':'ok');
    }catch(err){roadsMsg('تعذّرت قراءة الملف: '+err.message,'err');}
  });

  // ---------- إعدادات عامة: مدة الخروج التلقائي ----------
  var HRS=[[0,'بدون خروج تلقائي'],[1,'ساعة'],[5,'5 ساعات'],[10,'10 ساعات'],[12,'12 ساعة'],[24,'24 ساعة']];
  function renderGen(){
    function sel(role,lbl){return '<label class="l">'+lbl+'</label><select data-r="'+role+'">'+HRS.map(function(x){return '<option value="'+x[0]+'"'+((cfg.idle[role]||0)===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')+'</select>';}
    $('genBox').innerHTML='<div class="fb info">مدة عدم النشاط قبل تسجيل الخروج تلقائياً</div>'+sel('owner','المدير')+sel('engineer','المهندسون')+sel('observer','المراقبون')+
      '<button class="btn em full" id="genSave" type="button" style="margin-top:8px">حفظ</button><div class="fb info" id="genMsg" hidden></div>';
  }
  $('genBox').addEventListener('click',async function(e){
    if(e.target.id!=='genSave')return;
    var idle={};[].forEach.call($('genBox').querySelectorAll('select[data-r]'),function(s){idle[s.dataset.r]=parseInt(s.value,10)||0;});
    var r=await sb.from('km_app_settings').update({data:{idle:idle}}).eq('id',1).select('id');
    var m=$('genMsg');m.hidden=false;
    if(r.error||!r.data||!r.data.length){m.className='fb err';m.textContent='تعذّر الحفظ (للمدير الرئيسي فقط، وتأكد من تشغيل km_roles.sql).';return;}
    cfg.idle=idle;m.className='fb ok';m.textContent='✔ تم الحفظ.';
  });
  async function loadCfg(){
    var r=await sb.from('km_app_settings').select('data').eq('id',1).maybeSingle();
    if(r&&r.data&&r.data.data&&r.data.data.idle)cfg.idle=r.data.data.idle;
  }

  // ---------- الخروج التلقائي ----------
  var ACT='km_last_act',timer=null,lastW=0;
  function stamp(force){var n=Date.now();if(!force&&n-lastW<15000)return;lastW=n;try{localStorage.setItem(ACT,String(n));}catch(e){}}
  ['click','keydown','touchstart','pointerdown'].forEach(function(ev){document.addEventListener(ev,function(){if(B.user())stamp(false);},{passive:true,capture:true});});
  function check(){
    if(!B.user())return;
    var h=cfg.idle[B.role()]||0;if(!h)return;
    var last=0;try{last=parseInt(localStorage.getItem(ACT)||'0',10)||0;}catch(e){}
    if(last&&Date.now()-last>h*3600000){B.logout();$('worksModal').hidden=true;toast('تم تسجيل خروجك تلقائياً لعدم النشاط.','info');}
  }
  document.addEventListener('visibilitychange',function(){if(!document.hidden)check();});

  // ---------- ربط الدخول ----------
  async function onAuth(){
    var on=!!B.user();
    $('myPw').hidden=!on;
    $('forgotBtn').hidden=on;
    if(on){await loadCfg();check();if(B.user()){stamp(true);if(!timer)timer=setInterval(check,30000);}}
    else{if(timer){clearInterval(timer);timer=null;}}
    if(!$('routesModal').hidden)showTab(tab);
    if(GO==='works'&&!goDone){
      if(B.user()){goDone=true;$('openWorks').click();}
      else{$('routesModal').hidden=false;showTab('acc');var er=$('lockErr');er.hidden=false;er.className='fb info';er.textContent='سجّل دخولك لفتح صفحة الأعمال.';goDone='wait';}
    }else if(goDone==='wait'&&B.user()){goDone=true;$('routesModal').hidden=true;$('openWorks').click();}
  }
  function opened(){showTab(B.user()?(tab==='acc'?'files':tab):'acc');}
  window.KMSettings={onAuth:onAuth,opened:opened,_tab:function(){return tab;}};
})();
