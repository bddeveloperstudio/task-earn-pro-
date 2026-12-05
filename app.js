import {
  auth,
  db,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  serverTimestamp,
  increment
} from "./firebase.js";

// DOM Elements
const authSection = document.getElementById("auth-section");
const dashboardSection = document.getElementById("dashboard-section");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const authMessage = document.getElementById("auth-message");
const logoutBtn = document.getElementById("logout-btn");

const userBalanceEl = document.getElementById("user-balance");
const userEarnedEl = document.getElementById("user-earned");
const userRefCodeEl = document.getElementById("user-ref-code");
const copyRefBtn = document.getElementById("copy-ref-btn");
const claimBonusBtn = document.getElementById("claim-bonus-btn");

const tasksListEl = document.getElementById("tasks-list");
const withdrawForm = document.getElementById("withdraw-form");
const wdMethodEl = document.getElementById("wd-method");
const wdMessageEl = document.getElementById("wd-message");
const mySubmissionsEl = document.getElementById("my-submissions");
const myWithdrawalsEl = document.getElementById("my-withdrawals");

const taskModal = document.getElementById("task-modal");
const modalTaskTitle = document.getElementById("modal-task-title");
const modalTaskDesc = document.getElementById("modal-task-desc");
const modalTaskLink = document.getElementById("modal-task-link");
const subTaskIdEl = document.getElementById("sub-task-id");
const subProofEl = document.getElementById("sub-proof");
const submissionForm = document.getElementById("submission-form");
const closeModalBtn = document.getElementById("close-modal-btn");

const notifBellWrap = document.getElementById("notif-bell-wrap");
const notifBtn = document.getElementById("notif-btn");
const notifCountEl = document.getElementById("notif-count");
const notifDropdown = document.getElementById("notif-dropdown");

let currentUser = null;
let currentUserData = null;
let siteSettings = {
  siteName: "BD developer.com",
  tagline: "Task & Earn Platform",
  logoUrl: "https://via.placeholder.com/40x40/2563eb/ffffff?text=BD",
  aboutText: "টাস্ক সম্পন্ন করে আয় করুন সহজেই।",
  footerText: "© 2026 BD developer.com. সর্বস্বত্ব সংরক্ষিত।",
  currency: "৳",
  dailyBonusAmount: 5,
  referralBonusAmount: 10,
  paymentMethods: ["bKash", "Nagad", "Rocket"],
  adsEnabled: false,
  adsenseClient: "",
  topAdCode: "",
  middleAdCode: "",
  bottomAdCode: "",
  socialLinks: []
};

let unsubUser = null;
let unsubTasks = null;
let unsubSubs = null;
let unsubWithdrawals = null;
let unsubNotifs = null;

// Auth Tab Toggle
tabLogin.addEventListener("click", () => {
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
  authMessage.textContent = "";
});

tabRegister.addEventListener("click", () => {
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  authMessage.textContent = "";
});

// Sub-view Tabs
document.querySelectorAll(".sub-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".sub-tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.view).classList.remove("hidden");
  });
});

// Load Dynamic Settings (Site name, Logo, Ads, Social Links, Payment Methods)
function listenSettings() {
  const settingsRef = doc(db, "settings", "config");
  onSnapshot(settingsRef, (snap) => {
    if (!snap.exists()) return;
    siteSettings = { ...siteSettings, ...snap.data() };
    applySettingsToUI();
  });
}

function applySettingsToUI() {
  document.getElementById("page-title").textContent = `${siteSettings.siteName} — TaskEarn`;
  document.getElementById("site-name").textContent = siteSettings.siteName;
  document.getElementById("site-tagline").textContent = siteSettings.tagline || "Task & Earn Platform";
  document.getElementById("site-about").textContent = siteSettings.aboutText || "";
  document.getElementById("footer-text").textContent =
    siteSettings.footerText || `© 2026 ${siteSettings.siteName}. সর্বস্বত্ব সংরক্ষিত।`;

  const metaDesc = document.getElementById("meta-desc");
  if (metaDesc && siteSettings.aboutText) {
    metaDesc.setAttribute("content", siteSettings.aboutText);
  }

  const logoEl = document.getElementById("site-logo");
  if (logoEl && siteSettings.logoUrl) {
    logoEl.src = siteSettings.logoUrl;
  }

  // Payment methods dropdown
  const methods = Array.isArray(siteSettings.paymentMethods) && siteSettings.paymentMethods.length
    ? siteSettings.paymentMethods
    : ["bKash", "Nagad"];
  wdMethodEl.innerHTML = methods.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("");

  // Social links
  const socialContainer = document.getElementById("social-links-container");
  if (Array.isArray(siteSettings.socialLinks) && siteSettings.socialLinks.length > 0) {
    socialContainer.innerHTML = siteSettings.socialLinks
      .filter((s) => s.name && s.url)
      .map((s) => `<a href="${escapeAttr(s.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-small btn-outline">${escapeHtml(s.name)}</a>`)
      .join("");
  } else {
    socialContainer.innerHTML = "";
  }

  // AdSense & Custom Ad Slots
  renderAds();
  updateUserStatsDisplay();
}

function renderAds() {
  const headAdsEl = document.getElementById("dynamic-head-ads");
  const topSlot = document.getElementById("ad-top-slot");
  const middleSlot = document.getElementById("ad-middle-slot");
  const bottomSlot = document.getElementById("ad-bottom-slot");

  if (!siteSettings.adsEnabled) {
    headAdsEl.innerHTML = "";
    [topSlot, middleSlot, bottomSlot].forEach((el) => el.classList.add("hidden"));
    return;
  }

  if (siteSettings.adsenseClient && !document.getElementById("adsense-script")) {
    const script = document.createElement("script");
    script.id = "adsense-script";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(siteSettings.adsenseClient)}`;
    headAdsEl.appendChild(script);
  }

  injectAdSlot(topSlot, siteSettings.topAdCode);
  injectAdSlot(middleSlot, siteSettings.middleAdCode);
  injectAdSlot(bottomSlot, siteSettings.bottomAdCode);
}

function injectAdSlot(el, htmlCode) {
  if (!htmlCode || !htmlCode.trim()) {
    el.classList.add("hidden");
    el.innerHTML = "";
    return;
  }
  el.classList.remove("hidden");
  el.innerHTML = htmlCode;
}

// Banners
function listenBanners() {
  const bannerSection = document.getElementById("banner-section");
  const bannerList = document.getElementById("banner-list");
  onSnapshot(collection(db, "banners"), (snap) => {
    const items = [];
    snap.forEach((d) => {
      const data = d.data();
      if (data.active !== false) items.push({ id: d.id, ...data });
    });

    if (items.length === 0) {
      bannerSection.classList.add("hidden");
      bannerList.innerHTML = "";
      return;
    }

    bannerSection.classList.remove("hidden");
    bannerList.innerHTML = items
      .map(
        (b) => `
        <div class="banner-item">
          <h4>${escapeHtml(b.title || "ঘোষণা")}</h4>
          <p class="muted-small">${escapeHtml(b.message || "")}</p>
          ${b.link ? `<a href="${escapeAttr(b.link)}" target="_blank" rel="noopener" class="btn btn-small btn-primary" style="margin-top:8px;">বিস্তারিত</a>` : ""}
        </div>`
      )
      .join("");
  });
}

// Register
registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "অ্যাকাউন্ট তৈরি হচ্ছে...";

  const name = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;
  const usedRefCode = document.getElementById("reg-ref").value.trim().toUpperCase();

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const uid = cred.user.uid;
    const ownRefCode = uid.slice(0, 6).toUpperCase();

    await setDoc(doc(db, "users", uid), {
      name,
      email,
      balance: 0,
      totalEarned: 0,
      status: "active",
      role: "user",
      referralCode: ownRefCode,
      referredBy: usedRefCode || null,
      lastBonusDate: null,
      createdAt: serverTimestamp()
    });

    if (usedRefCode) {
      await addDoc(collection(db, "referrals"), {
        referredId: uid,
        referredEmail: email,
        usedCode: usedRefCode,
        bonusAmount: Number(siteSettings.referralBonusAmount) || 0,
        status: "pending",
        createdAt: serverTimestamp()
      });
    }

    authMessage.textContent = "রেজিস্ট্রেশন সফল হয়েছে!";
  } catch (err) {
    authMessage.textContent = `ত্রুটি: ${err.message}`;
  }
});

// Login
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "লগইন হচ্ছে...";
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  try {
    await signInWithEmailAndPassword(auth, email, password);
    authMessage.textContent = "";
  } catch (err) {
    authMessage.textContent = `লগইন ব্যর্থ: ${err.message}`;
  }
});

// Logout
logoutBtn.addEventListener("click", async () => {
  cleanupListeners();
  await signOut(auth);
});

function cleanupListeners() {
  [unsubUser, unsubTasks, unsubSubs, unsubWithdrawals, unsubNotifs].forEach((fn) => {
    if (typeof fn === "function") fn();
  });
}

// Auth State Watcher
onAuthStateChanged(auth, async (user) => {
  cleanupListeners();
  if (!user) {
    currentUser = null;
    currentUserData = null;
    authSection.classList.remove("hidden");
    dashboardSection.classList.add("hidden");
    logoutBtn.classList.add("hidden");
    notifBellWrap.classList.add("hidden");
    return;
  }

  currentUser = user;
  logoutBtn.classList.remove("hidden");
  notifBellWrap.classList.remove("hidden");

  unsubUser = onSnapshot(doc(db, "users", user.uid), async (snap) => {
    if (!snap.exists()) return;
    currentUserData = snap.data();

    if (currentUserData.status === "blocked") {
      alert("আপনার অ্যাকাউন্টটি সাময়িকভাবে বন্ধ করা হয়েছে।");
      await signOut(auth);
      return;
    }

    authSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");
    updateUserStatsDisplay();
  });

  listenTasks();
  listenSubmissions(user.uid);
  listenWithdrawals(user.uid);
  listenNotifications();
});

function updateUserStatsDisplay() {
  if (!currentUserData) return;
  const cur = siteSettings.currency || "৳";
  const bal = Number(currentUserData.balance || 0).toFixed(2);
  const earned = Number(currentUserData.totalEarned || 0).toFixed(2);
  userBalanceEl.textContent = `${cur}${bal}`;
  userEarnedEl.textContent = `${cur}${earned}`;
  userRefCodeEl.textContent = currentUserData.referralCode || currentUser.uid.slice(0, 6).toUpperCase();
}

copyRefBtn.addEventListener("click", () => {
  const code = userRefCodeEl.textContent;
  navigator.clipboard?.writeText(code);
  copyRefBtn.textContent = "কপি হয়েছে";
  setTimeout(() => (copyRefBtn.textContent = "কপি করুন"), 1500);
});

// Daily Bonus Claim
claimBonusBtn.addEventListener("click", async () => {
  if (!currentUser || !currentUserData) return;
  const today = new Date().toISOString().slice(0, 10);
  if (currentUserData.lastBonusDate === today) {
    alert("আজকের দৈনিক বোনাস ইতিমধ্যে নেওয়া হয়েছে!");
    return;
  }

  const bonusAmt = Number(siteSettings.dailyBonusAmount) || 5;
  try {
    await updateDoc(doc(db, "users", currentUser.uid), {
      balance: increment(bonusAmt),
      totalEarned: increment(bonusAmt),
      lastBonusDate: today
    });
    await addDoc(collection(db, "bonuses"), {
      userId: currentUser.uid,
      email: currentUser.email,
      amount: bonusAmt,
      type: "daily_bonus",
      createdAt: serverTimestamp()
    });
    alert(`অভিনন্দন! আপনি ${siteSettings.currency || "৳"}${bonusAmt} বোনাস পেয়েছেন।`);
  } catch (err) {
    alert(`বোনাস নিতে সমস্যা হয়েছে: ${err.message}`);
  }
});

// Tasks
function listenTasks() {
  const q = query(collection(db, "tasks"), where("active", "==", true));
  unsubTasks = onSnapshot(q, (snap) => {
    const tasks = [];
    snap.forEach((d) => tasks.push({ id: d.id, ...d.data() }));

    if (tasks.length === 0) {
      tasksListEl.innerHTML = `<p class="muted">এই মুহূর্তে কোনো সক্রিয় টাস্ক নেই।</p>`;
      return;
    }

    const cur = siteSettings.currency || "৳";
    tasksListEl.innerHTML = tasks
      .map(
        (t) => `
        <div class="card">
          <h4>${escapeHtml(t.title)}</h4>
          <p class="muted-small" style="margin:6px 0 10px;">${escapeHtml(t.description || "")}</p>
          <p style="margin-bottom:10px;">পুরস্কার: <strong>${cur}${Number(t.reward || 0).toFixed(2)}</strong></p>
          <button class="btn btn-primary btn-small" data-open-task="${t.id}">কাজ শুরু / জমা দিন</button>
        </div>`
      )
      .join("");

    tasksListEl.querySelectorAll("[data-open-task]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const task = tasks.find((item) => item.id === btn.dataset.openTask);
        if (!task) return;
        subTaskIdEl.value = task.id;
        modalTaskTitle.textContent = task.title;
        modalTaskDesc.textContent = task.description || "";
        if (task.link) {
          modalTaskLink.href = task.link;
          modalTaskLink.classList.remove("hidden");
        } else {
          modalTaskLink.classList.add("hidden");
        }
        subProofEl.value = "";
        taskModal.classList.remove("hidden");
      });
    });
  });
}

closeModalBtn.addEventListener("click", () => taskModal.classList.add("hidden"));

submissionForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  const taskId = subTaskIdEl.value;
  const proof = subProofEl.value.trim();

  try {
    await addDoc(collection(db, "submissions"), {
      userId: currentUser.uid,
      userEmail: currentUser.email,
      taskId,
      taskTitle: modalTaskTitle.textContent,
      proof,
      status: "pending",
      createdAt: serverTimestamp()
    });
    taskModal.classList.add("hidden");
    alert("আপনার টাস্ক সাবমিশন জমা হয়েছে। অ্যাডমিন যাচাই করে ব্যালেন্স যোগ করবেন।");
  } catch (err) {
    alert(`সাবমিট ব্যর্থ: ${err.message}`);
  }
});

// Withdraw Request
withdrawForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser || !currentUserData) return;

  const method = wdMethodEl.value;
  const account = document.getElementById("wd-account").value.trim();
  const amount = Number(document.getElementById("wd-amount").value);
  const currentBal = Number(currentUserData.balance || 0);

  if (amount <= 0 || amount > currentBal) {
    wdMessageEl.textContent = "পর্যাপ্ত ব্যালেন্স নেই বা পরিমাণ সঠিক নয়।";
    return;
  }

  try {
    await updateDoc(doc(db, "users", currentUser.uid), {
      balance: increment(-amount)
    });
    await addDoc(collection(db, "withdrawals"), {
      userId: currentUser.uid,
      userEmail: currentUser.email,
      method,
      account,
      amount,
      status: "pending",
      createdAt: serverTimestamp()
    });
    withdrawForm.reset();
    wdMessageEl.textContent = "উইথড্র রিকোয়েস্ট সফলভাবে পাঠানো হয়েছে!";
  } catch (err) {
    wdMessageEl.textContent = `ত্রুটি: ${err.message}`;
  }
});

// Submissions & Withdrawals History
function listenSubmissions(uid) {
  const q = query(collection(db, "submissions"), where("userId", "==", uid));
  unsubSubs = onSnapshot(q, (snap) => {
    const rows = [];
    snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
    mySubmissionsEl.innerHTML = rows.length
      ? rows
          .map(
            (s) => `
            <div class="card" style="padding:10px;">
              <strong>${escapeHtml(s.taskTitle || "টাস্ক")}</strong>
              <span class="badge badge-${s.status}">${s.status}</span>
              <p class="muted-small">${escapeHtml(s.proof || "")}</p>
            </div>`
          )
          .join("")
      : `<p class="muted-small">কোনো সাবমিশন নেই।</p>`;
  });
}

function listenWithdrawals(uid) {
  const q = query(collection(db, "withdrawals"), where("userId", "==", uid));
  unsubWithdrawals = onSnapshot(q, (snap) => {
    const rows = [];
    snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
    const cur = siteSettings.currency || "৳";
    myWithdrawalsEl.innerHTML = rows.length
      ? rows
          .map(
            (w) => `
            <div class="card" style="padding:10px;">
              <strong>${escapeHtml(w.method)} — ${cur}${Number(w.amount || 0).toFixed(2)}</strong>
              <span class="badge badge-${w.status}">${w.status}</span>
              <p class="muted-small">${escapeHtml(w.account || "")}</p>
            </div>`
          )
          .join("")
      : `<p class="muted-small">কোনো উইথড্র হিস্ট্রি নেই।</p>`;
  });
}

// Notifications
notifBtn.addEventListener("click", () => {
  notifDropdown.classList.toggle("hidden");
});

function listenNotifications() {
  const q = query(collection(db, "notifications"), orderBy("createdAt", "desc"));
  unsubNotifs = onSnapshot(
    q,
    (snap) => {
      const items = [];
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
      notifCountEl.textContent = items.length;
      notifDropdown.innerHTML = items.length
        ? items
            .map(
              (n) => `
              <div style="padding:8px;border-bottom:1px solid var(--border);">
                <strong>${escapeHtml(n.title || "নোটিশ")}</strong>
                <p class="muted-small">${escapeHtml(n.message || "")}</p>
              </div>`
            )
            .join("")
        : `<p class="muted-small">নতুন কোনো নোটিশ নেই।</p>`;
    },
    () => {
      notifCountEl.textContent = "0";
    }
  );
}

// Helpers
function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(str) {
  const clean = String(str ?? "").trim();
  if (/^(https?:\/\/|\/)/i.test(clean)) return escapeHtml(clean);
  return "#";
}

// Init
listenSettings();
listenBanners();