/* ═══════════════════════════════════════════════════════════
   CALLBACKS das bibliotecas do Google
   (definidos antes do carregamento dos scripts externos)
═══════════════════════════════════════════════════════════ */
function gapiLoaded() {
  gapi.load('client', async () => {
    await gapi.client.init({});
    window._gapiReady = true;
    tryInitTokenClient();
  });
}

function gisLoaded() {
  window._gisReady = true;
  tryInitTokenClient();
}

/* ═══════════════════════════════════════════════════════════
   CONFIGURAÇÃO
═══════════════════════════════════════════════════════════ */
const CLIENT_ID   = '282050970541-amrq6ell4n0oofl0eje0nj80118t5h49.apps.googleusercontent.com';
const SCOPES      = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.readonly',
  'openid profile email',
].join(' ');
const TOKEN_KEY   = 'dashboard_token';   // chave no localStorage
const PROFILE_KEY = 'dashboard_profile'; // chave no localStorage

let tokenClient = null;
let emailChart  = null;

/* ═══════════════════════════════════════════════════════════
   PERSISTÊNCIA DE SESSÃO (localStorage)
═══════════════════════════════════════════════════════════ */
function saveSession(tokenResponse, profile) {
  // Guarda o token com prazo de expiração (expires_in em segundos, -60s de margem)
  const expiresAt = Date.now() + (tokenResponse.expires_in - 60) * 1000;
  localStorage.setItem(TOKEN_KEY, JSON.stringify({
    access_token: tokenResponse.access_token,
    token_type:   tokenResponse.token_type,
    expires_at:   expiresAt,
  }));
  if (profile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }
}

function getSavedToken() {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (Date.now() >= data.expires_at) {
      // Token expirado — limpar
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return data;
  } catch { return null; }
}

function getSavedProfile() {
  try { return JSON.parse(localStorage.getItem(PROFILE_KEY)); }
  catch { return null; }
}

function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PROFILE_KEY);
}

/* ─── Inicia o Token Client somente quando ambas as libs estão prontas ─── */
function tryInitTokenClient() {
  if (!window._gapiReady || !window._gisReady) return;

  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: handleTokenResponse,
    error_callback: (err) => {
      console.error('[GIS] error_callback:', err);
      setSignInBtnLoading(false);
      showApiError('Erro ao autenticar: ' + (err.type || JSON.stringify(err)));
    },
  });

  /* Habilitar o botão depois que as libs carregaram */
  document.getElementById('btn-google-signin').disabled = false;

  /* ── Restaurar sessão salva, se existir e ainda for válida ── */
  const savedToken   = getSavedToken();
  const savedProfile = getSavedProfile();

  if (savedToken && savedProfile) {
    console.info('[Session] Sessão salva encontrada. Restaurando…');
    // Injeta o token salvo no cliente GAPI
    gapi.client.setToken(savedToken);
    // Aplica o perfil salvo (nome, foto) sem precisar de nova requisição
    applyUserProfile(savedProfile);
    // Oculta a tela de login e carrega os dados
    hideLoginScreen();
    showLoading('Restaurando sua sessão…');
    loadAllData().then(hideLoading).catch(err => {
      console.error('[Session] Falha ao restaurar:', err);
      clearSession();
      hideLoading();
      location.reload(); // token inválido → volta para o login
    });
  }
}

/* ═══════════════════════════════════════════════════════════
   FLUXO DE AUTENTICAÇÃO
═══════════════════════════════════════════════════════════ */
document.getElementById('btn-google-signin').disabled = true;
document.getElementById('btn-google-signin').addEventListener('click', () => {
  if (!tokenClient) {
    showApiError('As bibliotecas do Google ainda estão carregando. Aguarde e tente novamente.');
    return;
  }
  setSignInBtnLoading(true);
  /*
    Sem prompt especificado → Google mostra o seletor de conta e
    a tela de consentimento se necessário. Garante funcionamento
    tanto na primeira vez quanto em visitas subsequentes.
  */
  tokenClient.requestAccessToken();
});

async function handleTokenResponse(response) {
  if (response.error) {
    console.error('[Token] erro:', response);
    setSignInBtnLoading(false);
    if (response.error !== 'access_denied') {
      showApiError('Não foi possível obter acesso: ' + response.error);
    }
    return;
  }

  /* Token obtido com sucesso — injetar no GAPI antes de qualquer requisição */
  gapi.client.setToken(response);

  /* Buscar perfil para salvar junto com o token */
  let profile = null;
  try {
    const profileRes = await gapi.client.request({
      path: 'https://www.googleapis.com/oauth2/v3/userinfo',
    });
    profile = profileRes.result;
  } catch (e) {
    console.warn('[Profile] erro ao buscar perfil:', e);
  }

  /* Persistir sessão no localStorage */
  saveSession(response, profile);

  showLoading('Conectado! Buscando seus dados…');
  hideLoginScreen();
  if (profile) applyUserProfile(profile);
  await loadAllData();
  hideLoading();
}

/* ═══════════════════════════════════════════════════════════
   CARGA DE DADOS
═══════════════════════════════════════════════════════════ */
async function loadAllData() {
  const errors = [];

  /*
    Perfil já foi aplicado antes de chamar loadAllData (tanto no login
    quanto na restauração de sessão), então não precisamos buscá-lo novamente.
  */

  /* Gmail e Calendar em paralelo */
  const [gmailRes, calRes] = await Promise.allSettled([
    loadGmailData(),
    loadCalendarData(),
  ]);

  if (gmailRes.status === 'rejected') {
    errors.push('Gmail: ' + (gmailRes.reason?.result?.error?.message || gmailRes.reason?.message || 'erro'));
    renderEmailFallback();
  }
  if (calRes.status === 'rejected') {
    errors.push('Calendar: ' + (calRes.reason?.result?.error?.message || calRes.reason?.message || 'erro'));
    renderCalendarFallback();
  }

  if (errors.length > 0) {
    showApiError('Erro ao carregar: ' + errors.join(' · '));
  }

  const now = new Date();
  document.getElementById('footer-text').textContent =
    `Atualizado às ${pad(now.getHours())}:${pad(now.getMinutes())} · Dashboard v0.2 · Dados reais via Google APIs 🚀`;
}

/* ═══════════════════════════════════════════════════════════
   GMAIL
═══════════════════════════════════════════════════════════ */
async function loadGmailData() {
  showLoading('Carregando e-mails não lidos…');

  /*
    BUG ANTERIOR: messages.list com maxResults:1 retorna resultSizeEstimate
    completamente impreciso (geralmente 0 ou 1).

    CORREÇÃO: usar o endpoint de Labels — GET /labels/INBOX — que devolve
    o campo `messagesUnread` com o valor EXATO e com apenas 1 requisição.
  */
  const labelRes = await gapi.client.request({
    path: 'https://gmail.googleapis.com/gmail/v1/users/me/labels/INBOX',
  });
  const unreadCount = labelRes.result.messagesUnread ?? 0;

  /* Estimativa de leitura: ~1 min por e-mail */
  const readMin   = Math.max(1, unreadCount);
  const readLabel = readMin >= 60 ? minsToHM(readMin) : `~${readMin} min`;

  animNum('email-count', unreadCount);
  document.getElementById('email-meta').textContent =
    unreadCount === 0
      ? 'Nenhum e-mail pendente 🎉'
      : `${unreadCount} e-mail${unreadCount !== 1 ? 's' : ''} não lido${unreadCount !== 1 ? 's' : ''} na caixa`;
  document.getElementById('email-est').textContent = readLabel;

  /* Volume da semana para o gráfico */
  const weekData = await loadWeekVolume();
  renderEmailChart(weekData);
}

async function loadWeekVolume() {
  const DAY_NAMES = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
  const labels = [], data = [];
  const now = new Date();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const after  = new Date(d); after.setHours(0,0,0,0);
    const before = new Date(d); before.setHours(23,59,59,999);

    try {
      /*
        maxResults:500 (máximo da API) torna resultSizeEstimate muito mais
        preciso para dias com até ~500 mensagens. Para caixas com volume
        muito alto pode ainda ser estimado, mas já é bem mais confiável.
      */
      const r = await gapi.client.request({
        path: 'https://gmail.googleapis.com/gmail/v1/users/me/messages',
        params: {
          q: `in:inbox after:${Math.floor(after/1000)} before:${Math.floor(before/1000)}`,
          maxResults: 500,
        },
      });
      /*
        Se a lista veio com menos de 500 itens, usamos o tamanho real da lista
        (mais preciso que resultSizeEstimate). Se veio com 500, usamos a estimativa.
      */
      const items = r.result.messages || [];
      data.push(items.length < 500 ? items.length : (r.result.resultSizeEstimate ?? items.length));
    } catch { data.push(0); }

    labels.push(i === 0 ? `${DAY_NAMES[d.getDay()]} ◀` : DAY_NAMES[d.getDay()]);
  }
  return { labels, data };
}

function renderEmailFallback() {
  document.getElementById('email-count').textContent = '?';
  document.getElementById('email-meta').textContent = 'Não foi possível carregar';
  document.getElementById('email-est').textContent = '—';
  renderEmailChart({ labels:['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'], data:[0,0,0,0,0,0,0] });
}

/* ═══════════════════════════════════════════════════════════
   GOOGLE CALENDAR
═══════════════════════════════════════════════════════════ */
async function loadCalendarData() {
  showLoading('Carregando agenda de hoje…');

  const now      = new Date();
  const startDay = new Date(now); startDay.setHours(0,0,0,0);
  const endDay   = new Date(now); endDay.setHours(23,59,59,999);

  const res = await gapi.client.request({
    path: 'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    params: {
      timeMin:      startDay.toISOString(),
      timeMax:      endDay.toISOString(),
      singleEvents: true,
      orderBy:      'startTime',
      maxResults:   50,
    },
  });

  const events = (res.result.items || []).filter(e => e.status !== 'cancelled');
  let totalMin  = 0;
  let nextEvent = null;

  events.forEach(ev => {
    const s = new Date(ev.start?.dateTime || ev.start?.date);
    const e = new Date(ev.end?.dateTime   || ev.end?.date);
    const dur = Math.round((e - s) / 60000);
    if (dur > 0) totalMin += dur;
    if (!nextEvent && s > now) nextEvent = ev;
  });

  animNum('meet-count', events.length);
  document.getElementById('meet-total').textContent = totalMin > 0 ? minsToHM(totalMin) : '0 min';

  if (events.length === 0) {
    document.getElementById('meet-meta').textContent = 'Nenhuma reunião hoje 🎉';
  } else if (nextEvent) {
    const s = new Date(nextEvent.start?.dateTime || nextEvent.start?.date);
    document.getElementById('meet-meta').textContent =
      `Próxima às ${pad(s.getHours())}:${pad(s.getMinutes())} — ${nextEvent.summary || 'Sem título'}`;
    const link = nextEvent.hangoutLink || nextEvent.htmlLink || 'https://calendar.google.com';
    const btn  = document.getElementById('btn-next-meet');
    btn.onclick = () => window.open(link, '_blank', 'noopener');
    btn.style.cursor = 'pointer';
  } else {
    document.getElementById('meet-meta').textContent = 'Todas as reuniões já ocorreram';
  }

  renderAgenda(events, now);
}

function renderCalendarFallback() {
  document.getElementById('meet-count').textContent = '?';
  document.getElementById('meet-meta').textContent = 'Não foi possível carregar';
  document.getElementById('meet-total').textContent = '—';
  document.getElementById('agenda-list').innerHTML =
    '<div class="agenda-empty">⚠️ Não foi possível carregar a agenda.</div>';
}

function renderAgenda(events, now) {
  const list = document.getElementById('agenda-list');
  list.innerHTML = '';

  if (events.length === 0) {
    list.innerHTML = '<div class="agenda-empty">🎉 Nenhum evento agendado para hoje!</div>';
    return;
  }

  const nextIdx = events.findIndex(ev => {
    const s = new Date(ev.start?.dateTime || ev.start?.date);
    return s > now;
  });

  events.forEach((ev, i) => {
    const start  = new Date(ev.start?.dateTime || ev.start?.date);
    const end    = new Date(ev.end?.dateTime   || ev.end?.date);
    const dur    = Math.round((end - start) / 60000);
    const allDay = !ev.start?.dateTime;
    const isNext = i === nextIdx;

    const timeStr = allDay ? 'Dia todo' : `${pad(start.getHours())}:${pad(start.getMinutes())}`;
    const durStr  = allDay ? '' : (dur >= 60 ? `⏱ ${minsToHM(dur)}` : `⏱ ${dur} min`);

    const el = document.createElement('div');
    el.className = 'agenda-item' + (isNext ? ' agenda-item--next' : '');
    el.setAttribute('role', 'listitem');
    el.innerHTML = `
      <span class="agenda-icon" aria-hidden="true">📅</span>
      <span class="agenda-time">${timeStr}</span>
      <div class="agenda-info">
        <p class="agenda-title">${esc(ev.summary || 'Sem título')}</p>
        ${durStr ? `<span class="agenda-dur">${durStr}</span>` : ''}
      </div>
      ${isNext ? '<span class="agenda-badge">Próxima</span>' : ''}
    `;
    if (ev.htmlLink) {
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => window.open(ev.htmlLink, '_blank', 'noopener'));
    }
    list.appendChild(el);
  });
}

/* ═══════════════════════════════════════════════════════════
   CHART
═══════════════════════════════════════════════════════════ */
function renderEmailChart({ labels, data }) {
  const max = Math.max(...data, 1);
  const ctx = document.getElementById('emailChart').getContext('2d');

  const gPurple = ctx.createLinearGradient(0,0,0,220);
  gPurple.addColorStop(0,'rgba(123,29,79,0.80)');
  gPurple.addColorStop(1,'rgba(123,29,79,0.15)');

  const gGreen = ctx.createLinearGradient(0,0,0,220);
  gGreen.addColorStop(0,'rgba(20,83,45,0.90)');
  gGreen.addColorStop(1,'rgba(20,83,45,0.20)');

  const bg      = data.map((_,i) => i===data.length-1 ? gGreen : gPurple);
  const hover   = data.map((_,i) => i===data.length-1 ? 'rgba(22,101,52,1)' : 'rgba(155,45,106,.9)');
  const borders = data.map((_,i) => i===data.length-1 ? 'rgba(22,101,52,1)' : 'rgba(123,29,79,.8)');

  if (emailChart) emailChart.destroy();

  emailChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Emails recebidos',
        data,
        backgroundColor: bg,
        hoverBackgroundColor: hover,
        borderColor: borders,
        borderWidth: 1,
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(255,252,254,.97)',
          borderColor: 'rgba(123,29,79,.25)', borderWidth: 1,
          titleColor: '#180d13', bodyColor: '#6b7280',
          padding: 12, cornerRadius: 10,
          callbacks: {
            label: c => ` ${c.parsed.y} emails recebidos`,
          }
        }
      },
      scales: {
        x: {
          grid: { display: false }, border: { display: false },
          ticks: { color: '#6b7280', font: { family: 'Inter', size: 12 } }
        },
        y: {
          min: 0, max: Math.ceil(max * 1.25),
          grid: { color: 'rgba(0,0,0,.07)' },
          border: { display: false, dash: [4,4] },
          ticks: { color: '#6b7280', font: { family: 'Inter', size: 11 }, stepSize: Math.ceil(max/4) }
        }
      },
      animation: { duration: 900, easing: 'easeOutQuart' }
    }
  });
}

/* ═══════════════════════════════════════════════════════════
   PERFIL DO USUÁRIO
═══════════════════════════════════════════════════════════ */
function applyUserProfile(profile) {
  const firstName = (profile.given_name || profile.name || 'você').split(' ')[0];
  document.getElementById('hero-eyebrow').textContent = `${greeting()}, ${firstName}`;
  document.getElementById('chip-name').textContent = firstName;

  const chip = document.getElementById('user-chip');
  chip.classList.add('visible');
  chip.addEventListener('click', handleSignOut);

  if (profile.picture) {
    const img = document.getElementById('chip-avatar');
    img.src = profile.picture;
    img.style.display = 'block';
    document.getElementById('chip-initial').style.display = 'none';
  } else {
    document.getElementById('chip-initial').textContent = firstName[0].toUpperCase();
  }
}

function handleSignOut() {
  /* Revogar token no servidor do Google */
  const token = gapi.client.getToken();
  if (token) {
    google.accounts.oauth2.revoke(token.access_token, () => {});
    gapi.client.setToken(null);
  }
  /* Limpar sessão salva e desabilitar auto-select */
  clearSession();
  google.accounts.id.disableAutoSelect();
  location.reload();
}

/* ═══════════════════════════════════════════════════════════
   HELPERS DE UI
═══════════════════════════════════════════════════════════ */
function showLoading(msg) {
  const ov = document.getElementById('loading-overlay');
  ov.classList.add('active');
  if (msg) document.getElementById('loading-text').textContent = msg;
}
function hideLoading() {
  document.getElementById('loading-overlay').classList.remove('active');
}
function hideLoginScreen() {
  const s = document.getElementById('login-screen');
  s.classList.add('hiding');
  setTimeout(() => s.remove(), 400);
}
function showApiError(msg) {
  const el = document.getElementById('api-error');
  document.getElementById('api-error-msg').textContent = msg;
  el.classList.add('visible');
}
function setSignInBtnLoading(state) {
  document.getElementById('btn-google-signin').classList.toggle('loading', state);
}

/* ═══════════════════════════════════════════════════════════
   UTILITÁRIOS
═══════════════════════════════════════════════════════════ */
function pad(n) { return String(n).padStart(2,'0'); }

function minsToHM(min) {
  const h = Math.floor(min/60), m = min%60;
  if (h===0) return `${m}min`;
  if (m===0) return `${h}h`;
  return `${h}h${pad(m)}`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return '☀️ \u00a0Bom dia';
  if (h < 18) return '🌤️ \u00a0Boa tarde';
  return '🌙 \u00a0Boa noite';
}

function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function animNum(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  const dur = 800, t0 = performance.now();
  function step(ts) {
    const p = Math.min((ts-t0)/dur, 1);
    const e = 1 - Math.pow(1-p, 3);
    el.textContent = Math.round(target * e);
    if (p < 1) requestAnimationFrame(step);
    else el.textContent = target;
  }
  requestAnimationFrame(step);
}

/* ─── Inicializar data na topbar e gráfico placeholder ─── */
(function init() {
  const now    = new Date();
  const DAYS   = ['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
  const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
  const el = document.getElementById('topbar-date');
  el.textContent = `${DAYS[now.getDay()]}, ${now.getDate()} de ${MONTHS[now.getMonth()]} de ${now.getFullYear()}`;
  el.setAttribute('datetime', now.toISOString().split('T')[0]);

  /* Gráfico vazio enquanto aguarda login */
  renderEmailChart({ labels:['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'], data:[0,0,0,0,0,0,0] });
})();
