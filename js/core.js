/* منطق قراءة الإحداثيات والعلامات الكيلومترية (دوال عامة) */
// ==CORE-START==
var LRM='‎';
var PALETTE=['#059669','#2563eb','#d97706','#7c3aed','#e11d48','#0891b2','#65a30d','#db2777'];
function toLatin(s){return String(s).replace(/[٠-٩]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'.indexOf(d)}).replace(/٫/g,'.').replace(/،/g,',');}
function parseNum(v){
  if(typeof v==='number') return isFinite(v)?v:null;
  if(v==null) return null;
  var m=toLatin(v).replace(',','.').match(/-?\d+(?:\.\d+)?/);
  return m?parseFloat(m[0]):null;
}
// قيمة العلامة: 2200 | KM 2042 | 5+500 (5 كم و500 م) | "طريق 15 KM 2042"
function parseKmValue(v){
  if(typeof v==='number') return isFinite(v)?{v:v,plus:false}:null;
  if(v==null) return null;
  var s=toLatin(v).replace(/<[^>]*>/g,' ').replace(/(?:طريق|مسار|route|road|hwy|highway)\s*(?:رقم|no\.?|#)?\s*\d+/gi,' ').replace(/,/g,'');
  var m=s.match(/(\d+)\s*\+\s*(\d{1,3})(?!\d)/);
  if(m) return {v:parseInt(m[1],10)+parseInt(m[2],10)/1000,plus:true};
  m=s.match(/(?:km|k\.m|كيلو|كيلومتر|كم|sta|station|محطة)\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i);
  if(m) return {v:parseFloat(m[1]),plus:false};
  m=s.match(/\d+(?:\.\d+)?/);
  return m?{v:parseFloat(m[0]),plus:false}:null;
}
function median(a){if(!a.length)return 0;a=a.slice().sort(function(x,y){return x-y});var n=a.length;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;}
function detectCols(headers){
  var h=headers.map(function(x){return String(x==null?'':x).trim().toLowerCase()}),used={};
  function pick(re){for(var i=0;i<h.length;i++){if(!used[i]&&re.test(h[i])){used[i]=1;return i;}}return -1;}
  var lat=pick(/lat|عرض|north|شمال/), lon=pick(/lon|lng|طول|east|شرق/);
  var name=pick(/(اسم|name).*(طريق|road|route)|(طريق|road|route).*(اسم|name)/);
  var road=pick(/road|route|طريق|مسار/), dir=pick(/direction|dir|اتجاه|إتجاه/);
  var km=pick(/علامة|كيلو|km|chain|marker|station|محطة|كم/);
  return {road:road,name:name,dir:dir,km:km,lat:lat,lon:lon};
}
// كل القيم الداخلية بالكيلومتر
function buildRowsFromAoa(aoa,map,unit){
  var raw=[],skipped=0;
  for(var i=1;i<aoa.length;i++){
    var r=aoa[i];
    if(!r||r.every(function(c){return c===''||c==null})) continue;
    var mk=map.km>=0?parseKmValue(r[map.km]):null;
    var la=map.lat>=0?parseNum(r[map.lat]):null, lo=map.lon>=0?parseNum(r[map.lon]):null;
    if(!mk||la===null||lo===null){skipped++;continue;}
    raw.push({road:map.road>=0?String(r[map.road]).trim():'',name:map.name>=0?String(r[map.name]).trim():'',dir:map.dir>=0?String(r[map.dir]).trim():'',mk:mk,lat:la,lon:lo});
  }
  var swapped=false;
  if(raw.length){
    var ma=median(raw.map(function(x){return Math.abs(x.lat)})),mo=median(raw.map(function(x){return Math.abs(x.lon)}));
    if(ma>90&&mo<=90){swapped=true;raw.forEach(function(x){var t=x.lat;x.lat=x.lon;x.lon=t;});}
  }
  var rows=[];
  raw.forEach(function(x){
    if(Math.abs(x.lat)>90||Math.abs(x.lon)>180){skipped++;return;}
    rows.push({road:x.road,name:x.name,dir:x.dir,lat:x.lat,lon:x.lon,v:(x.mk.plus||unit!=='m')?x.mk.v:x.mk.v/1000});
  });
  return {rows:rows,skipped:skipped,swapped:swapped};
}
function buildGroups(rows){
  var g={};
  rows.forEach(function(r){var k=r.road+'\u0001'+r.dir;(g[k]=g[k]||{road:r.road,dir:r.dir,pts:[]}).pts.push(r);});
  Object.keys(g).forEach(function(k){
    var p=g[k].pts.sort(function(a,b){return a.v-b.v}),u=[];
    p.forEach(function(x){if(!u.length||Math.abs(u[u.length-1].v-x.v)>1e-9)u.push(x);});
    g[k].pts=u;
  });
  return g;
}
function detectUnitAoa(aoa,map){
  var g=buildGroups(buildRowsFromAoa(aoa,map,'km').rows),d=[];
  Object.keys(g).forEach(function(k){var p=g[k].pts;for(var i=1;i<p.length;i++){var x=p[i].v-p[i-1].v;if(x>0)d.push(x);}});
  return median(d)>=50?'m':'km';
}
function pad3(n){return ('00'+n).slice(-3);}
function fmtChain(K){
  var km=Math.floor(K+1e-9),m=Math.round((K-km)*1000);
  if(m>=1000){km++;m=0;}
  return {main:LRM+km+'+'+pad3(m)+LRM,alt:LRM+K.toFixed(3)+LRM+' كم'};
}
function locateByMarker(group,M,offsetM){
  var p=group.pts,found=false;
  for(var i=0;i<p.length;i++){if(Math.abs(p[i].v-M)<1e-6){found=true;M=p[i].v;break;}}
  if(!found) return {error:'العلامة '+M+' غير موجودة في هذا الطريق/الاتجاه. المتوفر من '+p[0].v+' إلى '+p[p.length-1].v+' كم.'};
  var K=M+offsetM/1000;
  if(K<p[0].v-1e-9||K>p[p.length-1].v+1e-9) return {error:'الموقع خارج نطاق العلامات المسجلة لهذا الطريق.'};
  for(var j=0;j<p.length;j++){
    if(Math.abs(p[j].v-K)<1e-9) return {lat:p[j].lat,lon:p[j].lon,K:K,a:p[j],b:p[j],t:0,gap:0};
    if(j<p.length-1&&p[j].v<K&&K<p[j+1].v){
      var a=p[j],b=p[j+1],t=(K-a.v)/(b.v-a.v);
      return {lat:a.lat+t*(b.lat-a.lat),lon:a.lon+t*(b.lon-a.lon),K:K,a:a,b:b,t:t,gap:b.v-a.v};
    }
  }
  return {error:'تعذر تحديد الموقع.'};
}
function projXY(lat,lon,lat0){return {x:lon*Math.cos(lat0*Math.PI/180)*111320,y:lat*110574};}
function distM(lat1,lon1,lat2,lon2){
  var R=6371008.8,r=Math.PI/180,dLa=(lat2-lat1)*r,dLo=(lon2-lon1)*r;
  var a=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin(dLo/2)*Math.sin(dLo/2);
  return 2*R*Math.asin(Math.sqrt(a));
}
function locateByCoord(groups,lat,lon){
  var res=[];
  Object.keys(groups).forEach(function(k){
    var g=groups[k],p=g.pts,best=null,P=projXY(lat,lon,lat);
    for(var i=0;i<p.length-1;i++){
      var a=p[i],b=p[i+1];
      if(b.v-a.v>20) continue;
      var A=projXY(a.lat,a.lon,lat),B=projXY(b.lat,b.lon,lat),dx=B.x-A.x,dy=B.y-A.y,L2=dx*dx+dy*dy;
      var t=L2?((P.x-A.x)*dx+(P.y-A.y)*dy)/L2:0;t=Math.max(0,Math.min(1,t));
      var d=Math.hypot(P.x-(A.x+t*dx),P.y-(A.y+t*dy));
      if(!best||d<best.dist) best={g:g,a:a,b:b,t:t,dist:d,K:a.v+t*(b.v-a.v),gap:b.v-a.v};
    }
    if(best) res.push(best);
  });
  res.sort(function(x,y){return x.dist-y.dist});
  return res;
}
// ==CORE-END==
