/* قراءة الإحداثيات المكتوبة على صورة (OCR داخل المتصفح) ثم تحديد الموقع */
(function(){
  var $=function(id){return document.getElementById(id)};
  function toast(m,t){var el=$('toast');if(!el)return;el.className='toast '+(t||'info');$('toastText').textContent=m;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(function(){el.hidden=true;},6000);}
  function fix(s){return String(s).replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-1632);}).replace(/[Oo]/g,'0').replace(/[lI|]/g,'1');}
  // يستخرج "lat, lon" من نص خرج OCR: أرقام عشرية أو درجات/دقائق/ثواني
  function parse(text){
    var t=String(text||'').replace(/[٠-٩]/g,function(c){return String(c.charCodeAt(0)-1632);}).replace(/٫/g,'.');
    var dms=[],re=/(\d{1,3})\s*[°º˚o]\s*(\d{1,2})\s*['′’‘`]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”“']{1,2})?\s*([NSEWnsew])?/g,m;
    while((m=re.exec(t))){var v=+m[1]+ +m[2]/60+ +String(m[3]).replace(',','.')/3600,h=(m[4]||'').toUpperCase();if(h==='S'||h==='W')v=-v;dms.push(v);}
    if(dms.length>=2)return dms[0].toFixed(6)+', '+dms[1].toFixed(6);
    var nums=(t.match(/-?\d{1,3}\s?[.,]\s?\d{3,}/g)||[]).map(function(x){return x.replace(/\s/g,'').replace(',','.');});
    if(nums.length>=2)return nums[0]+', '+nums[1];
    return null;
  }
  function loadScript(src){return new Promise(function(res,rej){var s=document.createElement('script');s.src=src;s.onload=res;s.onerror=function(){rej(new Error('تعذّر تحميل مكتبة القراءة. تأكد من الاتصال بالإنترنت.'));};document.head.appendChild(s);});}
  function prep(file,scale){
    return new Promise(function(res,rej){
      var img=new Image(),u=URL.createObjectURL(file);
      img.onload=function(){
        var w=img.naturalWidth,h=img.naturalHeight,k=Math.min(2200/Math.max(w,h),scale||1);
        var c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);
        var x=c.getContext('2d');x.drawImage(img,0,0,c.width,c.height);
        var d=x.getImageData(0,0,c.width,c.height),p=d.data;
        for(var i=0;i<p.length;i+=4){var g=(p[i]*.3+p[i+1]*.59+p[i+2]*.11);g=g>140?255:Math.max(0,g-40);p[i]=p[i+1]=p[i+2]=g;}
        x.putImageData(d,0,0);URL.revokeObjectURL(u);res(c);
      };
      img.onerror=function(){rej(new Error('تعذّر فتح الصورة.'));};img.src=u;
    });
  }
  var busy=false;
  async function run(file){
    if(busy)return;busy=true;var b=$('photoBtn'),old=b.textContent;b.disabled=true;
    try{
      b.textContent='جاري تحميل أداة القراءة...';
      if(!window.Tesseract)await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
      b.textContent='جاري قراءة الصورة...';
      var text='',found=null,tries=[1,0.6];
      for(var i=0;i<tries.length&&!found;i++){
        var cv=await prep(file,tries[i]);
        var r=await Tesseract.recognize(cv,'eng');
        text=(r&&r.data&&r.data.text)||'';found=parse(text);
      }
      if(!found){toast('ما وجدت إحداثيات واضحة في الصورة. جرّب صورة أوضح أو اكتب الإحداثيات يدوياً.','warning');return;}
      $('coord').value=found;
      toast('قرأت من الصورة: '+found+' — تأكد من الأرقام قبل الاعتماد عليها، وعدّلها إن لزم.','info');
      $('goCoord').click();
    }catch(e){toast(e.message||'تعذّرت القراءة.','error');}
    finally{busy=false;b.disabled=false;b.textContent=old;}
  }
  $('photoBtn').addEventListener('click',function(){$('photoFile').click();});
  $('photoFile').addEventListener('change',function(e){var f=e.target.files&&e.target.files[0];e.target.value='';if(f)run(f);});
  window.KMPhoto={parse:parse};
})();
