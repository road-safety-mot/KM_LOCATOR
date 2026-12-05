/* صفحة تتبع الموقع الحالي: قراءة مستمرة للعلامة الكيلومترية + تنبيه نطاق العقد */
(function(){
  var $=function(id){return document.getElementById(id)};
  var SUPABASE_URL='https://eletgcauejnzrnaammqx.supabase.co',SUPABASE_KEY='sb_publishable_q1-HefW5i9C3djOpABF2UA_YVLloz-a';
  var KEY='kmloc.v2',HKEY='kmloc.hidden',COLS='id,name,shared,payload,created_at';
  var sbc=null,NOTES=[],noteLayer=null,noteMk={},curNote=null;
  var S={sources:[],rows:[],lines:[],groups:{},gbox:{},names:{},zones:[]};
  function nz(v){return String(v==null?'':v).replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-1632);}).replace(/[\s‎‏]/g,'').toLowerCase();}

  // ---------------- أوضاع القراءة ----------------
  var MODES={
    precise:{label:'دقيق جداً',minMs:800,minM:0,every:true,opts:{enableHighAccuracy:true,maximumAge:0,timeout:20000}},
    balanced:{label:'متوازن',minMs:3000,minM:10,floorMs:1000,opts:{enableHighAccuracy:true,maximumAge:1000,timeout:20000}},
    saver:{label:'موفّر للبطارية',minMs:10000,minM:50,floorMs:3000,opts:{enableHighAccuracy:true,maximumAge:8000,timeout:30000}}
  };
  var mode='balanced';try{var sm=localStorage.getItem('kmtrack.mode');if(MODES[sm])mode=sm;}catch(e){}

  // ---------------- تحميل البيانات ----------------
  function srcRows(s){return s.type==='xlsx'?buildRowsFromAoa(s.aoa,s.map,s.unit).rows:(s.rows||[]);}
  function fromRow(r){var p=r.payload||{},o={id:r.id,name:r.name,type:p.type||'kml',lines:p.lines||[]};if(o.type==='xlsx'){o.aoa=p.aoa;o.map=p.map;o.unit=p.unit;}else o.rows=p.rows||[];return o;}
  async function loadData(){
    var loc=[];try{var j=JSON.parse(localStorage.getItem(KEY)||'null');if(Array.isArray(j))loc=j;}catch(e){}
    var remote=[];
    if(window.supabase){
      try{
        var sb=sbc=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
        var r=await sb.from('km_tracks').select(COLS).order('created_at');
        if(!r.error)remote=(r.data||[]).map(fromRow);
        var n=await sb.from('km_road_names').select('road_number,road_name');
        if(!n.error)(n.data||[]).forEach(function(x){S.names[nz(x.road_number)]=x.road_name;});
      }catch(e){}
    }
    var hid=[];try{hid=JSON.parse(localStorage.getItem(HKEY)||'[]')||[];}catch(e){}
    S.sources=remote.concat(loc).filter(function(s){return hid.indexOf(s.id)<0&&!s.demo;});
    S.rows=[];S.lines=[];
    S.sources.forEach(function(s,si){
      srcRows(s).forEach(function(r){S.rows.push(r);});
      (s.lines||[]).forEach(function(l){S.lines.push({n:l.n,p:l.p,col:PALETTE[(si+3)%PALETTE.length],zn:String(s.name||'').replace(/\.(kmz|kml|xlsx|xls|csv)$/i,'').trim()});});
    });
    S.groups=buildGroups(S.rows);
    Object.keys(S.groups).forEach(function(k){
      var p=S.groups[k].pts,b=[90,180,-90,-180];
      p.forEach(function(x){b[0]=Math.min(b[0],x.lat);b[1]=Math.min(b[1],x.lon);b[2]=Math.max(b[2],x.lat);b[3]=Math.max(b[3],x.lon);});
      S.gbox[k]=b;
    });
    buildZones();
    await loadNotes();
  }

  // ---------------- ملاحظات الصيانة ----------------
  async function loadNotes(){
    if(!sbc)return;
    try{
      var r=await sbc.from('km_notes').select('cm_no,road,dir,svc,class_code,class_desc,start_date,end_date,lat,lon,status').eq('status','open');
      if(!r.error)NOTES=(r.data||[]).filter(function(n){return isFinite(n.lat)&&isFinite(n.lon);});
    }catch(e){}
    updNoteCnt();
    if(!NOTES.length){var u=null;try{var g=await sbc.auth.getSession();u=g&&g.data&&g.data.session;}catch(e){}if(!u)setTimeout(function(){msg('سجّل دخولك من الصفحة الرئيسية لتظهر لك ملاحظاتك.');},0);}
  }
  function today(){return new Date().toISOString().slice(0,10);}
  function overdue(n){return n.end_date&&n.end_date<today();}
  function drawNotes(){
    if(!map)return;
    if(noteLayer)map.removeLayer(noteLayer);
    noteMk={};noteLayer=L.layerGroup();
    if(!sel.nt)return;
    noteLayer.addTo(map);
    NOTES.forEach(function(n){
      var m=L.circleMarker([n.lat,n.lon],{radius:8,color:'#fff',weight:2,fillColor:overdue(n)?'#dc2626':'#f97316',fillOpacity:1});
      m.on('click',function(){openCard(n);});
      m.addTo(noteLayer);noteMk[n.cm_no]=m;
    });
  }
  function fmtD(m){return m<1000?Math.round(m)+' م':(m/1000).toFixed(1)+' كم';}
  function openCard(n){
    curNote=n;
    var d=last?dist2(last,{lat:n.lat,lon:n.lon}):null,od=overdue(n);
    var c=$('ncard');
    c.innerHTML='<div class="lb">رقم الصيانة التصحيحية</div><div class="h"><b></b><button class="x" type="button" data-a="x">✕</button></div><div class="g"></div><div class="bt"><button class="ok" type="button" data-a="ok">✔ تمت المعالجة</button><a class="go" target="_blank" rel="noopener">🧭 اتجاهات</a></div>';
    c.querySelector('b').textContent=n.cm_no;
    var rows=[['رقم الطريق',n.road||'—'],['الاتجاه',n.dir||'—'],['مستوى الخدمة',n.svc||'—'],['تصنيف الصيانة',n.class_code||'—'],['وصف العمل',n.class_desc||'—'],['المسافة عنك',d==null?'—':fmtD(d)],['تاريخ البداية',n.start_date||'—'],['تاريخ النهاية',(n.end_date||'—')+(od?' (متأخرة)':'')]];
    var g=c.querySelector('.g');
    rows.forEach(function(r){var a=document.createElement('span'),b=document.createElement('span');a.textContent=r[0];b.textContent=r[1];if(r[0]==='تاريخ النهاية'&&od)b.className='od';g.appendChild(a);g.appendChild(b);});
    c.querySelector('.go').href='https://www.google.com/maps/dir/?api=1&destination='+n.lat+','+n.lon+'&travelmode=driving';
    c.hidden=false;
  }
  $('ncard').addEventListener('click',async function(e){
    var b=e.target.closest('button[data-a]');if(!b||!curNote)return;
    if(b.dataset.a==='x'){$('ncard').hidden=true;curNote=null;return;}
    if(b.dataset.a==='ok'){
      b.disabled=true;var n=curNote;
      var r=await sbc.from('km_notes').update({status:'done'}).eq('cm_no',n.cm_no).select('cm_no');
      b.disabled=false;
      if(r.error||!r.data||!r.data.length){msg('تعذّر تسجيل المعالجة. تأكد من تسجيل الدخول والاتصال.');return;}
      NOTES=NOTES.filter(function(x){return x.cm_no!==n.cm_no;});
      updNoteCnt();
      $('ncard').hidden=true;curNote=null;drawNotes();
      notify('✔ تمت معالجة الملاحظة '+n.cm_no,false);
    }
  });
  function updNoteCnt(){var b=document.querySelector('#dispMenu [data-d=nt]');if(b)b.textContent='الملاحظات ('+NOTES.length+')';}
  function nearestNote(p){
    var best=null,bd=1e12;
    NOTES.forEach(function(n){var d=dist2(p,{lat:n.lat,lon:n.lon});if(d<bd){bd=d;best=n;}});
    return best?{n:best,d:bd}:null;
  }

  // ---------------- نطاقات العقود ----------------
  function bboxOf(pts){var b=[90,180,-90,-180];pts.forEach(function(q){b[0]=Math.min(b[0],q[0]);b[1]=Math.min(b[1],q[1]);b[2]=Math.max(b[2],q[0]);b[3]=Math.max(b[3],q[1]);});return b;}
  function buildZones(){
    S.zones=[];
    S.sources.forEach(function(s){
      var name=String(s.name||'').replace(/\.(kmz|kml|xlsx|xls|csv)$/i,'').trim()||'عقد';
      var lines=(s.lines||[]).filter(function(l){return l.p&&l.p.length>1;}).map(function(l){return {p:l.p,b:bboxOf(l.p)};});
      var rows=srcRows(s),pts=rows.map(function(r){return [r.lat,r.lon];});
      if(!lines.length&&!pts.length)return;
      var all=lines.length?lines.map(function(l){return l.b;}):[bboxOf(pts)];
      var b=[90,180,-90,-180];all.forEach(function(x){b[0]=Math.min(b[0],x[0]);b[1]=Math.min(b[1],x[1]);b[2]=Math.max(b[2],x[2]);b[3]=Math.max(b[3],x[3]);});
      S.zones.push({name:name,lines:lines,b:b,inside:false});
    });
  }
  var MLAT=110574;function mlon(lat){return 111320*Math.cos(lat*Math.PI/180);}
  function inBox(b,lat,lon,m){var dl=m/MLAT,dn=m/mlon(lat);return lat>=b[0]-dl&&lat<=b[2]+dl&&lon>=b[1]-dn&&lon<=b[3]+dn;}
  function segDist(lat,lon,p){
    var kx=mlon(lat),best=1e12;
    for(var i=0;i<p.length-1;i++){
      var ax=(p[i][1]-lon)*kx,ay=(p[i][0]-lat)*MLAT,bx=(p[i+1][1]-lon)*kx,by=(p[i+1][0]-lat)*MLAT,dx=bx-ax,dy=by-ay,L2=dx*dx+dy*dy;
      var t=L2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L2)):0,d=Math.hypot(ax+t*dx,ay+t*dy);if(d<best)best=d;
    }
    return best;
  }
  function zoneDist(z,lat,lon){
    if(!z.lines.length)return inBox(z.b,lat,lon,0)?0:(inBox(z.b,lat,lon,600)?400:99999);
    var best=99999;
    z.lines.forEach(function(l){if(!inBox(l.b,lat,lon,600))return;var d=segDist(lat,lon,l.p);if(d<best)best=d;});
    return best;
  }
  var alertTimer=null;
  function notify(msg,out){
    var el=$('alert');el.textContent=msg;el.className=out?'out':'';el.hidden=false;
    try{if(navigator.vibrate)navigator.vibrate(out?[120,80,120]:200);}catch(e){}
    clearTimeout(alertTimer);alertTimer=setTimeout(function(){el.hidden=true;},7000);
  }
  var nearest='';
  function checkZones(lat,lon){
    var names=[],nd=1e12;nearest='';
    S.zones.forEach(function(z){
      var d=zoneDist(z,lat,lon),was=z.inside,now=was?d<=500:d<=300;
      if(d<nd){nd=d;nearest=z.name;}
      if(now&&!was)notify('تم دخول نطاق: '+z.name,false);
      if(!now&&was)notify('تم الخروج من نطاق: '+z.name,true);
      z.inside=now;if(now)names.push(z.name);
    });
    return names;
  }

  // ---------------- تحديد العلامة ----------------
  function bearing(a,b){var y=(b.lon-a.lon)*mlon(a.lat),x=(b.lat-a.lat)*MLAT;return (Math.atan2(y,x)*180/Math.PI+360)%360;}
  function locate(lat,lon,heading){
    var sub={},n=0;
    Object.keys(S.groups).forEach(function(k){if(inBox(S.gbox[k],lat,lon,8000)){sub[k]=S.groups[k];n++;}});
    var res=locateByCoord(n?sub:S.groups,lat,lon);
    if(!res.length)return null;
    var best=res[0];
    if(heading!=null){
      var near=res.filter(function(r){return r.g.road===best.g.road&&r.dist<=best.dist+15;});
      if(near.length>1){
        var al=near.filter(function(r){var d=Math.abs(((heading-bearing(r.a,r.b)+540)%360)-180);return d<90;});
        if(al.length)best=al[0];
      }
    }
    return best;
  }

  // ---------------- الخريطة ----------------
  var map,tile,layerSat=true,follow=true,userDot,userAcc,markerLayer,linesLayer;
  function tileLayers(){
    if(tile){tile.forEach(function(t){map.removeLayer(t);});}
    tile=layerSat
      ?[L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19}),
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:19})]
      :[L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',{subdomains:'abc',maxZoom:19,attribution:'© OpenStreetMap © CARTO'})];
    tile.forEach(function(t){t.addTo(map);if(t.bringToBack)t.bringToBack();});
  }
  var sel={mk:true,zn:true,nt:true};try{var sv=JSON.parse(localStorage.getItem('kmtrack.sel')||'null');if(sv)sel={mk:!!sv.mk,zn:!!sv.zn,nt:!!sv.nt};}catch(e){}
  function showMk(){return sel.mk;}
  function showZn(){return sel.zn;}
  function drawLines(){
    if(linesLayer)map.removeLayer(linesLayer);
    linesLayer=L.layerGroup().addTo(map);
    if(!showZn())return;
    var rend=L.canvas({padding:0.3});
    S.lines.forEach(function(l){
      var p=l.p,step=Math.max(1,Math.ceil(p.length/1500));
      var q=p.filter(function(_,i){return i%step===0||i===p.length-1;});
      L.polyline(q,{color:l.col,weight:18,opacity:.18,lineCap:'round',renderer:rend,interactive:false}).addTo(linesLayer);
      var pl=L.polyline(q,{color:l.col,weight:4,opacity:.9,renderer:rend}).addTo(linesLayer);
      if(l.zn)pl.bindTooltip('نطاق: '+l.zn,{sticky:true});
    });
  }
  function drawMarkers(){
    if(!map||!markerLayer)return;
    markerLayer.clearLayers();
    if(!showMk()||!S.rows.length)return;
    var z=map.getZoom(),b=map.getBounds().pad(0.1),vis=[];
    for(var i=0;i<S.rows.length;i++){var r=S.rows[i];if(b.contains([r.lat,r.lon]))vis.push(r);}
    var step=Math.max(1,Math.ceil(vis.length/300));
    vis.forEach(function(r,i){
      if(i%step)return;
      var m=L.circleMarker([r.lat,r.lon],{radius:z>=15?3.5:3,color:'#0f172a',weight:1,fillColor:'#facc15',fillOpacity:1});
      if(z>=16&&step===1)m.bindTooltip(fmtChain(r.v).main,{permanent:true,direction:'top',offset:[0,-3],opacity:.85});
      m.addTo(markerLayer);
    });
  }
  function paintSel(){[].forEach.call(document.querySelectorAll('#dispMenu button'),function(b){var d=b.dataset.d;b.classList.toggle('on',d==='none'?(!sel.mk&&!sel.zn&&!sel.nt):!!sel[d]);});}
  function setSel(d){
    if(d==='none'){sel={mk:false,zn:false,nt:false};}else sel[d]=!sel[d];
    try{localStorage.setItem('kmtrack.sel',JSON.stringify(sel));}catch(e){}
    paintSel();
    if(!sel.nt){$('ncard').hidden=true;curNote=null;}
    if(map){drawLines();drawMarkers();drawNotes();}
  }
  $('dispBtn').addEventListener('click',function(){$('dispMenu').hidden=!$('dispMenu').hidden;});
  $('disp').addEventListener('click',function(e){var b=e.target.closest('button[data-d]');if(b)setSel(b.dataset.d);});
  document.addEventListener('click',function(e){if(!e.target.closest('#disp'))$('dispMenu').hidden=true;});
  function initMap(){
    map=L.map('map',{zoomControl:false,preferCanvas:true}).setView([28.39,36.57],12);
    L.control.zoom({position:'topleft'}).addTo(map);
    tileLayers();drawLines();
    markerLayer=L.layerGroup().addTo(map);
    map.on('moveend zoomend',drawMarkers);
    map.on('dragstart',function(){setFollow(false);});
    var all=[];S.lines.forEach(function(l){l.p.forEach(function(q,i){if(i%20===0)all.push(q);});});
    S.rows.forEach(function(r,i){if(i%10===0)all.push([r.lat,r.lon]);});
    if(all.length)map.fitBounds(L.latLngBounds(all),{padding:[20,20]});
    drawMarkers();drawNotes();
  }
  function setFollow(on){follow=on;$('fol').classList.toggle('on',on);}
  $('fol').addEventListener('click',function(){setFollow(!follow);if(follow&&last)centerOn(last.lat,last.lon);});
  $('lay').addEventListener('click',function(){layerSat=!layerSat;$('lay').textContent=layerSat?'خريطة':'قمر صناعي';tileLayers();});
  $('lay').textContent=layerSat?'خريطة':'قمر صناعي';
  function centerOn(lat,lon){if(!map)return;var z=Math.max(map.getZoom(),16);map.setView([lat,lon],z,{animate:false});}

  // ---------------- اللوحة القابلة للسحب ----------------
  var sheet=$('sheet'),grip=$('grip'),snaps=[64,0,0];
  function vh(){return window.innerHeight;}
  function calcSnaps(){snaps=[64,Math.round(vh()*0.30),Math.round(vh()*0.78)];}
  function applySheet(h,final){
    sheet.style.height=h+'px';
    if(final){$('map').style.bottom=h+'px';$('edge').style.bottom=h+'px';$('ncard').style.bottom=(h+12)+'px';if(map)setTimeout(function(){map.invalidateSize();},200);}
  }
  var drag=null,moved=false;
  grip.addEventListener('pointerdown',function(e){moved=false;drag={y:e.clientY,h:sheet.offsetHeight};grip.setPointerCapture(e.pointerId);sheet.classList.add('drag');});
  grip.addEventListener('pointermove',function(e){if(!drag)return;if(Math.abs(e.clientY-drag.y)>6)moved=true;var h=Math.max(snaps[0],Math.min(snaps[2],drag.h+(drag.y-e.clientY)));applySheet(h,false);});
  function endDrag(){
    if(!drag)return;drag=null;sheet.classList.remove('drag');
    var h=sheet.offsetHeight,best=snaps[0];snaps.forEach(function(s){if(Math.abs(s-h)<Math.abs(best-h))best=s;});
    applySheet(best,true);
  }
  grip.addEventListener('pointerup',endDrag);grip.addEventListener('pointercancel',endDrag);
  grip.addEventListener('click',function(){ /* نقرة بسيطة: تبديل بين المتوسط والمصغّر */
    if(moved){moved=false;return;}var h=sheet.offsetHeight;applySheet(h>snaps[1]-5&&h<snaps[1]+5?snaps[0]:snaps[1],true);
  });
  window.addEventListener('resize',function(){calcSnaps();applySheet(snaps[1],true);});

  // ---------------- التتبع ----------------
  var lastHd=null,lastHdAt=0,watchId=null,last=null,lastProc=0,lastProcPos=null,prev=null,wake=null,running=false;
  function msg(t){var el=$('rMsg');el.hidden=!t;el.textContent=t||'';}
  function dist2(a,b){return Math.hypot((a.lon-b.lon)*mlon(a.lat),(a.lat-b.lat)*MLAT);}
  async function wakeOn(){try{if(navigator.wakeLock&&!wake){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',function(){wake=null;});}}catch(e){}}
  function wakeOff(){try{if(wake)wake.release();}catch(e){}wake=null;}
  document.addEventListener('visibilitychange',function(){if(running&&!document.hidden)wakeOn();});
  function startWatch(){
    if(watchId!=null)navigator.geolocation.clearWatch(watchId);
    watchId=navigator.geolocation.watchPosition(onPos,onErr,MODES[mode].opts);
  }
  function onErr(e){
    var m=e&&e.code===1?'تم رفض إذن الموقع. فعّله للموقع من إعدادات المتصفح ثم أعد المحاولة.':e&&e.code===3?'انتهت مهلة قراءة الموقع. تأكد من وصول إشارة GPS.':'تعذّرت قراءة الموقع.';
    msg(m);if(e&&e.code===1)stop();
  }
  function onPos(pos){
    var c=pos.coords,p={lat:c.latitude,lon:c.longitude,acc:c.accuracy,spd:c.speed,hd:c.heading},now=Date.now(),M=MODES[mode];
    last=p;
    // حساب الاتجاه من الحركة إن لم يوفره الجهاز
    if(prev&&dist2(prev,p)>=5){p.hd=(c.heading!=null&&!isNaN(c.heading))?c.heading:bearing(prev,p);prev=p;}
    else if(!prev)prev=p;
    else if(c.heading!=null&&!isNaN(c.heading))p.hd=c.heading;
    var el=now-lastProc,mv=lastProcPos?dist2(lastProcPos,p):1e9;
    if(lastProcPos){
      if(M.every){if(el<M.minMs)return;}
      else if(!((el>=M.minMs)||(mv>=M.minM&&el>=M.floorMs)))return;
    }
    lastProc=now;lastProcPos=p;process(p);
  }
  function process(p){
    var hd=(p.hd!=null&&!isNaN(p.hd))?p.hd:null;
    if(hd!=null){lastHd=hd;lastHdAt=Date.now();}else if(lastHd!=null&&Date.now()-lastHdAt<90000)hd=lastHd;
    if(userDot){userDot.setLatLng([p.lat,p.lon]);userAcc.setLatLng([p.lat,p.lon]).setRadius(p.acc||10);}
    else{userAcc=L.circle([p.lat,p.lon],{radius:p.acc||10,color:'#2563eb',weight:1,fillOpacity:.12}).addTo(map);userDot=L.circleMarker([p.lat,p.lon],{radius:8,color:'#fff',weight:3,fillColor:'#2563eb',fillOpacity:1}).addTo(map);centerOn(p.lat,p.lon);}
    if(follow)map.setView([p.lat,p.lon],map.getZoom(),{animate:false});
    var zn=checkZones(p.lat,p.lon);
    $('rZone').textContent=zn.length?zn.join('، '):'خارج النطاق';
    var zv=$('rZone');zv.className='zv '+(S.zones.length?(zn.length?'in':'out'):'');if(S.zones.length&&!zn.length)zv.textContent='خارج النطاق';
    $('rAcc').textContent=Math.round(p.acc)+' م';
    $('rSpd').textContent=p.spd!=null&&!isNaN(p.spd)?Math.round(p.spd*3.6)+' كم/س':'—';
    $('rMode').textContent=MODES[mode].label;
    var nn=nearestNote(p);$('rNote').textContent=nn?nn.n.cm_no+' · '+fmtD(nn.d):(NOTES.length?'—':'لا توجد');
    var outside=S.zones.length>0&&!zn.length;
    $('edge').hidden=!outside;
    if(outside)$('edgeTxt').textContent='خارج نطاق '+(/^\s*عقد/.test(nearest)?nearest:'عقد '+nearest);
    if(outside){['rRoad','rKm','rDir','rDist'].forEach(function(id){$(id).textContent='—';});$('rName').textContent='';$('rWarn').hidden=true;return;}   // خارج النطاق: لا تحديث للعلامات
    var info=S.rows.length?locate(p.lat,p.lon,hd):null,w=[];
    if(info){
      var f=fmtChain(info.K),nm=S.names[nz(info.g.road)]||info.a.name||info.b.name||'';
      $('rRoad').textContent=info.g.road||'—';$('rName').textContent=nm;$('rKm').textContent=f.main;
      $('rDir').textContent=info.g.dir||'—';$('rDist').textContent=Math.round(info.dist)+' م';
      if(info.dist>2000)w.push('أنت تبعد '+(info.dist/1000).toFixed(1)+' كم عن أقرب طريق مسجل.');
    }else if(!S.rows.length){$('rKm').textContent='—';msg('لا توجد علامات محفوظة. افتح الصفحة الرئيسية وارفع ملف العلامات أولاً.');}
    if(p.acc>50)w.push('دقة إشارة GPS ضعيفة ('+Math.round(p.acc)+' م)، قد تكون العلامة غير دقيقة.');
    $('rWarn').hidden=!w.length;$('rWarn').textContent=w.join(' ');
  }
  function start(){
    if(!navigator.geolocation){msg('المتصفح لا يدعم تحديد الموقع.');return;}
    running=true;prev=null;lastProc=0;lastProcPos=null;msg('');
    $('go').textContent='إيقاف التتبع';$('go').classList.add('stop');
    $('rMode').textContent=MODES[mode].label;
    startWatch();wakeOn();
  }
  function stop(){
    running=false;if(watchId!=null&&navigator.geolocation)navigator.geolocation.clearWatch(watchId);watchId=null;wakeOff();
    $('go').textContent='ابدأ التتبع';$('go').classList.remove('stop');
  }
  $('go').addEventListener('click',function(){running?stop():start();});
  $('mode').addEventListener('change',function(){
    mode=$('mode').value;try{localStorage.setItem('kmtrack.mode',mode);}catch(e){}
    $('rMode').textContent=MODES[mode].label;
    if(running){lastProc=0;lastProcPos=null;startWatch();}   // تبديل الوضع دون إيقاف التتبع
  });
  window.addEventListener('pagehide',function(){stop();});

  // ---------------- التشغيل ----------------
  paintSel();updNoteCnt();
  $('mode').value=mode;$('rMode').textContent=MODES[mode].label;
  calcSnaps();applySheet(snaps[1],true);
  loadData().then(function(){
    initMap();
    if(!S.rows.length&&!S.lines.length)msg('لا توجد علامات أو مسارات محفوظة. افتح الصفحة الرئيسية وارفع الملفات.');
    start();
  });
  window.KMTrack={openCard:openCard,NOTES:function(){return NOTES},drawNotes:drawNotes,_S:S,_process:process,_checkZones:checkZones,_locate:locate};
})();
