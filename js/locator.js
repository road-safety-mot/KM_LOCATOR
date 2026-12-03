/* برنامج العلامات: الخريطة + الملفات والمسارات + قاموس الطرق + الصلاحيات والجلسات */
(function(){
  var $=function(id){return document.getElementById(id)};
  var S={
    sources:[],rows:[],lines:[],groups:{},roads:[],
    user:null,role:'guest',isAdmin:false,
    roadDict:{}, // { "15": { name: "...", speed: "120" } }
    sessionPolicy:{mode:'permanent',hours:24},
    managedUsers:[]
  };
  var KEY='kmloc.v2';
  var SUPABASE_URL='https://eletgcauejnzrnaammqx.supabase.co',SUPABASE_KEY='sb_publishable_q1-HefW5i9C3djOpABF2UA_YVLloz-a';
  var sb=null;try{sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);}catch(e){}
  function strip(s){return String(s).replace(/‎/g,'');}

  // استخراج اسم الطريق والسرعة من المسار أو من قاموس الطرق المرجعي
  function lookupRoadMeta(roadNum, fallbackName){
    var key=String(roadNum||'').trim();
    var d=S.roadDict[key]||{};
    return {
      name: (fallbackName&&String(fallbackName).trim()) || d.name || '',
      speed: d.speed || ''
    };
  }

  window.KMBridge={
    parse:function(t){return parseCoord(t);},
    roadMeta:function(roadNum,fallbackName){return lookupRoadMeta(roadNum,fallbackName);},
    roadName:function(lat,lon){
      var best=null,bd=1e9,k=Math.cos(lat*Math.PI/180);
      S.lines.forEach(function(l){if(!l.n)return;for(var i=0;i<l.p.length-1;i++){
        var ax=(l.p[i][1]-lon)*k,ay=l.p[i][0]-lat,bx=(l.p[i+1][1]-lon)*k,by=l.p[i+1][0]-lat,dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L)):0,
          px=ax+t*dx,py=ay+t*dy,d=Math.sqrt(px*px+py*py)*111320;if(d<bd){bd=d;best=l.n;}}});
      if(bd<=600&&best)return best;
      if(S.rows.length){
        var near=locateByCoord(S.groups,lat,lon)[0];
        if(near&&near.dist<=1500){
          var meta=lookupRoadMeta(near.g.road,near.a.name||near.b.name);
          if(meta.name)return meta.name;
        }
      }
      return null;
    },
    sb:function(){return sb;},user:function(){return S.user;},isAdmin:function(){return S.isAdmin;},role:function(){return S.role;},
    hasData:function(){return S.rows.length>0;},
    locate:function(lat,lon){
      if(!S.rows.length)return null;var x=locateByCoord(S.groups,lat,lon)[0];if(!x)return null;
      var meta=lookupRoadMeta(x.g.road,x.a.name||x.b.name);
      return {road:x.g.road,name:meta.name,speed:meta.speed,dir:x.g.dir,K:x.K,km:fmtChain(x.K).main.replace(/\u200e/g,''),dist:x.dist};
    }
  };

  // ---------------- إشعار ----------------
  var tt=0;
  function toast(msg,type){
    var t=$('toast');t.className='toast '+(type||'info');$('toastText').textContent=msg;t.hidden=false;
    clearTimeout(tt);tt=setTimeout(function(){t.hidden=true;},4000);
  }
  $('toastX').addEventListener('click',function(){$('toast').hidden=true;});

  // ======================= القائمة العلوية والنوافذ =======================
  function closeDropdown(){ $('topDropdown').hidden=true; }
  $('topMenuBtn').addEventListener('click',function(e){
    e.stopPropagation();
    $('topDropdown').hidden=!$('topDropdown').hidden;
  });
  document.addEventListener('click',function(e){
    if(!e.target.closest('.menu-box')) closeDropdown();
  });

  document.querySelectorAll('[data-close]').forEach(function(btn){
    btn.addEventListener('click',function(){ $(btn.dataset.close).hidden=true; });
  });
  document.querySelectorAll('.modal').forEach(function(m){
    m.addEventListener('click',function(e){ if(e.target===m && m.id!=='worksModal') m.hidden=true; });
  });

  $('ddLoginBtn').addEventListener('click',function(){ closeDropdown(); $('loginModal').hidden=false; });
  $('ddRoutesBtn').addEventListener('click',function(){ closeDropdown(); $('routesModal').hidden=false; });
  $('ddDictBtn').addEventListener('click',function(){ closeDropdown(); renderDictList(); $('dictModal').hidden=false; });
  $('ddUsersBtn').addEventListener('click',function(){ closeDropdown(); renderUsersList(); $('usersModal').hidden=false; });
  $('ddSessionBtn').addEventListener('click',function(){
    closeDropdown();
    $('sessionPolicyMode').value=S.sessionPolicy.mode||'permanent';
    $('sessionPolicyHours').value=S.sessionPolicy.hours||24;
    $('sessionHoursBox').hidden=($('sessionPolicyMode').value!=='timed');
    $('sessionModal').hidden=false;
  });
  $('ddCopyObsBtn').addEventListener('click',function(){
    closeDropdown();
    var url=window.location.origin+window.location.pathname+'?view=works';
    if(navigator.clipboard) navigator.clipboard.writeText(url);
    toast('تم نسخ الرابط المباشر للمراقبين: '+url,'success');
  });
  $('ddLogoutBtn').addEventListener('click',function(){ closeDropdown(); logout(); });

  // ======================= مزامنة قاموس الطرق وإعدادات الجلسة مع Supabase =======================
  async function loadSystemMeta(){
    try{
      var locD=JSON.parse(localStorage.getItem('kmloc.roadDict')||'{}');
      if(locD&&typeof locD==='object') S.roadDict=locD;
      var locP=JSON.parse(localStorage.getItem('kmloc.sessionPolicy')||'null');
      if(locP) S.sessionPolicy=locP;
    }catch(e){}

    if(!sb) return;
    try{
      var r=await sb.from('km_report_settings').select('data').eq('id',1).maybeSingle();
      var data=(r&&r.data&&r.data.data)||{};
      if(data.road_dictionary) S.roadDict=Object.assign({},S.roadDict,data.road_dictionary);
      if(data.session_policy) S.sessionPolicy=data.session_policy;
      if(Array.isArray(data.managed_users)) S.managedUsers=data.managed_users;
      localStorage.setItem('kmloc.roadDict',JSON.stringify(S.roadDict));
      localStorage.setItem('kmloc.sessionPolicy',JSON.stringify(S.sessionPolicy));
      checkSessionExpiry();
    }catch(e){}
  }

  async function saveSystemMeta(){
    localStorage.setItem('kmloc.roadDict',JSON.stringify(S.roadDict));
    localStorage.setItem('kmloc.sessionPolicy',JSON.stringify(S.sessionPolicy));
    if(!sb||!S.user) return;
    try{
      var r=await sb.from('km_report_settings').select('data').eq('id',1).maybeSingle();
      var cur=(r&&r.data&&r.data.data)||{};
      cur.road_dictionary=S.roadDict;
      cur.session_policy=S.sessionPolicy;
      cur.managed_users=S.managedUsers;
      await sb.from('km_report_settings').update({data:cur}).eq('id',1);
    }catch(e){}
  }

  // التحقق من انتهاء مدة الجلسة المحددة من مدير النظام
  function checkSessionExpiry(){
    if(!S.user) return;
    if(S.sessionPolicy.mode==='timed'){
      var loginAt=parseInt(localStorage.getItem('kmloc.loginAt')||'0',10);
      var maxMs=(parseInt(S.sessionPolicy.hours,10)||24)*3600*1000;
      if(loginAt && (Date.now()-loginAt > maxMs)){
        logout();
        toast('انتهت مدة الجلسة المحددة من مدير النظام. يرجى تسجيل الدخول مجدداً.','warning');
      }
    }
  }
  setInterval(checkSessionExpiry,60000);

  $('sessionPolicyMode').addEventListener('change',function(){
    $('sessionHoursBox').hidden=(this.value!=='timed');
  });
  $('saveSessionPolicyBtn').addEventListener('click',async function(){
    if(S.role!=='admin') return toast('هذه الصلاحية لمدير النظام فقط.','error');
    S.sessionPolicy={
      mode:$('sessionPolicyMode').value,
      hours:Math.max(1,parseInt($('sessionPolicyHours').value,10)||24)
    };
    await saveSystemMeta();
    $('sessionModal').hidden=true;
    toast('تم حفظ إعدادات مدة الجلسة بنجاح.','success');
  });

  // ======================= قاموس الطرق (الاسم والسرعة) =======================
  function renderDictList(){
    var box=$('dictList'); box.innerHTML='';
    var keys=Object.keys(S.roadDict);
    if(!keys.length){
      box.innerHTML='<div class="fb info">لا توجد طرق مضافة في القاموس بعد.</div>';
      return;
    }
    keys.sort().forEach(function(k){
      var item=S.roadDict[k];
      var d=document.createElement('div'); d.className='src';
      d.innerHTML='<div class="src-h"><div><h5>طريق رقم '+k+' — '+(item.name||'بدون اسم')+'</h5>'+
        '<div class="chips"><span class="chip">السرعة: '+(item.speed||'غير محددة')+' كم/س</span></div></div>'+
        '<button type="button" class="del" data-r="'+k+'">حذف</button></div>';
      d.querySelector('.del').addEventListener('click',async function(){
        delete S.roadDict[k];
        await saveSystemMeta();
        renderDictList();
        toast('تم حذف الطريق من القاموس.','info');
      });
      box.appendChild(d);
    });
  }

  $('saveDictBtn').addEventListener('click',async function(){
    var r=$('dictRoad').value.trim(), nm=$('dictName').value.trim(), sp=$('dictSpeed').value.trim();
    if(!r || !nm) return toast('أدخل رقم الطريق واسم الطريق.','warning');
    S.roadDict[r]={name:nm,speed:sp};
    await saveSystemMeta();
    $('dictRoad').value=''; $('dictName').value=''; $('dictSpeed').value='';
    renderDictList();
    toast('تم حفظ بيانات الطريق ('+r+': '+nm+') بنجاح.','success');
  });

  $('uploadDictBtn').addEventListener('click',function(){ $('dictFileInput').value=''; $('dictFileInput').click(); });
  $('dictFileInput').addEventListener('change',async function(e){
    var f=e.target.files[0]; if(!f) return;
    try{
      var wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
      var aoa=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
      var count=0;
      for(var i=1;i<aoa.length;i++){
        var row=aoa[i];
        var rn=String(row[0]||'').trim(), nm=String(row[1]||'').trim(), sp=String(row[2]||'').trim();
        if(rn && nm){ S.roadDict[rn]={name:nm,speed:sp}; count++; }
      }
      await saveSystemMeta();
      renderDictList();
      toast('تم استيراد '+count+' طريق إلى القاموس.','success');
    }catch(err){ toast('تعذّر قراءة الملف: '+err.message,'error'); }
  });

  // ======================= إدارة المهندسين والمراقبين =======================
  function renderUsersList(){
    $('adminAddEngBox').hidden=(S.role!=='admin');
    var box=$('usersList'); box.innerHTML='';
    if(!S.managedUsers.length){
      box.innerHTML='<div class="fb info">لا يوجد مستخدمون مضافون من هذه الواجهة بعد.</div>';
      return;
    }
    S.managedUsers.forEach(function(u,idx){
      var d=document.createElement('div'); d.className='src';
      var rLabel=u.role==='engineer'?'مهندس':'مراقب';
      d.innerHTML='<div class="src-h"><div><h5>'+u.name+' ('+rLabel+')</h5>'+
        '<div class="chips"><span class="chip">المعرف: '+u.identifier+'</span><span class="chip">بواسطة: '+(u.createdBy||'—')+'</span></div></div>'+
        (S.role==='admin'||u.createdById===S.user.id?'<button type="button" class="del">إزالة</button>':'')+'</div>';
      var delBtn=d.querySelector('.del');
      if(delBtn) delBtn.addEventListener('click',async function(){
        S.managedUsers.splice(idx,1);
        await saveSystemMeta();
        renderUsersList();
        toast('تمت إزالة السجل من القائمة.','info');
      });
      box.appendChild(d);
    });
  }

  async function registerSubUser(email, password, displayName, targetRole){
    if(!sb) return toast('لا يوجد اتصال بقاعدة البيانات.','error');
    if(password.length<6) return toast('كلمة السر يجب أن تكون 6 خانات على الأقل.','warning');
    // إنشاء عميل مؤقت حتى لا يخرج المستخدم الحالي (المدير أو المهندس) من جلسته
    var tempSb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
    var res=await tempSb.auth.signUp({
      email:email,
      password:password,
      options:{data:{full_name:displayName,role:targetRole}}
    });
    if(res.error){
      return toast('تعذّر إنشاء الحساب: '+res.error.message,'error');
    }
    if(targetRole==='engineer' && res.data && res.data.user){
      await sb.from('km_admins').insert({user_id:res.data.user.id});
    }
    S.managedUsers.push({
      id:res.data&&res.data.user?res.data.user.id:('u'+Date.now()),
      name:displayName,
      identifier:email.replace('@'+DOM,''),
      role:targetRole,
      createdBy:S.user.name,
      createdById:S.user.id
    });
    await saveSystemMeta();
    renderUsersList();
    toast('تم إنشاء حساب '+(targetRole==='engineer'?'المهندس':'المراقب')+' بنجاح!','success');
  }

  $('createEngBtn').addEventListener('click',async function(){
    if(S.role!=='admin') return toast('مدير النظام فقط يضيف المهندسين.','error');
    var nm=$('newEngName').value.trim(), em=$('newEngEmail').value.trim().toLowerCase(), pw=$('newEngPw').value;
    if(!nm||!em||!pw) return toast('أكمل جميع بيانات المهندس.','warning');
    await registerSubUser(em,pw,nm,'engineer');
    $('newEngName').value=''; $('newEngEmail').value=''; $('newEngPw').value='';
  });

  $('createObsBtn').addEventListener('click',async function(){
    if(S.role!=='admin' && S.role!=='engineer') return toast('لا تملك صلاحية إضافة مراقبين.','error');
    var nm=$('newObsLabel').value.trim(), usr=$('newObsUser').value.trim().toLowerCase(), pw=$('newObsPw').value;
    if(!nm||!usr||!pw) return toast('أكمل اسم المراقب واسم المستخدم والرقم السري.','warning');
    var fullEmail=usr.indexOf('@')>0?usr:(usr+'@'+DOM);
    await registerSubUser(fullEmail,pw,nm,'observer');
    $('newObsLabel').value=''; $('newObsUser').value=''; $('newObsPw').value='';
  });

  // ======================= الخريطة =======================
  var RE=6378137,WORLD=2*Math.PI*RE;
  var LAYERS={
    street:{max:19,attr:'© OpenStreetMap © CARTO',layers:[{u:'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',sub:'abcd'}]},
    sat:{max:18,attr:'Esri, Maxar, Earthstar Geographics',layers:[
      {u:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'},
      {u:'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'}]}
  };
  var M={cv:$('map'),ctx:null,W:300,H:340,dpr:1,cx:0,cy:0,s:0.01,has:false,fitted:false,colors:{},pt:null,pop:null,layer:'street',names:true,tiles:{},tOk:0,tErr:0,raf:0};
  try{if(localStorage.getItem('kmloc.layer')==='sat')M.layer='sat';if(localStorage.getItem('kmloc.names')==='0')M.names=false;}catch(e){}
  M.ctx=M.cv.getContext('2d');
  function w2s(x,y){return [(x-M.cx)*M.s+M.W/2,(y-M.cy)*M.s+M.H/2];}
  function s2w(px,py){return [(px-M.W/2)/M.s+M.cx,(py-M.H/2)/M.s+M.cy];}
  function ll2w(lat,lon){var la=lat*Math.PI/180;return [RE*lon*Math.PI/180,-RE*Math.log(Math.tan(Math.PI/4+la/2))];}
  function w2ll(x,y){return {lat:(2*Math.atan(Math.exp(-y/RE))-Math.PI/2)*180/Math.PI,lon:x/RE*180/Math.PI};}
  function clampS(s){return Math.max(5e-6,Math.min(6,s));}
  function sched(){if(M.raf)return;M.raf=requestAnimationFrame(function(){M.raf=0;redraw();});}
  function resize(){
    var r=M.cv.getBoundingClientRect();if(!r.width)return;
    M.dpr=window.devicePixelRatio||1;M.W=r.width;M.H=r.height;
    M.cv.width=Math.round(M.W*M.dpr);M.cv.height=Math.round(M.H*M.dpr);
    M.ctx.setTransform(M.dpr,0,0,M.dpr,0,0);
    if(M.has&&!M.fitted)fitAll();
    redraw();
  }
  function setMapData(){
    M.has=S.rows.length>0||S.lines.length>0;M.pt=null;M.pop=null;M.colors={};
    S.roads.forEach(function(r,i){M.colors[r]=PALETTE[i%PALETTE.length];});
    S.rows.forEach(function(r){var w=ll2w(r.lat,r.lon);r.mx=w[0];r.my=w[1];});
    S.lines.forEach(function(l){l.w=l.p.map(function(q){return ll2w(q[0],q[1]);});});
    var gg={};S.rows.forEach(function(r){var k=r.road+'\u0001'+r.name;(gg[k]||(gg[k]=[])).push(r);});
    S.labels=Object.keys(gg).map(function(k){
      var a=gg[k].slice().sort(function(x,y){return x.v-y.v;}),m=a[Math.floor(a.length/2)];
      var meta=lookupRoadMeta(m.road,m.name);
      return {t:meta.name||('طريق '+m.road),mx:m.mx,my:m.my};
    });
    $('ptCount').textContent=S.rows.length+' نقطة'+(S.lines.length?' · '+S.lines.length+' مسار':'');
    $('mapHint').textContent=M.has?'اضغط على أي نقطة (علامة) لعرض بياناتها':'ابدأ بفتح «القائمة والمسارات» ورفع ملف العلامات';
    if(M.has)fitAll();
    redraw();
  }
  function fitBounds(minx,maxx,miny,maxy,pad,minSpan){
    var w=Math.max(maxx-minx,minSpan),h=Math.max(maxy-miny,minSpan);
    M.s=clampS(Math.min((M.W-2*pad)/w,(M.H-2*pad)/h));
    M.cx=(minx+maxx)/2;M.cy=(miny+maxy)/2;M.fitted=true;
  }
  function fitAll(){
    var xs=S.rows.map(function(r){return r.mx}),ys=S.rows.map(function(r){return r.my});
    S.lines.forEach(function(l){l.w.forEach(function(q){xs.push(q[0]);ys.push(q[1]);});});
    if(!xs.length)return;
    fitBounds(Math.min.apply(null,xs),Math.max.apply(null,xs),Math.min.apply(null,ys),Math.max.apply(null,ys),30,600);
  }
  function zoomAt(px,py,f){var w=s2w(px,py);M.s=clampS(M.s*f);M.cx=w[0]-(px-M.W/2)/M.s;M.cy=w[1]-(py-M.H/2)/M.s;redraw();}
  function halo(c,txt,x,y){c.strokeStyle='#fff';c.lineWidth=3;c.lineJoin='round';c.strokeText(txt,x,y);c.fillText(txt,x,y);}

  function getTile(url){
    var t=M.tiles[url];if(t)return t;
    t=M.tiles[url]={img:new Image(),ok:false};
    t.img.onload=function(){t.ok=true;M.tOk++;$('tileNote').hidden=true;sched();};
    t.img.onerror=function(){M.tErr++;if(M.tErr>=4&&M.tOk===0)$('tileNote').hidden=false;};
    t.img.src=url;
    var keys=Object.keys(M.tiles);if(keys.length>600)delete M.tiles[keys[0]];
    return t;
  }
  function drawTiles(c){
    var L=LAYERS[M.layer];
    var z=Math.round(Math.log2(M.s*WORLD/256));z=Math.max(0,Math.min(L.max,z));
    var n=Math.pow(2,z),tw=WORLD/n,ts=tw*M.s,tl=s2w(0,0),br=s2w(M.W,M.H);
    var x0=Math.floor((tl[0]+WORLD/2)/tw),x1=Math.floor((br[0]+WORLD/2)/tw),y0=Math.floor((tl[1]+WORLD/2)/tw),y1=Math.floor((br[1]+WORLD/2)/tw);
    if((x1-x0+1)*(y1-y0+1)>80)return;
    L.layers.forEach(function(ly){
      for(var ty=y0;ty<=y1;ty++){
        if(ty<0||ty>=n)continue;
        for(var tx=x0;tx<=x1;tx++){
          var wx=((tx%n)+n)%n;
          var url=ly.u.replace('{z}',z).replace('{x}',wx).replace('{y}',ty).replace('{s}',ly.sub?ly.sub.charAt((wx+ty)%ly.sub.length):'');
          var t=getTile(url);
          if(t.ok){var o=w2s(-WORLD/2+tx*tw,-WORLD/2+ty*tw);c.drawImage(t.img,o[0],o[1],ts+0.6,ts+0.6);}
        }
      }
    });
  }
  function redraw(){
    var c=M.ctx,W=M.W,H=M.H;
    c.setTransform(M.dpr,0,0,M.dpr,0,0);
    c.clearRect(0,0,W,H);c.fillStyle='#e8edf2';c.fillRect(0,0,W,H);
    c.direction='ltr';
    if(!M.has){
      c.fillStyle='#64748b';c.font='600 14px Cairo,system-ui,sans-serif';c.textAlign='center';c.direction='rtl';
      c.fillText('لا توجد بيانات',W/2+28,H/2-10);c.fillText('افتح «القائمة والمسارات» وارفع ملفك',W/2+28,H/2+14);positionPop();return;
    }
    drawTiles(c);
    S.lines.forEach(function(l){
      c.lineJoin='round';c.lineCap='round';c.beginPath();
      l.w.forEach(function(q,i){var s=w2s(q[0],q[1]);if(i)c.lineTo(s[0],s[1]);else c.moveTo(s[0],s[1]);});
      c.strokeStyle='rgba(15,23,42,.7)';c.lineWidth=5.5;c.stroke();c.strokeStyle=l.col;c.lineWidth=3;c.stroke();
    });
    var rad=M.s*1000<8?3.5:5.5;
    S.rows.forEach(function(r){
      var s=w2s(r.mx,r.my);if(s[0]<-10||s[0]>W+10||s[1]<-10||s[1]>H+10)return;
      c.beginPath();c.arc(s[0],s[1],rad,0,6.283);c.fillStyle=M.colors[r.road]||PALETTE[0];c.fill();c.lineWidth=2;c.strokeStyle='#fff';c.stroke();
    });
    if(M.names){
      c.font='700 12px Cairo,system-ui,sans-serif';c.textAlign='center';c.direction='rtl';c.fillStyle='#0f172a';
      S.lines.forEach(function(l){if(!l.n)return;[0.2,0.5,0.8].forEach(function(f){var q=l.w[Math.floor((l.w.length-1)*f)],s=w2s(q[0],q[1]);if(s[0]>0&&s[0]<W&&s[1]>0&&s[1]<H)halo(c,l.n,s[0],s[1]-9);});});
      (S.labels||[]).forEach(function(lb){var s=w2s(lb.mx,lb.my);if(s[0]>0&&s[0]<W&&s[1]>0&&s[1]<H)halo(c,lb.t,s[0],s[1]-12);});
      c.direction='ltr';
    }
    if(M.pt){
      var w=ll2w(M.pt.lat,M.pt.lon),s=w2s(w[0],w[1]);
      c.beginPath();c.arc(s[0],s[1],15,0,6.283);c.fillStyle='#dc2626';c.globalAlpha=.25;c.fill();c.globalAlpha=1;
      c.beginPath();c.arc(s[0],s[1],7,0,6.283);c.fillStyle='#dc2626';c.fill();c.lineWidth=2.5;c.strokeStyle='#fff';c.stroke();
    }
    var lat=w2ll(M.cx,M.cy).lat,ppm=M.s/Math.cos(lat*Math.PI/180);
    var nice=[10,20,50,100,200,500,1000,2000,5000,10000,20000,50000,100000],m=nice[0];
    nice.forEach(function(v){if(v*ppm<=110)m=v;});
    var bx=12,by=H-14;
    c.beginPath();c.moveTo(bx,by);c.lineTo(bx+m*ppm,by);c.lineWidth=3;c.strokeStyle='#0f172a';c.stroke();
    c.font='11px system-ui,sans-serif';c.textAlign='left';c.fillStyle='#0f172a';halo(c,m>=1000?(m/1000)+' km':m+' m',bx,by-6);
    if(M.tOk>0){c.textAlign='right';c.fillStyle='#334155';halo(c,LAYERS[M.layer].attr,W-6,H-5);}
    positionPop();
  }

  function closePop(){M.pop=null;$('pop').hidden=true;}
  function positionPop(){
    var el=$('pop');if(!M.pop){el.hidden=true;return;}
    var w=ll2w(M.pop.lat,M.pop.lon),s=w2s(w[0],w[1]);
    el.hidden=false;el.style.left=Math.max(120,Math.min(M.W-120,s[0]))+'px';
    if(s[1]<170){el.style.top=(s[1]+18)+'px';el.style.transform='translate(-50%,0)';}
    else{el.style.top=(s[1]-16)+'px';el.style.transform='translate(-50%,-100%)';}
  }
  function openPop(info,onGo){
    var el=$('pop');el.innerHTML='';
    var x=document.createElement('button');x.type='button';x.className='x';x.textContent='×';x.setAttribute('aria-label','إغلاق');
    x.addEventListener('click',function(){closePop();M.pt=null;redraw();});el.appendChild(x);
    var meta=lookupRoadMeta(info.road,info.name);
    var rows=[['رقم الطريق',info.road||'—']];
    if(meta.name)rows.push(['اسم الطريق',meta.name]);
    if(meta.speed)rows.push(['السرعة',meta.speed+' كم/س']);
    if(info.dir)rows.push(['الاتجاه',info.dir]);
    rows.push(['العلامة الكيلومترية','كم '+fmtChain(info.K).main]);
    rows.forEach(function(p){
      var d=document.createElement('div');d.className='r';
      var a=document.createElement('span');a.className='k';a.textContent=p[0];
      var b=document.createElement('b');b.textContent=p[1];if(p[0]==='العلامة الكيلومترية')b.style.whiteSpace='nowrap';
      d.appendChild(a);d.appendChild(b);el.appendChild(d);
    });
    if(onGo){var bt=document.createElement('button');bt.type='button';bt.className='btn em go';bt.textContent='عرض النتيجة والتقرير';bt.addEventListener('click',onGo);el.appendChild(bt);}
    M.pop={lat:info.lat,lon:info.lon};
  }
  M.setPoint=function(info,zoom,onGo){
    M.pt={lat:info.lat,lon:info.lon};
    if(zoom){
      var pts=[ll2w(info.lat,info.lon)];
      if(info.a&&info.b){pts.push([info.a.mx,info.a.my]);pts.push([info.b.mx,info.b.my]);}
      var xs=pts.map(function(p){return p[0]}),ys=pts.map(function(p){return p[1]});
      fitBounds(Math.min.apply(null,xs),Math.max.apply(null,xs),Math.min.apply(null,ys),Math.max.apply(null,ys),70,700);
    }
    openPop(info,onGo);redraw();
  };

  (function(){
    var cv=M.cv,ptrs={},moved=0,downT=0,pinch=0;
    function pos(e){var r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];}
    function cnt(){return Object.keys(ptrs).length;}
    function pd(){var k=Object.keys(ptrs);return Math.hypot(ptrs[k[0]][0]-ptrs[k[1]][0],ptrs[k[0]][1]-ptrs[k[1]][1]);}
    cv.addEventListener('pointerdown',function(e){try{cv.setPointerCapture(e.pointerId);}catch(x){}ptrs[e.pointerId]=pos(e);moved=0;downT=Date.now();if(cnt()===2)pinch=pd();});
    cv.addEventListener('pointermove',function(e){
      if(!ptrs[e.pointerId])return;
      var p=pos(e),old=ptrs[e.pointerId];
      if(cnt()===1){var dx=p[0]-old[0],dy=p[1]-old[1];moved+=Math.abs(dx)+Math.abs(dy);M.cx-=dx/M.s;M.cy-=dy/M.s;ptrs[e.pointerId]=p;sched();}
      else if(cnt()===2){ptrs[e.pointerId]=p;var d=pd(),k=Object.keys(ptrs),mx=(ptrs[k[0]][0]+ptrs[k[1]][0])/2,my=(ptrs[k[0]][1]+ptrs[k[1]][1])/2;if(pinch>0)zoomAt(mx,my,d/pinch);pinch=d;moved+=10;}
    });
    function up(e){
      if(!ptrs[e.pointerId])return;
      var one=cnt()===1,p=ptrs[e.pointerId];delete ptrs[e.pointerId];pinch=0;
      if(e.type==='pointerup'&&one&&moved<6&&Date.now()-downT<700)tap(p[0],p[1]);
    }
    cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
    cv.addEventListener('wheel',function(e){e.preventDefault();var p=pos(e);zoomAt(p[0],p[1],Math.exp(-e.deltaY*0.0015));},{passive:false});
    $('zin').addEventListener('click',function(){zoomAt(M.W/2,M.H/2,1.6);});
    $('zout').addEventListener('click',function(){zoomAt(M.W/2,M.H/2,1/1.6);});
    $('zall').addEventListener('click',function(){if(M.has){fitAll();redraw();}});
    function lab(){$('lay').textContent=M.layer==='sat'?'خريطة 🗺️':'قمر صناعي 🛰️';}
    function nlab(){$('nm').textContent=M.names?'أسماء الطرق ✓':'أسماء الطرق';}
    $('nm').addEventListener('click',function(){M.names=!M.names;try{localStorage.setItem('kmloc.names',M.names?'1':'0');}catch(e){}nlab();redraw();});nlab();
    $('lay').addEventListener('click',function(){M.layer=M.layer==='sat'?'street':'sat';try{localStorage.setItem('kmloc.layer',M.layer);}catch(e){}lab();redraw();});
    lab();
  })();
  if(window.ResizeObserver)new ResizeObserver(resize).observe(M.cv);
  window.addEventListener('resize',resize);

  function tap(px,py){
    if(!M.has)return;
    var best=null,bd=1e9;
    S.rows.forEach(function(r){var s=w2s(r.mx,r.my),d=Math.hypot(s[0]-px,s[1]-py);if(d<bd){bd=d;best=r;}});
    if(!best||bd>30){closePop();M.pt=null;redraw();return;}
    var meta=lookupRoadMeta(best.road,best.name);
    var info={road:best.road,name:meta.name,speed:meta.speed,dir:best.dir,K:best.v,a:best,b:best,lat:best.lat,lon:best.lon,gap:0,refLine:'(علامة محددة من الخريطة)'};
    M.setPoint(info,false,function(){fillResult(info);$('result').hidden=false;$('result').scrollIntoView({behavior:'smooth',block:'start'});});
  }

  // ======================= الملفات والمصادقة =======================
  var DOM='km-tabuk.app';
  function ser(s){var o={name:s.name,type:s.type};if(s.type==='xlsx'){o.aoa=s.aoa;o.map=s.map;o.unit=s.unit;}else{o.rows=s.rows;}if(s.lines&&s.lines.length)o.lines=s.lines;return o;}
  function save(){
    var loc=S.sources.filter(function(s){return !s.demo&&!s.remote;}).map(function(s){var o=ser(s);o.id=s.id;return o;});
    try{localStorage.setItem(KEY,JSON.stringify(loc));}catch(e){toast('تنبيه: تعذّر حفظ ملفات الجهاز.','warning');}
  }
  var COLS='id,owner,owner_name,name,shared,payload,created_at';
  function fromRow(r){
    var p=r.payload||{},o={id:r.id,name:r.name,type:p.type||'kml',remote:true,shared:!!r.shared,owner:r.owner,ownerName:r.owner_name||'',mine:!!(S.user&&r.owner===S.user.id),lines:p.lines||[]};
    if(o.type==='xlsx'){o.aoa=p.aoa;o.map=p.map;o.unit=p.unit;}else o.rows=p.rows||[];
    return o;
  }
  function canMod(s){return !s.remote||s.mine||S.isAdmin;}
  function loadRemote(){
    if(!sb)return Promise.resolve();
    return sb.from('km_tracks').select(COLS).order('created_at').then(function(r){
      if(r.error)return;
      var loc=S.sources.filter(function(s){return !s.remote;});
      S.sources=(r.data||[]).map(fromRow).concat(loc);
      rebuildAll(false);
    });
  }

  function applyAuth(){
    var on=!!S.user;
    var roleNames={admin:'مدير النظام',engineer:'مهندس',observer:'مراقب',guest:'زائر'};
    $('ddLoginBtn').hidden=on;
    $('ddLogoutBtn').hidden=!on;
    $('ddUserHeader').hidden=!on;
    $('ddUsersBtn').hidden=!(S.role==='admin'||S.role==='engineer');
    $('ddSessionBtn').hidden=(S.role!=='admin');
    $('tgtRow').style.display=on?'flex':'none';
    $('tgtHint').hidden=on;

    if(on){
      $('ddUserName').textContent=S.user.name;
      $('ddUserRole').textContent=roleNames[S.role]||'';
      $('userRoleSub').textContent='مسجّل الدخول: '+S.user.name+' ('+(roleNames[S.role]||'')+')';
    }else{
      $('userRoleSub').textContent='مهندسو السلامة المرورية والطرق - تبوك';
    }
    renderSources();
    if(window.KMWorks&&KMWorks.onAuth)KMWorks.onAuth();
  }

  async function afterAuth(session){
    if(session&&session.user){
      var em=session.user.email||'';
      var metaRole=(session.user.user_metadata&&session.user.user_metadata.role)||'';
      S.user={id:session.user.id,name:(session.user.user_metadata&&session.user.user_metadata.full_name)||em.split('@')[0]};
      var a=await sb.from('km_admins').select('user_id').eq('user_id',session.user.id).maybeSingle();
      S.isAdmin=!!(a&&a.data);
      if(S.isAdmin){
        S.role=(metaRole==='engineer')?'engineer':'admin';
      }else{
        S.role='observer';
      }
      if(!localStorage.getItem('kmloc.loginAt')) localStorage.setItem('kmloc.loginAt',String(Date.now()));
    }else{
      S.user=null;S.isAdmin=false;S.role='guest';
      localStorage.removeItem('kmloc.loginAt');
    }
    applyAuth();
    await loadRemote();

    // دعم الرابط المباشر للمراقبين (?view=works)
    var params=new URLSearchParams(window.location.search);
    if(params.get('view')==='works'){
      if(S.user && window.KMWorks && KMWorks.openDirect){
        KMWorks.openDirect();
      }else if(!S.user){
        $('loginModal').hidden=false;
      }
    }
  }

  async function login(){
    var u=$('loginUser').value.trim().toLowerCase(),pw=$('loginPw').value,er=$('lockErr');er.hidden=true;
    if(!u||!pw)return;
    if(!sb){er.hidden=false;er.textContent='لا يوجد اتصال بقاعدة البيانات.';return;}
    $('loginBtn').disabled=true;
    var r=await sb.auth.signInWithPassword({email:u.indexOf('@')>0?u:u+'@'+DOM,password:pw});
    $('loginBtn').disabled=false;
    if(r.error){
      er.hidden=false;var m=String(r.error.message||'');
      er.textContent=/not confirmed/i.test(m)?'الحساب غير مؤكَّد. في Supabase افتح المستخدم واختر Confirm user.':/invalid login/i.test(m)?'اسم المستخدم أو كلمة السر غير صحيحة.':'تعذّر الدخول: '+m;
      return;
    }
    $('loginPw').value='';
    localStorage.setItem('kmloc.loginAt',String(Date.now()));
    $('loginModal').hidden=true;
    await afterAuth(r.data&&r.data.session?r.data.session:{user:r.data.user});
    toast('مرحباً بك، '+S.user.name,'success');
  }

  async function logout(){
    if(sb)await sb.auth.signOut();
    localStorage.removeItem('kmloc.loginAt');
    S.sources=S.sources.filter(function(s){return !s.remote;});
    S.user=null;S.isAdmin=false;S.role='guest';applyAuth();await loadRemote();
  }
  $('loginBtn').addEventListener('click',login);
  $('loginPw').addEventListener('keydown',function(e){if(e.key==='Enter')login();});

  var pushT={};
  function pushRemote(s){
    clearTimeout(pushT[s.id]);
    pushT[s.id]=setTimeout(function(){
      sb.from('km_tracks').update({payload:ser(s)}).eq('id',s.id).select('id').then(function(r){
        if(r.error||!r.data||!r.data.length)toast('تعذّر حفظ التعديل في قاعدة البيانات.','error');
      });
    },500);
  }
  async function deleteSource(s){
    var what=s.remote&&s.shared?'هذا المسار مشترك مع الجميع، وحذفه يحذفه عند كل المستخدمين.':(s.remote?'سيُحذف من حسابك نهائياً.':'سيُحذف من هذا الجهاز.');
    if(!confirm('هل تريد حذف «'+s.name+'»؟\n'+what+'\nلا يمكن التراجع.'))return;
    if(s.remote){
      var r=await sb.from('km_tracks').delete().eq('id',s.id).select('id');
      if(r.error||!r.data||!r.data.length){toast('تعذّر الحذف'+(r.error?': '+r.error.message:' (لا تملك الصلاحية)'),'error');return;}
    }
    S.sources=S.sources.filter(function(x){return x!==s;});
    rebuildAll();toast('تم حذف الملف.','info');
  }
  async function toggleShare(s){
    var to=!s.shared;
    if(to&&!confirm('ستظهر «'+s.name+'» لكل المستخدمين. متأكد؟'))return;
    if(!to&&!confirm('سيتوقف ظهور «'+s.name+'» عند بقية المستخدمين. متأكد؟'))return;
    var r=await sb.from('km_tracks').update({shared:to}).eq('id',s.id).select('id');
    if(r.error||!r.data||!r.data.length){toast('تعذّر تغيير المشاركة.','error');return;}
    s.shared=to;renderSources();toast(to?'أصبح المسار ظاهراً للجميع.':'تم إلغاء المشاركة.','success');
  }
  function restore(){
    try{var j=JSON.parse(localStorage.getItem(KEY)||'null');if(Array.isArray(j))S.sources=j;}catch(e){}
  }
  var HKEY='kmloc.hidden';
  function hiddenIds(){try{return JSON.parse(localStorage.getItem(HKEY)||'[]')||[];}catch(e){return [];}}
  function setHidden(id,h){var a=hiddenIds().filter(function(x){return x!==id;});if(h)a.push(id);try{localStorage.setItem(HKEY,JSON.stringify(a));}catch(e){}}
  function srcRows(s){return s.type==='xlsx'?buildRowsFromAoa(s.aoa,s.map,s.unit).rows:s.rows;}
  function rebuildAll(persist){
    S.rows=[];
    var hid=hiddenIds();
    S.sources.forEach(function(s){if(hid.indexOf(s.id)>=0)return;srcRows(s).forEach(function(r){var c={};for(var k in r)c[k]=r[k];c.src=s.id;S.rows.push(c);});});
    S.lines=[];
    S.sources.forEach(function(s,si){if(hid.indexOf(s.id)>=0||!s.lines)return;s.lines.forEach(function(l){S.lines.push({n:l.n,p:l.p,src:s.id,col:PALETTE[(si+3)%PALETTE.length]});});});
    S.groups=buildGroups(S.rows);
    S.roads=[];S.rows.forEach(function(r){if(S.roads.indexOf(r.road)<0)S.roads.push(r.road);});
    $('routesCount').textContent='القائمة والمسارات ('+S.roads.length+')';
    fillRoads();setMapData();renderSources();
    $('result').hidden=true;
    if(persist!==false)save();
  }

  // إضافة مسار يدوي والعودة للصفحة الرئيسية تلقائياً
  $('addManualTrackBtn').addEventListener('click',async function(){
    var road=$('newTrkRoad').value.trim(), name=$('newTrkName').value.trim(), dir=$('newTrkDir').value.trim();
    var speed=$('newTrkSpeed').value.trim(), kmRaw=$('newTrkKm').value.trim(), coordRaw=$('newTrkCoord').value.trim();
    var pk=parseKmValue(kmRaw), c=parseCoord(coordRaw);
    if(!road||!pk||!c) return toast('أدخل رقم الطريق والعلامة الكيلومترية والإحداثيات بشكل صحيح.','warning');

    if(name||speed) S.roadDict[road]={name:name||(S.roadDict[road]&&S.roadDict[road].name)||'',speed:speed||(S.roadDict[road]&&S.roadDict[road].speed)||''};
    await saveSystemMeta();

    var newSrc={id:newId(),name:(name||'طريق '+road)+' ('+kmRaw+')',type:'kml',rows:[{road:road,name:name,dir:dir,lat:c.lat,lon:c.lon,v:pk.v}]};
    if(S.user&&sb){
      var res=await sb.from('km_tracks').insert([{name:newSrc.name,payload:ser(newSrc),shared:$('tgtShared').checked}]).select(COLS);
      if(!res.error&&res.data&&res.data.length) S.sources.push(fromRow(res.data[0]));
      else S.sources.push(newSrc);
    }else{
      S.sources.push(newSrc);
    }
    rebuildAll();
    $('newTrkRoad').value='';$('newTrkName').value='';$('newTrkDir').value='';$('newTrkSpeed').value='';$('newTrkKm').value='';$('newTrkCoord').value='';
    // إغلاق النافذة والعودة التلقائية للصفحة الرئيسية
    $('routesModal').hidden=true;
    window.scrollTo({top:0,behavior:'smooth'});
    toast('تم إضافة المسار بنجاح وإعادتك للصفحة الرئيسية.','success');
  });

  var uid=0;function newId(){return 's'+Date.now().toString(36)+(uid++);}
  var HEAD=['رقم الطريق','اسم الطريق','الاتجاه','العلامة الكيلومترية','خط العرض','خط الطول'];
  function addXlsxSource(name,aoa){
    var headers=(aoa[0]||[]).map(function(x){return x==null?'':x});
    var map=detectCols(headers),unit=detectUnitAoa(aoa,map);
    var src={id:newId(),name:name,type:'xlsx',aoa:aoa,map:map,unit:unit};
    S.sources.push(src);
    return buildRowsFromAoa(aoa,map,unit).rows.length;
  }

  function kmlText(text,fallback){
    var doc=new DOMParser().parseFromString(text,'text/xml'),pms=doc.getElementsByTagName('Placemark'),rows=[];
    for(var i=0;i<pms.length;i++){
      var pm=pms[i],pt=pm.getElementsByTagName('Point')[0];if(!pt)continue;
      var ce=pt.getElementsByTagName('coordinates')[0];if(!ce)continue;
      var parts=ce.textContent.trim().split(/\s+/)[0].split(',');
      var lon=parseFloat(parts[0]),lat=parseFloat(parts[1]);
      if(isNaN(lat)||isNaN(lon))continue;
      if(lat>=34&&lat<=56&&lon>=16&&lon<=33){var t=lat;lat=lon;lon=t;}
      if(Math.abs(lat)>90||Math.abs(lon)>180)continue;
      var ne=pm.getElementsByTagName('name')[0],de=pm.getElementsByTagName('description')[0];
      var pmName=ne?ne.textContent.trim():'',desc=de?de.textContent.trim():'';
      var extKm=null,road='',rname='',dir='';
      var nodes=pm.querySelectorAll('Data, SimpleData');
      for(var k=0;k<nodes.length;k++){
        var nd=nodes[k],attr=(nd.getAttribute('name')||'').trim().toLowerCase();
        var ve=nd.querySelector('value'),val=(ve?ve.textContent:nd.textContent).trim();
        if(!val)continue;
        if(/(اسم|name).*(طريق|road|route)|(طريق|road|route).*(اسم|name)/.test(attr))rname=val;
        else if(/road|route|طريق|مسار/.test(attr))road=val;
        else if(/direction|dir|اتجاه|إتجاه/.test(attr))dir=val;
        else if(/km|station|كيلو|علامة|محطة/.test(attr)){var p=parseKmValue('KM '+val);if(p)extKm=p.v;}
      }
      if(!road){
        var cur=pm.parentNode;
        while(cur){if(cur.nodeName==='Folder'||cur.nodeName==='Document'){var ch=Array.prototype.filter.call(cur.children,function(x){return x.nodeName==='name';})[0];if(ch&&ch.textContent.trim()){road=ch.textContent.trim();break;}}cur=cur.parentNode;}
      }
      if(!road)road=fallback;
      var kv=extKm!==null?extKm:(function(){var p=parseKmValue(pmName)||parseKmValue(desc);return p?p.v:null;})();
      if(kv===null)continue;
      rows.push({road:road,name:rname,dir:dir,lat:lat,lon:lon,v:kv});
    }
    return rows;
  }
  function kmlLines(text){
    var doc=new DOMParser().parseFromString(text,'text/xml'),pms=doc.getElementsByTagName('Placemark'),out=[];
    for(var i=0;i<pms.length;i++){
      var pm=pms[i],ls=pm.getElementsByTagName('LineString');if(!ls.length)continue;
      var ne=null,ch=pm.children;for(var j=0;j<ch.length;j++)if(ch[j].nodeName==='name'){ne=ch[j];break;}
      var nm=ne?ne.textContent.trim():'';
      for(var k=0;k<ls.length;k++){
        var ce=ls[k].getElementsByTagName('coordinates')[0];if(!ce)continue;
        var p=ce.textContent.trim().split(/\s+/).map(function(t){var a=t.split(',');return [parseFloat(a[1]),parseFloat(a[0])];}).filter(function(q){return isFinite(q[0])&&isFinite(q[1])&&Math.abs(q[0])<=90&&Math.abs(q[1])<=180;});
        if(p.length>1)out.push({n:nm,p:p});
      }
    }
    return out;
  }
  function thinLines(lines){
    var th=0.00004;
    function run(t){return lines.map(function(l){
      var o=[l.p[0]],last=l.p[0];
      for(var i=1;i<l.p.length-1;i++){if(Math.abs(l.p[i][0]-last[0])+Math.abs(l.p[i][1]-last[1])>=t){o.push(l.p[i]);last=l.p[i];}}
      o.push(l.p[l.p.length-1]);
      return {n:l.n,p:o.map(function(q){return [Math.round(q[0]*1e6)/1e6,Math.round(q[1]*1e6)/1e6];})};
    });}
    var out=run(th);
    while(out.reduce(function(a,l){return a+l.p.length;},0)>9000&&th<0.01){th*=2;out=run(th);}
    return out;
  }
  function fb(msg,type){var f=$('fb');f.hidden=false;f.className='fb '+(type||'info');f.textContent=msg;}

  async function handleFiles(files){
    if(!files||!files.length)return;
    fb('جاري معالجة '+files.length+' ملف...','info');
    var added=0,notes=[],before=S.sources.length,addedLines=0;
    for(var i=0;i<files.length;i++){
      var f=files[i],ln=f.name.toLowerCase(),base=f.name.replace(/\.(xlsx|xls|csv|kmz|kml)$/i,'');
      try{
        if(/\.(xlsx|xls|csv)$/.test(ln)){
          if(typeof XLSX==='undefined')throw new Error('تعذر تحميل مكتبة Excel.');
          var wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
          wb.SheetNames.forEach(function(n){
            var a=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:''});
            if(a.length<2)return;
            var cnt=addXlsxSource(wb.SheetNames.length>1?base+' — '+n:base,a);
            if(cnt===0)notes.push('«'+f.name+'»: لم أتعرف على الأعمدة.');
            added+=cnt;
          });
        }else if(/\.kmz$/.test(ln)){
          if(typeof JSZip==='undefined')throw new Error('تعذر تحميل مكتبة KMZ.');
          var zip=await JSZip.loadAsync(await f.arrayBuffer()),rows=[],lines=[];
          var names=Object.keys(zip.files).filter(function(n){return /\.kml$/i.test(n)&&!zip.files[n].dir;});
          for(var k=0;k<names.length;k++){var tx=await zip.files[names[k]].async('string');rows=rows.concat(kmlText(tx,base));lines=lines.concat(kmlLines(tx));}
          lines=thinLines(lines);
          if(rows.length||lines.length){S.sources.push({id:newId(),name:f.name,type:'kml',rows:rows,lines:lines});added+=rows.length;addedLines+=lines.length;}
          else notes.push('«'+f.name+'»: لا توجد نقاط أو مسارات.');
        }else if(/\.kml$/.test(ln)){
          var tx2=await f.text(),r2=kmlText(tx2,base),l2=thinLines(kmlLines(tx2));
          if(r2.length||l2.length){S.sources.push({id:newId(),name:f.name,type:'kml',rows:r2,lines:l2});added+=r2.length;addedLines+=l2.length;}
          else notes.push('«'+f.name+'»: لا توجد نقاط أو مسارات.');
        }
      }catch(err){notes.push('خطأ في «'+f.name+'»: '+err.message);}
    }
    var fresh=S.sources.splice(before);
    if(S.user&&fresh.length){
      var res=await sb.from('km_tracks').insert(fresh.map(function(x){return {name:x.name,payload:ser(x),shared:$('tgtShared').checked};})).select(COLS);
      if(res.error){notes.push('تعذّر الحفظ في حسابك ('+res.error.message+').');S.sources=S.sources.concat(fresh);}
      else S.sources=S.sources.concat((res.data||[]).map(fromRow));
    }else S.sources=S.sources.concat(fresh);
    rebuildAll();
    if(added>0||addedLines>0){
      var tm='✔ تمت إضافة '+(added?added+' نقطة':'')+(added&&addedLines?' و':'')+(addedLines?addedLines+' مسار':'')+' وإعادتك للصفحة الرئيسية.';
      fb(tm,'ok');
      $('routesModal').hidden=true;
      window.scrollTo({top:0,behavior:'smooth'});
      toast(tm,'success');
    }
    else fb(notes.length?notes.join(' '):'لم أجد نقاطاً صالحة في الملف.','err');
  }
  $('upload').addEventListener('click',function(){$('fileInput').value='';$('fileInput').click();});
  $('fileInput').addEventListener('change',function(e){handleFiles(e.target.files);});
  var drop=$('drop');
  ['dragenter','dragover'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add('drag')})});
  ['dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove('drag')})});
  drop.addEventListener('drop',function(e){handleFiles(e.dataTransfer.files);});

  $('tpl').addEventListener('click',function(){
    if(typeof XLSX==='undefined'){toast('مكتبة Excel غير متاحة حالياً.','error');return;}
    var rows=[HEAD,
      ['15','طريق تبوك - تيماء','تبوك ➔ تيماء',2040,28.3420,36.6320],
      ['15','طريق تبوك - تيماء','تبوك ➔ تيماء',2042,28.3295,36.6470]];
    var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'العلامات');
    XLSX.writeFile(wb,'نموذج_العلامات_الكيلومترية.xlsx');
    toast('تم تحميل النموذج.','success');
  });
  $('demo').addEventListener('click',function(){
    var rows=[];
    for(var k=755;k<=770;k++){
      rows.push({road:'15',name:'طريق الملك فهد',dir:'شمال',lat:28.30+(k-755)*0.0085+Math.sin(k/3)*0.0006,lon:36.50+(k-755)*0.0071,v:k});
      rows.push({road:'40',name:'طريق تبوك - ضباء',dir:'شرق',lat:28.10+Math.sin(k/4)*0.002,lon:36.20+(k-755)*0.0105,v:k});
    }
    S.sources=S.sources.filter(function(s){return !s.demo;});
    S.sources.push({id:newId(),name:'بيانات تجريبية (ليست حقيقية)',type:'kml',rows:rows,demo:true});
    rebuildAll();$('routesModal').hidden=true;toast('تم تحميل بيانات تجريبية.','info');
  });
  $('clearAll').addEventListener('click',function(){if(!confirm('هل تريد حذف كل الملفات المحفوظة على هذا الجهاز؟'))return;S.sources=S.sources.filter(function(s){return s.remote;});rebuildAll();fb('تم مسح ملفات الجهاز.','info');});

  function selectFor(label,headers,optional,idx,onch){
    var w=document.createElement('div'),l=document.createElement('label');l.className='l';l.textContent=label;
    var s=document.createElement('select');
    if(optional){var o=document.createElement('option');o.value='-1';o.textContent='— لا يوجد —';s.appendChild(o);}
    headers.forEach(function(h,i){var o=document.createElement('option');o.value=String(i);o.textContent=String(h)||('عمود '+(i+1));s.appendChild(o);});
    s.value=String(idx>=0?idx:(optional?-1:0));s.addEventListener('change',onch);
    w.appendChild(l);w.appendChild(s);return {wrap:w,sel:s};
  }
  function renderSources(){
    var box=$('srcList');box.innerHTML='';
    if(!S.sources.length){var e=document.createElement('div');e.className='fb info';e.textContent='لا توجد مسارات. ارفع ملف Excel أو KMZ من الأعلى.';box.appendChild(e);return;}
    S.sources.forEach(function(s){
      var isH=hiddenIds().indexOf(s.id)>=0,mod=canMod(s);
      var rows=isH?srcRows(s):S.rows.filter(function(r){return r.src===s.id;}),roads=[];
      rows.forEach(function(r){if(roads.indexOf(r.road)<0)roads.push(r.road);});
      var d=document.createElement('div');d.className='src';if(isH)d.style.opacity='.55';
      var h=document.createElement('div');h.className='src-h';
      var left=document.createElement('div');
      var t=document.createElement('h5');t.textContent=s.name;left.appendChild(t);
      var tg=document.createElement('span');tg.className='chip';tg.style.fontWeight='800';
      if(!s.remote){tg.textContent=s.demo?'تجريبي':'على الجهاز';tg.style.color='#475569';}
      else if(s.shared){tg.textContent='مشترك'+(s.owner?(s.mine?' · لي':' · '+(s.ownerName||'مستخدم')):' · المشرف');tg.style.color='#047857';}
      else{tg.textContent='خاص بحسابي';tg.style.color='#1d4ed8';}
      var chips=document.createElement('div');chips.className='chips';
      chips.appendChild(tg);
      var c0=document.createElement('span');c0.className='chip';c0.textContent=rows.length+' نقطة';chips.appendChild(c0);
      if(s.lines&&s.lines.length){var c1=document.createElement('span');c1.className='chip';c1.textContent=s.lines.length+' مسار (خط)';chips.appendChild(c1);}
      roads.slice(0,8).forEach(function(r){var c=document.createElement('span');c.className='chip';var i=document.createElement('i');i.style.background=M.colors[r]||PALETTE[0];c.appendChild(i);c.appendChild(document.createTextNode('طريق '+(r||'—')));chips.appendChild(c);});
      left.appendChild(chips);h.appendChild(left);
      var bt=document.createElement('div');bt.style.cssText='display:flex;gap:6px;align-items:center;flex-wrap:wrap';
      function mkBtn(txt,fn,css){var b=document.createElement('button');b.type='button';b.className='del';if(css)b.style.cssText=css;b.textContent=txt;b.addEventListener('click',fn);bt.appendChild(b);}
      mkBtn(isH?'إظهار':'إخفاء',function(){setHidden(s.id,!isH);rebuildAll(false);},'color:#334155;background:#f1f5f9');
      if(s.remote&&mod&&S.user)mkBtn(s.shared?'إلغاء المشاركة':'مشاركة للجميع',function(){toggleShare(s);},'color:#047857;background:#ecfdf5');
      if(mod)mkBtn('حذف',function(){deleteSource(s);});
      h.appendChild(bt);d.appendChild(h);
      if(s.type==='xlsx'&&mod){
        var det=document.createElement('details'),sm=document.createElement('summary');sm.textContent='ضبط الأعمدة والوحدة';det.appendChild(sm);
        var headers=(s.aoa[0]||[]).map(function(x){return x==null?'':x});
        var g=document.createElement('div');g.className='grid2';
        function ch(){s.map={road:+sels.road.sel.value,name:+sels.name.sel.value,dir:+sels.dir.sel.value,km:+sels.km.sel.value,lat:+sels.lat.sel.value,lon:+sels.lon.sel.value};s.unit=unitSel.value;rebuildAll();if(s.remote)pushRemote(s);}
        var sels={road:selectFor('رقم الطريق',headers,true,s.map.road,ch),name:selectFor('اسم الطريق',headers,true,s.map.name,ch),dir:selectFor('الاتجاه',headers,true,s.map.dir,ch),km:selectFor('العلامة الكيلومترية',headers,false,s.map.km,ch),lat:selectFor('خط العرض',headers,false,s.map.lat,ch),lon:selectFor('خط الطول',headers,false,s.map.lon,ch)};
        ['road','name','dir','km','lat','lon'].forEach(function(k){g.appendChild(sels[k].wrap);});
        var uw=document.createElement('div'),ul=document.createElement('label');ul.className='l';ul.textContent='رقم العلامة بالـ';
        var unitSel=document.createElement('select');unitSel.innerHTML='<option value="km">كيلومتر (مثل 2200)</option><option value="m">متر (مثل 5500 = 5+500)</option>';unitSel.value=s.unit;unitSel.addEventListener('change',ch);
        uw.appendChild(ul);uw.appendChild(unitSel);g.appendChild(uw);det.appendChild(g);d.appendChild(det);
      }
      box.appendChild(d);
    });
  }
  $('closeRoutes').addEventListener('click',function(){$('routesModal').hidden=true;});

  // ======================= البحث والنتيجة =======================
  $('tabCoord').addEventListener('click',function(){tab('C');});
  $('tabRoad').addEventListener('click',function(){tab('R');});
  function tab(t){
    $('panelCoord').hidden=t!=='C';$('panelRoad').hidden=t!=='R';
    $('tabCoord').classList.toggle('on',t==='C');$('tabRoad').classList.toggle('on',t==='R');
  }
  function uniq(a){var s={},o=[];a.forEach(function(x){if(!s[x]){s[x]=1;o.push(x);}});return o;}
  function fillRoads(){
    var sel=$('road');sel.innerHTML='';
    S.roads.forEach(function(r){
      var meta=lookupRoadMeta(r,'');
      var o=document.createElement('option');o.value=r;
      o.textContent=(r||'(بدون رقم)')+(meta.name?' — '+meta.name:'');
      sel.appendChild(o);
    });
    fillDirs();
  }
  function fillDirs(){
    var road=$('road').value,dirs=uniq(S.rows.filter(function(r){return r.road===road;}).map(function(r){return r.dir;}));
    var sel=$('dir');sel.innerHTML='';
    dirs.forEach(function(d){var o=document.createElement('option');o.value=d;o.textContent=d||'(بدون اتجاه)';sel.appendChild(o);});
    $('dirBox').hidden=dirs.length<=1&&(dirs[0]===''||dirs.length===0);
    fillMk();
  }
  function fillMk(){
    var g=S.groups[$('road').value+'\u0001'+$('dir').value],dl=$('mkList');dl.innerHTML='';
    if(!g)return;
    g.pts.slice(0,3000).forEach(function(p){var o=document.createElement('option');o.value=String(+p.v.toFixed(3));dl.appendChild(o);});
  }
  $('road').addEventListener('change',fillDirs);
  $('dir').addEventListener('change',fillMk);

  function fillResult(info){
    var f=fmtChain(info.K),coords=LRM+info.lat.toFixed(6)+', '+info.lon.toFixed(6)+LRM;
    var meta=lookupRoadMeta(info.road,info.name);
    var finalName=meta.name || (KMBridge.roadName(info.lat,info.lon)||'');
    var finalSpeed=meta.speed || '';

    $('rRoad').textContent=info.road||'—';
    $('rName').textContent=finalName;$('rName').hidden=!finalName;
    $('rSpeed').textContent=finalSpeed?('السرعة النظامية: '+finalSpeed+' كم/س'):'';
    $('rSpeed').hidden=!finalSpeed;

    $('rChain').textContent=f.main;
    $('rDir').textContent=info.dir?'الاتجاه: '+info.dir:'';$('rDir').hidden=!info.dir;
    var hasD=info.dist!=null;$('distBox').hidden=!hasD;if(hasD)$('rDist').textContent=Math.round(info.dist)+' م';
    var kv=[['القيمة الكاملة',f.alt],['الإحداثيات',coords]];
    if(finalName) kv.unshift(['اسم الطريق',finalName]);
    if(finalSpeed) kv.push(['السرعة النظامية',finalSpeed+' كم/س']);
    var box=$('rKv');box.innerHTML='';
    kv.forEach(function(p){var a=document.createElement('span');a.textContent=p[0];var b=document.createElement('span');b.textContent=p[1];box.appendChild(a);box.appendChild(b);});
    var w=(info.warn||[]).slice();
    if(info.gap>2.5)w.push('المسافة بين العلامتين '+info.gap.toFixed(1)+' كم، قد تقل الدقة.');
    $('rWarn').hidden=!w.length;$('rWarn').textContent=w.join(' ');
    var url='https://www.google.com/maps?q='+info.lat.toFixed(6)+','+info.lon.toFixed(6);
    $('gmap').href=url;
    var rep=['📍 تقرير موقع علامة كيلومترية','الطريق: '+(info.road||'—')];
    if(finalName)rep.push('اسم الطريق: '+finalName);
    if(finalSpeed)rep.push('السرعة: '+finalSpeed+' كم/س');
    if(info.dir)rep.push('الاتجاه: '+info.dir);
    rep.push('الموقع: كم '+f.main);
    if(info.refLine)rep.push(info.refLine);
    if(hasD)rep.push('البعد عن محور الطريق: '+Math.round(info.dist)+' م');
    rep.push('الإحداثيات: '+coords);
    rep.push('الخريطة: '+url);
    $('report').value=rep.join('\n');updWa();$('copyMsg').textContent='';
  }
  function updWa(){$('wa').href='https://wa.me/?text='+encodeURIComponent($('report').value);}
  $('report').addEventListener('input',updWa);
  $('copy').addEventListener('click',async function(){
    var ta=$('report'),m=$('copyMsg');
    try{await navigator.clipboard.writeText(ta.value);m.textContent='✔ تم النسخ';}
    catch(e){
      try{var det=ta.closest('details');if(det)det.open=true;ta.focus();ta.select();m.textContent=document.execCommand('copy')?'✔ تم النسخ':'حدّد النص وانسخه يدوياً.';}
      catch(e2){m.textContent='حدّد النص وانسخه يدوياً.';}
    }
  });
  function show(info){
    fillResult(info);$('result').hidden=false;
    M.setPoint(info,true,null);
    $('result').scrollIntoView({behavior:'smooth',block:'start'});
  }

  function nearestAny(lat,lon){var b=Infinity;S.rows.forEach(function(r){var d=distM(lat,lon,r.lat,r.lon);if(d<b)b=d;});return b;}
  function parseCoord(s){
    var n=toLatin(s).match(/-?\d+(?:\.\d+)?/g);if(!n||n.length<2)return null;
    var a=parseFloat(n[0]),b=parseFloat(n[1]),o=[];
    if(Math.abs(a)<=90&&Math.abs(b)<=180)o.push({lat:a,lon:b,sw:false});
    if(Math.abs(b)<=90&&Math.abs(a)<=180)o.push({lat:b,lon:a,sw:true});
    if(!o.length)return null;
    o.forEach(function(x){x.d=nearestAny(x.lat,x.lon);});
    var best=o[0];if(o[1]&&o[1].d<best.d*0.9999)best=o[1];
    return best;
  }
  function locateAt(lat,lon,sw){
    var m=$('msgCoord');m.className='msg';m.textContent='';
    if(!S.rows.length){toast('لا توجد بيانات. افتح «القائمة والمسارات» وارفع ملفك أولاً.','warning');return;}
    var x=locateByCoord(S.groups,lat,lon)[0];
    if(!x){m.className='msg err';m.textContent='لا توجد علامات كافية لحساب الموقع.';return;}
    if(sw){m.textContent='عكست الترتيب تلقائياً (الطول قبل العرض).';}
    var warn=[];if(x.dist>2000)warn.push('أنت تبعد '+(x.dist/1000).toFixed(1)+' كم عن أقرب طريق. تأكد من الإحداثيات.');
    var meta=lookupRoadMeta(x.g.road,x.a.name||x.b.name);
    show({road:x.g.road,name:meta.name,speed:meta.speed,dir:x.g.dir,K:x.K,a:x.a,b:x.b,gap:x.gap,lat:lat,lon:lon,dist:x.dist,warn:warn});
  }
  function locateCoord(){
    var m=$('msgCoord');m.className='msg';
    var c=parseCoord($('coord').value);
    if(!c){m.className='msg err';m.textContent='ما قدرت أقرأ الإحداثيات. اكتبها مثل: 28.3835, 36.5662';return;}
    locateAt(c.lat,c.lon,c.sw);
  }
  $('goCoord').addEventListener('click',locateCoord);
  $('coord').addEventListener('keydown',function(e){if(e.key==='Enter')locateCoord();});
  $('coord').addEventListener('paste',function(){setTimeout(locateCoord,60);});
  $('gps').addEventListener('click',function(){
    if(!navigator.geolocation){toast('المتصفح لا يدعم GPS. الصق الإحداثيات يدوياً.','error');return;}
    var b=$('gps'),tx=$('gpsText');b.classList.add('pulse');tx.textContent='جاري التقاط موقعك...';
    navigator.geolocation.getCurrentPosition(function(pos){
      b.classList.remove('pulse');tx.textContent='موقعي الحالي (GPS)';
      var lat=+pos.coords.latitude.toFixed(6),lon=+pos.coords.longitude.toFixed(6);
      $('coord').value=lat+', '+lon;toast('تم التقاط موقعك (دقة ±'+Math.round(pos.coords.accuracy)+' م).','success');
      locateAt(lat,lon,false);
    },function(err){
      b.classList.remove('pulse');tx.textContent='موقعي الحالي (GPS)';
      toast(err.code===1?'تم رفض صلاحية الموقع.':'تعذر التقاط إشارة GPS.',err.code===1?'error':'warning');
    },{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  });

  function locateRoad(){
    var m=$('msgRoad');m.className='msg';m.textContent='';
    var g=S.groups[$('road').value+'\u0001'+$('dir').value];
    if(!g){m.className='msg err';m.textContent='لا توجد بيانات. افتح «القائمة والمسارات» وارفع ملفك.';return;}
    var pk=parseKmValue($('mk').value);
    if(!pk){m.className='msg err';m.textContent='اكتب رقم العلامة، مثل 2200 أو 5+500.';return;}
    var off=parseNum($('off').value);if(off===null||off<0)off=0;
    var sgn=parseInt($('side').value,10),r=locateByMarker(g,pk.v,sgn*off);
    if(r.error){m.className='msg err';m.textContent=r.error;$('result').hidden=true;return;}
    var side=sgn>0?'بعد':'قبل',ref=off>0?'المرجع: '+side+' العلامة '+fmtChain(pk.v).main.replace(/‎/g,'')+' بمسافة '+off+' م':'';
    var meta=lookupRoadMeta(g.road,r.a.name||r.b.name);
    show({road:g.road,name:meta.name,speed:meta.speed,dir:g.dir,K:r.K,a:r.a,b:r.b,gap:r.gap,lat:r.lat,lon:r.lon,refLine:ref});
  }
  $('goRoad').addEventListener('click',locateRoad);
  $('mk').addEventListener('keydown',function(e){if(e.key==='Enter')locateRoad();});
  $('off').addEventListener('keydown',function(e){if(e.key==='Enter')locateRoad();});

  restore();resize();rebuildAll(false);applyAuth();
  loadSystemMeta().then(function(){
    if(sb){sb.auth.getSession().then(function(r){afterAuth(r&&r.data&&r.data.session);}).catch(function(){loadRemote();});}
  });
})();
