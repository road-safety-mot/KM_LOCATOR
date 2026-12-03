const LocatorModule = (() => {
  const TRACKS_KEY = 'km_sys_tracks';
  const ROAD_DICT_KEY = 'km_sys_road_dictionary';

  // تهيئة بيانات افتراضية توضيحية
  function initDefaults() {
    if (!localStorage.getItem(ROAD_DICT_KEY)) {
      const sampleDict = [
        { roadNum: '15', roadName: 'طريق تبوك - تيماء السريع', speed: 120 },
        { roadNum: '80', roadName: 'طريق المدينة المنورة - تبوك', speed: 120 }
      ];
      localStorage.setItem(ROAD_DICT_KEY, JSON.stringify(sampleDict));
    }

    if (!localStorage.getItem(TRACKS_KEY)) {
      const sampleTracks = [
        { id: 'trk-1', roadNum: '15', roadName: 'طريق تبوك - تيماء السريع', speed: 120, lat: 27.6298, lng: 38.5439, hidden: false, shared: true }
      ];
      localStorage.setItem(TRACKS_KEY, JSON.stringify(sampleTracks));
    }
  }

  function getRoadDictionary() {
    return JSON.parse(localStorage.getItem(ROAD_DICT_KEY) || '[]');
  }

  function getRoadInfoByNumber(roadNum) {
    const dict = getRoadDictionary();
    return dict.find(r => String(r.roadNum).trim() === String(roadNum).trim()) || null;
  }

  // إضافة مسار جديد ثم الإغلاق والعودة للصفحة الرئيسية تلقائياً (كما طلبت)
  function addNewTrackAndRedirect(e) {
    e.preventDefault();
    const roadNum = document.getElementById('newTrackRoadNum').value.trim();
    const roadName = document.getElementById('newTrackRoadName').value.trim();
    const speed = parseInt(document.getElementById('newTrackSpeed').value, 10) || 100;
    const lat = parseFloat(document.getElementById('newTrackLat').value);
    const lng = parseFloat(document.getElementById('newTrackLng').value);

    const tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
    tracks.push({
      id: 'trk-' + Date.now(),
      roadNum,
      roadName,
      speed,
      lat,
      lng,
      hidden: false,
      shared: true
    });
    localStorage.setItem(TRACKS_KEY, JSON.stringify(tracks));

    // تحديث قاموس الطرق تلقائياً بهذه البيانات
    upsertRoadDictionary(roadNum, roadName, speed);

    e.target.reset();
    // إغلاق النافذة والعودة مباشرة للصفحة الرئيسية
    AppCore.closeModal('tracksManagerModal');
    AppCore.switchView('home');
    alert('تم إضافة المسار بنجاح وإعادتك إلى الصفحة الرئيسية.');
  }

  // التحكم في المسارات: إخفاء، إلغاء مشاركة، حذف
  function toggleTrackVisibility(id) {
    const tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
    const trk = tracks.find(t => t.id === id);
    if (trk) trk.hidden = !trk.hidden;
    localStorage.setItem(TRACKS_KEY, JSON.stringify(tracks));
    renderTracksTable();
  }

  function toggleTrackShare(id) {
    const tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
    const trk = tracks.find(t => t.id === id);
    if (trk) trk.shared = !trk.shared;
    localStorage.setItem(TRACKS_KEY, JSON.stringify(tracks));
    renderTracksTable();
  }

  function deleteTrack(id) {
    if (!confirm('هل أنت متأكد من حذف هذا المسار نهائياً؟')) return;
    let tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
    tracks = tracks.filter(t => t.id !== id);
    localStorage.setItem(TRACKS_KEY, JSON.stringify(tracks));
    renderTracksTable();
  }

  function renderTracksTable() {
    const tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
    const tbody = document.getElementById('tracksManageTableBody');
    tbody.innerHTML = tracks.map(t => `
      <tr>
        <td>${t.roadNum}</td>
        <td>${t.roadName || 'غير محدد'}</td>
        <td>${t.speed || '--'} كم/س</td>
        <td>${t.hidden ? 'مخفي' : 'ظاهر'}</td>
        <td>${t.shared ? 'مُشارك' : 'ملغى المشاركة'}</td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="LocatorModule.toggleTrackVisibility('${t.id}')">
            ${t.hidden ? 'إظهار' : 'إخفاء'}
          </button>
          <button class="btn btn-secondary btn-sm" onclick="LocatorModule.toggleTrackShare('${t.id}')">
            ${t.shared ? 'إلغاء المشاركة' : 'مشاركة'}
          </button>
          <button class="btn btn-danger btn-sm" onclick="LocatorModule.deleteTrack('${t.id}')">حذف</button>
        </td>
      </tr>
    `).join('');
  }

  // إدارة قاموس الطرق (ربط الرقم بالاسم والسرعة)
  function upsertRoadDictionary(roadNum, roadName, speed) {
    const dict = getRoadDictionary();
    const existing = dict.find(r => String(r.roadNum) === String(roadNum));
    if (existing) {
      existing.roadName = roadName;
      existing.speed = speed;
    } else {
      dict.push({ roadNum, roadName, speed });
    }
    localStorage.setItem(ROAD_DICT_KEY, JSON.stringify(dict));
  }

  function saveRoadDictEntry(e) {
    e.preventDefault();
    const roadNum = document.getElementById('dictRoadNum').value.trim();
    const roadName = document.getElementById('dictRoadName').value.trim();
    const speed = parseInt(document.getElementById('dictRoadSpeed').value, 10) || 100;
    upsertRoadDictionary(roadNum, roadName, speed);
    e.target.reset();
    renderRoadDictTable();
  }

  function deleteRoadDictEntry(roadNum) {
    const dict = getRoadDictionary().filter(r => r.roadNum !== roadNum);
    localStorage.setItem(ROAD_DICT_KEY, JSON.stringify(dict));
    renderRoadDictTable();
  }

  function renderRoadDictTable() {
    const dict = getRoadDictionary();
    const tbody = document.getElementById('roadDictTableBody');
    tbody.innerHTML = dict.map(r => `
      <tr>
        <td>${r.roadNum}</td>
        <td>${r.roadName}</td>
        <td>${r.speed} كم/س</td>
        <td><button class="btn btn-danger btn-sm" onclick="LocatorModule.deleteRoadDictEntry('${r.roadNum}')">حذف</button></td>
      </tr>
    `).join('');
  }

  // رفع وتحميل نماذج البيانات
  function downloadTrackTemplate() {
    const csv = "roadNum,roadName,speed,lat,lng\n15,طريق تبوك - تيماء,120,27.6298,38.5439\n";
    downloadFile(csv, 'tracks-template.csv', 'text/csv;charset=utf-8;');
  }

  function downloadRoadDictTemplate() {
    const csv = "roadNum,roadName,speed\n15,طريق تبوك - تيماء السريع,120\n80,طريق المدينة - تبوك,120\n";
    downloadFile(csv, 'roads-dictionary-template.csv', 'text/csv;charset=utf-8;');
  }

  function downloadFile(content, filename, type) {
    const blob = new Blob(["\uFEFF" + content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function handleTrackFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = reader.result.split(/\r?\n/).slice(1).filter(Boolean);
      const tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]');
      lines.forEach(line => {
        const [roadNum, roadName, speed, lat, lng] = line.split(',');
        if (roadNum && lat && lng) {
          tracks.push({
            id: 'trk-' + Math.random().toString(36).slice(2),
            roadNum: roadNum.trim(),
            roadName: (roadName || '').trim(),
            speed: parseInt(speed, 10) || 100,
            lat: parseFloat(lat),
            lng: parseFloat(lng),
            hidden: false,
            shared: true
          });
          if (roadName) upsertRoadDictionary(roadNum.trim(), roadName.trim(), parseInt(speed, 10) || 100);
        }
      });
      localStorage.setItem(TRACKS_KEY, JSON.stringify(tracks));
      AppCore.closeModal('tracksManagerModal');
      AppCore.switchView('home');
      alert('تم رفع ملف المسارات وإعادتك للصفحة الرئيسية.');
    };
    reader.readAsText(file);
  }

  function uploadRoadDictionary(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = reader.result.split(/\r?\n/).slice(1).filter(Boolean);
      lines.forEach(line => {
        const [roadNum, roadName, speed] = line.split(',');
        if (roadNum && roadName) {
          upsertRoadDictionary(roadNum.trim(), roadName.trim(), parseInt(speed, 10) || 100);
        }
      });
      renderRoadDictTable();
      alert('تم تحديث قاعدة بيانات الطرق بنجاح.');
    };
    reader.readAsText(file);
  }

  // الاستعلام بالإحداثيات وإظهار اسم الطريق والسرعة بجانب الرقم والعلامة
  function searchByCoords() {
    const lat = parseFloat(document.getElementById('latInput').value);
    const lng = parseFloat(document.getElementById('lngInput').value);
    if (isNaN(lat) || isNaN(lng)) return alert('يرجى إدخال إحداثيات صحيحة.');

    const tracks = JSON.parse(localStorage.getItem(TRACKS_KEY) || '[]').filter(t => !t.hidden);
    if (!tracks.length) return alert('لا توجد مسارات متاحة حالياً.');

    // البحث عن أقرب مسار
    let closest = tracks[0];
    let minDist = Infinity;
    tracks.forEach(t => {
      const d = Math.hypot(t.lat - lat, t.lng - lng);
      if (d < minDist) {
        minDist = d;
        closest = t;
      }
    });

    // حساب العلامة الكيلومترية التقريبية بالكيلومتر
    const kmValue = (minDist * 111.32).toFixed(3);
    // جلب الاسم والسرعة من قاموس الطرق المرجعي إذا لم يكن مسجلاً في المسار
    const dictInfo = getRoadInfoByNumber(closest.roadNum);
    const finalRoadName = closest.roadName || (dictInfo ? dictInfo.roadName : 'غير مسجل في القاموس');
    const finalSpeed = closest.speed || (dictInfo ? dictInfo.speed : '--');

    document.getElementById('resKm').textContent = `KM ${kmValue}`;
    document.getElementById('resRoadNum').textContent = closest.roadNum;
    document.getElementById('resRoadName').textContent = finalRoadName;
    document.getElementById('resRoadSpeed').textContent = `${finalSpeed} كم/س`;
    document.getElementById('coordResultBox').classList.remove('hidden');
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) return alert('المتصفح لا يدعم تحديد الموقع.');
    navigator.geolocation.getCurrentPosition(pos => {
      document.getElementById('latInput').value = pos.coords.latitude.toFixed(6);
      document.getElementById('lngInput').value = pos.coords.longitude.toFixed(6);
      searchByCoords();
    });
  }

  window.addEventListener('DOMContentLoaded', initDefaults);

  return {
    getRoadInfoByNumber,
    addNewTrackAndRedirect,
    toggleTrackVisibility,
    toggleTrackShare,
    deleteTrack,
    renderTracksTable,
    saveRoadDictEntry,
    deleteRoadDictEntry,
    renderRoadDictTable,
    downloadTrackTemplate,
    downloadRoadDictTemplate,
    handleTrackFileUpload,
    uploadRoadDictionary,
    searchByCoords,
    useCurrentLocation
  };
})();
