/* ==========================================================================
   Ambrosia Booking UI/UX Redesign — Interactive State & Screen Engine
   Pure Vanilla ES6 JavaScript · Shared Live State Across Flow 1 & Flow 2
   ========================================================================== */

const SPECIALTIES = [
  { id: 'general-practice', label: 'General Practice', img: '../assets/images/bk1.png', icon: '🩺' },
  { id: 'cardiology', label: 'Cardiology', img: '../assets/images/bk2.png', icon: '❤️' },
  { id: 'obstetrics-gynaecology', label: 'OB-GYN', img: '../assets/images/bk3.png', icon: '🤰' },
  { id: 'dermatology', label: 'Dermatology', img: '../assets/images/bk4.png', icon: '✨' },
  { id: 'pediatrics', label: 'Pediatrics', img: '../assets/images/bk5.png', icon: '👶' },
  { id: 'mental-health', label: 'Mental Health', img: '../assets/images/bk6.png', icon: '🧠' },
  { id: 'food-nutritionist', label: 'Nutritionist', img: '../assets/images/bk7.png', icon: '🥗' },
  { id: 'neurology', label: 'Neurology', img: '../assets/images/bk8.png', icon: '⚡' },
  { id: 'fitness-coach', label: 'Fitness Coach', img: '../assets/images/bk9.png', icon: '🏃' },
  { id: 'veterinary', label: 'Veterinary', img: '../assets/images/bk10.png', icon: '🐾' },
];

const PROVIDERS = [
  {
    id: 'prov_1',
    name: 'Dr. Chidi Okafor',
    initials: 'CO',
    jobTitle: 'Consultant Cardiologist',
    specialty: 'Cardiology',
    experience: '12 yrs experience',
    location: 'Lagos · Online & In-Person',
    price: 45,
    currency: 'USD',
    tier: 'Platinum',
    stars: 4,
    rating: '4.9',
    confirmationType: 'MANUAL',
    about: 'Board-certified interventional cardiologist specializing in preventive heart care, hypertension, and chest pain diagnostics.',
  },
  {
    id: 'prov_2',
    name: 'Dr. Amina Bello',
    initials: 'AB',
    jobTitle: 'Family Medicine Specialist',
    specialty: 'General Practice',
    experience: '8 yrs experience',
    location: 'Abuja · Online & In-Person',
    price: 25,
    currency: 'USD',
    tier: 'Gold',
    stars: 3,
    rating: '4.8',
    confirmationType: 'AUTOMATIC',
    about: 'Holistic primary care physician focused on chronic disease management, wellness checkups, and family health.',
  },
  {
    id: 'prov_3',
    name: 'Dr. Tunde Adeyemi',
    initials: 'TA',
    jobTitle: 'Senior Clinical Psychologist',
    specialty: 'Mental Health',
    experience: '10 yrs experience',
    location: 'Lagos · Online Video',
    price: 35,
    currency: 'USD',
    tier: 'Gold',
    stars: 3,
    rating: '4.9',
    confirmationType: 'AUTOMATIC',
    about: 'Cognitive behavioral therapist helping patients navigate anxiety, burnout, sleep disorders, and emotional resilience.',
  },
  {
    id: 'prov_4',
    name: 'Dr. Ngozi Eze',
    initials: 'NE',
    jobTitle: 'Consultant Pediatrician',
    specialty: 'Pediatrics',
    experience: '9 yrs experience',
    location: 'Port Harcourt · Online & Clinic',
    price: 30,
    currency: 'USD',
    tier: 'Silver',
    stars: 2,
    rating: '4.7',
    confirmationType: 'AUTOMATIC',
    about: 'Pediatric care specialist for newborn wellness, childhood immunizations, nutrition, and developmental milestones.',
  },
  {
    id: 'prov_5',
    name: 'Dr. Samuel Mensah',
    initials: 'SM',
    jobTitle: 'Consultant Neurologist',
    specialty: 'Neurology',
    experience: '14 yrs experience',
    location: 'Accra · Online Video',
    price: 55,
    currency: 'USD',
    tier: 'Diamond',
    stars: 5,
    rating: '5.0',
    confirmationType: 'MANUAL',
    about: 'Specialist in migraine protocols, sleep neurology, and neuro-rehabilitation with international fellowship credentials.',
  },
];

const PATIENTS = [
  { id: 'pat_1', name: 'Adebola Ogunleye', username: '@adebola' },
  { id: 'pat_2', name: 'Kemi Balogun', username: '@kemib' },
  { id: 'pat_3', name: 'Ibrahim Musa', username: '@imusa' },
  { id: 'pat_4', name: 'Chioma Nwosu', username: '@chioman' },
];

// ==========================================================================
// Shared Reactive Application State (Synced across Flow 1 & Flow 2)
// ==========================================================================
const state = {
  flow: 'patient', // 'patient' | 'provider'
  screen: 'find',  // patient: find | providers | book-doctor | events | my-bookings | referrals | referral-detail
                   // provider: dashboard | events | referrals | settings
  searchQuery: '',
  selectedSpecialty: null,
  selectedProviderId: null,
  bookingDraft: {
    step: 'profile', // profile | mode | datetime | confirm | confirmed
    mode: 'ONLINE',
    date: '2026-11-22',
    time: '10:00',
    note: '',
    referralId: null,
  },
  eventFilter: 'ALL',
  bookingFilter: 'ALL',
  providerBookingFilter: 'ALL',
  providerReferralTab: 'sent', // 'sent' | 'received'
  selectedReferralId: null,

  // Bookings (Shared: Patient's bookings & Provider's incoming sessions)
  bookings: [
    {
      id: 'bk_101',
      type: 'ONE_ON_ONE',
      providerId: 'prov_2',
      providerName: 'Dr. Amina Bello',
      providerTitle: 'Family Medicine Specialist',
      clientName: 'Adebola Ogunleye',
      date: '2026-11-20',
      time: '14:00',
      duration: 60,
      mode: 'ONLINE',
      amount: 25,
      currency: 'USD',
      status: 'CONFIRMED',
      liveSoon: true,
      note: 'Annual preventive checkup and lab review.',
    },
    {
      id: 'bk_102',
      type: 'ONE_ON_ONE',
      providerId: 'prov_1',
      providerName: 'Dr. Chidi Okafor',
      providerTitle: 'Consultant Cardiologist',
      clientName: 'Adebola Ogunleye',
      date: '2026-11-23',
      time: '10:00',
      duration: 60,
      mode: 'ONLINE',
      amount: 45,
      currency: 'USD',
      status: 'PENDING',
      liveSoon: false,
      note: 'Mild chest tightness during brisk evening walks.',
    },
    {
      id: 'bk_103',
      type: 'ONE_ON_ONE',
      providerId: 'prov_1',
      providerName: 'Dr. Chidi Okafor',
      providerTitle: 'Consultant Cardiologist',
      clientName: 'Kemi Balogun',
      date: '2026-11-24',
      time: '16:00',
      duration: 60,
      mode: 'IN_PERSON',
      amount: 45,
      currency: 'USD',
      status: 'PENDING',
      liveSoon: false,
      note: 'Follow-up ECG interpretation and blood pressure plan.',
    },
    {
      id: 'bk_104',
      type: 'ONE_ON_ONE',
      providerId: 'prov_3',
      providerName: 'Dr. Tunde Adeyemi',
      providerTitle: 'Senior Clinical Psychologist',
      clientName: 'Adebola Ogunleye',
      date: '2026-11-10',
      time: '11:00',
      duration: 60,
      mode: 'ONLINE',
      amount: 35,
      currency: 'USD',
      status: 'COMPLETED',
      liveSoon: false,
      note: 'Stress and sleep hygiene consultation.',
    },
  ],

  // Public & Provider Events (Shared!)
  events: [
    {
      id: 'ev_1',
      title: 'Heart Health & Hypertension Q&A',
      description: 'Live interactive cardiology session covering blood pressure tracking, diet swaps, and early warning signs.',
      hostName: 'Dr. Chidi Okafor',
      hostTitle: 'Consultant Cardiologist',
      isOwnProviderEvent: true,
      date: '2026-11-22',
      time: '18:00',
      duration: 60,
      maxParticipants: 25,
      currentParticipants: 18,
      price: 0,
      currency: 'USD',
      eventType: 'LIVE_STREAM',
      status: 'ACTIVE',
      isCircleExclusive: false,
      tags: ['Cardiology', 'Preventive'],
      joinedByUser: false,
    },
    {
      id: 'ev_2',
      title: 'Sleep & Burnout Recovery Audio Room',
      description: 'Guided audio-only community room with open mic Q&A and practical evening wind-down protocols.',
      hostName: 'Dr. Tunde Adeyemi',
      hostTitle: 'Clinical Psychologist',
      isOwnProviderEvent: false,
      date: '2026-11-24',
      time: '19:30',
      duration: 45,
      maxParticipants: 40,
      currentParticipants: 31,
      price: 10,
      currency: 'USD',
      eventType: 'AUDIO_ONLY',
      status: 'ACTIVE',
      isCircleExclusive: false,
      tags: ['Mental Health', 'Audio'],
      joinedByUser: false,
    },
    {
      id: 'ev_3',
      title: 'Managing Childhood Fevers Safely',
      description: 'Evidence-based parent workshop on when to monitor at home vs seek urgent pediatric care.',
      hostName: 'Dr. Ngozi Eze',
      hostTitle: 'Consultant Pediatrician',
      isOwnProviderEvent: false,
      date: '2026-11-26',
      time: '16:00',
      duration: 90,
      maxParticipants: 20,
      currentParticipants: 20,
      price: 15,
      currency: 'USD',
      eventType: 'LIVE_STREAM',
      status: 'FULL',
      isCircleExclusive: true,
      tags: ['Pediatrics', 'Parents Circle'],
      joinedByUser: false,
    },
    {
      id: 'ev_4',
      title: 'ECG Basics for Patients & Caregivers',
      description: 'Understanding common heart rhythm terms before your next cardiology clinic visit.',
      hostName: 'Dr. Chidi Okafor',
      hostTitle: 'Consultant Cardiologist',
      isOwnProviderEvent: true,
      date: '2026-11-29',
      time: '17:00',
      duration: 60,
      maxParticipants: 30,
      currentParticipants: 9,
      price: 12,
      currency: 'USD',
      eventType: 'AUDIO_ONLY',
      status: 'ACTIVE',
      isCircleExclusive: false,
      tags: ['Cardiology', 'Audio Room'],
      joinedByUser: false,
    },
  ],

  // Referrals (Shared!)
  referrals: [
    {
      id: 'ref_1',
      title: 'Specialist Cardiology Evaluation',
      patientName: 'Adebola Ogunleye',
      referringDoctor: 'Dr. Amina Bello',
      referringTitle: 'Family Medicine Specialist',
      healthNote: 'Private Clinical Note: Patient presents with intermittent exertional tightness (2 weeks). Resting BP 138/88. Recommend stress ECG & lipid panel.',
      suggestedExpertIds: ['prov_1', 'prov_5', 'prov_3'],
      selectedExpertId: null,
      status: 'PENDING', // PENDING | ACCEPTED | COMPLETED | DECLINED
      commissionRate: 0.10,
      commissionAmount: null,
      bookingId: null,
      direction: 'patient_and_received', // visible to patient & received by provider
      createdAt: 'Nov 18, 2026',
    },
    {
      id: 'ref_2',
      title: 'Migraine & Sleep Neurology Consult',
      patientName: 'Kemi Balogun',
      referringDoctor: 'Dr. Chidi Okafor',
      referringTitle: 'Consultant Cardiologist',
      healthNote: 'Private Clinical Note: Recurring unilateral headaches with visual aura 3x/month. Cardiac workup normal.',
      suggestedExpertIds: ['prov_5', 'prov_3', 'prov_2'],
      selectedExpertId: 'prov_5',
      status: 'ACCEPTED',
      commissionRate: 0.10,
      commissionAmount: 5.5,
      bookingId: 'bk_ext_9',
      direction: 'sent',
      createdAt: 'Nov 15, 2026',
    },
  ],

  // Provider Settings
  providerSettings: {
    confirmationType: 'MANUAL',
    bufferTime: 15,
    maxAdvanceBooking: 30,
    cancellationPolicy: '24',
    oneOnOnePrice: 45,
    groupSessionPrice: 12,
    sessionInstructions: 'Please join 5 minutes early in a quiet room and have recent vitals ready.',
    openDays: { Mon: true, Tue: true, Wed: true, Thu: true, Fri: true, Sat: false, Sun: false },
  },

  // Wizard Drafts (for modals)
  eventWizard: null,
  referralWizard: null,
};

// ==========================================================================
// Helpers
// ==========================================================================
function formatDateShort(iso) {
  try {
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return iso; }
}

function formatTime12(t) {
  const [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${ap}`;
}

function getProvider(id) {
  return PROVIDERS.find(p => p.id === id) || PROVIDERS[0];
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toastEl');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function openSheet(title, html) {
  document.getElementById('sheetTitle').textContent = title;
  document.getElementById('sheetBody').innerHTML = html;
  document.getElementById('sheetOverlay').classList.add('open');
}

function closeSheet() {
  document.getElementById('sheetOverlay').classList.remove('open');
}

function handleOverlayClick(e) {
  if (e.target.id === 'sheetOverlay') closeSheet();
}

// ==========================================================================
// Navigation & Flow Controller
// ==========================================================================
function setFlow(flow, screen = null) {
  state.flow = flow;
  state.screen = screen || (flow === 'patient' ? 'find' : 'dashboard');
  closeSheet();
  render();
}

function navigate(screen, opts = {}) {
  state.screen = screen;
  if (opts.specialty !== undefined) state.selectedSpecialty = opts.specialty;
  if (opts.providerId !== undefined) state.selectedProviderId = opts.providerId;
  if (opts.referralId !== undefined) state.selectedReferralId = opts.referralId;
  render();
  document.getElementById('appContent').scrollTop = 0;
}

function resetCurrentFlowRoot() {
  navigate(state.flow === 'patient' ? 'find' : 'dashboard');
}

function jumpTo(flow, screen, opts = {}) {
  setFlow(flow, screen);
  if (opts.openCreateEvent) {
    setTimeout(() => openCreateEventWizard(), 80);
  }
}

// ==========================================================================
// Master Render
// ==========================================================================
function render() {
  const isPatient = state.flow === 'patient';
  const pendingProviderCount = state.bookings.filter(b => b.status === 'PENDING').length;
  const pendingUserReferrals = state.referrals.filter(r => r.direction !== 'sent' && r.status === 'PENDING').length;

  // Update Studio Sidebar Flow Switcher
  document.getElementById('studioFlowPatient').classList.toggle('active', isPatient);
  document.getElementById('studioFlowProvider').classList.toggle('active', !isPatient);

  // Update In-App Role Bar & Header Name
  document.getElementById('headerUserName').textContent = isPatient ? 'Adebola' : 'Dr. Okafor';
  document.getElementById('inAppPatientBtn').classList.toggle('active', isPatient);
  const provBtn = document.getElementById('inAppProviderBtn');
  provBtn.classList.toggle('active', !isPatient);
  provBtn.classList.toggle('provider-active', !isPatient);
  const pillCount = document.getElementById('providerPendingPill');
  pillCount.textContent = pendingProviderCount;
  pillCount.style.display = pendingProviderCount > 0 ? 'grid' : 'none';

  // Render Sub-Tab Pills
  const subTabsNav = document.getElementById('subTabsNav');
  if (isPatient) {
    const isFindActive = ['find', 'providers', 'book-doctor'].includes(state.screen);
    const isRefActive = ['referrals', 'referral-detail'].includes(state.screen);
    subTabsNav.innerHTML = `
      <button class="sub-tab-pill ${isFindActive ? 'active' : ''}" onclick="navigate('find')">Find Care</button>
      <button class="sub-tab-pill ${state.screen === 'events' ? 'active' : ''}" onclick="navigate('events')">
        Events <span class="sub-tab-badge" style="background:#001233;color:#00E600;">${state.events.filter(e => e.status === 'ACTIVE').length}</span>
      </button>
      <button class="sub-tab-pill ${state.screen === 'my-bookings' ? 'active' : ''}" onclick="navigate('my-bookings')">
        My Bookings
      </button>
      <button class="sub-tab-pill ${isRefActive ? 'active' : ''}" onclick="navigate('referrals')">
        Referrals ${pendingUserReferrals > 0 ? `<span class="sub-tab-badge">${pendingUserReferrals}</span>` : ''}
      </button>
    `;
  } else {
    subTabsNav.innerHTML = `
      <button class="sub-tab-pill ${state.screen === 'dashboard' ? 'active' : ''}" onclick="navigate('dashboard')">
        Dashboard ${pendingProviderCount > 0 ? `<span class="sub-tab-badge">${pendingProviderCount}</span>` : ''}
      </button>
      <button class="sub-tab-pill ${state.screen === 'events' ? 'active' : ''}" onclick="navigate('events')">My Events</button>
      <button class="sub-tab-pill ${state.screen === 'referrals' ? 'active' : ''}" onclick="navigate('referrals')">Referrals</button>
      <button class="sub-tab-pill ${state.screen === 'settings' ? 'active' : ''}" onclick="navigate('settings')">Settings</button>
    `;
  }

  // Context FAB for Provider Events & Referrals
  const fab = document.getElementById('fabBtn');
  if (!isPatient && state.screen === 'events') {
    fab.style.display = 'grid';
    fab.title = 'Create New Event';
    fab.onclick = () => openCreateEventWizard();
  } else if (!isPatient && state.screen === 'referrals') {
    fab.style.display = 'grid';
    fab.title = 'Create New Referral';
    fab.onclick = () => openCreateReferralWizard();
  } else {
    fab.style.display = 'none';
  }

  // Update Breadcrumb & Convex Hook Pill + Active Req Highlight
  updateStageMeta();

  // Render Screen Body
  const container = document.getElementById('appContent');
  if (isPatient) {
    if (state.screen === 'find') container.innerHTML = renderPatientFind();
    else if (state.screen === 'providers') container.innerHTML = renderPatientProviders();
    else if (state.screen === 'book-doctor') container.innerHTML = renderBookDoctorFlow();
    else if (state.screen === 'events') container.innerHTML = renderPatientEvents();
    else if (state.screen === 'my-bookings') container.innerHTML = renderPatientBookings();
    else if (state.screen === 'referrals') container.innerHTML = renderPatientReferrals();
    else if (state.screen === 'referral-detail') container.innerHTML = renderPatientReferralDetail();
  } else {
    if (state.screen === 'dashboard') container.innerHTML = renderProviderDashboard();
    else if (state.screen === 'events') container.innerHTML = renderProviderEvents();
    else if (state.screen === 'referrals') container.innerHTML = renderProviderReferrals();
    else if (state.screen === 'settings') container.innerHTML = renderProviderSettings();
  }
}

function updateStageMeta() {
  const map = {
    'patient:find': ['Flow 1 · User · Find Care Hub', 'bookingSubscribers.getProvidersWithPagination', null],
    'patient:providers': ['Flow 1 · User · Specialist Directory', 'bookingSubscribers.getProvidersWithPagination', null],
    'patient:book-doctor': ['Flow 1 · User · 1-on-1 Booking Flow', 'bookings.createBooking', null],
    'patient:events': ['Flow 1 · User · Available Events', 'events.getPublicEvents + bookings.createEventBooking', 'v'],
    'patient:my-bookings': ['Flow 1 · User · My Bookings', 'bookings.getMyBookings', 'i'],
    'patient:referrals': ['Flow 1 · User · My Referrals', 'referrals.getPatientReferrals', 'ii'],
    'patient:referral-detail': ['Flow 1 · User · Referral Detail', 'referrals.selectExpertFromReferral', 'ii'],
    'provider:dashboard': ['Flow 2 · Provider · Booking Dashboard', 'bookings.getProviderBookings + updateBookingStatus', 'iii'],
    'provider:events': ['Flow 2 · Provider · My Events & Create', 'events.getProviderEvents + events.createEvent', 'vi'],
    'provider:referrals': ['Flow 2 · Provider · Referral Management', 'referrals.getReferringExpertReferrals + createReferral', 'iv'],
    'provider:settings': ['Flow 2 · Provider · Booking Settings', 'bookingSettings.createOrUpdateSettings', 'iii'],
  };
  const [crumb, hook, reqKey] = map[`${state.flow}:${state.screen}`] || ['Ambrosia Booking', 'convex', null];
  document.getElementById('stageBreadcrumb').textContent = crumb;
  document.getElementById('stageBackendHook').innerHTML = `Convex: <code>${hook}</code>`;
  document.querySelectorAll('.req-item').forEach(el => {
    el.classList.toggle('active', el.dataset.req === reqKey);
  });
}

// ==========================================================================
// FLOW 1 — USER / PATIENT SCREENS
// ==========================================================================
function renderPatientFind() {
  const upcoming = state.bookings.find(b => b.status === 'CONFIRMED');
  const pendingRef = state.referrals.find(r => r.direction !== 'sent' && r.status === 'PENDING');

  return `
    <div>
      <h2 class="screen-title">Book a Doctor</h2>
      <p class="screen-subtitle">Find a trusted healthcare provider or join live health events</p>

      <div class="search-bar">
        <div class="search-icon-circle">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        </div>
        <input type="text" placeholder="Search doctor, specialty, or symptom..." value="${state.searchQuery}"
          oninput="state.searchQuery = this.value"
          onkeydown="if(event.key==='Enter'){ state.selectedSpecialty=null; navigate('providers'); }" />
        <button style="color:#0B3B8F;font-size:12px;font-weight:700;" onclick="state.selectedSpecialty=null; navigate('providers')">Go</button>
      </div>

      ${upcoming ? `
        <button class="alert-banner live" onclick="navigate('my-bookings')">
          <div class="alert-icon">📹</div>
          <div class="alert-body">
            <strong>Next Session: ${upcoming.providerName}</strong>
            <span>${formatDateShort(upcoming.date)} · ${formatTime12(upcoming.time)} · Tap to manage</span>
          </div>
          <span style="color:#00E600;font-weight:700;font-size:12px;">View →</span>
        </button>
      ` : ''}

      ${pendingRef ? `
        <button class="alert-banner warning" onclick="navigate('referral-detail', { referralId: '${pendingRef.id}' })">
          <div class="alert-icon">🩺</div>
          <div class="alert-body">
            <strong>New Referral: ${pendingRef.title}</strong>
            <span>From ${pendingRef.referringDoctor} · Pick 1 of ${pendingRef.suggestedExpertIds.length} specialists</span>
          </div>
          <span style="color:#F59E0B;font-weight:700;font-size:12px;">Choose →</span>
        </button>
      ` : ''}

      <div class="section-row">
        <h3 class="section-heading">Browse by Specialty</h3>
        <button class="link-btn" onclick="state.selectedSpecialty=null; state.searchQuery=''; navigate('providers')">All Doctors →</button>
      </div>

      <div class="specialty-grid">
        ${SPECIALTIES.map(s => `
          <button class="specialty-card" onclick="state.searchQuery=''; navigate('providers', { specialty: '${s.label}' })">
            <img src="${s.img}" alt="${s.label}" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
            <div class="specialty-fallback" style="display:none;">
              <div style="font-size:24px;">${s.icon}</div>
              <span>${s.label}</span>
            </div>
          </button>
        `).join('')}
      </div>

      <div class="section-row">
        <h3 class="section-heading">Upcoming Live Events</h3>
        <button class="link-btn" onclick="navigate('events')">See All →</button>
      </div>

      ${state.events.filter(e => e.status === 'ACTIVE').slice(0, 1).map(ev => `
        <div class="surface-card" onclick="openEventDetailSheet('${ev.id}')" style="cursor:pointer;">
          <div class="card-pad" style="display:flex;align-items:center;gap:12px;">
            <div style="width:44px;height:44px;border-radius:12px;background:rgba(0,230,0,0.14);display:grid;place-items:center;font-size:20px;flex-shrink:0;">
              ${ev.eventType === 'AUDIO_ONLY' ? '🎙️' : '🎥'}
            </div>
            <div style="flex:1;min-width:0;">
              <strong style="display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ev.title}</strong>
              <span style="font-size:11.5px;color:var(--text-muted);">${ev.hostName} · ${formatDateShort(ev.date)}</span>
            </div>
            <span class="price-badge ${ev.price === 0 ? 'free' : ''}">${ev.price === 0 ? 'FREE' : '$' + ev.price}</span>
          </div>
        </div>
      `).join('')}

      <div class="section-row">
        <h3 class="section-heading">Top Verified Specialists</h3>
      </div>

      ${PROVIDERS.slice(0, 3).map(p => renderProviderRow(p)).join('')}
    </div>
  `;
}

function renderProviderRow(p) {
  return `
    <button class="provider-row" onclick="startBookingFlow('${p.id}', null)">
      <div class="provider-avatar-sq">${p.initials}</div>
      <div class="provider-sky-card">
        <div style="min-width:0;flex:1;">
          <strong>${p.name}</strong>
          <small>${p.jobTitle} · ${p.experience}</small>
          <small>★ ${p.rating} · ${p.tier} Tier</small>
        </div>
        <span class="provider-price-tag">$${p.price}</span>
      </div>
    </button>
  `;
}

function renderPatientProviders() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = PROVIDERS.filter(p => {
    const matchSpec = !state.selectedSpecialty || p.specialty.toLowerCase().includes(state.selectedSpecialty.toLowerCase());
    const matchQ = !q || p.name.toLowerCase().includes(q) || p.specialty.toLowerCase().includes(q) || p.jobTitle.toLowerCase().includes(q);
    return matchSpec && matchQ;
  });

  return `
    <div>
      <div class="sub-header">
        <div class="sub-header-left">
          <button class="back-btn" onclick="navigate('find')" aria-label="Back">←</button>
          <div>
            <h2 class="screen-title" style="font-size:18px;">${state.selectedSpecialty || (q ? `Search: "${state.searchQuery}"` : 'All Specialists')}</h2>
            <p class="screen-subtitle">${filtered.length} verified provider${filtered.length === 1 ? '' : 's'} available</p>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? `
        <div class="surface-card card-pad" style="text-align:center;padding:32px 16px;">
          <div style="font-size:32px;margin-bottom:8px;">🔎</div>
          <strong>No specialists matched</strong>
          <p class="screen-subtitle" style="margin-bottom:14px;">Try clearing your search or browsing all verified doctors.</p>
          <button class="btn-secondary btn-sm" onclick="state.selectedSpecialty=null; state.searchQuery=''; render()">Show All Specialists</button>
        </div>
      ` : filtered.map(p => renderProviderRow(p)).join('')}
    </div>
  `;
}

function startBookingFlow(providerId, referralId = null) {
  state.selectedProviderId = providerId;
  state.bookingDraft = {
    step: 'profile',
    mode: 'ONLINE',
    date: '2026-11-22',
    time: '10:00',
    note: '',
    referralId,
  };
  navigate('book-doctor');
}

function renderBookDoctorFlow() {
  const p = getProvider(state.selectedProviderId);
  const d = state.bookingDraft;
  const stepNum = { profile: 1, mode: 2, datetime: 3, confirm: 4, confirmed: 4 }[d.step];

  if (d.step === 'confirmed') {
    return `
      <div class="surface-card card-pad" style="text-align:center;padding:28px 16px;margin-top:8px;">
        <div style="width:64px;height:64px;border-radius:50%;background:var(--status-success-bg);color:var(--electric-green);font-size:30px;display:grid;place-items:center;margin:0 auto 14px;">✓</div>
        <h2 class="screen-title">Booking ${p.confirmationType === 'AUTOMATIC' ? 'Confirmed!' : 'Requested!'}</h2>
        <p class="screen-subtitle" style="margin:8px 0 16px;line-height:1.45;">
          Your ${d.mode === 'ONLINE' ? 'Online Video' : 'In-Person'} session with <strong>${p.name}</strong> on
          <strong>${formatDateShort(d.date)}</strong> at <strong>${formatTime12(d.time)}</strong> is saved.
          ${p.confirmationType === 'MANUAL' ? '<br/>Switch to <strong>Flow 2: Provider</strong> to Confirm or Decline &amp; Refund it!' : ''}
        </p>
        ${d.referralId ? `<div class="status-badge ACCEPTED" style="margin-bottom:14px;">Linked to Specialist Referral ✓</div>` : ''}
        <button class="btn-primary" onclick="navigate('my-bookings')">View in My Bookings</button>
        <button class="btn-secondary" style="margin-top:8px;" onclick="setFlow('provider', 'dashboard')">Inspect in Provider Studio →</button>
      </div>
    `;
  }

  return `
    <div>
      <div class="sub-header">
        <div class="sub-header-left">
          <button class="back-btn" onclick="${d.step === 'profile' ? "navigate('find')" : "prevBookingStep()"}">←</button>
          <div>
            <h2 class="screen-title" style="font-size:17px;">Book Consultation</h2>
            <p class="screen-subtitle">${p.name} · ${p.specialty}</p>
          </div>
        </div>
        <span class="price-badge">$${p.price}</span>
      </div>

      <div class="wizard-step-label">Step ${stepNum} of 4</div>
      <div class="wizard-track"><div class="wizard-fill" style="width:${stepNum * 25}%"></div></div>

      ${d.referralId ? `
        <div class="alert-banner" style="padding:9px 12px;margin-bottom:12px;">
          <div class="alert-body">
            <strong>Referral-Linked Booking</strong>
            <span>Your specialist referral &amp; clinical context will be attached automatically.</span>
          </div>
        </div>
      ` : ''}

      ${d.step === 'profile' ? `
        <div class="surface-card card-pad">
          <div style="display:flex;gap:12px;align-items:center;margin-bottom:12px;">
            <div class="provider-avatar-sq" style="width:64px;height:64px;font-size:22px;">${p.initials}</div>
            <div>
              <strong style="font-size:16px;display:block;">${p.name}</strong>
              <span style="font-size:12.5px;color:var(--sky-blue);">${p.jobTitle}</span>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:3px;">★ ${p.rating} · ${p.experience} · ${p.tier} Tier</div>
            </div>
          </div>
          <p style="font-size:13px;color:var(--text-secondary);line-height:1.5;margin-bottom:12px;">${p.about}</p>
          <div class="event-meta-grid">
            <div class="meta-item">📍 ${p.location}</div>
            <div class="meta-item">⚡ ${p.confirmationType === 'AUTOMATIC' ? 'Instant Confirm' : 'Provider Approval'}</div>
          </div>
          <button class="btn-primary" style="margin-top:8px;" onclick="state.bookingDraft.step='mode'; render()">Continue to Consultation Mode →</button>
        </div>
      ` : ''}

      ${d.step === 'mode' ? `
        <div class="surface-card card-pad">
          <h3 class="section-heading" style="margin-bottom:10px;">Choose Consultation Mode</h3>
          <button class="alert-banner ${d.mode === 'ONLINE' ? 'live' : ''}" onclick="state.bookingDraft.mode='ONLINE'; render()">
            <div class="alert-icon">📹</div>
            <div class="alert-body">
              <strong>Online Video Consultation</strong>
              <span>Encrypted LiveKit video session inside Ambrosia</span>
            </div>
            <span>${d.mode === 'ONLINE' ? '●' : '○'}</span>
          </button>
          <button class="alert-banner ${d.mode === 'IN_PERSON' ? 'live' : ''}" onclick="state.bookingDraft.mode='IN_PERSON'; render()">
            <div class="alert-icon">🏥</div>
            <div class="alert-body">
              <strong>In-Person Clinic Visit</strong>
              <span>${p.location}</span>
            </div>
            <span>${d.mode === 'IN_PERSON' ? '●' : '○'}</span>
          </button>
          <button class="btn-primary" onclick="state.bookingDraft.step='datetime'; render()">Choose Date &amp; Time →</button>
        </div>
      ` : ''}

      ${d.step === 'datetime' ? `
        <div class="surface-card card-pad">
          <h3 class="section-heading" style="margin-bottom:10px;">Select Date</h3>
          <div class="date-strip">
            ${[
              { iso: '2026-11-21', dow: 'Sat', day: '21' },
              { iso: '2026-11-22', dow: 'Sun', day: '22' },
              { iso: '2026-11-23', dow: 'Mon', day: '23' },
              { iso: '2026-11-24', dow: 'Tue', day: '24' },
              { iso: '2026-11-25', dow: 'Wed', day: '25' },
            ].map(dt => `
              <button class="date-chip ${d.date === dt.iso ? 'selected' : ''}" onclick="state.bookingDraft.date='${dt.iso}'; render()">
                <span>${dt.dow}</span><strong>${dt.day}</strong>
              </button>
            `).join('')}
          </div>

          <h3 class="section-heading" style="margin-top:14px;">Select Time Slot (60 min)</h3>
          <div class="slot-columns">
            ${[
              { col: 'MORNING', times: ['09:00', '10:00', '11:00'] },
              { col: 'NOON', times: ['12:00', '13:00', '14:00'] },
              { col: 'EVENING', times: ['16:00', '17:00', '18:00'] },
            ].map(c => `
              <div>
                <div class="slot-col-title">${c.col}</div>
                ${c.times.map(t => `
                  <button class="slot-btn ${d.time === t ? 'selected' : ''}" onclick="state.bookingDraft.time='${t}'; render()">
                    ${formatTime12(t)}
                  </button>
                `).join('')}
              </div>
            `).join('')}
          </div>
          <button class="btn-primary" style="margin-top:10px;" onclick="state.bookingDraft.step='confirm'; render()">Review &amp; Pay →</button>
        </div>
      ` : ''}

      ${d.step === 'confirm' ? `
        <div class="surface-card card-pad">
          <h3 class="section-heading" style="margin-bottom:10px;">Confirm &amp; Pay via Wallet</h3>
          <div class="event-meta-grid" style="margin-bottom:12px;">
            <div class="meta-item">📅 ${formatDateShort(d.date)}</div>
            <div class="meta-item">⏰ ${formatTime12(d.time)}</div>
            <div class="meta-item">🩺 ${d.mode === 'ONLINE' ? 'Online Video' : 'In-Person'}</div>
            <div class="meta-item">💳 Wallet: <strong>$55 USD</strong></div>
          </div>
          <div class="field-group">
            <label class="field-label">Brief Note for Doctor (Optional, max 300 chars)</label>
            <textarea class="textarea-light" placeholder="Describe your main symptoms or goals for this consultation..."
              oninput="state.bookingDraft.note = this.value">${d.note}</textarea>
          </div>
          <button class="btn-success" onclick="submitNewBooking()">Pay $${p.price} &amp; Confirm Booking</button>
        </div>
      ` : ''}
    </div>
  `;
}

function prevBookingStep() {
  const order = ['profile', 'mode', 'datetime', 'confirm'];
  const idx = order.indexOf(state.bookingDraft.step);
  if (idx > 0) {
    state.bookingDraft.step = order[idx - 1];
    render();
  }
}

function submitNewBooking() {
  const p = getProvider(state.selectedProviderId);
  const d = state.bookingDraft;
  const newId = 'bk_' + Date.now();
  const status = p.confirmationType === 'AUTOMATIC' ? 'CONFIRMED' : 'PENDING';
  state.bookings.unshift({
    id: newId,
    type: 'ONE_ON_ONE',
    providerId: p.id,
    providerName: p.name,
    providerTitle: p.jobTitle,
    clientName: 'Adebola Ogunleye',
    date: d.date,
    time: d.time,
    duration: 60,
    mode: d.mode,
    amount: p.price,
    currency: p.currency,
    status,
    liveSoon: false,
    note: d.note || 'General consultation booked via Ambrosia.',
  });

  if (d.referralId) {
    const ref = state.referrals.find(r => r.id === d.referralId);
    if (ref) {
      ref.bookingId = newId;
      ref.commissionAmount = +(p.price * ref.commissionRate).toFixed(2);
    }
  }
  state.bookingDraft.step = 'confirmed';
  showToast(`Booking ${status === 'CONFIRMED' ? 'confirmed' : 'sent for provider approval'}!`);
  render();
}

// ── Requirement v: User Browse Available Events ──────────────────────────────
function renderPatientEvents() {
  const filters = [
    { key: 'ALL', label: 'All Events' },
    { key: 'LIVE_STREAM', label: '🎥 Video Live' },
    { key: 'AUDIO_ONLY', label: '🎙️ Audio Rooms' },
    { key: 'FREE', label: 'Free' },
    { key: 'PAID', label: 'Paid' },
  ];

  const list = state.events.filter(ev => {
    if (ev.status === 'CANCELLED') return false;
    if (state.eventFilter === 'LIVE_STREAM') return ev.eventType === 'LIVE_STREAM';
    if (state.eventFilter === 'AUDIO_ONLY') return ev.eventType === 'AUDIO_ONLY';
    if (state.eventFilter === 'FREE') return ev.price === 0;
    if (state.eventFilter === 'PAID') return ev.price > 0;
    return true;
  });

  return `
    <div>
      <h2 class="screen-title">Available Events</h2>
      <p class="screen-subtitle">Join live video workshops &amp; interactive audio rooms hosted by verified providers</p>

      <div class="filter-row" style="margin-top:12px;">
        ${filters.map(f => `
          <button class="filter-chip ${state.eventFilter === f.key ? 'active' : ''}" onclick="state.eventFilter='${f.key}'; render()">
            ${f.label}
          </button>
        `).join('')}
      </div>

      ${list.map(ev => {
        const pct = Math.min(100, Math.round((ev.currentParticipants / ev.maxParticipants) * 100));
        const spotsLeft = Math.max(0, ev.maxParticipants - ev.currentParticipants);
        const isFull = spotsLeft === 0 || ev.status === 'FULL';
        return `
          <article class="surface-card">
            <div class="event-banner ${ev.eventType === 'AUDIO_ONLY' ? 'audio' : ''}">
              <div class="event-badge-row">
                <div style="display:flex;gap:6px;align-items:center;">
                  <span class="type-badge ${ev.eventType === 'AUDIO_ONLY' ? 'audio' : 'live'}">
                    ${ev.eventType === 'AUDIO_ONLY' ? '🎙 AUDIO ROOM' : '● LIVE VIDEO'}
                  </span>
                  ${ev.isCircleExclusive ? '<span class="type-badge circle">Circle Only</span>' : ''}
                </div>
                <span class="price-badge ${ev.price === 0 ? 'free' : ''}">
                  ${ev.price === 0 ? 'FREE' : `${ev.currency} ${ev.price}`}
                </span>
              </div>
              <h3 class="event-title">${ev.title}</h3>
            </div>
            <div class="card-pad">
              <div style="font-size:12.5px;color:var(--sky-blue);font-weight:600;margin-bottom:8px;">
                Hosted by ${ev.hostName} · ${ev.hostTitle}
              </div>
              <div class="event-meta-grid">
                <div class="meta-item">📅 ${formatDateShort(ev.date)}</div>
                <div class="meta-item">⏰ ${formatTime12(ev.time)} (${ev.duration}m)</div>
              </div>
              <div class="spots-bar-wrap">
                <div class="spots-label-row">
                  <span>${ev.currentParticipants}/${ev.maxParticipants} registered</span>
                  <span style="color:${isFull ? 'var(--status-error)' : 'var(--electric-green)'};font-weight:700;">
                    ${isFull ? 'Event Full' : `${spotsLeft} spots left`}
                  </span>
                </div>
                <div class="spots-track">
                  <div class="spots-fill ${isFull ? 'full' : pct > 75 ? 'almost' : ''}" style="width:${pct}%"></div>
                </div>
              </div>
              <div class="btn-row">
                <button class="btn-secondary btn-sm" onclick="openEventDetailSheet('${ev.id}')">Details</button>
                ${ev.joinedByUser
                  ? `<button class="btn-success btn-sm" onclick="navigate('my-bookings')">Registered ✓</button>`
                  : `<button class="btn-primary btn-sm" ${isFull ? 'disabled' : ''} onclick="openEventDetailSheet('${ev.id}')">${isFull ? 'Full' : 'Reserve Spot'}</button>`
                }
              </div>
            </div>
          </article>
        `;
      }).join('')}
    </div>
  `;
}

function openEventDetailSheet(eventId) {
  const ev = state.events.find(e => e.id === eventId);
  if (!ev) return;
  const spotsLeft = Math.max(0, ev.maxParticipants - ev.currentParticipants);
  const isFull = spotsLeft === 0 || ev.status === 'FULL';

  openSheet('Event Details', `
    <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
      <span class="type-badge ${ev.eventType === 'AUDIO_ONLY' ? 'audio' : 'live'}">
        ${ev.eventType === 'AUDIO_ONLY' ? '🎙 AUDIO ROOM' : '● LIVE VIDEO'}
      </span>
      <span class="price-badge ${ev.price === 0 ? 'free' : ''}">${ev.price === 0 ? 'FREE' : `$${ev.price} ${ev.currency}`}</span>
    </div>
    <h4 style="font-size:17px;margin-bottom:6px;">${ev.title}</h4>
    <p style="font-size:12.5px;color:var(--sky-blue);margin-bottom:10px;">Hosted by ${ev.hostName} (${ev.hostTitle})</p>
    <p style="font-size:13px;color:var(--text-secondary);line-height:1.5;margin-bottom:14px;">${ev.description}</p>
    <div class="event-meta-grid" style="margin-bottom:14px;">
      <div class="meta-item">📅 ${formatDateShort(ev.date)}</div>
      <div class="meta-item">⏰ ${formatTime12(ev.time)}</div>
      <div class="meta-item">⏳ ${ev.duration} minutes</div>
      <div class="meta-item">👥 ${ev.currentParticipants}/${ev.maxParticipants} filled</div>
    </div>
    ${ev.joinedByUser
      ? `<button class="btn-success" onclick="closeSheet(); navigate('my-bookings')">Already Registered — View in My Bookings</button>`
      : `<button class="btn-primary" ${isFull ? 'disabled' : ''} onclick="joinEvent('${ev.id}')">
          ${isFull ? 'Event Full' : (ev.price === 0 ? 'Join Free Event' : `Pay $${ev.price} & Reserve Spot`)}
        </button>`
    }
  `);
}

function joinEvent(eventId) {
  const ev = state.events.find(e => e.id === eventId);
  if (!ev || ev.joinedByUser) return;
  ev.joinedByUser = true;
  ev.currentParticipants += 1;
  if (ev.currentParticipants >= ev.maxParticipants) ev.status = 'FULL';

  state.bookings.unshift({
    id: 'bkev_' + Date.now(),
    type: 'EVENT',
    providerId: 'event',
    providerName: ev.hostName,
    providerTitle: ev.title,
    clientName: 'Adebola Ogunleye',
    date: ev.date,
    time: ev.time,
    duration: ev.duration,
    mode: ev.eventType === 'AUDIO_ONLY' ? 'AUDIO_ROOM' : 'LIVE_EVENT',
    amount: ev.price,
    currency: ev.currency,
    status: 'CONFIRMED',
    liveSoon: false,
    note: 'Group Event Registration',
  });
  closeSheet();
  showToast(`Spot reserved for "${ev.title}"! Added to My Bookings.`);
  render();
}

// ── Requirement i: User My Bookings ────────────────────────────────────────
function renderPatientBookings() {
  const userBookings = state.bookings.filter(b => b.clientName === 'Adebola Ogunleye');
  const filtered = state.bookingFilter === 'ALL'
    ? userBookings
    : userBookings.filter(b => b.status === state.bookingFilter);
  const spent = userBookings.filter(b => b.status !== 'CANCELLED').reduce((s, b) => s + b.amount, 0);

  return `
    <div>
      <h2 class="screen-title">My Bookings</h2>
      <p class="screen-subtitle">Your 1-on-1 consultations and registered group events</p>

      <div class="kpi-strip" style="margin-top:12px;">
        <div class="kpi-box"><div class="kpi-val">${userBookings.length}</div><div class="kpi-lbl">Total</div></div>
        <div class="kpi-box"><div class="kpi-val green">${userBookings.filter(b => b.status === 'CONFIRMED').length}</div><div class="kpi-lbl">Confirmed</div></div>
        <div class="kpi-box"><div class="kpi-val blue">$${spent}</div><div class="kpi-lbl">Total Paid</div></div>
      </div>

      <div class="filter-row">
        ${['ALL', 'CONFIRMED', 'PENDING', 'COMPLETED', 'CANCELLED'].map(f => `
          <button class="filter-chip ${state.bookingFilter === f ? 'active' : ''}" onclick="state.bookingFilter='${f}'; render()">
            ${f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        `).join('')}
      </div>

      ${filtered.length === 0 ? `
        <div class="surface-card card-pad" style="text-align:center;padding:28px 16px;">
          <div style="font-size:30px;margin-bottom:8px;">📅</div>
          <strong>No bookings in this view</strong>
          <p class="screen-subtitle" style="margin:6px 0 14px;">Book a specialist or reserve a live health event.</p>
          <button class="btn-primary btn-sm" onclick="navigate('find')">Find a Doctor</button>
        </div>
      ` : filtered.map(b => `
        <div class="surface-card card-pad">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <div>
              <span class="type-badge ${b.type === 'EVENT' ? 'audio' : 'circle'}" style="margin-bottom:5px;">
                ${b.type === 'EVENT' ? '🎟 GROUP EVENT' : '🩺 1-ON-1 SESSION'}
              </span>
              <strong style="display:block;font-size:14.5px;">${b.providerTitle}</strong>
              <span style="font-size:12px;color:var(--text-muted);">with ${b.providerName}</span>
            </div>
            <span class="status-badge ${b.status}">${b.status}</span>
          </div>
          <div class="event-meta-grid">
            <div class="meta-item">📅 ${formatDateShort(b.date)}</div>
            <div class="meta-item">⏰ ${formatTime12(b.time)} · ${b.duration}m</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border-subtle);padding-top:10px;margin-top:6px;">
            <strong style="font-size:13.5px;">${b.amount === 0 ? 'Free' : `$${b.amount} ${b.currency}`}</strong>
            <div style="display:flex;gap:8px;">
              ${b.status === 'CONFIRMED' ? `<button class="btn-success btn-sm" onclick="showToast('Launching LiveKit encrypted session room...')">${b.liveSoon ? 'Join Live Now' : 'Join Room'}</button>` : ''}
              ${(b.status === 'CONFIRMED' || b.status === 'PENDING') ? `<button class="btn-secondary btn-sm" onclick="cancelUserBooking('${b.id}')">Cancel</button>` : ''}
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function cancelUserBooking(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  b.status = 'CANCELLED';
  showToast('Booking cancelled & eligible wallet refund initiated.');
  render();
}

// ── Requirement ii: User My Referrals ──────────────────────────────────────
function renderPatientReferrals() {
  const list = state.referrals.filter(r => r.direction !== 'sent');
  return `
    <div>
      <h2 class="screen-title">My Referrals</h2>
      <p class="screen-subtitle">Specialist recommendations sent by your healthcare providers</p>

      <div style="margin-top:14px;">
        ${list.map(r => {
          const chosen = r.selectedExpertId ? getProvider(r.selectedExpertId) : null;
          return `
            <div class="surface-card card-pad" style="cursor:pointer;" onclick="navigate('referral-detail', { referralId: '${r.id}' })">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
                <div>
                  <strong style="font-size:15px;display:block;">${r.title}</strong>
                  <span style="font-size:12px;color:var(--sky-blue);">Referred by ${r.referringDoctor}</span>
                </div>
                <span class="status-badge ${r.status}">${r.status}</span>
              </div>
              <p style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">
                ${r.status === 'PENDING'
                  ? `Action needed: Choose 1 of ${r.suggestedExpertIds.length} recommended specialists.`
                  : chosen ? `Selected specialist: ${chosen.name}${r.bookingId ? ' · Session Booked ✓' : ' · Ready to book'}` : 'Referral updated'}
              </p>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:11px;color:var(--text-muted);">Sent ${r.createdAt}</span>
                <span style="font-size:12.5px;font-weight:700;color:var(--electric-green);">Open Referral →</span>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function renderPatientReferralDetail() {
  const r = state.referrals.find(x => x.id === state.selectedReferralId) || state.referrals[0];
  const chosen = r.selectedExpertId ? getProvider(r.selectedExpertId) : null;

  return `
    <div>
      <div class="sub-header">
        <div class="sub-header-left">
          <button class="back-btn" onclick="navigate('referrals')">←</button>
          <div>
            <h2 class="screen-title" style="font-size:17px;">Referral Detail</h2>
            <p class="screen-subtitle">From ${r.referringDoctor}</p>
          </div>
        </div>
        <span class="status-badge ${r.status}">${r.status}</span>
      </div>

      <div class="surface-card card-pad">
        <strong style="font-size:16px;display:block;margin-bottom:4px;">${r.title}</strong>
        <p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">
          Note: Private clinical notes are shared directly between your referring doctor and chosen specialist for your privacy.
        </p>

        <div class="timeline">
          <div class="timeline-step done"><span class="timeline-dot">✓</span><span>Referral sent by ${r.referringDoctor}</span></div>
          <div class="timeline-step ${r.selectedExpertId ? 'done' : ''}"><span class="timeline-dot">${r.selectedExpertId ? '✓' : '2'}</span><span>Select a recommended specialist</span></div>
          <div class="timeline-step ${r.bookingId ? 'done' : ''}"><span class="timeline-dot">${r.bookingId ? '✓' : '3'}</span><span>Book &amp; complete specialist consultation</span></div>
        </div>
      </div>

      ${r.status === 'PENDING' ? `
        <h3 class="section-heading" style="margin:12px 0 10px;">Choose a Recommended Specialist (${r.suggestedExpertIds.length})</h3>
        ${r.suggestedExpertIds.map(pid => {
          const p = getProvider(pid);
          return `
            <div class="surface-card card-pad">
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                <div class="provider-avatar-sq" style="width:46px;height:46px;font-size:15px;">${p.initials}</div>
                <div style="flex:1;">
                  <strong style="font-size:14px;display:block;">${p.name}</strong>
                  <span style="font-size:12px;color:var(--sky-blue);">${p.jobTitle} · ★ ${p.rating}</span>
                </div>
                <span class="price-badge">$${p.price}</span>
              </div>
              <button class="btn-primary btn-sm" style="width:100%;" onclick="selectReferralExpert('${r.id}', '${p.id}')">Select ${p.name}</button>
            </div>
          `;
        }).join('')}
        <button class="btn-secondary" style="margin-top:4px;" onclick="declinePatientReferral('${r.id}')">Decline Referral</button>
      ` : chosen ? `
        <div class="surface-card card-pad">
          <span class="type-badge live" style="margin-bottom:8px;">Selected Specialist</span>
          <strong style="font-size:15px;display:block;">${chosen.name}</strong>
          <p style="font-size:12.5px;color:var(--sky-blue);margin-bottom:12px;">${chosen.jobTitle} · $${chosen.price} / session</p>
          ${r.bookingId
            ? `<button class="btn-success" onclick="navigate('my-bookings')">Session Linked &amp; Booked ✓ — View Booking</button>`
            : `<button class="btn-primary" onclick="startBookingFlow('${chosen.id}', '${r.id}')">Book Session with ${chosen.name} →</button>`
          }
        </div>
      ` : ''}
    </div>
  `;
}

function selectReferralExpert(refId, providerId) {
  const r = state.referrals.find(x => x.id === refId);
  if (!r) return;
  r.selectedExpertId = providerId;
  r.status = 'ACCEPTED';
  showToast('Specialist selected! You can now book your linked consultation.');
  render();
}

function declinePatientReferral(refId) {
  const r = state.referrals.find(x => x.id === refId);
  if (!r) return;
  r.status = 'DECLINED';
  showToast('Referral declined.');
  navigate('referrals');
}

// ==========================================================================
// FLOW 2 — PROVIDER STUDIO SCREENS
// ==========================================================================
// ── Requirement iii: Provider Booking Dashboard ────────────────────────────
function renderProviderDashboard() {
  const all = state.bookings.filter(b => b.type === 'ONE_ON_ONE');
  const pending = all.filter(b => b.status === 'PENDING');
  const confirmed = all.filter(b => b.status === 'CONFIRMED');
  const completed = all.filter(b => b.status === 'COMPLETED');
  const earnings = all.filter(b => b.status === 'CONFIRMED' || b.status === 'COMPLETED').reduce((s, b) => s + b.amount, 0);

  const filtered = state.providerBookingFilter === 'ALL'
    ? all
    : all.filter(b => b.status === state.providerBookingFilter);

  return `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <h2 class="screen-title">Provider Studio</h2>
          <p class="screen-subtitle">Dr. Chidi Okafor · Consultant Cardiologist</p>
        </div>
        <span class="type-badge" style="background:rgba(245,158,11,0.2);color:#F59E0B;border:1px solid rgba(245,158,11,0.45);">★ Platinum · 91 PRS</span>
      </div>

      <div class="kpi-strip cols-4">
        <div class="kpi-box"><div class="kpi-val amber">${pending.length}</div><div class="kpi-lbl">Pending</div></div>
        <div class="kpi-box"><div class="kpi-val green">${confirmed.length}</div><div class="kpi-lbl">Confirmed</div></div>
        <div class="kpi-box"><div class="kpi-val blue">${completed.length}</div><div class="kpi-lbl">Done</div></div>
        <div class="kpi-box"><div class="kpi-val">$${earnings}</div><div class="kpi-lbl">Revenue</div></div>
      </div>

      <div class="quick-actions">
        <button class="quick-action-btn primary-action" onclick="openCreateEventWizard()">
          <span style="font-size:20px;">🎥</span>
          <div><strong>+ Create Event</strong><small>Video or Audio Room</small></div>
        </button>
        <button class="quick-action-btn sky-action" onclick="openCreateReferralWizard()">
          <span style="font-size:20px;">🩺</span>
          <div><strong>+ New Referral</strong><small>Earn 10% commission</small></div>
        </button>
      </div>

      ${pending.length > 0 ? `
        <button class="alert-banner warning" onclick="state.providerBookingFilter='PENDING'; render()">
          <div class="alert-icon">⏳</div>
          <div class="alert-body">
            <strong>${pending.length} booking request${pending.length > 1 ? 's' : ''} awaiting response</strong>
            <span>Confirm or decline &amp; auto-refund client wallet</span>
          </div>
          <span style="color:#F59E0B;font-weight:700;font-size:12px;">Review →</span>
        </button>
      ` : ''}

      <div class="section-row">
        <h3 class="section-heading">Client Sessions</h3>
        <button class="link-btn" onclick="navigate('settings')">⚙ Settings</button>
      </div>

      <div class="filter-row">
        ${['ALL', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].map(f => `
          <button class="filter-chip ${state.providerBookingFilter === f ? 'active' : ''}" onclick="state.providerBookingFilter='${f}'; render()">
            ${f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        `).join('')}
      </div>

      ${filtered.map(b => `
        <div class="surface-card card-pad">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <div>
              <strong style="font-size:14.5px;display:block;">${b.clientName}</strong>
              <span style="font-size:12px;color:var(--sky-blue);">${b.mode === 'ONLINE' ? 'Online Video' : 'In-Person'} · ${b.duration} min · $${b.amount}</span>
            </div>
            <span class="status-badge ${b.status}">${b.status}</span>
          </div>
          <div class="event-meta-grid" style="margin-bottom:6px;">
            <div class="meta-item">📅 ${formatDateShort(b.date)}</div>
            <div class="meta-item">⏰ ${formatTime12(b.time)}</div>
          </div>
          ${b.note ? `<p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">“${b.note}”</p>` : ''}

          ${b.status === 'PENDING' ? `
            <div class="btn-row">
              <button class="btn-destructive btn-sm" onclick="openDeclineModal('${b.id}')">Decline &amp; Refund</button>
              <button class="btn-success btn-sm" onclick="confirmProviderBooking('${b.id}')">✓ Confirm</button>
            </div>
          ` : b.status === 'CONFIRMED' ? `
            <div class="btn-row">
              <button class="btn-primary btn-sm" onclick="showToast('Starting LiveKit Provider Room...')">Start Live Session</button>
              <button class="btn-secondary btn-sm" onclick="openCreateReferralWizard('${b.clientName}')">Refer Patient</button>
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

function confirmProviderBooking(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  b.status = 'CONFIRMED';
  showToast(`Confirmed session with ${b.clientName}! Client notified.`);
  render();
}

function openDeclineModal(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  openSheet('Decline & Refund Booking', `
    <div class="alert-banner live" style="margin-bottom:14px;">
      <div class="alert-icon">💳</div>
      <div class="alert-body">
        <strong>Instant Wallet Refund: $${b.amount} ${b.currency}</strong>
        <span>Reverses payment to ${b.clientName}'s wallet automatically.</span>
      </div>
    </div>
    <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">
      Decline the session on <strong>${formatDateShort(b.date)}</strong> at <strong>${formatTime12(b.time)}</strong>?
    </p>
    <div class="btn-row">
      <button class="btn-secondary" onclick="closeSheet()">Keep Request</button>
      <button class="btn-destructive" onclick="executeDecline('${b.id}')">Decline &amp; Refund</button>
    </div>
  `);
}

function executeDecline(id) {
  const b = state.bookings.find(x => x.id === id);
  if (!b) return;
  b.status = 'CANCELLED';
  closeSheet();
  showToast(`Declined & refunded $${b.amount} to ${b.clientName}'s wallet.`);
  render();
}

// ── Requirement vi: Provider Events & 4-Step Create Event Wizard ───────────
function renderProviderEvents() {
  const mine = state.events.filter(e => e.isOwnProviderEvent);
  const activeCount = mine.filter(e => e.status === 'ACTIVE').length;
  const fullCount = mine.filter(e => e.status === 'FULL').length;
  const cancelledCount = mine.filter(e => e.status === 'CANCELLED').length;

  return `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <h2 class="screen-title">My Events</h2>
          <p class="screen-subtitle">Host group video workshops &amp; audio rooms</p>
        </div>
        <button class="btn-primary btn-sm" onclick="openCreateEventWizard()">+ Create</button>
      </div>

      <div class="kpi-strip">
        <div class="kpi-box"><div class="kpi-val green">${activeCount}</div><div class="kpi-lbl">Active</div></div>
        <div class="kpi-box"><div class="kpi-val amber">${fullCount}</div><div class="kpi-lbl">Full</div></div>
        <div class="kpi-box"><div class="kpi-val red">${cancelledCount}</div><div class="kpi-lbl">Cancelled</div></div>
      </div>

      ${mine.map(ev => `
        <div class="surface-card card-pad">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <div>
              <span class="type-badge ${ev.eventType === 'AUDIO_ONLY' ? 'audio' : 'live'}" style="margin-bottom:5px;">
                ${ev.eventType === 'AUDIO_ONLY' ? '🎙 AUDIO ROOM' : '🎥 LIVE VIDEO'}
              </span>
              <strong style="display:block;font-size:14.5px;">${ev.title}</strong>
            </div>
            <span class="status-badge ${ev.status}">${ev.status}</span>
          </div>
          <div class="event-meta-grid">
            <div class="meta-item">📅 ${formatDateShort(ev.date)} · ${formatTime12(ev.time)}</div>
            <div class="meta-item">👥 ${ev.currentParticipants}/${ev.maxParticipants} · ${ev.price === 0 ? 'Free' : '$' + ev.price}</div>
          </div>
          ${ev.status === 'ACTIVE' ? `
            <div class="btn-row">
              <button class="btn-secondary btn-sm" onclick="showToast('Live host room ready to launch!')">Launch Room</button>
              <button class="btn-destructive btn-sm" onclick="cancelProviderEvent('${ev.id}')">Cancel &amp; Refund</button>
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;
}

function cancelProviderEvent(id) {
  const ev = state.events.find(e => e.id === id);
  if (!ev) return;
  ev.status = 'CANCELLED';
  showToast(`Cancelled "${ev.title}" & refunded ${ev.currentParticipants} attendees.`);
  render();
}

function openCreateEventWizard() {
  state.eventWizard = {
    step: 1,
    title: '',
    description: '',
    date: '2026-11-28',
    time: '18:00',
    duration: 60,
    maxParticipants: 25,
    price: 0,
    currency: 'USD',
    eventType: 'LIVE_STREAM',
    isPublic: true,
    allowHandRaise: true,
    recordAudio: false,
    tags: 'Cardiology, Wellness',
  };
  renderEventWizardSheet();
}

function renderEventWizardSheet() {
  const w = state.eventWizard;
  const titles = ['Event Details', 'Schedule', 'Capacity & Pricing', 'Format & Visibility'];

  let body = `
    <div class="wizard-step-label">Step ${w.step} of 4 · ${titles[w.step - 1]}</div>
    <div class="wizard-track"><div class="wizard-fill" style="width:${w.step * 25}%"></div></div>
  `;

  if (w.step === 1) {
    body += `
      <div class="field-group">
        <label class="field-label">Event Title *</label>
        <input class="input-light" placeholder="e.g., Preventive Heart Care Live Q&A" value="${w.title}" oninput="state.eventWizard.title=this.value" />
      </div>
      <div class="field-group">
        <label class="field-label">Description *</label>
        <textarea class="textarea-light" placeholder="What will attendees learn in this session?" oninput="state.eventWizard.description=this.value">${w.description}</textarea>
      </div>
      <button class="btn-primary" onclick="if(!state.eventWizard.title.trim()){state.eventWizard.title='Live Heart & Wellness Clinic';} state.eventWizard.step=2; renderEventWizardSheet()">Continue to Schedule →</button>
    `;
  } else if (w.step === 2) {
    body += `
      <div class="field-group">
        <label class="field-label">Session Date</label>
        <input type="date" class="input-light" value="${w.date}" onchange="state.eventWizard.date=this.value" />
      </div>
      <div class="field-group">
        <label class="field-label">Start Time</label>
        <input type="time" class="input-light" value="${w.time}" onchange="state.eventWizard.time=this.value" />
      </div>
      <div class="field-group">
        <label class="field-label">Duration (minutes)</label>
        <div class="filter-row">
          ${[30, 60, 90, 120].map(d => `
            <button class="filter-chip ${w.duration === d ? 'active' : ''}" onclick="state.eventWizard.duration=${d}; renderEventWizardSheet()">${d} min</button>
          `).join('')}
        </div>
      </div>
      <div class="btn-row">
        <button class="btn-light" onclick="state.eventWizard.step=1; renderEventWizardSheet()">← Back</button>
        <button class="btn-primary" onclick="state.eventWizard.step=3; renderEventWizardSheet()">Capacity &amp; Price →</button>
      </div>
    `;
  } else if (w.step === 3) {
    body += `
      <div class="field-group">
        <label class="field-label">Max Participants (min 2)</label>
        <input type="number" min="2" max="200" class="input-light" value="${w.maxParticipants}" oninput="state.eventWizard.maxParticipants=Number(this.value)||10" />
      </div>
      <div class="field-group">
        <label class="field-label">Price per Person (0 = Free)</label>
        <input type="number" min="0" class="input-light" value="${w.price}" oninput="state.eventWizard.price=Number(this.value)||0" />
      </div>
      <div class="field-group">
        <label class="field-label">Currency</label>
        <select class="select-light" onchange="state.eventWizard.currency=this.value">
          ${['USD', 'NGN', 'GBP', 'EUR'].map(c => `<option value="${c}" ${w.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>
      <div class="btn-row">
        <button class="btn-light" onclick="state.eventWizard.step=2; renderEventWizardSheet()">← Back</button>
        <button class="btn-primary" onclick="state.eventWizard.step=4; renderEventWizardSheet()">Format &amp; Settings →</button>
      </div>
    `;
  } else {
    body += `
      <div class="field-group">
        <label class="field-label">Event Format</label>
        <div class="btn-row" style="margin-top:0;">
          <button class="btn-secondary btn-sm" style="border-color:${w.eventType === 'LIVE_STREAM' ? 'var(--electric-green)' : ''}" onclick="state.eventWizard.eventType='LIVE_STREAM'; renderEventWizardSheet()">🎥 Video Live</button>
          <button class="btn-secondary btn-sm" style="border-color:${w.eventType === 'AUDIO_ONLY' ? 'var(--sky-blue)' : ''}" onclick="state.eventWizard.eventType='AUDIO_ONLY'; renderEventWizardSheet()">🎙️ Audio Room</button>
        </div>
      </div>
      ${w.eventType === 'AUDIO_ONLY' ? `
        <div class="toggle-row">
          <div><strong style="font-size:13px;">Allow Hand Raise</strong><div style="font-size:11px;color:var(--text-muted);">Listeners can request to speak</div></div>
          <button class="toggle-switch ${w.allowHandRaise ? 'on' : ''}" onclick="state.eventWizard.allowHandRaise=!state.eventWizard.allowHandRaise; renderEventWizardSheet()"></button>
        </div>
      ` : ''}
      <div class="toggle-row">
        <div><strong style="font-size:13px;">Public Event</strong><div style="font-size:11px;color:var(--text-muted);">Visible to all users in Booking → Events</div></div>
        <button class="toggle-switch ${w.isPublic ? 'on' : ''}" onclick="state.eventWizard.isPublic=!state.eventWizard.isPublic; renderEventWizardSheet()"></button>
      </div>
      <div class="field-group" style="margin-top:12px;">
        <label class="field-label">Tags</label>
        <input class="input-light" value="${w.tags}" oninput="state.eventWizard.tags=this.value" />
      </div>
      <div class="btn-row">
        <button class="btn-light" onclick="state.eventWizard.step=3; renderEventWizardSheet()">← Back</button>
        <button class="btn-success" onclick="publishNewEvent()">✓ Publish Event</button>
      </div>
    `;
  }

  openSheet('Create New Event', body);
}

function publishNewEvent() {
  const w = state.eventWizard;
  state.events.unshift({
    id: 'ev_' + Date.now(),
    title: w.title.trim() || 'Live Heart & Wellness Clinic',
    description: w.description.trim() || 'Interactive health Q&A hosted by Dr. Chidi Okafor.',
    hostName: 'Dr. Chidi Okafor',
    hostTitle: 'Consultant Cardiologist',
    isOwnProviderEvent: true,
    date: w.date,
    time: w.time,
    duration: w.duration,
    maxParticipants: Math.max(2, w.maxParticipants),
    currentParticipants: 0,
    price: w.price,
    currency: w.currency,
    eventType: w.eventType,
    status: 'ACTIVE',
    isCircleExclusive: !w.isPublic,
    tags: w.tags.split(',').map(t => t.trim()).filter(Boolean),
    joinedByUser: false,
  });
  closeSheet();
  showToast('Event published! Now live in Flow 1 → User Events.');
  render();
}

// ── Requirement iv: Provider Referrals & 4-Step Create Referral Wizard ─────
function renderProviderReferrals() {
  const sent = state.referrals.filter(r => r.direction === 'sent');
  const received = state.referrals.filter(r => r.direction !== 'sent');
  const list = state.providerReferralTab === 'sent' ? sent : received;

  return `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <h2 class="screen-title">Referral Mgmt</h2>
          <p class="screen-subtitle">Send referrals (10% commission) &amp; view incoming patients</p>
        </div>
        <button class="btn-primary btn-sm" onclick="openCreateReferralWizard()">+ New</button>
      </div>

      <div class="role-switcher" style="margin-bottom:14px;">
        <button class="role-pill ${state.providerReferralTab === 'sent' ? 'active' : ''}" onclick="state.providerReferralTab='sent'; render()">
          Sent (${sent.length})
        </button>
        <button class="role-pill ${state.providerReferralTab === 'received' ? 'active' : ''}" onclick="state.providerReferralTab='received'; render()">
          Received (${received.length})
        </button>
      </div>

      ${list.map(r => `
        <div class="surface-card card-pad">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:6px;">
            <div>
              <strong style="font-size:14.5px;display:block;">${r.title}</strong>
              <span style="font-size:12px;color:var(--sky-blue);">Patient: ${r.patientName}</span>
            </div>
            <span class="status-badge ${r.status}">${r.status}</span>
          </div>
          <div style="background:rgba(14,41,99,0.7);border-radius:10px;padding:9px 11px;font-size:12px;color:var(--text-secondary);margin:8px 0;line-height:1.45;">
            🔒 ${r.healthNote}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--text-muted);">
            <span>${r.suggestedExpertIds.length} suggested specialists · ${r.createdAt}</span>
            ${state.providerReferralTab === 'sent'
              ? `<strong style="color:var(--electric-green);">${r.commissionAmount ? `+$${r.commissionAmount} (10%)` : '10% on booking'}</strong>`
              : `<strong style="color:var(--sky-blue);">From ${r.referringDoctor}</strong>`
            }
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function openCreateReferralWizard(preselectedPatient = null) {
  state.referralWizard = {
    step: 1,
    patientName: preselectedPatient || PATIENTS[0].name,
    title: '',
    healthNote: '',
    selectedExperts: ['prov_2', 'prov_3', 'prov_5'],
  };
  renderReferralWizardSheet();
}

function renderReferralWizardSheet() {
  const w = state.referralWizard;
  const titles = ['Select Patient', 'Clinical Details', 'Suggest Experts (Min 3)', 'Review & Send'];
  const eligibleExperts = PROVIDERS.filter(p => p.id !== 'prov_1');

  let body = `
    <div class="wizard-step-label">Step ${w.step} of 4 · ${titles[w.step - 1]}</div>
    <div class="wizard-track"><div class="wizard-fill" style="width:${w.step * 25}%"></div></div>
  `;

  if (w.step === 1) {
    body += `
      <div class="field-group">
        <label class="field-label">Choose Patient to Refer</label>
        ${PATIENTS.map(pt => `
          <button class="alert-banner ${w.patientName === pt.name ? 'live' : ''}" style="margin-bottom:8px;padding:10px 12px;"
            onclick="state.referralWizard.patientName='${pt.name}'; renderReferralWizardSheet()">
            <div class="alert-body"><strong>${pt.name}</strong><span>${pt.username}</span></div>
            <span>${w.patientName === pt.name ? '✓' : ''}</span>
          </button>
        `).join('')}
      </div>
      <button class="btn-primary" onclick="state.referralWizard.step=2; renderReferralWizardSheet()">Continue to Details →</button>
    `;
  } else if (w.step === 2) {
    body += `
      <div class="field-group">
        <label class="field-label">Referral Title *</label>
        <input class="input-light" placeholder="e.g., Endocrinology Follow-up" value="${w.title}" oninput="state.referralWizard.title=this.value" />
      </div>
      <div class="field-group">
        <label class="field-label">Private Clinical Health Note * (Doctors Only)</label>
        <textarea class="textarea-light" placeholder="Clinical observations, labs, and reason for referral..." oninput="state.referralWizard.healthNote=this.value">${w.healthNote}</textarea>
      </div>
      <div class="btn-row">
        <button class="btn-light" onclick="state.referralWizard.step=1; renderReferralWizardSheet()">← Back</button>
        <button class="btn-primary" onclick="state.referralWizard.step=3; renderReferralWizardSheet()">Suggest Experts →</button>
      </div>
    `;
  } else if (w.step === 3) {
    const count = w.selectedExperts.length;
    body += `
      <p style="font-size:12px;color:${count >= 3 ? 'var(--electric-green)' : 'var(--status-warning)'};margin-bottom:10px;font-weight:700;">
        Selected ${count} of 3 minimum specialists (Backend rule: ≥ 3 experts)
      </p>
      ${eligibleExperts.map(p => {
        const isSel = w.selectedExperts.includes(p.id);
        return `
          <button class="alert-banner ${isSel ? 'live' : ''}" style="margin-bottom:8px;padding:9px 12px;" onclick="toggleRefExpert('${p.id}')">
            <div class="alert-body"><strong>${p.name}</strong><span>${p.jobTitle} · $${p.price}</span></div>
            <span style="font-weight:700;">${isSel ? '✓' : '+'}</span>
          </button>
        `;
      }).join('')}
      <div class="btn-row">
        <button class="btn-light" onclick="state.referralWizard.step=2; renderReferralWizardSheet()">← Back</button>
        <button class="btn-primary" ${count < 3 ? 'disabled' : ''} onclick="state.referralWizard.step=4; renderReferralWizardSheet()">Review →</button>
      </div>
    `;
  } else {
    body += `
      <div class="surface-card card-pad" style="background:rgba(14,41,99,0.5);">
        <strong style="display:block;font-size:14px;margin-bottom:4px;">${w.title.trim() || 'Specialist Follow-up Referral'}</strong>
        <p style="font-size:12px;color:var(--sky-blue);margin-bottom:8px;">Patient: ${w.patientName}</p>
        <p style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">Suggested Experts: ${w.selectedExperts.map(id => getProvider(id).name).join(', ')}</p>
        <div class="status-badge CONFIRMED">10% Referral Commission Auto-Tracked</div>
      </div>
      <div class="btn-row">
        <button class="btn-light" onclick="state.referralWizard.step=3; renderReferralWizardSheet()">← Back</button>
        <button class="btn-success" onclick="submitNewReferral()">✓ Send Referral</button>
      </div>
    `;
  }

  openSheet('Create Specialist Referral', body);
}

function toggleRefExpert(id) {
  const list = state.referralWizard.selectedExperts;
  const idx = list.indexOf(id);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(id);
  renderReferralWizardSheet();
}

function submitNewReferral() {
  const w = state.referralWizard;
  const newRef = {
    id: 'ref_' + Date.now(),
    title: w.title.trim() || 'Specialist Follow-up Referral',
    patientName: w.patientName,
    referringDoctor: 'Dr. Chidi Okafor',
    referringTitle: 'Consultant Cardiologist',
    healthNote: w.healthNote.trim() || 'Private Clinical Note: Recommended specialist evaluation following initial screening.',
    suggestedExpertIds: [...w.selectedExperts],
    selectedExpertId: null,
    status: 'PENDING',
    commissionRate: 0.10,
    commissionAmount: null,
    bookingId: null,
    direction: w.patientName === 'Adebola Ogunleye' ? 'patient_and_received' : 'sent',
    createdAt: 'Just now',
  };
  state.referrals.unshift(newRef);
  if (newRef.direction === 'patient_and_received') {
    // Also show in sent for provider review
    state.referrals.push({ ...newRef, id: newRef.id + '_sent', direction: 'sent' });
  }
  closeSheet();
  state.providerReferralTab = 'sent';
  showToast(`Referral sent to ${w.patientName}! Live in Flow 1 if Adebola.`);
  render();
}

// ── Provider Settings Screen ───────────────────────────────────────────────
function renderProviderSettings() {
  const s = state.providerSettings;
  return `
    <div>
      <h2 class="screen-title">Provider Settings</h2>
      <p class="screen-subtitle">Booking rules, pricing &amp; weekly availability</p>

      <div class="surface-card card-pad" style="margin-top:12px;">
        <h3 class="section-heading" style="margin-bottom:10px;">Booking Confirmation</h3>
        <div class="btn-row" style="margin-top:0;margin-bottom:12px;">
          <button class="btn-secondary btn-sm" style="border-color:${s.confirmationType === 'AUTOMATIC' ? 'var(--electric-green)' : ''}"
            onclick="state.providerSettings.confirmationType='AUTOMATIC'; render()">⚡ Automatic</button>
          <button class="btn-secondary btn-sm" style="border-color:${s.confirmationType === 'MANUAL' ? 'var(--electric-green)' : ''}"
            onclick="state.providerSettings.confirmationType='MANUAL'; render()">✋ Manual Approval</button>
        </div>

        <div class="field-group">
          <label class="field-label">Buffer Between Sessions</label>
          <div class="filter-row" style="padding-bottom:0;">
            ${[15, 30, 45].map(m => `
              <button class="filter-chip ${s.bufferTime === m ? 'active' : ''}" onclick="state.providerSettings.bufferTime=${m}; render()">${m} min</button>
            `).join('')}
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">1-on-1 Session Fee (USD)</label>
          <input type="number" class="input-light" value="${s.oneOnOnePrice}" oninput="state.providerSettings.oneOnOnePrice=Number(this.value)||0" />
        </div>

        <div class="field-group">
          <label class="field-label">Weekly Open Days (09:00 – 17:00)</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${Object.entries(s.openDays).map(([day, on]) => `
              <button class="filter-chip ${on ? 'active' : ''}" onclick="state.providerSettings.openDays['${day}']=!state.providerSettings.openDays['${day}']; render()">${day}</button>
            `).join('')}
          </div>
        </div>

        <div class="field-group">
          <label class="field-label">Pre-Session Instructions</label>
          <textarea class="textarea-light" oninput="state.providerSettings.sessionInstructions=this.value">${s.sessionInstructions}</textarea>
        </div>

        <button class="btn-success" onclick="showToast('Provider booking settings saved!')">Save Settings</button>
      </div>
    </div>
  `;
}

// Initial Render
document.addEventListener('DOMContentLoaded', render);
