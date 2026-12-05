/* ملاحظات الصيانة التصحيحية ونطاقات المراقبين (إعدادات: رفع ملف) */
(function(){
  var B=window.KMBridge;if(!B)return;
  var $=function(id){return document.getElementById(id)};
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  var open=false,onlyNoKm=false,notes=[],scopes=[],staff=[],q='',busy=false;

  // ---------- قراءة الأعمدة من العناوين ----------
  function norm(h){return String(h==null?'':h).replace(/[\s‎‏_]/g,'').toLowerCase();}
  function col(h,re,not){for(var i=0;i<h.length;i++){if(re.test(h[i])&&!(not&&not.test(h[i])))return i;}return -1;}
  function toDate(v){
    if(v==null||v==='')return null;
    if(typeof v==='number'&&v>20000&&v<80000)return new Date(Math.round((v-25569)*86400000)).toISOString().slice(0,10);
    var s=String(v).trim(),m=s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
    if(m)return m[1]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[3]).slice(-2);
    m=s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if(m)return m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2);
    return null;
  }
  function num(v){var n=parseFloat(String(v==null?'':v).replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-1632);}).replace(',','.'));return isFinite(n)?n:null;}
  function dirLbl(v){var t=String(v==null?'':v).trim(),u=t.toUpperCase();if(!t)return null;
    if(u==='M'||t==='رئيسي')return 'رئيسي';if(u==='R'||t==='عكسي')return 'عكسي';if(u==='B'||t==='الاتجاهين')return 'الاتجاهين';return t;}
  function parseNotes(aoa){
    var rows=(aoa||[]).filter(function(r){return r&&r.some(function(c){return String(c).trim()!=='';});});
    if(rows.length<2)return {items:[],err:'الملف فارغ أو بلا صفوف.'};
    var raw=rows[0].map(function(c){return String(c).trim();}),h=raw.map(norm);
    var c={cm:col(h,/صيانة.*تصحيح|تصحيح.*صيانة|رقمالصيانة|^cm|رقمالملاحظة|رقمالبلاغ/),
      contract:col(h,/عقد/),road:col(h,/رقمالطريق|^الطريق$|^road/),dir:col(h,/اتجاه|direction/),
      svc:col(h,/مستوىالخدمة|مستوى.*خدمة|service/),
      desc:col(h,/وصف/),
      cls:col(h,/تصنيف|classification|category/,/وصف/),
      sd:col(h,/مجدول.*(بدء|بداية)|(بدء|بداية).*مجدول/),ed:col(h,/مجدول.*(انتهاء|نهاية)|(انتهاء|نهاية).*مجدول/),
      x:col(h,/^x$|^lon|longitude|خطالطول|إحداثيx|احداثيx/),y:col(h,/^y$|^lat|latitude|خطالعرض|إحداثيy|احداثيy/)};
    function tok(re){for(var i=0;i<raw.length;i++){if(re.test(raw[i]))return i;}return -1;}
    if(c.x<0)c.x=tok(/(^|[^a-z])x([^a-z]|$)|شرق|east|lon/i);
    if(c.y<0)c.y=tok(/(^|[^a-z])y([^a-z]|$)|شمال|north|lat/i);
    if((c.x<0||c.y<0)&&rows.length>1){
      var fx=-1,fy=-1;
      for(var j=0;j<raw.length;j++){
        var ok=0,tot=0,lo=0,la=0;
        rows.slice(1,40).forEach(function(r){var v=num(r[j]);if(v==null)return;tot++;if(v>=34&&v<=56)lo++;if(v>=16&&v<=33)la++;});
        if(tot&&lo===tot&&fx<0)fx=j;else if(tot&&la===tot&&fy<0)fy=j;
      }
      if(c.x<0)c.x=fx;if(c.y<0)c.y=fy;
    }
    if(c.cm<0)return {items:[],err:'لم أجد عمود «رقم الصيانة التصحيحية». تأكد من عنوان العمود.'};
    if(c.x<0||c.y<0)return {items:[],err:'لم أجد عمودي الإحداثيات X و Y. الأعمدة التي قرأتها: '+raw.filter(Boolean).join(' | ')};
    var NOKM=/كيلومتر|إحداثي|احداثي|km|[^a-z]x[^a-z]|[^a-z]y[^a-z]/i;
    if(c.sd<0)c.sd=col(h,/بدء|بداية|start/,NOKM);
    if(c.ed<0)c.ed=col(h,/انتهاء|نهاية|end/,NOKM);
    var used={};Object.keys(c).forEach(function(k){if(c[k]>=0)used[c[k]]=1;});
    var out={};
    rows.slice(1).forEach(function(r){
      var id=String(r[c.cm]==null?'':r[c.cm]).trim();if(!id)return;
      var x=num(r[c.x]),y=num(r[c.y]);if(x==null||y==null)return;
      var lon=x,lat=y;if(lat>=34&&lat<=56&&lon>=16&&lon<=33){var t=lat;lat=lon;lon=t;}
      if(Math.abs(lat)>90||Math.abs(lon)>180)return;
      var ex={};raw.forEach(function(k,i){var v=r[i];if(used[i]||!k||v==null||String(v).trim()==='')return;ex[k]=typeof v==='number'?v:String(v).trim();});
      var road=c.road>=0?String(r[c.road]).trim().replace(/\.0$/,''):'';
      out[id]={cm_no:id,contract:c.contract>=0?String(r[c.contract]).trim():null,road:road||null,road_key:road?B.nz(road):null,
        dir:c.dir>=0?dirLbl(r[c.dir]):null,svc:c.svc>=0?String(r[c.svc]).trim()||null:null,
        class_code:c.cls>=0?String(r[c.cls]).trim()||null:null,class_desc:c.desc>=0?String(r[c.desc]).trim()||null:null,
        start_date:c.sd>=0?toDate(r[c.sd]):null,end_date:c.ed>=0?toDate(r[c.ed]):null,lat:lat,lon:lon,extra:ex};
    });
    return {items:Object.keys(out).map(function(k){return out[k];})};
  }
  function parseScopes(aoa){
    var rows=(aoa||[]).filter(function(r){return r&&r.some(function(c){return String(c).trim()!=='';});});
    if(rows.length<2)return {items:[],err:'الملف فارغ.'};
    var h=rows[0].map(norm);
    var c={ob:col(h,/مراقب|اسم|observer|فريق/,/طريق/),road:col(h,/طريق|road/),from:col(h,/من|بداية|from/),to:col(h,/إلى|الى|نهاية|to$/)};
    if(c.ob<0||c.road<0)return {items:[],err:'لازم عمودا «المراقب» و«رقم الطريق». اختياري: «من علامة» و«إلى علامة».'};
    function km(v){if(v==null||String(v).trim()==='')return null;var p=parseKmValue('KM '+String(v).trim());return p?p.v:null;}
    var items=[];
    rows.slice(1).forEach(function(r){
      var ob=String(r[c.ob]==null?'':r[c.ob]).trim(),rd=String(r[c.road]==null?'':r[c.road]).trim().replace(/\.0$/,'');
      if(!ob||!rd)return;
      items.push({ob:ob,road_key:B.nz(rd),road:rd,km_from:c.from>=0?km(r[c.from]):null,km_to:c.to>=0?km(r[c.to]):null});
    });
    return {items:items};
  }
  async function readFile(f){
    if(!window.XLSX)throw new Error('مكتبة قراءة Excel لم تُحمَّل. تأكد من الإنترنت وحدّث الصفحة.');
    var wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:''});
  }

  // ---------- الحالة والعرض ----------
  function msg(t,c){var el=$('notesMsg');if(!el)return;el.hidden=!t;el.className='fb '+(c||'info');el.textContent=t||'';}
  async function load(){
    var sb=B.sb(),a=await sb.from('km_notes').select('cm_no,road,dir,class_code,class_desc,status,km_v,end_date,assigned_to').order('cm_no');
    var b=await sb.from('km_scopes').select('id,user_id,road_key,km_from,km_to').order('id');
    var c=await sb.from('km_staff').select('user_id,full_name,team_no,role');
    notes=a.data||[];scopes=b.data||[];staff=c.data||[];
    return a.error||b.error;
  }
  async function render(keep){
    var box=$('notesBox');if(!box)return;
    if(!B.user()||!B.isAdmin()){box.hidden=true;return;}
    box.hidden=false;
    var err=await load(),prev=$('notesMsg')&&!$('notesMsg').hidden?[$('notesMsg').textContent,$('notesMsg').className]:null;
    var nOpen=notes.filter(function(n){return n.status==='open';}).length;
    var h='<div class="wrow2"><b class="grow">ملاحظات الصيانة ('+nOpen+' مفتوحة)</b>'+
      '<button type="button" class="btn lt sm" data-a="nt-toggle">'+(open?'إخفاء':'إدارة')+'</button></div>'+
      '<div class="wrow2"><button type="button" class="btn lt sm grow" data-a="nt-pick-notes">رفع ملف الملاحظات</button><button type="button" class="btn lt sm grow" data-a="nt-pick-scopes">رفع نطاقات المراقبين</button></div>'+
      '<input type="file" id="ntFileN" accept=".xlsx,.xls,.csv" hidden><input type="file" id="ntFileS" accept=".xlsx,.xls,.csv" hidden>'+
      '<div class="fb info" id="notesMsg" hidden></div>';
    if(err)h+='<div class="fb err">تعذّر تحميل البيانات. هل شغّلت km_notes.sql؟</div>';
    if(open&&!err){
      h+='<div class="fb info" style="font-size:.75rem">النطاقات: '+scopes.length+' صف. الملف الجديد للنطاقات يستبدل القديم كله.</div>';
      var names={};staff.forEach(function(s){names[s.user_id]=s.full_name||'';});
      if(scopes.length){
        h+='<div style="max-height:150px;overflow:auto" class="stack">';
        scopes.forEach(function(s){h+='<div class="wrow2"><span class="grow" style="font-size:.78rem">'+esc(names[s.user_id]||'؟')+' · طريق '+esc(s.road_key)+' · '+(s.km_from==null&&s.km_to==null?'كامل':fmtChain(s.km_from==null?0:s.km_from).main+' → '+(s.km_to==null?'النهاية':fmtChain(s.km_to).main))+'</span><button type="button" class="btn lt sm" style="color:var(--red)" data-a="sc-del" data-id="'+s.id+'">حذف</button></div>';});
        h+='</div>';
      }
      var nNo=notes.filter(function(n){return n.km_v==null;}).length;
      if(nNo)h+='<div class="wrow2"><button type="button" class="btn lt sm grow" data-a="nt-nokm">'+(onlyNoKm?'عرض كل الملاحظات':'بلا علامة كيلومترية ('+nNo+') — إسناد يدوي')+'</button></div>';
      var qq=q.trim(),base=onlyNoKm?notes.filter(function(n){return n.km_v==null;}):notes,shown=(qq?base.filter(function(n){return (n.cm_no+' '+(n.road||'')+' '+(n.class_code||'')+' '+(n.class_desc||'')).indexOf(qq)>=0;}):base).slice(0,80);
      if(notes.length>6)h+='<input id="ntSearch" placeholder="بحث في الملاحظات" value="'+esc(q)+'">';
      h+='<div style="max-height:240px;overflow:auto" class="stack">';
      shown.forEach(function(n){
        h+='<div class="wrow2" data-cm="'+esc(n.cm_no)+'"><span class="grow" style="font-size:.78rem"><b class="ltr">'+esc(n.cm_no)+'</b> · '+esc(n.class_code||'')+' · طريق '+esc(n.road||'')+(n.km_v==null?' <i style="color:#b45309">(بلا علامة)</i>':'')+(n.status==='done'?' ✔':'')+'</span>'+
          (n.km_v==null?'<select class="ntAsg" style="max-width:110px;font-size:.75rem"><option value="">غير مسندة</option>'+staff.filter(function(x){return x.role==='observer';}).map(function(x){return '<option value="'+x.user_id+'"'+(n.assigned_to===x.user_id?' selected':'')+'>'+esc(x.full_name||x.user_id)+'</option>';}).join('')+'</select>':'')+(n.status==='done'?'<button type="button" class="btn lt sm" data-a="nt-reopen">إعادة فتح</button>':'')+'<button type="button" class="btn lt sm" style="color:var(--red)" data-a="nt-del">حذف</button></div>';
      });
      if(!shown.length)h+='<div class="fb info">لا توجد ملاحظات.</div>';
      h+='</div>';
      if(notes.length)h+='<div class="wrow2"><button type="button" class="btn lt sm" data-a="nt-del-done">حذف المنجزة</button><button type="button" class="btn lt sm" style="color:var(--red)" data-a="nt-del-all">حذف كل الملاحظات</button></div>';
    }
    box.innerHTML=h;
    if(keep&&prev){var el=$('notesMsg');el.hidden=false;el.textContent=prev[0];el.className=prev[1];}
    var sr=$('ntSearch');if(sr&&q){sr.focus();sr.setSelectionRange(q.length,q.length);}
  }

  // ---------- الإجراءات ----------
  function matchStaff(name){
    var k=norm(name),n=parseInt(name,10);
    var s=staff.filter(function(x){return x.role==='observer';});
    return s.filter(function(x){return norm(x.full_name)===k;})[0]||s.filter(function(x){return String(x.team_no)===String(isFinite(n)?n:'');})[0]||null;
  }
  async function uploadNotes(f){
    var res=parseNotes(await readFile(f));
    if(res.err){msg(res.err,'err');return;}
    var noKm=0,items=res.items;
    items.forEach(function(it){
      var r=it.road_key&&B.hasMarkers()?B.locateRoad(it.lat,it.lon,it.road):null;
      if(r&&r.dist<=3000){it.km_v=r.K;}else{it.km_v=null;noKm++;}
    });
    var r=await B.sb().from('km_notes').upsert(items,{onConflict:'cm_no'});
    if(r.error){msg('تعذّر الحفظ: '+r.error.message+(/relation|does not exist/i.test(r.error.message)?' (شغّل km_notes.sql أولاً)':''),'err');return;}
    await render();
    msg('✔ تم حفظ '+items.length+' ملاحظة.'+(noKm?' منها '+noKm+' بلا علامة كيلومترية (الطريق غير موجود في ملف العلامات أو بعيد أكثر من 3 كم)، ولن تظهر إلا للمهندس.':''),noKm?'info':'ok');
  }
  async function uploadScopes(f){
    var res=parseScopes(await readFile(f));
    if(res.err){msg(res.err,'err');return;}
    await load();
    var rows=[],bad={};
    res.items.forEach(function(it){var s=matchStaff(it.ob);if(!s){bad[it.ob]=1;return;}rows.push({user_id:s.user_id,road_key:it.road_key,km_from:it.km_from,km_to:it.km_to});});
    var badNames=Object.keys(bad);
    if(!rows.length){msg('لم أطابق أي مراقب. تأكد أن الاسم في الملف مطابق للاسم الظاهر في «المستخدمون».'+(badNames.length?' غير مطابق: '+badNames.join('، '):''),'err');return;}
    var sb=B.sb(),d=await sb.from('km_scopes').delete().gte('id',0);
    if(d.error){msg('تعذّر تحديث النطاقات: '+d.error.message,'err');return;}
    var r=await sb.from('km_scopes').insert(rows);
    if(r.error){msg('تعذّر الحفظ: '+r.error.message,'err');return;}
    await render();
    msg('✔ تم حفظ '+rows.length+' نطاق.'+(badNames.length?' لم أطابق: '+badNames.join('، ')+'.':''),badNames.length?'info':'ok');
  }
  var box=$('notesBox');if(!box)return;
  box.addEventListener('input',function(e){if(e.target.id==='ntSearch'){q=e.target.value;clearTimeout(render.t);render.t=setTimeout(function(){render(true);},250);}});
  box.addEventListener('change',async function(e){
    if(e.target.classList&&e.target.classList.contains('ntAsg')){var rw=e.target.closest('[data-cm]');var rr=await B.sb().from('km_notes').update({assigned_to:e.target.value||null}).eq('cm_no',rw.dataset.cm);msg(rr.error?'تعذّر الإسناد: '+rr.error.message:'✔ تم الإسناد.',rr.error?'err':'ok');return;}
    var f=e.target.files&&e.target.files[0];if(!f)return;var which=e.target.id;e.target.value='';
    if(busy)return;busy=true;
    try{if(which==='ntFileN')await uploadNotes(f);else if(which==='ntFileS')await uploadScopes(f);}
    catch(err){msg('تعذّرت القراءة: '+err.message,'err');}
    finally{busy=false;}
  });
  box.addEventListener('click',async function(e){
    var b=e.target.closest('button[data-a]');if(!b||busy)return;var a=b.dataset.a,sb=B.sb(),r;
    if(a==='nt-toggle'){open=!open;await render();return;}
    if(a==='nt-nokm'){onlyNoKm=!onlyNoKm;open=true;await render();return;}
    if(a==='nt-pick-notes'){$('ntFileN').click();return;}
    if(a==='nt-pick-scopes'){$('ntFileS').click();return;}
    if(a==='sc-del'){r=await sb.from('km_scopes').delete().eq('id',b.dataset.id);if(r.error){msg(r.error.message,'err');return;}await render();return;}
    var row=b.closest('[data-cm]'),cm=row?row.dataset.cm:'';
    if(a==='nt-del'){if(!confirm('حذف الملاحظة '+cm+'؟'))return;r=await sb.from('km_notes').delete().eq('cm_no',cm);}
    else if(a==='nt-reopen'){r=await sb.from('km_notes').update({status:'open'}).eq('cm_no',cm);}
    else if(a==='nt-del-done'){if(!confirm('حذف كل الملاحظات المنجزة؟'))return;r=await sb.from('km_notes').delete().eq('status','done');}
    else if(a==='nt-del-all'){if(!confirm('حذف كل الملاحظات ('+notes.length+')؟'))return;r=await sb.from('km_notes').delete().neq('cm_no','');}
    if(r&&r.error){msg('تعذّر التنفيذ: '+r.error.message,'err');return;}
    await render();msg('✔ تم.','ok');
  });
  document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('.wtab[data-t=files]'))setTimeout(function(){render();},150);});
  window.KMNotes={render:render,_parseNotes:parseNotes,_parseScopes:parseScopes};
})();
