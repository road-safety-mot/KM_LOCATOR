/* صفحة الأعمال: الأعمال اليومية، المحرر، المراجعة، أنواع الأعمال، تبويب التقرير */
(function(){
  'use strict';
  var B=window.KMBridge;if(!B)return;
  var $=function(id){return document.getElementById(id);};
  var sb=B.sb();
  var ST={waiting:'قيد التحضير',draft:'مسودة',submitted:'بانتظار المراجعة',needs_fix:'يحتاج تعديل',approved:'معتمد'};
  var W={types:[],tmap:{},list:[],date:today(),tab:'today',ed:null,urls:{},settings:{},admin:false,rev:[],busy:false};

  function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  // --- الاتصال مع ملف التقرير (js/report.js) ---
  function R(){return window.KMWorksReport||{};}
  function needR(f){if(!R()[f])throw new Error('ملف js/report.js غير محمّل. ارفعه بجانب index.html.');return R()[f];}
  function actKind(n){return R().actKind?R().actKind(n):'';}
  function renderManual(){return R().renderManual?R().renderManual():null;}
  function collectManual(){return R().collectManual?R().collectManual():null;}
  function dayData(k){return needR('dayData')(k);}
  function saveDays(){return needR('saveDays')();}
  function generate(a,b,c){return needR('generate')(a,b,c);}

  function uid(){return (window.crypto&&crypto.randomUUID)?crypto.randomUUID():'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,10);}
  function toast(m,t){var el=$('toast');if(!el)return;el.className='toast '+(t||'info');$('toastText').textContent=m;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(function(){el.hidden=true;},4000);}
  function msg(m,t){var e=$('wMsg');if(e){e.className='fb '+(t||'info');e.textContent=m;e.hidden=!m;}}
  function mk(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
  function fmtD(s){var p=String(s).split('-');return p.length===3?(+p[0])+'-'+(+p[1])+'-'+(+p[2]):s;}

  // ---------- تحميل ----------
  async function loadTypes(){
    var r=await sb.from('km_work_types').select('*').order('sort');
    if(r.error){msg('تعذّر تحميل أنواع الأعمال: '+r.error.message+' (هل شغّلت km_works.sql؟)','err');return false;}
    W.types=r.data||[];W.tmap={};W.types.forEach(function(t){W.tmap[t.id]=t;});return true;
  }
  async function loadWorks(date){
    var r=await sb.from('km_works').select('*').eq('work_date',date).order('created_at');
    if(r.error){msg('تعذّر تحميل الأعمال: '+r.error.message,'err');return [];}
    return r.data||[];
  }
  async function loadSettings(){
    var r=await sb.from('km_report_settings').select('data').eq('id',1).maybeSingle();
    W.settings=(r&&r.data&&r.data.data)||{};
  }
  async function signed(paths){
    var need=paths.filter(function(p){return p&&!W.urls[p];});
    if(!need.length)return;
    var r=await sb.storage.from('km-photos').createSignedUrls(need,3600);
    (r.data||[]).forEach(function(x){if(x&&x.signedUrl)W.urls[x.path]=x.signedUrl;});
  }
  function photoPaths(list){var a=[];list.forEach(function(w){(w.photos||[]).forEach(function(p){if(p.path)a.push(p.path);});});return a;}

  // ---------- فتح/إغلاق ----------
  function showBtn(){var on=!!B.user();$('openWorks').hidden=!on;if(!on)$('worksModal').hidden=true;W.admin=B.isAdmin();}
  W.names=W.names||{};W.staff=[];W.obsF='';
  async function loadNames(){
    W.names={};W.staff=[];var me=B.user(),pf=B.profile();
    if(me&&pf&&pf.full_name)W.names[me.id]=pf.full_name;
    if(W.admin){
      var r=await sb.from('km_staff').select('user_id,role,full_name,team_no').order('team_no');
      (r.data||[]).forEach(function(x){W.names[x.user_id]=x.full_name||'';if(x.role==='observer')W.staff.push(x);});
    }
  }
  function nameOf(w){return W.names[w.observer]||w.observer_name||'';}
  function whoOf(w){var n=nameOf(w);return n?esc(n):'فريق '+(w.team||1);}
  function obsBar(list){
    if(!W.admin)return '';
    var cnt={};list.forEach(function(w){cnt[w.observer]=(cnt[w.observer]||0)+1;});
    var h='<div class="wobs"><button type="button" class="wtab'+(W.obsF?'':' on')+'" data-o="">الكل ('+list.length+')</button>';
    W.staff.forEach(function(x){var c=cnt[x.user_id]||0;h+='<button type="button" class="wtab'+(W.obsF===x.user_id?' on':'')+'" data-o="'+esc(x.user_id)+'">'+esc(x.full_name||'مراقب')+' ('+(c?c:'لم يرفع')+')</button>';});
    return h+'</div>';
  }
  function obsFilter(list){return W.obsF?list.filter(function(w){return w.observer===W.obsF;}):list;}
  async function open(){
    W.admin=B.isAdmin();$('worksModal').hidden=false;msg('');
    if(!await loadTypes())return;
    await loadNames();
    await loadSettings();
    W.tab='today';W.ed=null;render();
  }
  $('openWorks').addEventListener('click',open);
  $('closeWorks').addEventListener('click',function(){if(W.ed&&W.ed.dirty&&!confirm('توجد تعديلات غير محفوظة. إغلاق بدون حفظ؟'))return;$('worksModal').hidden=true;});

  // ---------- العرض ----------
  function render(){
    var tabs=$('wTabs');tabs.innerHTML='';
    var defs=[['today','الأعمال']];
    if(W.admin)defs.push(['review','المراجعة'],['types','أنواع الأعمال'],['report','التقرير']);
    defs.forEach(function(d){var b=mk('button','wtab'+(W.tab===d[0]?' on':''),d[1]);b.type='button';b.dataset.t=d[0];tabs.appendChild(b);});
    tabs.hidden=defs.length<2||!!W.ed;
    if(W.ed)return renderEditor();
    if(W.tab==='today')return renderToday();
    if(W.tab==='review')return renderReview();
    if(W.tab==='types')return renderTypes();
    if(W.tab==='report')return renderReport();
  }
  $('wBody').addEventListener('click',function(e){var b=e.target.closest('.wobs .wtab');if(!b)return;W.obsF=b.dataset.o||'';render();});
  $('wTabs').addEventListener('click',function(e){var b=e.target.closest('.wtab');if(!b)return;W.tab=b.dataset.t;msg('');render();});

  function chip(s){return '<span class="wst '+s+'">'+esc(ST[s]||s)+'</span>';}
  function locText(w){var a=[];if(w.road_name)a.push(w.road_name);if(w.road_number)a.push('رقم '+w.road_number);if(w.km_marker)a.push('كم '+w.km_marker);return a.join(' · ')||'بدون موقع';}

  async function renderToday(){
    var body=$('wBody');body.innerHTML='<div class="fb info">جاري التحميل...</div>';
    W.list=await loadWorks(W.date);
    await signed(photoPaths(W.list).slice(0,60));
    var allW=W.list;W.list=obsFilter(W.list);
    var h='<div class="wrow2"><div class="grow"><label class="l">التاريخ</label><input type="date" id="wDate" class="ltr" value="'+W.date+'"></div><button class="btn em" data-a="new">+ إضافة عمل</button></div>';
    h+=obsBar(allW);
    if(!W.list.length)h+='<div class="fb info">لا توجد أعمال'+(W.obsF?' لهذا المراقب':'')+' في هذا اليوم.</div>';
    W.list.forEach(function(w){
      var ph=(w.photos||[]);var th=ph.slice(0,4).map(function(p){var u=W.urls[p.path];return u?'<img src="'+esc(u)+'" alt="">':'<span class="noimg"></span>';}).join('');
      var open=ph.filter(function(p){return p.note&&!p.fixed;}).length;
      h+='<div class="wcard" data-id="'+esc(w.id)+'"><div class="wc-h"><b>'+esc(w.type_name||(W.tmap[w.type_id]||{}).name||'عمل')+'</b>'+chip(w.status)+'</div>'+
        '<div class="wc-s">'+esc(locText(w))+' · '+whoOf(w)+'</div>'+
        '<div class="wthumbs">'+th+'<span class="wcount">'+ph.filter(function(p){return p.path;}).length+'/'+ph.length+' صورة</span></div>'+
        (open?'<div class="wnote">⚠ '+open+' ملاحظة على الصور</div>':'')+(w.review_note?'<div class="wnote">'+esc(w.review_note)+'</div>':'')+'</div>';
    });
    body.innerHTML=h;
  }
  $('wBody').addEventListener('change',function(e){
    if(e.target.id==='wDate'){W.date=e.target.value||today();renderToday();}
    if(e.target.id==='rDate'){W.date=e.target.value||today();renderReport();}
  });

  // ---------- مراجعة المشرف ----------
  async function renderReview(){
    var body=$('wBody');body.innerHTML='<div class="fb info">جاري التحميل...</div>';
    var r=await sb.from('km_works').select('*').order('work_date');
    if(r.error){body.innerHTML='';msg('تعذّر التحميل: '+r.error.message,'err');return;}
    var all0=(r.data||[]).filter(function(w){return w.status==='submitted'||w.status==='needs_fix';}).reverse();
    var all=obsFilter(all0);
    W.rev=all;
    var h=obsBar(all0)+'<div class="fb info">أعمال بانتظار المراجعة أو التعديل ('+all.length+')</div>';
    if(!all.length)h+='<div class="fb ok">لا توجد أعمال بانتظار المراجعة.</div>';
    all.forEach(function(w){
      h+='<div class="wcard" data-id="'+esc(w.id)+'" data-rev="1"><div class="wc-h"><b>'+esc(w.type_name||'عمل')+'</b>'+chip(w.status)+'</div><div class="wc-s">'+esc(fmtD(w.work_date))+' · '+esc(locText(w))+' · '+whoOf(w)+'</div></div>';
    });
    body.innerHTML=h;
  }

  // ---------- أنواع الأعمال ----------
  function renderTypes(){
    var body=$('wBody');
    var h='<div class="wrow2"><div class="grow fb info" style="margin:0">أنواع الأعمال وخانات الصور لكل نوع</div><button class="btn em sm" data-a="newtype">+ نوع جديد</button></div>';
    W.types.forEach(function(t){h+=typeCard(t);});
    body.innerHTML=h;
  }
  function typeCard(t){
    var slots=(t.slots||[]).map(function(s,i){return '<div class="srow"><input class="slbl" value="'+esc(s.label)+'" data-i="'+i+'"><button class="btn lt sm" data-a="sl-up" data-i="'+i+'" aria-label="أعلى">↑</button><button class="btn lt sm" data-a="sl-del" data-i="'+i+'" aria-label="حذف">✕</button></div>';}).join('');
    return '<div class="wcard tcard" data-tid="'+esc(t.id||'new')+'">'+
      '<div class="wrow2"><div class="grow"><label class="l">اسم النوع</label><input class="tname" value="'+esc(t.name||'')+'"></div>'+
      '<div><label class="l">التصنيف</label><select class="tcat"><option value="routine"'+(t.category==='routine'?' selected':'')+'>صيانة عادية</option><option value="corrective"'+(t.category==='corrective'?' selected':'')+'>صيانة تصحيحية</option></select></div></div>'+
      '<label class="l">بداية عنوان الشريحة</label><input class="tpre" value="'+esc(t.title_prefix||'')+'" placeholder="مثل: صور لأعمال مسح وتهذيب">'+
      '<label class="l">خانات الصور الافتراضية (المراقب يقدر يزيد وينقص منها لكل عمل)</label><div class="slots">'+slots+'</div>'+
      '<div class="wrow2"><button class="btn lt sm" data-a="sl-add">+ خانة صورة</button><label class="chk"><input type="checkbox" class="tact"'+(t.active!==false?' checked':'')+'> مفعّل</label></div>'+
      '<div class="wrow2"><button class="btn em sm" data-a="type-save">حفظ</button>'+(t.id?'<button class="btn lt sm" style="color:var(--red)" data-a="type-del">حذف</button>':'')+'</div></div>';
  }
  function readType(card){
    var slots=[].map.call(card.querySelectorAll('.slbl'),function(i){return {label:i.value.trim()};}).filter(function(s){return s.label;});
    return {name:card.querySelector('.tname').value.trim(),category:card.querySelector('.tcat').value,title_prefix:card.querySelector('.tpre').value.trim()||null,slots:slots,active:card.querySelector('.tact').checked};
  }
  async function typeAction(a,card,btn){
    var id=card.dataset.tid;
    if(a==='sl-add'){var d=mk('div','srow');d.innerHTML='<input class="slbl" value=""><button class="btn lt sm" data-a="sl-up">↑</button><button class="btn lt sm" data-a="sl-del">✕</button>';card.querySelector('.slots').appendChild(d);d.querySelector('input').focus();return;}
    if(a==='sl-del'){btn.closest('.srow').remove();return;}
    if(a==='sl-up'){var r=btn.closest('.srow'),p=r.previousElementSibling;if(p)r.parentNode.insertBefore(r,p);return;}
    if(a==='type-save'){
      var v=readType(card);if(!v.name){toast('اكتب اسم النوع.','warning');return;}
      if(!v.slots.length&&!confirm('لا توجد خانات صور لهذا النوع. المتابعة؟'))return;
      var res;
      if(id==='new'){v.sort=(W.types.reduce(function(m,t){return Math.max(m,t.sort||0);},0))+10;res=await sb.from('km_work_types').insert(v).select().single();}
      else res=await sb.from('km_work_types').update(v).eq('id',id).select().single();
      if(res.error||!res.data){toast('تعذّر الحفظ: '+(res.error?res.error.message:'لا صلاحية'),'error');return;}
      await loadTypes();toast('تم حفظ النوع.','success');renderTypes();return;
    }
    if(a==='type-del'){
      if(!confirm('هل تريد حذف هذا النوع نهائياً؟\nإذا كان مستخدماً في أعمال سابقة فأوقفه بدلاً من حذفه.'))return;
      var d2=await sb.from('km_work_types').delete().eq('id',id).select();
      if(d2.error||!d2.data||!d2.data.length){toast('تعذّر الحذف. أوقف النوع (إلغاء التفعيل) بدلاً من حذفه.','error');return;}
      await loadTypes();toast('تم الحذف.','info');renderTypes();
    }
  }

  // ---------- المحرر ----------
  function newWork(){
    return {isNew:true,dirty:false,id:uid(),work_date:W.date,type_id:null,type_name:'',team:((B.profile()&&B.profile().team_no)||1),road_name:'',road_number:'',direction:'',km_marker:'',km_value:null,lat:null,lng:null,notes:'',photos:[],status:'draft',review_note:'',observer_name:''};
  }
  function activeTypes(){return W.types.filter(function(t){return t.active!==false;});}
  function slotsFor(t){return ((t&&t.slots)||[]).map(function(s){return {id:uid(),label:s.label,path:null,note:'',fixed:false};});}
  function readOnlyObserver(w){return !W.admin&&(w.status==='approved');}
  function renderEditor(){
    var w=W.ed,body=$('wBody'),rv=W.admin&&!w.isNew;  // مشرف يراجع عمل غيره
    var ro=readOnlyObserver(w);
    var types=activeTypes(),cur=W.tmap[w.type_id];
    var h='<div class="wrow2"><button class="btn lt sm" data-a="back">← رجوع</button><b>'+(w.isNew?'عمل جديد':'عمل')+' · '+esc(fmtD(w.work_date))+'</b>'+chip(w.status)+'</div>';
    if(w.observer_name)h+='<div class="wc-s">المراقب: '+esc(w.observer_name)+'</div>';
    if(w.review_note)h+='<div class="wnote">ملاحظة المشرف: '+esc(w.review_note)+'</div>';
    var dis=ro?' disabled':'';
    h+='<div class="wrow2"><div class="grow"><label class="l">نوع العمل</label><select id="eType"'+dis+'><option value="">اختر...</option>';
    [['routine','صيانة عادية'],['corrective','صيانة تصحيحية']].forEach(function(c){
      var l=types.filter(function(t){return t.category===c[0];});if(!l.length)return;
      h+='<optgroup label="'+c[1]+'">'+l.map(function(t){return '<option value="'+esc(t.id)+'"'+(t.id===w.type_id?' selected':'')+'>'+esc(t.name)+'</option>';}).join('')+'</optgroup>';
    });
    if(w.type_id&&!types.some(function(t){return t.id===w.type_id;}))h+='<option value="'+esc(w.type_id)+'" selected>'+esc(w.type_name)+'</option>';
    h+='</select></div><div style="width:90px"><label class="l">الفريق</label><input type="number" min="1" id="eTeam" class="ltr" value="'+(w.team||1)+'"'+dis+(W.admin?'':' readonly')+'></div></div>';
    if(actKind(w.type_name||(cur&&cur.name))==='culv'){var ex=w.extra||{};
      var cs=function(id,v){return '<select id="'+id+'"'+dis+'><option value="">—</option><option value="box"'+(v==='box'?' selected':'')+'>صندوقية</option><option value="pipe"'+(v==='pipe'?' selected':'')+'>أنبوبية</option></select>';};
      h+='<div class="wsec"><b>نوع العبارة</b><div class="wrow2"><div class="grow"><label class="l">الاتجاه الرئيسي</label>'+cs('eCM',ex.culv_main)+'</div><div class="grow"><label class="l">الاتجاه العكسي</label>'+cs('eCR',ex.culv_rev)+'</div></div></div>';}
    h+='<div class="wsec"><b>الموقع</b>'+
      '<div class="wrow2"><button class="btn em sm" data-a="gps"'+dis+'>📍 موقعي الحالي (GPS)</button></div>'+
      '<div class="wrow2"><input id="eCoord" class="ltr grow" placeholder="أو الصق الإحداثيات: 28.38, 36.56"'+dis+'><button class="btn dk sm" data-a="coord"'+dis+'>تحديد</button></div>'+
      '<div id="eLoc" class="msg"></div>'+
      '<div class="wrow2"><div class="grow"><label class="l">رقم الطريق</label><input id="eRoad" value="'+esc(w.road_number)+'"'+dis+'></div><div class="grow"><label class="l">اسم الطريق</label><input id="eRName" value="'+esc(w.road_name)+'"'+dis+'></div></div>'+
      '<div class="wrow2"><div class="grow"><label class="l">العلامة الكيلومترية</label><input id="eKm" class="ltr" value="'+esc(w.km_marker)+'" placeholder="12+250"'+dis+'></div><div class="grow"><label class="l">الاتجاه</label><input id="eDir" value="'+esc(w.direction)+'"'+dis+'></div></div></div>';
    h+='<div class="wsec"><b>الصور</b><div class="pgrid">';
    w.photos.forEach(function(p,i){
      var u=p.local||W.urls[p.path];
      h+='<div class="pslot'+(p.note&&!p.fixed?' flag':'')+'" data-i="'+i+'"><div class="pl">'+(ro||(cur&&cur.slots&&cur.slots.some(function(s){return s.label===p.label;}))?esc(p.label):'<input class="plbl" data-i="'+i+'" value="'+esc(p.label)+'">')+'</div>'+
        (u?'<img src="'+esc(u)+'" alt="">':'<div class="pempty">لم يتم التصوير</div>')+
        (p.note?'<div class="pnote">'+esc(p.note)+(p.fixed?' ✓ تم الاستبدال':'')+'</div>':'')+
        '<div class="pbtn">'+(rv?'<button class="btn lt sm" data-a="pnote" data-i="'+i+'">'+(p.note?'تعديل الملاحظة':'ملاحظة')+'</button>'+(p.note?'<button class="btn lt sm" data-a="pnote-x" data-i="'+i+'">إزالة</button>':''):'')+
          (ro?'':'<button class="btn em sm" data-a="pick" data-i="'+i+'">'+(u?'استبدال':'التقاط / اختيار')+'</button><button class="btn lt sm" data-a="pdel" data-i="'+i+'">✕</button>')+'</div></div>';
    });
    h+='</div>'+(ro?'':'<button class="btn lt sm" data-a="padd">+ إضافة خانة صورة</button>')+'</div>';
    h+='<label class="l">ملاحظات</label><textarea id="eNotes" rows="2"'+dis+'>'+esc(w.notes)+'</textarea>';
    if(rv){
      h+='<label class="l">ملاحظة المشرف على العمل</label><textarea id="eRev" rows="2">'+esc(w.review_note||'')+'</textarea>'+
        '<div class="wrow2"><button class="btn lt" data-a="adminsave">حفظ التعديلات</button><button class="btn em" data-a="approve">'+(w.status==='approved'?'معتمد ✓ (إعادة اعتماد)':'اعتماد')+'</button><button class="btn dk" data-a="needfix">إرسال للمراقب للتعديل</button></div>';
    }else if(!ro){
      h+='<div class="wrow2"><button class="btn lt" data-a="save">حفظ كمسودة</button><button class="btn em" data-a="submit">إرسال للمراجعة</button></div>'+(w.isNew?'':'<button class="btn lt sm" style="color:var(--red)" data-a="delwork">حذف العمل</button>');
    }else h+='<div class="fb ok">العمل معتمد ولا يمكن تعديله.</div>';
    h+='<input type="file" id="ePhoto" accept="image/*" hidden>';
    body.innerHTML=h;
    if(w.lat!=null)$('eLoc').textContent='الإحداثيات: '+(+w.lat).toFixed(6)+', '+(+w.lng).toFixed(6);
    var paths=w.photos.map(function(p){return p.path;}).filter(Boolean);
    if(paths.some(function(p){return !W.urls[p];}))signed(paths).then(function(){if(W.ed===w)keepScroll(renderEditor);});
  }
  function keepScroll(fn){var b=$('wBody'),y=b.scrollTop;fn();b.scrollTop=y;}
  function pull(){ // قراءة الحقول إلى W.ed
    var w=W.ed;if(!w||!$('eType'))return;
    var g=function(i){var e=$(i);return e?e.value:null;};
    if(!(g('eRoad')===null)){w.road_number=g('eRoad').trim();w.road_name=g('eRName').trim();w.km_marker=g('eKm').trim();w.direction=g('eDir').trim();w.notes=g('eNotes').trim();w.team=parseInt(g('eTeam'),10)||1;}
    [].forEach.call(document.querySelectorAll('.plbl'),function(i){var p=w.photos[+i.dataset.i];if(p)p.label=i.value.trim();});
    var cm=$('eCM');if(cm){w.extra=w.extra||{};w.extra.culv_main=cm.value;w.extra.culv_rev=$('eCR').value;}
    var r=$('eRev');if(r)w.review_note=r.value.trim();
  }
  $('wBody').addEventListener('input',function(e){if(W.ed&&(e.target.closest('.wsec')||e.target.id==='eNotes'||e.target.id==='eTeam'))W.ed.dirty=true;});
  $('wBody').addEventListener('change',function(e){
    if(e.target.id==='eType'){
      pull();var w=W.ed,t=W.tmap[e.target.value];
      if(w.photos.some(function(p){return p.path;})&&!confirm('تغيير النوع يعيد تعيين خانات الصور (الصور المرفوعة تبقى). المتابعة؟')){e.target.value=w.type_id||'';return;}
      w.type_id=t?t.id:null;w.type_name=t?t.name:'';w.dirty=true;
      var have=w.photos.filter(function(p){return p.path;});
      w.photos=have.concat(w.photos.length&&!have.length?[]:[]);
      var fresh=slotsFor(t);
      // املأ الخانات الجديدة بالصور الموجودة بالترتيب
      have.forEach(function(p,i){if(fresh[i]){p.label=fresh[i].label;}});
      w.photos=have.concat(fresh.slice(have.length));
      renderEditor();
    }
    if(e.target.id==='eCM'||e.target.id==='eCR'){if(W.ed)W.ed.dirty=true;}
    if(e.target.id==='ePhoto')onPhoto(e.target);
  });

  // GPS / إحداثيات
  function applyLoc(lat,lon){
    var w=W.ed;w.lat=+(+lat).toFixed(6);w.lng=+(+lon).toFixed(6);w.dirty=true;
    var r=B.hasData()?B.locate(lat,lon):null,el=$('eLoc'),rn=B.roadName(lat,lon);
    if(r){
      w.road_number=r.road||'';w.road_name=r.dirName||rn||r.name||'';w.direction=r.dir||'';w.km_marker=r.km;w.km_value=+r.K.toFixed(3);
      $('eRoad').value=w.road_number;$('eRName').value=w.road_name;$('eDir').value=w.direction;$('eKm').value=w.km_marker;
      el.className='msg ok';el.textContent='العلامة: كم '+r.km+(r.dist!=null?' · يبعد '+Math.round(r.dist)+' م عن محور الطريق':'');
    }else{if(rn){w.road_name=rn;$('eRName').value=rn;}el.className='msg err';el.textContent=B.hasData()?'تعذّر حساب العلامة. أدخلها يدوياً.':'لا توجد مسارات علامات محمّلة. اطلب من المشرف مشاركتها أو أدخل العلامة يدوياً.';}
  }
  function gps(){
    if(!navigator.geolocation){toast('المتصفح لا يدعم GPS.','error');return;}
    $('eLoc').className='msg';$('eLoc').textContent='جاري التقاط الموقع...';
    navigator.geolocation.getCurrentPosition(function(p){applyLoc(p.coords.latitude,p.coords.longitude);},function(err){$('eLoc').className='msg err';$('eLoc').textContent=err.code===1?'تم رفض صلاحية الموقع.':'تعذّر التقاط الموقع.';},{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  }

  // ---------- الصور ----------
  function compress(file){
    return new Promise(function(res,rej){
      var url=URL.createObjectURL(file),im=new Image();
      im.onload=function(){
        var s=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');
        c.width=Math.max(1,Math.round(im.naturalWidth*s));c.height=Math.max(1,Math.round(im.naturalHeight*s));
        c.getContext('2d').drawImage(im,0,0,c.width,c.height);
        c.toBlob(function(b){URL.revokeObjectURL(url);b?res({blob:b,w:c.width,h:c.height}):rej(new Error('compress'));},'image/jpeg',0.8);
      };
      im.onerror=function(){URL.revokeObjectURL(url);rej(new Error('image'));};im.src=url;
    });
  }
  var pickIdx=-1;
  async function onPhoto(inp){
    var f=inp.files&&inp.files[0],w=W.ed;inp.value='';if(!f||pickIdx<0)return;
    var p=w.photos[pickIdx],idx=pickIdx;if(!p)return;
    try{
      msg('جاري ضغط الصورة ورفعها...');
      var c=await compress(f),ownerId=w.observer||B.user().id,path=ownerId+'/'+w.id+'/'+uid()+'.jpg';
      var up=await sb.storage.from('km-photos').upload(path,c.blob,{contentType:'image/jpeg',upsert:false});
      if(up.error)throw new Error(up.error.message);
      var old=p.path;p.path=path;p.w=c.w;p.h=c.h;p.local=URL.createObjectURL(c.blob);
      if(p.note)p.fixed=true;
      pull();w.dirty=true;
      if(await persist(null,true)){if(old)sb.storage.from('km-photos').remove([old]);msg('تم رفع الصورة وحفظها.','ok');}
      renderEditor();
    }catch(e){msg('تعذّر رفع الصورة: '+(e.message||e),'err');}
  }
  function fullRow(w){var o={work_date:w.work_date,type_id:w.type_id,type_name:w.type_name,team:w.team||1,road_name:w.road_name||null,road_number:w.road_number||null,direction:w.direction||null,km_marker:w.km_marker||null,km_value:w.km_value,lat:w.lat,lng:w.lng,notes:w.notes||null,
      photos:w.photos.map(function(p){return {id:p.id,label:p.label,path:p.path||null,note:p.note||'',fixed:!!p.fixed};}),status:w.status};if(w.extra&&(w.extra.culv_main||w.extra.culv_rev))o.extra=w.extra;return o;}
  async function persist(status,silent){
    var w=W.ed;
    var row={work_date:w.work_date,type_id:w.type_id,type_name:w.type_name,team:w.team||1,road_name:w.road_name||null,road_number:w.road_number||null,direction:w.direction||null,km_marker:w.km_marker||null,km_value:w.km_value,lat:w.lat,lng:w.lng,notes:w.notes||null,
      photos:w.photos.map(function(p){return {id:p.id,label:p.label,path:p.path||null,note:p.note||'',fixed:!!p.fixed};}),status:status||w.status};
    if(w.extra&&(w.extra.culv_main||w.extra.culv_rev))row.extra=w.extra;
    var r;
    if(w.isNew){row.id=w.id;r=await sb.from('km_works').insert(row).select().single();}
    else r=await sb.from('km_works').update(row).eq('id',w.id).select().single();
    if(r.error||!r.data){if(!silent)msg('تعذّر الحفظ: '+(r.error?r.error.message:'لا صلاحية'),'err');else msg('تعذّر حفظ العمل: '+(r.error?r.error.message:''),'err');return false;}
    w.isNew=false;w.dirty=false;w.status=r.data.status;w.observer=r.data.observer;w.observer_name=r.data.observer_name;return true;
  }

  // ---------- أحداث المحرر والقائمة ----------
  $('wBody').addEventListener('click',async function(e){
    var card=e.target.closest('.wcard'),b=e.target.closest('[data-a]');
    if(!b&&card&&card.dataset.id&&!W.ed){
      var src=(card.dataset.rev?W.rev:W.list).filter(function(x){return x.id===card.dataset.id;})[0];
      if(src){W.ed=JSON.parse(JSON.stringify(src));W.ed.isNew=false;W.ed.dirty=false;W.ed.photos=W.ed.photos||[];W.ed.review_note=W.ed.review_note||'';
        ['road_name','road_number','direction','km_marker','notes'].forEach(function(k){W.ed[k]=W.ed[k]||'';});
        await signed(photoPaths([W.ed]));render();}
      return;
    }
    if(!b)return;var a=b.dataset.a,w=W.ed;
    if(a==='new'){W.ed=newWork();render();return;}
    if(a==='newtype'){var d=mk('div');d.innerHTML=typeCard({name:'',category:'routine',slots:[{label:'صورة قبل بداية العمل'},{label:'صورة بعد'}],active:true});$('wBody').insertBefore(d.firstChild,$('wBody').children[1]);return;}
    if(card&&card.classList.contains('tcard')){return typeAction(a,card,b);}
    if(a==='back'){if(w&&w.dirty&&!confirm('توجد تعديلات غير محفوظة. الرجوع بدون حفظ؟'))return;W.ed=null;render();return;}
    if(!w)return;
    pull();
    if(a==='gps')return gps();
    if(a==='coord'){var c=B.parse($('eCoord').value);if(!c){$('eLoc').className='msg err';$('eLoc').textContent='ما قدرت أقرأ الإحداثيات.';return;}applyLoc(c.lat,c.lon);return;}
    if(a==='pick'){pickIdx=+b.dataset.i;$('ePhoto').click();return;}
    if(a==='pdel'){var pp=w.photos[+b.dataset.i];if(!confirm('حذف خانة «'+pp.label+'»'+(pp.path?' مع صورتها':'')+'؟'))return;if(pp.path){sb.storage.from('km-photos').remove([pp.path]);}w.photos.splice(+b.dataset.i,1);w.dirty=true;if(!w.isNew)await persist(null,true);renderEditor();return;}
    if(a==='padd'){w.photos.push({id:uid(),label:'صورة إضافية',path:null,note:'',fixed:false});w.dirty=true;renderEditor();return;}
    if(a==='save'||a==='submit'){
      if(!w.type_id){msg('اختر نوع العمل أولاً.','err');return;}
      if(a==='submit'){
        if(!w.km_marker&&!w.road_name&&!confirm('لم يتم تحديد الموقع. الإرسال بدون موقع؟'))return;
        if(w.photos.some(function(p){return p.note&&!p.fixed;})&&!confirm('توجد ملاحظات على صور لم تُستبدل بعد. الإرسال رغم ذلك؟'))return;
        if(w.photos.some(function(p){return !p.path;})&&!confirm('بعض الخانات بدون صور وستظهر في التقرير «لم يتم التصوير». المتابعة؟'))return;
      }
      b.disabled=true;
      if(await persist(a==='submit'?'submitted':(w.status==='needs_fix'?'needs_fix':'draft'))){toast(a==='submit'?'تم الإرسال للمراجعة.':'تم الحفظ.','success');W.ed=null;W.tab='today';render();}
      b.disabled=false;return;
    }
    if(a==='delwork'){
      if(!confirm('هل تريد حذف هذا العمل وصوره؟\nلا يمكن التراجع.'))return;
      var paths=w.photos.map(function(p){return p.path;}).filter(Boolean);
      var r=await sb.from('km_works').delete().eq('id',w.id).select('id');
      if(r.error||!r.data||!r.data.length){msg('تعذّر الحذف.','err');return;}
      if(paths.length)sb.storage.from('km-photos').remove(paths);
      toast('تم حذف العمل.','info');W.ed=null;render();return;
    }
    // مراجعة المشرف
    if(a==='pnote'){var t=prompt('اكتب الملاحظة على هذه الصورة:',w.photos[+b.dataset.i].note||'');if(t==null)return;w.photos[+b.dataset.i].note=t.trim();w.photos[+b.dataset.i].fixed=false;w.dirty=true;renderEditor();return;}
    if(a==='pnote-x'){w.photos[+b.dataset.i].note='';w.photos[+b.dataset.i].fixed=false;w.dirty=true;renderEditor();return;}
    if(a==='adminsave'){pull();var rw=fullRow(w);rw.review_note=w.review_note||null;var ra=await sb.from('km_works').update(rw).eq('id',w.id).select().single();
      if(ra.error||!ra.data){msg('تعذّر الحفظ: '+(ra.error?ra.error.message:''),'err');return;}
      w.dirty=false;toast('تم حفظ التعديلات.','success');W.ed=null;render();return;}
    if(a==='approve'||a==='needfix'){
      pull();var open=w.photos.filter(function(p){return p.note&&!p.fixed;}).length;
      if(a==='approve'&&open&&!confirm('توجد '+open+' ملاحظة غير معالجة. الاعتماد رغم ذلك؟'))return;
      if(a==='needfix'&&!open&&!w.review_note&&!confirm('لم تكتب أي ملاحظة. الإرسال للتعديل؟'))return;
      if(a==='approve'&&!confirm('اعتماد هذا العمل؟ بعد الاعتماد لا يعدّله المراقب.'))return;
      var row=fullRow(w);row.status=a==='approve'?'approved':'needs_fix';row.review_note=w.review_note||null;
      var rr=await sb.from('km_works').update(row).eq('id',w.id).select().single();
      if(rr.error||!rr.data){msg('تعذّر الحفظ: '+(rr.error?rr.error.message:''),'err');return;}
      toast(a==='approve'?'تم الاعتماد.':'أُرسلت الملاحظات للمراقب.','success');W.ed=null;render();return;
    }
  });

  // ---------- التقرير ----------
  var RS=[['region','المنطقة','تبوك'],['contract_name','اسم العقد',''],['contract_no','رقم العقد',''],['contractor','المقاول',''],['consultant','الاستشاري','']];
  async function renderReport(){
    var body=$('wBody');body.innerHTML='<div class="fb info">جاري التحميل...</div>';
    var list=await loadWorks(W.date);W.list=list;
    var by={};list.forEach(function(w){(by[w.type_name||'—']=by[w.type_name||'—']||[]).push(w);});
    var unres=list.filter(function(w){return w.status!=='approved';});
    var h='<div class="wrow2"><div class="grow"><label class="l">تاريخ التقرير</label><input type="date" id="rDate" class="ltr" value="'+W.date+'"></div></div>';
    h+='<div class="wsec"><b>ملخص اليوم ('+list.length+' عمل)</b>';
    Object.keys(by).forEach(function(k){var n=0;by[k].forEach(function(w){n+=(w.photos||[]).filter(function(p){return p.path;}).length;});h+='<div class="wc-s">'+esc(k)+': '+by[k].length+' عمل · '+n+' صورة</div>';});
    if(!list.length)h+='<div class="fb info">لا توجد أعمال في هذا اليوم.</div>';
    h+='</div>';
    if(unres.length){h+='<div class="fb err">توجد '+unres.length+' أعمال غير معتمدة:<br>'+unres.map(function(w){return esc((w.type_name||'')+' - '+(w.observer_name||'')+' ('+(ST[w.status]||w.status)+')');}).join('<br>')+'</div><label class="chk"><input type="checkbox" id="rForce"> إنشاء التقرير رغم وجود أعمال غير معتمدة</label>';}
    h+='<div class="wsec"><b>بيانات الغلاف</b>'+RS.map(function(r){return '<label class="l">'+r[1]+'</label><input class="rs" data-k="'+r[0]+'" value="'+esc(W.settings[r[0]]!=null?W.settings[r[0]]:r[2])+'">';}).join('')+'<button class="btn lt sm" data-a="rs-save">حفظ بيانات الغلاف</button></div>';
    h+='<div id="manBox"></div>';
    h+='<button class="btn em full" style="padding:13px" data-a="gen"'+(list.length?'':' disabled')+'>إنشاء التقرير اليومي (PowerPoint)</button><div id="rProg" class="msg"></div>';
    body.innerHTML=h;renderManual();
  }
  async function saveSettings(){
    var d=Object.assign({},W.settings);[].forEach.call(document.querySelectorAll('.rs'),function(i){d[i.dataset.k]=i.value.trim();});
        var r=await sb.from('km_report_settings').update({data:d}).eq('id',1).select();
    if(r.error||!r.data||!r.data.length){toast('تعذّر حفظ البيانات.','error');return false;}
    W.settings=d;toast('تم الحفظ.','success');return true;
  }
  $('wBody').addEventListener('click',async function(e){
    var b=e.target.closest('[data-a]');if(!b||W.tab!=='report'||W.ed)return;
    if(b.dataset.a==='rs-save')return saveSettings();
    if(b.dataset.a==='man-add'){collectManual();var dk=dayData(b.dataset.key);var dd=W.settings.days[W.date][b.dataset.key];dd.add=(dd.add||0)+1;renderManual();return;}
    if(b.dataset.a==='man-save'){if(await saveDays())toast('تم حفظ بيانات اليوم.','success');return;}
    if(b.dataset.a!=='gen')return;
    var unres=W.list.filter(function(w){return w.status!=='approved';});
    if(unres.length&&!($('rForce')&&$('rForce').checked)){toast('اعتمد الأعمال أولاً أو فعّل خيار الإنشاء رغم وجودها.','warning');return;}
    var d={};[].forEach.call(document.querySelectorAll('.rs'),function(i){d[i.dataset.k]=i.value.trim();});
    collectManual();try{await saveDays();}catch(e){}
    b.disabled=true;var pr=$('rProg');
    try{
      var blob=await generate(W.list,d,function(t){pr.textContent=t;});
      var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='التقرير اليومي '+W.date+'.pptx';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},4000);
      pr.className='msg ok';pr.textContent='تم إنشاء التقرير. (حجمه '+(blob.size/1048576).toFixed(1)+' ميجابايت)';
    }catch(err){pr.className='msg err';pr.textContent='تعذّر إنشاء التقرير: '+(err.message||err);}
    b.disabled=false;
  });


  window.KMWorksCtx={W:W,nameOf:nameOf,esc:esc,sb:sb,toast:toast,$:$,signed:signed,fmtD:fmtD};
  window.KMWorks={onAuth:function(){showBtn();},_gen:generate,_plan:function(l){return needR('plan')(l);},_state:W};
  showBtn();
})();
