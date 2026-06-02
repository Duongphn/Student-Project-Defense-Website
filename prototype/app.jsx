/* global React, ReactDOM, Shell, Landing, CreateProject, Dashboard, Analysis, QA,
   SESSION_TYPES, getModeTheme, TweaksPanel, TweakSection, TweakRadio, useTweaks */
const { createElement: h, useState } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "modeTheme": "distinct",
  "dashboardLayout": "unified",
  "typePicker": "cards"
}/*EDITMODE-END*/;

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const distinct = t.modeTheme === 'distinct';

  const [page, setPage] = useState('landing');
  const [pendingType, setPendingType] = useState(null); // pre-selected type when entering create
  const [project, setProject] = useState(null); // project being viewed in analysis/qa

  const go = (p) => setPage(p);

  const openProject = (p) => { setProject(p); setPage('analysis'); };

  // when create wizard finishes, drop the user into the dashboard
  const finishCreate = () => { setPendingType(null); setPage('dashboard'); };

  let screen;
  if (page === 'landing') {
    screen = h(Landing, { distinct, onNavigate: go, onPickType: (tid) => { setPendingType(tid); setPage('create'); } });
  } else if (page === 'create') {
    screen = h(CreateProject, { initialType: pendingType, distinct, typePicker: t.typePicker, onDone: finishCreate, onCancel: () => setPage('dashboard') });
  } else if (page === 'dashboard') {
    screen = h(Dashboard, { distinct, dashboardLayout: t.dashboardLayout, onOpen: openProject, onNew: () => { setPendingType(null); setPage('create'); } });
  } else if (page === 'analysis' && project) {
    screen = h(Analysis, { project, distinct, onBack: () => setPage('dashboard'), onQA: (p) => { setProject(p); setPage('qa'); } });
  } else if (page === 'qa' && project) {
    screen = h(QA, { project, distinct, onBack: () => setPage('analysis') });
  } else {
    screen = h(Dashboard, { distinct, dashboardLayout: t.dashboardLayout, onOpen: openProject, onNew: () => setPage('create') });
  }

  // QA owns its own full-height layout; render it without the standard <main> padding wrapper but keep the Shell header
  return h(
    React.Fragment,
    null,
    h(Shell, { page: page === 'analysis' || page === 'qa' ? 'dashboard' : page, onNavigate: go }, screen),
    h(
      TweaksPanel,
      { title: 'Tweaks' },
      h(TweakSection, { label: 'Phối màu theo chế độ' }),
      h(TweakRadio, {
        label: 'Accent', value: t.modeTheme,
        options: [{ value: 'unified', label: 'Gộp' }, { value: 'distinct', label: 'Tách màu' }],
        onChange: (v) => setTweak('modeTheme', v),
      }),
      h(TweakSection, { label: 'Bố cục Dashboard' }),
      h(TweakRadio, {
        label: 'Danh sách', value: t.dashboardLayout,
        options: [{ value: 'unified', label: 'Gộp chung' }, { value: 'grouped', label: 'Tách loại' }],
        onChange: (v) => setTweak('dashboardLayout', v),
      }),
      h(TweakSection, { label: 'Kiểu chọn loại buổi' }),
      h(TweakRadio, {
        label: 'Bước 1', value: t.typePicker,
        options: [{ value: 'cards', label: 'Thẻ lớn' }, { value: 'segmented', label: 'Thanh' }],
        onChange: (v) => setTweak('typePicker', v),
      })
    )
  );
}

function boot() {
  if (!window.Shell || !window.Landing || !window.useTweaks || !window.QA) return setTimeout(boot, 40);
  ReactDOM.createRoot(document.getElementById('root')).render(h(App));
}
boot();
