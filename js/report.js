/* التقرير: الجداول اليدوية + مولّد PowerPoint من القالب. يحتاج js/works.js قبله */
(function(){
  'use strict';
  var X=window.KMWorksCtx;if(!X)return;
  var W=X.W,esc=X.esc,sb=X.sb,toast=X.toast,$=X.$,signed=X.signed,fmtD=X.fmtD;
  // ================= جداول التقرير اليدوية =================
  var SEED={proc:4,note:5,proc2:6,note2:7,teams_scrub:8,target:9,teams_culv:10,prod_culv:11,paint:12,sign:13,calls1:14,calls2:15};
  var MAN_TITLES={proc:'الإجراءات المتخذة لتلافي ملاحظات التقرير السابق',note:'ملاحظات وتوصيات عامة على التقرير الحالي',proc2:'الإجراءات المتخذة (الصيانة التصحيحية)',note2:'ملاحظات وتوصيات مهندس التشغيل (الصيانة التصحيحية)',teams_scrub:'فرق المسح والتهذيب',target:'أعمال مسح وتهذيب الأكتاف المستهدف اليومي',teams_culv:'فرق نظافة العبارات',prod_culv:'أعمال نظافة العبارات',paint:'إنتاجية غسيل الدهانات',sign:'إنتاجية نظافة اللوحات',calls1:'تفاصيل البلاغات (غرفة التحكم)',calls2:'إجمالي البلاغات (غرفة التحكم)'};
  var MAN_ADD={proc:2,note:2,proc2:2,note2:2,calls2:-1};   // يقبل إضافة صفوف؛ الرقم = عمود الترقيم (-1 بدون ترقيم)
  var MAN_SPEC={ // الجداول: hdr = عدد صفوف العناوين ، teams = تعديل الصفوف حسب عدد الفرق
    proc:[{hdr:1}],note:[{hdr:1}],proc2:[{hdr:1}],note2:[{hdr:1}],
    teams_scrub:[{hdr:1,teams:{first:1,total:false,step:1,label:function(i){return 'رقم '+i;}}}],
    target:[{hdr:2,teams:{first:2,total:true,step:2,label:function(i){return String(i);}}}],
    teams_culv:[{hdr:1,teams:{first:1,total:false,step:1,label:function(i){return 'رقم '+i;}}}],
    prod_culv:[{hdr:2,teams:{first:2,total:true,step:1,label:function(i){return String(i);}}},{hdr:2}],
    paint:[{hdr:1}],sign:[{hdr:1}],calls1:[{hdr:1}],calls2:[{hdr:1}]};
  function trsOf(t){return [].filter.call(t.childNodes,function(n){return n.nodeName==='a:tr';});}
  function tcsOf(r){return [].filter.call(r.childNodes,function(n){return n.nodeName==='a:tc';});}
  function tcEmpty(tc){return tc.textContent.replace(/[\s‎‏]/g,'')==='';}
  function tcEdit(tc,r,hdr){return r>=hdr&&!tc.getAttribute('hMerge')&&!tc.getAttribute('vMerge')&&tcEmpty(tc);}
  function setLabel(tc,txt){var ts=tc.getElementsByTagName('a:t'),num=(String(txt).match(/\d+/)||[''])[0];for(var i=0;i<ts.length;i++){if(/\d/.test(ts[i].textContent)){ts[i].textContent=ts[i].textContent.replace(/\d+/,num);return;}}if(ts.length)ts[0].textContent=txt;}
  function setCell(doc,tc,text){
    var tb=tc.getElementsByTagName('a:txBody')[0];if(!tb)return;
    var ps=[].filter.call(tb.childNodes,function(n){return n.nodeName==='a:p';});
    for(var i=1;i<ps.length;i++)tb.removeChild(ps[i]);
    var p=ps[0];[].slice.call(p.childNodes).forEach(function(n){if(n.nodeName==='a:r'||n.nodeName==='a:br'||n.nodeName==='a:fld')p.removeChild(n);});
    var end=p.getElementsByTagName('a:endParaRPr')[0],rr=doc.createElementNS(NS.a,'a:r'),rp=doc.createElementNS(NS.a,'a:rPr');
    if(end){[].forEach.call(end.attributes,function(at){rp.setAttribute(at.name,at.value);});[].forEach.call(end.childNodes,function(c){rp.appendChild(c.cloneNode(true));});}
    if(!rp.getAttribute('sz'))rp.setAttribute('sz','1400');
    var t=doc.createElementNS(NS.a,'a:t');t.textContent=text;rr.appendChild(rp);rr.appendChild(t);
    if(end)p.insertBefore(rr,end);else p.appendChild(rr);
  }
  var TN={};
  function setName(tc,name){var ts=tc.getElementsByTagName('a:t');if(!ts.length)return;ts[0].textContent=name;for(var i=1;i<ts.length;i++)ts[i].textContent='';}
  function adjustTeams(tbl,sp,n){
    var trs=trsOf(tbl),end=trs.length-(sp.total?1:0),T=Math.floor((end-sp.first)/sp.step);n=Math.max(1,n);
    for(var g=T-1;g>=n;g--)for(var s=0;s<sp.step;s++)tbl.removeChild(trs[sp.first+g*sp.step+s]);
    trs=trsOf(tbl);var keep=Math.min(T,n),block=trs.slice(sp.first+(keep-1)*sp.step,sp.first+keep*sp.step),anchor=sp.total?trs[trs.length-1]:null;
    for(g=T;g<n;g++)block.forEach(function(tr){tbl.insertBefore(tr.cloneNode(true),anchor);});
    trs=trsOf(tbl);for(g=0;g<n;g++){var tc0=tcsOf(trs[sp.first+g*sp.step])[0];if(tc0){setLabel(tc0,sp.label(g+1));if(TN[g+1])setName(tc0,TN[g+1]);}}
  }
  function addRows(tbl,k,numCol){
    var trs=trsOf(tbl),last=trs[trs.length-1];
    for(var i=0;i<k;i++){var c=last.cloneNode(true);tbl.appendChild(c);trs.push(c);}
    if(numCol>=0)trs.forEach(function(tr,i){if(i===0)return;var tc=tcsOf(tr)[numCol];if(tc)setLabel(tc,String(i));});
  }
  function prepare(key,n,add){
    var doc=parse(W.tplSeeds[SEED[key]]),tbls=[].slice.call(doc.getElementsByTagName('a:tbl')),spec=MAN_SPEC[key];
    // الجدول الرئيسي أولاً بالترتيب في الملف
    spec.forEach(function(sp,ti){
      var tb=tbls[ti];if(!tb)return;
      if(sp.teams)adjustTeams(tb,sp.teams,n||1);
      if(ti===0&&add>0&&key in MAN_ADD)addRows(tb,add,MAN_ADD[key]);
    });
    return {doc:doc,tbls:tbls,spec:spec};
  }
  function dayData(key){var d=((W.settings.days||{})[W.date]||{})[key];return d||{cells:{},add:0};}
  function culvLabel(w){
    var e=w.extra||{},a=e.culv_main||'',b=e.culv_rev||'',m={box:'صندوقية',pipe:'أنبوبية'};
    if(a&&b)return a===b?m[a]:'نصف صندوقية ونصف أنبوبية';
    return m[a||b]||'';
  }
  function prefillFor(key,works){
    var pf={},n=0;works.forEach(function(w){n=Math.max(n,w.team||1);});
    function first(t){var l=works.filter(function(w){return (w.team||1)===t;});return l[0]||null;}
    if(key==='target'){for(var t=1;t<=n;t++){var w=first(t);if(!w)continue;var r=2+(t-1)*2;pf['0:'+r+',1']=w.road_name||'';pf['0:'+r+',2']=w.road_number||'';pf['0:'+r+',4']=w.km_marker||'';}}
    if(key==='prod_culv'){
      var box=0,pipe=0;
      for(var t2=1;t2<=n;t2++){var w2=first(t2);if(!w2)continue;var r2=2+(t2-1),cnt=works.filter(function(x){return (x.team||1)===t2;}).length;
        pf['0:'+r2+',1']=w2.road_name||'';pf['0:'+r2+',2']=w2.road_number||'';pf['0:'+r2+',3']=culvLabel(w2);pf['0:'+r2+',4']=w2.km_marker||'';pf['0:'+r2+',5']=String(cnt);}
      works.forEach(function(x){var e=x.extra||{};[e.culv_main,e.culv_rev].forEach(function(v){if(v==='box')box++;else if(v==='pipe')pipe++;});});
      if(box+pipe){pf['1:2,0']=String(box+pipe);pf['1:2,1']=String(box);pf['1:2,2']=String(pipe);}
    }
    return pf;
  }
  function fillManual(key,prep,pf,data){
    prep.spec.forEach(function(sp,ti){
      var tb=prep.tbls[ti];if(!tb)return;
      trsOf(tb).forEach(function(tr,r){tcsOf(tr).forEach(function(tc,c){
        if(!tcEdit(tc,r,sp.hdr))return;
        var k=ti+':'+r+','+c,v=data.cells&&data.cells[k]!=null&&data.cells[k]!==''?data.cells[k]:(pf[k]||'');
        if(v!=='')setCell(prep.doc,tc,v);
      });});
    });
    return ser(prep.doc);
  }
  async function loadTpl(){
    if(W.tplSeeds)return;
    var tr;try{tr=await fetch('report-template.pptx?v='+Date.now());}catch(e){throw new Error('تعذّر تحميل القالب report-template.pptx (فشل الاتصال). افتح الصفحة من رابط الموقع وليس من ملف على الجهاز.');}
    if(!tr.ok)throw new Error('ملف القالب report-template.pptx غير موجود بجانب الصفحة');
    var zip=await JSZip.loadAsync(await tr.arrayBuffer());
    var pres=await zip.file('ppt/presentation.xml').async('string'),prels=await zip.file('ppt/_rels/presentation.xml.rels').async('string');
    var ids=[];pres.replace(/<p:sldId [^>]*r:id="([^"]+)"/g,function(m,id){ids.push(id);return m;});
    var tgt={};prels.replace(/<Relationship [^>]*>/g,function(m){var i=/Id="([^"]+)"/.exec(m),t=/Target="([^"]+)"/.exec(m);if(i&&t)tgt[i[1]]=t[1];return m;});
    var xs=[];
    for(var s=0;s<ids.length;s++)xs.push(await zip.file('ppt/'+tgt[ids[s]]).async('string'));
    W.tplSeeds=xs;W.tplZip=zip;
  }
  function actKind(name){
    name=name||'';
    if(name.indexOf('مسح')>=0)return 'scrub';if(name.indexOf('العبارات')>=0||name.indexOf('عبارات')>=0)return 'culv';
    if(name.indexOf('دهان')>=0)return 'paint';if(name.indexOf('لوحات')>=0)return 'sign';if(name.indexOf('دوريات')>=0)return 'patrol';return '';
  }
  function manualKeys(list){ // المفاتيح المعروضة لليوم
    var ks=['proc','note','proc2','note2'],info={};
    plan(list).forEach(function(c){c.acts.forEach(function(a){
      var k=actKind(a.name),ws=a.works.map(function(x){return x.w;}),n=0;ws.forEach(function(w){n=Math.max(n,w.team||1);});
      if(k==='scrub'){ks.push('teams_scrub','target');info.teams_scrub=info.target={n:n,works:ws};}
      if(k==='culv'){ks.push('teams_culv','prod_culv');info.teams_culv=info.prod_culv={n:n,works:ws};}
      if(k==='paint'){ks.push('paint');info.paint={n:1,works:ws};}
      if(k==='sign'){ks.push('sign');info.sign={n:1,works:ws};}
      if(k==='patrol'){ks.push('calls1','calls2');info.calls1=info.calls2={n:1,works:ws};}
    });});
    return {keys:ks,info:info};
  }
  function manualHTML(key,mk){
    var inf=mk.info[key]||{n:1,works:[]},dd=dayData(key),prep=prepare(key,inf.n,dd.add||0),pf=prefillFor(key,inf.works);
    var h='<div class="wsec"><b>'+esc(MAN_TITLES[key])+'</b>';
    prep.tbls.forEach(function(tb,ti){
      var sp=prep.spec[ti];if(!sp)return;
      h+='<div style="overflow:auto"><table class="mt">';
      trsOf(tb).forEach(function(tr,r){
        h+='<tr>';tcsOf(tr).forEach(function(tc,c){
          if(tc.getAttribute('hMerge')||tc.getAttribute('vMerge'))return;
          var cs=tc.getAttribute('gridSpan'),rs=tc.getAttribute('rowSpan'),at=(cs?' colspan="'+cs+'"':'')+(rs?' rowspan="'+rs+'"':'');
          if(tcEdit(tc,r,sp.hdr)){var k=ti+':'+r+','+c,v=dd.cells&&dd.cells[k]!=null?dd.cells[k]:'';h+='<td'+at+'><input class="mi" data-key="'+key+'" data-k="'+k+'" value="'+esc(v)+'" placeholder="'+esc(pf[k]||'')+'"></td>';}
          else h+='<td'+at+' class="mf">'+esc(tc.textContent.trim())+'</td>';
        });h+='</tr>';
      });
      h+='</table></div>';
    });
    if(key in MAN_ADD)h+='<button class="btn lt sm" data-a="man-add" data-key="'+key+'">+ إضافة صف</button>';
    return h+'</div>';
  }
  function collectManual(){
    var days=W.settings.days=W.settings.days||{},d=days[W.date]=days[W.date]||{};
    [].forEach.call(document.querySelectorAll('.mi'),function(i){var k=i.dataset.key,o=d[k]=d[k]||{cells:{},add:0};o.cells=o.cells||{};});
    var fresh={};
    [].forEach.call(document.querySelectorAll('.mi'),function(i){var k=i.dataset.key;(fresh[k]=fresh[k]||{})[i.dataset.k]=i.value.trim();});
    Object.keys(fresh).forEach(function(k){d[k].cells=fresh[k];});
  }
  async function saveDays(){
    collectManual();
    var days=W.settings.days,ks=Object.keys(days).sort();while(ks.length>60)delete days[ks.shift()];
    var r=await sb.from('km_report_settings').update({data:W.settings}).eq('id',1).select();
    if(r.error||!r.data||!r.data.length){toast('تعذّر حفظ بيانات التقرير.','error');return false;}
    return true;
  }
  async function renderManual(){
    var box=$('manBox');if(!box)return;
    try{await loadTpl();}catch(e){box.innerHTML='<div class="fb err">'+esc(e.message)+'</div>';return;}
    var mk=manualKeys(W.list);
    box.innerHTML='<div class="wsec"><b>بيانات التقرير اليدوية لهذا اليوم</b><div class="wc-s">تظهر الشرائح بتنسيق قالبك. الخانات الرمادية تُعبَّأ تلقائياً من الأعمال إن تركتها فارغة.</div></div>'+mk.keys.map(function(k){return manualHTML(k,mk);}).join('')+'<button class="btn lt sm" data-a="man-save">حفظ بيانات اليوم</button>';
  }
  (function(){var st=document.createElement('style');st.textContent='.mt{border-collapse:collapse;width:100%;font-size:12px}.mt td{border:1px solid #cfd6d2;padding:2px;text-align:center}.mt td.mf{background:#eef2f0}.mt input{width:100%;min-width:54px;box-sizing:border-box;border:0;padding:5px 3px;text-align:center;background:transparent;font:inherit}.mt input::placeholder{color:#9aa}';document.head.appendChild(st);})();

  // ================= مولّد PowerPoint من القالب =================
  var NS={p:'http://schemas.openxmlformats.org/presentationml/2006/main',a:'http://schemas.openxmlformats.org/drawingml/2006/main',r:'http://schemas.openxmlformats.org/officeDocument/2006/relationships'};
  function layoutRects(n){
    var H=5653620,r=[],i;
    if(n===1)return [{x:2596000,y:914206,w:7000000,h:H}];
    if(n===2)return [{x:6258944,y:914206,w:5400000,h:H},{x:661036,y:914206,w:5400000,h:H}];
    if(n===3){var x3=[8220456,4599432,978408];for(i=0;i<3;i++)r.push({x:x3[i],y:914206,w:3438488,h:H});return r;}
    if(n===4){var xs=[6258944,661036],ys=[914206,3767826];for(i=0;i<4;i++)r.push({x:xs[i%2],y:ys[Math.floor(i/2)],w:5400000,h:2800000});return r;}
    var X=[8071205,4296000,520795],Y=[914206,3884617];for(i=0;i<n;i++)r.push({x:X[i%3],y:Y[Math.floor(i/3)],w:3600000,h:2880000});return r;
  }
  function chunks(n){var a=[];while(n>6){a.push(6);n-=6;}if(n>0)a.push(n);return a;}
  function parse(x){return new DOMParser().parseFromString(x,'application/xml');}
  function ser(doc){return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'+new XMLSerializer().serializeToString(doc.documentElement);}
  function nm(sp){var c=sp.getElementsByTagName('p:cNvPr')[0];return c?c.getAttribute('name')||'':'';}
  function setRuns(sp,text,sz){
    var rs=sp.getElementsByTagName('a:r');
    if(!rs.length)return;
    for(var i=rs.length-1;i>0;i--)rs[i].parentNode.removeChild(rs[i]);
    rs[0].getElementsByTagName('a:t')[0].textContent=text;
    if(sz){var rp=rs[0].getElementsByTagName('a:rPr')[0];if(rp)rp.setAttribute('sz',String(sz));}
  }
  function findSp(doc,pred){var l=doc.getElementsByTagName('p:sp');for(var i=0;i<l.length;i++)if(pred(l[i]))return l[i];return null;}
  function isTitle(sp){var ph=sp.getElementsByTagName('p:ph')[0];return !!ph&&ph.getAttribute('type')==='title';}
  function coverSlide(xml,date,cfg){
    var doc=parse(xml);
    var tb=findSp(doc,function(s){return nm(s)==='مربع نص 15';});
    if(tb){var ts=tb.getElementsByTagName('a:t');for(var i=0;i<ts.length;i++)ts[i].textContent=i===0?'يوم (':(i===1?date:(i===2?')':''));}
    var map={'المنطقة':cfg.region,'اسم العقد':cfg.contract_name,'رقم العقد':cfg.contract_no,'المقاول':cfg.contractor,'الاستشاري':cfg.consultant};
    var trs=doc.getElementsByTagName('a:tr');
    for(var j=0;j<trs.length;j++){
      var tcs=[].filter.call(trs[j].childNodes,function(n){return n.nodeName==='a:tc';});if(tcs.length<2)continue;
      var lab=tcs[0].textContent.trim(),val=null;
      Object.keys(map).forEach(function(k){if(lab.indexOf(k)>=0&&val===null)val=map[k];});
      if(!val)continue;
      var p=tcs[1].getElementsByTagName('a:p')[0],end=p.getElementsByTagName('a:endParaRPr')[0];
      var rr=doc.createElementNS(NS.a,'a:r'),rp=doc.createElementNS(NS.a,'a:rPr');
      if(end){[].forEach.call(end.attributes,function(at){rp.setAttribute(at.name,at.value);});[].forEach.call(end.childNodes,function(c){rp.appendChild(c.cloneNode(true));});}
      rp.setAttribute('sz','2000');
      var t=doc.createElementNS(NS.a,'a:t');t.textContent=val;rr.appendChild(rp);rr.appendChild(t);
      if(end)p.insertBefore(rr,end);else p.appendChild(rr);
    }
    return ser(doc);
  }
  function dividerSlide(xml,title){
    var doc=parse(xml),sp=findSp(doc,isTitle);if(sp)setRuns(sp,title);return ser(doc);
  }
  function photoSlide(xml,title,slots,relIds){
    var doc=parse(xml),tree=doc.getElementsByTagName('p:spTree')[0],tpl=null,list=[].slice.call(tree.getElementsByTagName('p:sp'));
    list.forEach(function(sp){var n=nm(sp);if(n==='مستطيل 16')tpl=sp.cloneNode(true);});
    list.forEach(function(sp){var n=nm(sp);if((n.indexOf('مستطيل')===0&&n!=='مستطيل 10')||n==='TextBox 5'||n==='AutoShape 2')sp.parentNode.removeChild(sp);});
    var tsp=findSp(doc,isTitle);if(tsp)setRuns(tsp,title,title.length>85?1600:(title.length>62?1900:2300));
    var rects=layoutRects(slots.length),id=300;
    slots.forEach(function(s,i){
      var rc=rects[i],sp=tpl.cloneNode(true),c=sp.getElementsByTagName('p:cNvPr')[0];
      c.setAttribute('id',String(id++));c.setAttribute('name','Slot '+(i+1));
      var ex=c.getElementsByTagName('a:extLst')[0];if(ex)c.removeChild(ex);
      var off=sp.getElementsByTagName('a:off')[0],ext=sp.getElementsByTagName('a:ext')[0];
      off.setAttribute('x',rc.x);off.setAttribute('y',rc.y);ext.setAttribute('cx',rc.w);ext.setAttribute('cy',rc.h);
      var tt=sp.getElementsByTagName('a:t')[0];tt.textContent=s.blob?s.label:s.label+' — لم يتم التصوير';
      tree.appendChild(sp);
    });
    slots.forEach(function(s,i){
      if(!s.blob)return;var rc=rects[i],fa=rc.w/rc.h,ia=s.w/s.h,l=0,t=0;
      if(ia>fa)l=Math.round((1-fa/ia)/2*100000);else t=Math.round((1-ia/fa)/2*100000);
      var pic='<p:pic xmlns:p="'+NS.p+'" xmlns:a="'+NS.a+'" xmlns:r="'+NS.r+'"><p:nvPicPr><p:cNvPr id="'+(id++)+'" name="Photo '+(i+1)+'"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="'+s.rid+'"/><a:srcRect l="'+l+'" r="'+l+'" t="'+t+'" b="'+t+'"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="'+rc.x+'" y="'+rc.y+'"/><a:ext cx="'+rc.w+'" cy="'+rc.h+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
      tree.appendChild(doc.importNode(parse(pic).documentElement,true));
    });
    return ser(doc);
  }
  function titleFor(w,type,multiTeam){
    var pre=(type&&type.title_prefix)||('صور '+(w.type_name||'أعمال'));var cl=actKind(w.type_name||(type&&type.name))==='culv'?culvLabel(w):'';if(cl)pre+=' '+cl;
    var s=pre;if(w.road_name)s+=' طريق '+w.road_name;if(w.road_number)s+=' رقم '+w.road_number;if(w.km_marker)s+=' العلامة '+w.km_marker;
    return s;
  }
  function kmNum(w){return w.km_value!=null?+w.km_value:(parseFloat(String(w.km_marker||'').replace('+','.'))||0);}
  function plan(list){
    // يرجع [{title, items:[{title, slots}]}] مرتبة: عادية ثم تصحيحية
    var cats=[['routine','أعمال الصيانة العادية'],['corrective','أعمال الصيانة التصحيحية']],out=[];
    cats.forEach(function(c){
      var ws=list.filter(function(w){var t=W.tmap[w.type_id];return ((t&&t.category)||'routine')===c[0];});
      if(!ws.length)return;
      var acts={};ws.forEach(function(w){(acts[w.type_id||w.type_name]=acts[w.type_id||w.type_name]||[]).push(w);});
      var keys=Object.keys(acts).sort(function(a,b){var ta=W.tmap[a],tb=W.tmap[b];return ((ta&&ta.sort)||0)-((tb&&tb.sort)||0);});
      out.push({cat:c[1],acts:keys.map(function(k){
        var arr=acts[k].slice().sort(function(a,b){return (a.team||1)-(b.team||1)||kmNum(a)-kmNum(b);});
        var multi=arr.some(function(w){return (w.team||1)>1;});
        return {name:arr[0].type_name||(W.tmap[k]||{}).name||'أعمال',works:arr.map(function(w){return {w:w,title:titleFor(w,W.tmap[w.type_id],multi)};})};
      })});
    });
    return out;
  }
  async function fetchBlob(path){
    await signed([path]);var u=W.urls[path];if(!u)throw new Error('تعذّر الوصول لصورة');
    var r;for(var t=0;t<2;t++){try{r=await fetch(u);break;}catch(e){if(t)throw new Error('تعذّر تنزيل إحدى الصور من التخزين (فشل الاتصال). تحقق من الإنترنت وحاول مرة أخرى.');}}
    if(!r.ok)throw new Error('تعذّر تنزيل صورة (رمز '+r.status+')');return r.blob();
  }
  async function dims(blob){var bm=await createImageBitmap(blob);var d={w:bm.width,h:bm.height};if(bm.close)bm.close();return d;}
  async function generate(list,cfg,say){
    var P=plan(list);
    if(!P.length)throw new Error('لا توجد أعمال');
    // تنزيل الصور
    var jobs=[];P.forEach(function(c){c.acts.forEach(function(a){a.works.forEach(function(x){(x.w.photos||[]).forEach(function(p){if(p.path)jobs.push(p);});});});});
    var done=0,cache={};
    async function worker(){while(jobs.length){var p=jobs.shift();say('جاري تنزيل الصور... '+(++done));var b=await fetchBlob(p.path),d=await dims(b);cache[p.path]={blob:b,w:d.w,h:d.h};}}
    var total=jobs.length;await Promise.all([worker(),worker(),worker(),worker()]);
    say('جاري بناء الملف...');
    var tr;try{tr=await fetch('report-template.pptx?v='+Date.now());}catch(e){throw new Error('تعذّر تحميل القالب report-template.pptx (فشل الاتصال). افتح الصفحة من رابط الموقع وليس من ملف على الجهاز.');}
    if(!tr.ok)throw new Error('ملف القالب report-template.pptx غير موجود بجانب الصفحة');
    var zip=await JSZip.loadAsync(await tr.arrayBuffer());
    var pres=await zip.file('ppt/presentation.xml').async('string'),prels=await zip.file('ppt/_rels/presentation.xml.rels').async('string');
    var ids=[];pres.replace(/<p:sldId [^>]*r:id="([^"]+)"/g,function(m,id){ids.push(id);return m;});
    var tgt={};prels.replace(/<Relationship [^>]*>/g,function(m){var i=/Id="([^"]+)"/.exec(m),t=/Target="([^"]+)"/.exec(m);if(i&&t)tgt[i[1]]=t[1];return m;});
    var seeds=[];
    for(var s=0;s<ids.length;s++){var path='ppt/'+tgt[ids[s]];var rp=path.replace('slides/','slides/_rels/')+'.rels';seeds.push({path:path,xml:await zip.file(path).async('string'),rels:await zip.file(rp).async('string')});}
    if(seeds.length<3)throw new Error('القالب غير صالح');
    W.tplSeeds=seeds.map(function(x){return x.xml;});
    var closing=seeds[3]||null,slides=[],media=[];
    function addSlide(seed,xml,extraRels){slides.push({xml:xml,rels:seed.rels.replace('</Relationships>',(extraRels||'')+'</Relationships>')});}
    addSlide(seeds[0],coverSlide(seeds[0].xml,fmtD(W.date),cfg));
    var mi=0;
    function addMan(key,works,n){if(!seeds[SEED[key]])return;TN={};(works||[]).forEach(function(w){var t=w.team||1,nm=X.nameOf?X.nameOf(w):'';if(nm&&!TN[t])TN[t]=nm;});var dd=dayData(key);addSlide(seeds[SEED[key]],fillManual(key,prepare(key,n||1,dd.add||0),prefillFor(key,works||[]),dd));}
    ['proc','note','proc2','note2'].forEach(function(k){addMan(k,[],1);});
    P.forEach(function(c){
      addSlide(seeds[1],dividerSlide(seeds[1].xml,c.cat));
      c.acts.forEach(function(a){
        var kind=actKind(a.name),aw=a.works.map(function(x){return x.w;}),an=0;aw.forEach(function(w){an=Math.max(an,w.team||1);});
        if(kind==='patrol'){addMan('calls1',aw,1);addMan('calls2',aw,1);}
        addSlide(seeds[1],dividerSlide(seeds[1].xml,a.name));
        if(kind==='scrub'){addMan('teams_scrub',aw,an);addMan('target',aw,an);}
        if(kind==='culv'){addMan('teams_culv',aw,an);addMan('prod_culv',aw,an);}
        a.works.forEach(function(x){
          var all=(x.w.photos||[]).map(function(p){var f=p.path?cache[p.path]:null;return {label:p.label||'صورة',blob:f?f.blob:null,w:f?f.w:1,h:f?f.h:1};});
          var pos=0;
          chunks(all.length||1).forEach(function(n,ci){
            var part=all.slice(pos,pos+n);pos+=n;if(!part.length)part=[{label:'صورة',blob:null,w:1,h:1}];
            var rels='';
            part.forEach(function(s){if(s.blob){s.rid='rIdP'+(++mi);var fn='photo'+mi+'.jpg';media.push({name:fn,blob:s.blob});rels+='<Relationship Id="'+s.rid+'" Type="'+NS.r+'/image" Target="../media/'+fn+'"/>';}});
            addSlide(seeds[2],photoSlide(seeds[2].xml,x.title+(ci?' (تابع)':''),part),rels);
          });
        });
        if(kind==='paint')addMan('paint',aw,1);
        if(kind==='sign')addMan('sign',aw,1);
      });
    });
    if(closing)addSlide(closing,closing.xml);
    // إعادة كتابة الشرائح
    seeds.forEach(function(sd){zip.remove(sd.path);zip.remove(sd.path.replace('slides/','slides/_rels/')+'.rels');});
    var ct=await zip.file('[Content_Types].xml').async('string');
    ct=ct.replace(/<Override [^>]*PartName="\/ppt\/slides\/slide[^"]*"[^>]*\/>/g,'');
    if(!/Extension="jpg"/i.test(ct))ct=ct.replace(/(<Types[^>]*>)/,'$1<Default Extension="jpg" ContentType="image/jpeg"/>');
    var sldIds='',relAdd='';
    slides.forEach(function(sl,i){
      var n=i+1;
      zip.file('ppt/slides/slide'+n+'.xml',sl.xml);zip.file('ppt/slides/_rels/slide'+n+'.xml.rels',sl.rels);
      ct=ct.replace('</Types>','<Override PartName="/ppt/slides/slide'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>');
      sldIds+='<p:sldId id="'+(256+i)+'" r:id="rIdS'+n+'"/>';relAdd+='<Relationship Id="rIdS'+n+'" Type="'+NS.r+'/slide" Target="slides/slide'+n+'.xml"/>';
    });
    zip.file('[Content_Types].xml',ct);
    pres=pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/,'<p:sldIdLst>'+sldIds+'</p:sldIdLst>');
    prels=prels.replace(/<Relationship [^>]*Type="[^"]*\/slide"[^>]*\/>/g,'').replace('</Relationships>',relAdd+'</Relationships>');
    zip.file('ppt/presentation.xml',pres);zip.file('ppt/_rels/presentation.xml.rels',prels);
    media.forEach(function(m){zip.file('ppt/media/'+m.name,m.blob);});
    say('جاري الضغط...');
    return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  }

  window.KMWorksReport={actKind:actKind,renderManual:renderManual,collectManual:collectManual,dayData:dayData,saveDays:saveDays,generate:generate,plan:plan};
})();
