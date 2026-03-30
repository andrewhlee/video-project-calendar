/* ══════════════════════════════════════
   DATA
══════════════════════════════════════ */
const STATUS = {
  planning:   { label: 'Planning',       color: '#6c8ef5', pill: 'rgba(108,142,245,.18)', text: '#6c8ef5' },
  production: { label: 'In Production',  color: '#fbbf24', pill: 'rgba(251,191,36,.18)',  text: '#fbbf24' },
  post:       { label: 'Post-Production',color: '#a78bfa', pill: 'rgba(167,139,250,.18)', text: '#a78bfa' },
  complete:   { label: 'Complete',        color: '#34d399', pill: 'rgba(52,211,153,.18)',  text: '#34d399' },
};

let projects = JSON.parse(localStorage.getItem('pp_projects') || '[]');
let editId = null;
let currentFilter = 'all';
let currentView = 'cards';
let peopleTags = [];
let gearTags = [];

function save() { localStorage.setItem('pp_projects', JSON.stringify(projects)); }

/* ══════════════════════════════════════
   RENDER
══════════════════════════════════════ */
function renderAll() {
  const q = document.getElementById('search').value.toLowerCase();
  const filtered = projects.filter(p => {
    const matchFilter = currentFilter === 'all' || p.status === currentFilter;
    const matchSearch = !q || [p.title, p.concept, p.purpose, p.platform, ...(p.people||[]), ...(p.gear||[])].join(' ').toLowerCase().includes(q);
    return matchFilter && matchSearch;
  });

  if (currentView === 'timeline') { renderTimeline(filtered); return; }

  const container = document.getElementById('cards-view');
  const isList = currentView === 'list';

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
      <h3>No projects yet</h3><p>Hit the + button to add your first project</p></div>`;
    return;
  }

  // Group by status in a meaningful order
  const ORDER = ['production','planning','post','complete'];
  let html = '';
  for (const s of ORDER) {
    const group = filtered.filter(p => p.status === s);
    if (!group.length) continue;
    html += `<div class="status-section">
      <div class="section-header">
        <h2 style="color:${STATUS[s].text}">${STATUS[s].label}</h2>
        <span class="count-badge">${group.length}</span>
      </div>
      <div class="card-grid${isList ? ' list-view' : ''}">
        ${group.map(cardHTML).join('')}
      </div>
    </div>`;
  }
  container.innerHTML = html;
}

function cardHTML(p) {
  const s = STATUS[p.status];
  const today = new Date(); today.setHours(0,0,0,0);
  let dueClass = '', dueLabel = '';
  if (p.due) {
    const d = new Date(p.due + 'T00:00:00');
    const diff = Math.round((d - today) / 86400000);
    dueLabel = formatDate(p.due);
    if (diff < 0) dueClass = 'overdue';
    else if (diff <= 7) dueClass = 'soon';
  }

  const peopleTags = (p.people||[]).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  const gearTags   = (p.gear||[]).slice(0,3).map(t => `<span class="tag">${esc(t)}</span>`).join('');
  const moreGear   = (p.gear||[]).length > 3 ? `<span class="tag">+${(p.gear.length-3)} more</span>` : '';

  return `<div class="card" style="--status-color:${s.color}" onclick="openDetail('${p.id}')">
    <div class="card-top">
      <div class="card-title">${esc(p.title)}</div>
      <span class="status-pill" style="--pill-bg:${s.pill};--pill-color:${s.text}">${s.label}</span>
    </div>
    ${p.concept ? `<div class="card-concept">${esc(p.concept)}</div>` : ''}
    <div class="card-meta" style="margin-top:.6rem">
      ${p.platform ? `<span class="meta-item"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2a10 10 0 010 12M8 2a10 10 0 000 12"/></svg>${esc(p.platform)}</span>` : ''}
      ${p.start ? `<span class="meta-item"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="12" height="11" rx="1.5"/><line x1="5" y1="2" x2="5" y2="4"/><line x1="11" y1="2" x2="11" y2="4"/><line x1="2" y1="7" x2="14" y2="7"/></svg>${formatDate(p.start)}</span>` : ''}
    </div>
    ${peopleTags || gearTags ? `<div class="card-tags">${peopleTags}${gearTags}${moreGear}</div>` : ''}
    <div class="card-footer">
      <span class="due-date ${dueClass}">
        ${p.due ? `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><polyline points="8 5 8 8 10.5 10"/></svg> Due ${dueLabel}` : '<span style="color:var(--border)">No due date</span>'}
      </span>
      <div class="card-actions">
        <button class="icon-btn" title="Edit" onclick="event.stopPropagation();openModal('${p.id}')">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 2l3 3-8 8H3v-3l8-8z"/></svg>
        </button>
        <button class="icon-btn danger" title="Delete" onclick="event.stopPropagation();deleteProject('${p.id}')">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><polyline points="3 4 13 4"/><path d="M6 4V2h4v2"/><path d="M5 4l.5 9h5L11 4"/></svg>
        </button>
      </div>
    </div>
  </div>`;
}

/* ── Timeline ── */
function renderTimeline(filtered) {
  const tv = document.getElementById('timeline-view');
  const trows = document.getElementById('tl-rows');
  const tmonths = document.getElementById('tl-months');

  if (!filtered.length) {
    trows.innerHTML = `<div class="empty-state"><p>No projects to display on the timeline.</p></div>`;
    tmonths.innerHTML = '';
    return;
  }

  // determine range
  const today = new Date();
  const withDates = filtered.filter(p => p.start || p.due);
  let minDate = new Date(today); minDate.setDate(1);
  let maxDate = new Date(today); maxDate.setMonth(maxDate.getMonth() + 3);

  withDates.forEach(p => {
    if (p.start) { const d = new Date(p.start+'T00:00:00'); if (d < minDate) minDate = d; }
    if (p.due)   { const d = new Date(p.due+'T00:00:00');   if (d > maxDate) maxDate = d; }
  });
  minDate.setDate(1);
  maxDate.setMonth(maxDate.getMonth()+1); maxDate.setDate(0);

  const totalDays = Math.max((maxDate - minDate) / 86400000, 30);

  // months header
  const months = []; let d = new Date(minDate);
  while (d <= maxDate) {
    months.push({ label: d.toLocaleString('default',{month:'short', year:'2-digit'}), date: new Date(d) });
    d.setMonth(d.getMonth()+1);
  }
  tmonths.innerHTML = months.map(m => {
    const pct = ((m.date - minDate) / (maxDate - minDate) * 100).toFixed(1);
    return `<div class="tmonth" style="left:${pct}%">${m.label}</div>`;
  }).join('');

  // today line position
  const todayPct = Math.max(0, Math.min(100, (today - minDate) / (maxDate - minDate) * 100));

  trows.innerHTML = filtered.map(p => {
    const s = STATUS[p.status];
    if (!p.start && !p.due) {
      return `<div class="timeline-row">
        <div class="tl-label" title="${esc(p.title)}">${esc(p.title)}</div>
        <div class="tl-track"><div class="today-line" style="left:${todayPct}%"></div><span style="position:absolute;left:.5rem;top:50%;transform:translateY(-50%);font-size:.7rem;color:var(--muted)">No dates set</span></div>
      </div>`;
    }
    const start = p.start ? new Date(p.start+'T00:00:00') : new Date(p.due+'T00:00:00');
    const end   = p.due   ? new Date(p.due+'T00:00:00')   : new Date(p.start+'T00:00:00');
    const leftPct  = Math.max(0, (start - minDate) / (maxDate - minDate) * 100);
    const rightPct = Math.min(100, (end   - minDate) / (maxDate - minDate) * 100);
    const widthPct = Math.max(rightPct - leftPct, .5);

    return `<div class="timeline-row">
      <div class="tl-label" title="${esc(p.title)}">${esc(p.title)}</div>
      <div class="tl-track">
        <div class="today-line" style="left:${todayPct}%"></div>
        <div class="tl-bar" style="left:${leftPct}%;width:${widthPct}%;background:${s.color};color:#fff"
             onclick="openDetail('${p.id}')" title="${esc(p.title)}">
          ${widthPct > 8 ? esc(p.title) : ''}
        </div>
      </div>
    </div>`;
  }).join('');
}

/* ══════════════════════════════════════
   MODAL — EDIT / ADD
══════════════════════════════════════ */
function openModal(id) {
  editId = id || null;
  peopleTags = [];
  gearTags   = [];

  const p = id ? projects.find(x => x.id === id) : null;
  document.getElementById('modal-title').textContent = p ? 'Edit Project' : 'New Project';

  document.getElementById('f-title').value    = p?.title    || '';
  document.getElementById('f-concept').value  = p?.concept  || '';
  document.getElementById('f-purpose').value  = p?.purpose  || '';
  document.getElementById('f-status').value   = p?.status   || 'planning';
  document.getElementById('f-platform').value = p?.platform || '';
  document.getElementById('f-start').value    = p?.start    || '';
  document.getElementById('f-due').value      = p?.due      || '';
  document.getElementById('f-notes').value    = p?.notes    || '';

  if (p?.people) { p.people.forEach(t => addTag('people', t)); }
  if (p?.gear)   { p.gear.forEach(t => addTag('gear', t)); }

  document.getElementById('edit-overlay').classList.add('open');
  document.getElementById('f-title').focus();
}

function saveProject(e) {
  e.preventDefault();
  const p = {
    id:       editId || Date.now().toString(36) + Math.random().toString(36).slice(2),
    title:    document.getElementById('f-title').value.trim(),
    concept:  document.getElementById('f-concept').value.trim(),
    purpose:  document.getElementById('f-purpose').value.trim(),
    status:   document.getElementById('f-status').value,
    platform: document.getElementById('f-platform').value.trim(),
    start:    document.getElementById('f-start').value,
    due:      document.getElementById('f-due').value,
    notes:    document.getElementById('f-notes').value.trim(),
    people:   [...peopleTags],
    gear:     [...gearTags],
    updated:  Date.now(),
  };
  if (editId) {
    const i = projects.findIndex(x => x.id === editId);
    projects[i] = p;
  } else {
    projects.unshift(p);
  }
  save();
  closeModal('edit-overlay');
  renderAll();
}

function deleteProject(id) {
  if (!confirm('Delete this project?')) return;
  projects = projects.filter(p => p.id !== id);
  save();
  renderAll();
}

/* ══════════════════════════════════════
   DETAIL MODAL
══════════════════════════════════════ */
function openDetail(id) {
  const p = projects.find(x => x.id === id);
  if (!p) return;
  const s = STATUS[p.status];

  const row = (label, val) => val ? `<div class="detail-pill"><div class="dp-label">${label}</div><div class="dp-val">${esc(val)}</div></div>` : '';

  document.getElementById('detail-content').innerHTML = `
    <div class="modal-header">
      <h2>${esc(p.title)}</h2>
      <div style="display:flex;gap:.5rem;align-items:center">
        <button class="icon-btn" title="Edit" onclick="closeModal('detail-overlay');openModal('${p.id}')">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 2l3 3-8 8H3v-3l8-8z"/></svg>
        </button>
        <button class="modal-close" onclick="closeModal('detail-overlay')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    </div>

    <div style="margin-bottom:1rem">
      <span class="status-pill" style="--pill-bg:${s.pill};--pill-color:${s.text}">${s.label}</span>
    </div>

    ${p.concept ? `<div class="detail-section"><h4>Video Concept</h4><p>${esc(p.concept)}</p></div>` : ''}
    ${p.purpose ? `<div class="detail-section"><h4>Purpose</h4><p>${esc(p.purpose)}</p></div>` : ''}

    <div class="detail-grid" style="margin-bottom:1.25rem">
      ${row('Platform / Distribution', p.platform)}
      ${row('Start Date', p.start ? formatDate(p.start) : '')}
      ${row('Due Date', p.due ? formatDate(p.due) : '')}
    </div>

    ${(p.people||[]).length ? `<div class="detail-section"><h4>People Needed</h4>
      <div class="card-tags">${p.people.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div></div>` : ''}

    ${(p.gear||[]).length ? `<div class="detail-section"><h4>Gear Needed</h4>
      <div class="card-tags">${p.gear.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div></div>` : ''}

    ${p.notes ? `<div class="detail-section"><h4>Notes</h4><p>${esc(p.notes)}</p></div>` : ''}
  `;
  document.getElementById('detail-overlay').classList.add('open');
}

/* ══════════════════════════════════════
   TAG INPUT
══════════════════════════════════════ */
function handleTagKey(e, type) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = e.target.value.trim().replace(/,$/, '');
    if (val) { addTag(type, val); e.target.value = ''; }
  } else if (e.key === 'Backspace' && !e.target.value) {
    const arr = type === 'people' ? peopleTags : gearTags;
    if (arr.length) { arr.pop(); renderTags(type); }
  }
}

function addTag(type, val) {
  const arr = type === 'people' ? peopleTags : gearTags;
  if (val && !arr.includes(val)) { arr.push(val); renderTags(type); }
}

function removeTag(type, val) {
  if (type === 'people') peopleTags = peopleTags.filter(t => t !== val);
  else gearTags = gearTags.filter(t => t !== val);
  renderTags(type);
}

function renderTags(type) {
  const arr  = type === 'people' ? peopleTags : gearTags;
  const wrap = document.getElementById(`${type}-wrap`);
  const input = wrap.querySelector('input');
  wrap.innerHTML = '';
  arr.forEach(t => {
    const span = document.createElement('span');
    span.className = 'tag';
    span.innerHTML = `${esc(t)}<button type="button" onclick="removeTag('${type}','${esc(t)}')" title="Remove">×</button>`;
    wrap.appendChild(span);
  });
  wrap.appendChild(input);
  input.focus();
}

/* ══════════════════════════════════════
   UI HELPERS
══════════════════════════════════════ */
function setView(v) {
  currentView = v;
  ['cards','list','timeline'].forEach(id => {
    document.getElementById(`btn-${id}`)?.classList.toggle('active', id === v);
  });
  document.getElementById('cards-view').style.display  = v !== 'timeline' ? '' : 'none';
  document.getElementById('timeline-view').style.display = v === 'timeline' ? '' : 'none';
  renderAll();
}

function setFilter(btn) {
  currentFilter = btn.dataset.filter;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderAll();
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function overlayClick(e, id) {
  if (e.target.id === id) closeModal(id);
}

function formatDate(d) {
  if (!d) return '';
  const [y,m,day] = d.split('-');
  return new Date(+y,+m-1,+day).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}

function esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* keyboard shortcuts */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal('edit-overlay');
    closeModal('detail-overlay');
  }
  if (e.key === 'n' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)) {
    openModal();
  }
});

/* ── Init ── */
renderAll();
