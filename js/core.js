const AppCore = (() => {
  const STORAGE_KEYS = {
    USERS: 'km_sys_users',
    SESSION: 'km_sys_session',
    POLICY: 'km_sys_session_policy'
  };

  // تهيئة حساب مدير النظام الافتراضي
  function initDefaultAdmin() {
    let users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
    if (!users.some(u => u.role === 'admin')) {
      users.push({
        id: 'admin-1',
        name: 'مدير النظام',
        identifier: 'admin@system.com',
        password: 'admin123',
        role: 'admin',
        createdBy: 'النظام'
      });
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    }
  }

  // التحقق من صلاحية الجلسة (دائمة أو محددة بوقت يضبطه مدير النظام)
  function getActiveSession() {
    const raw = localStorage.getItem(STORAGE_KEYS.SESSION);
    if (!raw) return null;
    const session = JSON.parse(raw);
    const policy = getSessionPolicy();

    if (policy.mode === 'timed' && session.expiresAt && Date.now() > session.expiresAt) {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      alert('انتهت مدة الجلسة المحددة من قبل مدير النظام. يرجى تسجيل الدخول مرة أخرى.');
      return null;
    }
    return session;
  }

  function getSessionPolicy() {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.POLICY) || '{"mode":"permanent","hours":24}');
  }

  function saveSessionPolicy(e) {
    e.preventDefault();
    const current = getActiveSession();
    if (!current || current.role !== 'admin') return alert('هذه الصلاحية لمدير النظام فقط.');

    const mode = document.getElementById('sessionModeSelect').value;
    const hours = parseInt(document.getElementById('sessionHoursInput').value, 10) || 24;
    localStorage.setItem(STORAGE_KEYS.POLICY, JSON.stringify({ mode, hours }));
    alert('تم حفظ إعدادات الجلسة بنجاح.');
    closeModal('sessionModal');
  }

  function toggleSessionHoursInput() {
    const mode = document.getElementById('sessionModeSelect').value;
    document.getElementById('sessionHoursGroup').classList.toggle('hidden', mode !== 'timed');
  }

  // التنقل بين الصفحة الأساسية وصفحة الأعمال + دعم الرابط المباشر ?view=works
  function switchView(viewName) {
    document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.remove('hidden');

    const activeBtn = document.querySelector(`.nav-btn[data-view="${viewName}"]`);
    if (activeBtn) activeBtn.classList.add('active');

    // تحديث الرابط بدون إعادة تحميل الصفحة
    const url = new URL(window.location);
    url.searchParams.set('view', viewName);
    window.history.replaceState({}, '', url);

    if (viewName === 'works' && window.WorksModule) {
      WorksModule.renderWorksTable();
    }
  }

  function toggleTopMenu() {
    document.getElementById('topLeftDropdown').classList.toggle('hidden');
  }

  function openModal(id) {
    document.getElementById('topLeftDropdown').classList.add('hidden');
    document.getElementById(id).classList.remove('hidden');

    if (id === 'tracksManagerModal' && window.LocatorModule) LocatorModule.renderTracksTable();
    if (id === 'roadDictModal' && window.LocatorModule) LocatorModule.renderRoadDictTable();
    if (id === 'usersModal') renderUsersTable();
    if (id === 'sessionModal') {
      const policy = getSessionPolicy();
      document.getElementById('sessionModeSelect').value = policy.mode;
      document.getElementById('sessionHoursInput').value = policy.hours;
      toggleSessionHoursInput();
    }
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  // التبديل بين دخول الموظفين (إيميل) ودخول المراقبين (اسم مستخدم)
  function switchLoginTab(mode) {
    document.getElementById('loginMode').value = mode;
    document.querySelectorAll('.tab-btn').forEach((b, i) => {
      b.classList.toggle('active', (mode === 'staff' && i === 0) || (mode === 'observer' && i === 1));
    });
    const label = document.getElementById('loginIdentifierLabel');
    const input = document.getElementById('loginIdentifier');
    if (mode === 'observer') {
      label.textContent = 'اسم المستخدم (للمراقب)';
      input.placeholder = 'أدخل اسم المستخدم';
    } else {
      label.textContent = 'البريد الإلكتروني (مدير نظام / مهندس)';
      input.placeholder = 'example@domain.com';
    }
  }

  function handleLogin(e) {
    e.preventDefault();
    const mode = document.getElementById('loginMode').value;
    const identifier = document.getElementById('loginIdentifier').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;

    const users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
    const user = users.find(u => {
      const roleMatch = mode === 'observer' ? u.role === 'observer' : (u.role === 'admin' || u.role === 'engineer');
      return roleMatch && u.identifier.toLowerCase() === identifier && u.password === password;
    });

    if (!user) {
      return alert('بيانات الدخول غير صحيحة. تأكد من نوع الحساب والبيانات المدخلة.');
    }

    const policy = getSessionPolicy();
    const sessionData = {
      id: user.id,
      name: user.name,
      role: user.role,
      expiresAt: policy.mode === 'timed' ? Date.now() + (policy.hours * 3600 * 1000) : null
    };

    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(sessionData));
    closeModal('loginModal');
    updateAuthUI();

    // توجيه المراقب مباشرة لصفحة الأعمال عند تسجيل الدخول
    if (user.role === 'observer') {
      switchView('works');
    }
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
    document.getElementById('topLeftDropdown').classList.add('hidden');
    updateAuthUI();
  }

  // إنشاء المستخدمين (المهندسين بواسطة المدير، والمراقبين بواسطة المهندس أو المدير)
  function createUser(e, targetRole) {
    e.preventDefault();
    const current = getActiveSession();
    if (!current) return alert('يجب تسجيل الدخول أولاً.');

    let users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
    let newUser;

    if (targetRole === 'engineer') {
      if (current.role !== 'admin') return alert('فقط مدير النظام يملك صلاحية إضافة مهندسين.');
      newUser = {
        id: 'eng-' + Date.now(),
        name: document.getElementById('engName').value.trim(),
        identifier: document.getElementById('engEmail').value.trim().toLowerCase(),
        password: document.getElementById('engPass').value,
        role: 'engineer',
        createdBy: current.name
      };
    } else {
      if (current.role !== 'admin' && current.role !== 'engineer') {
        return alert('ليس لديك صلاحية إضافة مراقبين.');
      }
      newUser = {
        id: 'obs-' + Date.now(),
        name: document.getElementById('obsDisplayName').value.trim(),
        identifier: document.getElementById('obsUsername').value.trim().toLowerCase(),
        password: document.getElementById('obsPass').value,
        role: 'observer',
        createdBy: current.name
      };
    }

    if (users.some(u => u.identifier === newUser.identifier)) {
      return alert('اسم المستخدم أو البريد الإلكتروني مسجل مسبقاً.');
    }

    users.push(newUser);
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    e.target.reset();
    renderUsersTable();
    alert('تم إنشاء الحساب بنجاح.');
  }

  function deleteUser(userId) {
    const current = getActiveSession();
    if (!current || (current.role !== 'admin' && current.role !== 'engineer')) return;
    let users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
    users = users.filter(u => u.id !== userId && u.id !== 'admin-1');
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    renderUsersTable();
  }

  function renderUsersTable() {
    const users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
    const tbody = document.getElementById('usersTableBody');
    const roleNames = { admin: 'مدير النظام', engineer: 'مهندس', observer: 'مراقب' };

    tbody.innerHTML = users.map(u => `
      <tr>
        <td>${u.name}</td>
        <td>${u.identifier}</td>
        <td><span class="badge">${roleNames[u.role]}</span></td>
        <td>${u.createdBy}</td>
        <td>
          ${u.id !== 'admin-1' ? `<button class="btn btn-danger btn-sm" onclick="AppCore.deleteUser('${u.id}')">حذف</button>` : '—'}
        </td>
      </tr>
    `).join('');
  }

  function updateAuthUI() {
    const session = getActiveSession();
    const roleNames = { admin: 'مدير النظام', engineer: 'مهندس', observer: 'مراقب' };

    document.getElementById('roleBadge').textContent = session ? roleNames[session.role] : 'زائر';
    document.getElementById('authMenuSection').classList.toggle('hidden', !!session);
    document.getElementById('loggedInMenuSection').classList.toggle('hidden', !session);
    document.getElementById('worksAuthWarning').classList.toggle('hidden', !!session);

    if (session) {
      document.getElementById('currentUserName').textContent = session.name;
      document.getElementById('currentUserRoleText').textContent = roleNames[session.role];

      const canManageUsers = session.role === 'admin' || session.role === 'engineer';
      document.getElementById('usersAdminBtn').classList.toggle('hidden', !canManageUsers);
      document.getElementById('addEngineerBox').classList.toggle('hidden', session.role !== 'admin');
      document.getElementById('sessionSettingsBtn').classList.toggle('hidden', session.role !== 'admin');
    }
  }

  function copyObserverLink() {
    const link = document.getElementById('observerDirectLink').textContent;
    navigator.clipboard.writeText(link);
    alert('تم نسخ الرابط المباشر للمراقبين!');
  }

  // تهيئة التطبيق عند التحميل
  window.addEventListener('DOMContentLoaded', () => {
    initDefaultAdmin();
    updateAuthUI();

    const baseUrl = window.location.origin + window.location.pathname;
    document.getElementById('observerDirectLink').textContent = `${baseUrl}?view=works`;

    // التحقق من الرابط المباشر (?view=works)
    const params = new URLSearchParams(window.location.search);
    const requestedView = params.get('view');
    if (requestedView === 'works') {
      switchView('works');
    } else {
      switchView('home');
    }
  });

  return {
    getActiveSession,
    switchView,
    toggleTopMenu,
    openModal,
    closeModal,
    switchLoginTab,
    handleLogin,
    logout,
    createUser,
    deleteUser,
    saveSessionPolicy,
    toggleSessionHoursInput,
    copyObserverLink
  };
})();
