const WorksModule = (() => {
  const WORKS_KEY = 'km_sys_works';

  function autoFillRoadInfo() {
    const roadNum = document.getElementById('workRoadNum').value.trim();
    const info = LocatorModule.getRoadInfoByNumber(roadNum);
    document.getElementById('workRoadName').value = info ? info.roadName : '';
  }

  function submitWork(e) {
    e.preventDefault();
    const session = AppCore.getActiveSession();
    if (!session) {
      AppCore.openModal('loginModal');
      return alert('يرجى تسجيل الدخول كمراقب أو مهندس أولاً لإضافة عمل.');
    }

    const roadNum = document.getElementById('workRoadNum').value.trim();
    const info = LocatorModule.getRoadInfoByNumber(roadNum);
    const roadName = document.getElementById('workRoadName').value.trim() || (info ? info.roadName : 'غير محدد');
    const km = document.getElementById('workKm').value.trim();
    const type = document.getElementById('workType').value.trim();

    const works = JSON.parse(localStorage.getItem(WORKS_KEY) || '[]');
    works.unshift({
      id: 'wrk-' + Date.now(),
      roadNum,
      roadName,
      km,
      type,
      author: session.name,
      date: new Date().toLocaleString('ar-SA')
    });

    localStorage.setItem(WORKS_KEY, JSON.stringify(works));
    e.target.reset();
    renderWorksTable();
    alert('تم تسجيل العمل بنجاح!');
  }

  function renderWorksTable() {
    const works = JSON.parse(localStorage.getItem(WORKS_KEY) || '[]');
    const tbody = document.getElementById('worksTableBody');
    if (!tbody) return;

    tbody.innerHTML = works.map(w => `
      <tr>
        <td>${w.roadNum}</td>
        <td>${w.roadName}</td>
        <td>${w.km}</td>
        <td>${w.type}</td>
        <td>${w.author}</td>
        <td>${w.date}</td>
      </tr>
    `).join('');
  }

  window.addEventListener('DOMContentLoaded', renderWorksTable);

  return {
    autoFillRoadInfo,
    submitWork,
    renderWorksTable
  };
})();
