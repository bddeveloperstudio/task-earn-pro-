import {
  auth,
  db,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  onSnapshot,
  addDoc,
  serverTimestamp,
  increment
} from "./firebase.js";

// DOM
const loginScreen = document.getElementById("admin-login-screen");
const adminPanel = document.getElementById("admin-panel");
const loginForm = document.getElementById("admin-login-form");
const loginMsg = document.getElementById("admin-login-msg");
const logoutBtn = document.getElementById("admin-logout-btn");
const adminEmailEl = document.getElementById("admin-user-email");
const tabTitleEl = document.getElementById("active-tab-title");

let currentAdminUser = null;
let socialLinksDraft = [];
let unsubs = [];

// Navigation
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".admin-tab").forEach((s) => s.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.remove("hidden");
    tabTitleEl.textContent = btn.textContent.trim();
  });
});

// Admin Login
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginMsg.textContent = "যাচাই করা হচ্ছে...";
  const email = document.getElementById("admin-email").value.trim();
  const password = document.getElementById("admin-password").value;

  try {
    await signInWithEmailAndPassword(auth, email, password);
    loginMsg.textContent = "";
  } catch (err) {
    loginMsg.textContent = `লগইন ব্যর্থ: ${err.message}`;
  }
});

logoutBtn.addEventListener("click", async () => {
  clearAdminListeners();
  await signOut(auth);
});

function clearAdminListeners() {
  unsubs.forEach((fn) => {
    if (typeof fn === "function") fn();
  });
  unsubs = [];
}

// Strict Admin Verification (Custom Claim OR admins/{uid} active doc)
async function verifyIsAdmin(user) {
  if (!user) return false;
  const tokenResult = await user.getIdTokenResult(true);
  if (tokenResult.claims?.admin === true) return true;

  const adminSnap = await getDoc(doc(db, "admins", user.uid));
  return adminSnap.exists() && adminSnap.data().active === true;
}

onAuthStateChanged(auth, async (user) => {
  clearAdminListeners();

  if (!user) {
    currentAdminUser = null;
    loginScreen.classList.remove("hidden");
    adminPanel.classList.add("hidden");
    return;
  }

  const allowed = await verifyIsAdmin(user);
  if (!allowed) {
    loginMsg.textContent = "অননুমোদিত অ্যাক্সেস! এই অ্যাকাউন্টে অ্যাডমিন অনুমতি নেই।";
    await signOut(auth);
    return;
  }

  currentAdminUser = user;
  adminEmailEl.textContent = user.email;
  loginScreen.classList.add("hidden");
  adminPanel.classList.remove("hidden");

  startAdminListeners();
});

function startAdminListeners() {
  listenAdminSettings();
  listenUsers();
  listenTasksAdmin();
  listenSubmissionsAdmin();
  listenWithdrawalsAdmin();
  listenBannersAdmin();
  listenNotificationsAdmin();
  listenReferralsAdmin();
  listenAdminsList();
}

// 1. Settings + Ads + Growth Config
function listenAdminSettings() {
  const unsub = onSnapshot(doc(db, "settings", "config"), (snap) => {
    const d = snap.exists() ? snap.data() : {};

    document.getElementById("cfg-site-name").value = d.siteName || "BD developer.com";
    document.getElementById("cfg-tagline").value = d.tagline || "Task & Earn Platform";
    document.getElementById("cfg-logo-url").value = d.logoUrl || "";
    document.getElementById("cfg-currency").value = d.currency || "৳";
    document.getElementById("cfg-about").value = d.aboutText || "";
    document.getElementById("cfg-footer").value = d.footerText || "";

    document.getElementById("cfg-ads-enabled").checked = Boolean(d.adsEnabled);
    document.getElementById("cfg-adsense-client").value = d.adsenseClient || "";
    document.getElementById("cfg-top-ad").value = d.topAdCode || "";
    document.getElementById("cfg-middle-ad").value = d.middleAdCode || "";
    document.getElementById("cfg-bottom-ad").value = d.bottomAdCode || "";

    document.getElementById("cfg-daily-bonus").value = d.dailyBonusAmount ?? 5;
    document.getElementById("cfg-ref-bonus").value = d.referralBonusAmount ?? 10;
    document.getElementById("cfg-payment-methods").value = Array.isArray(d.paymentMethods)
      ? d.paymentMethods.join(", ")
      : "bKash, Nagad, Rocket";

    socialLinksDraft = Array.isArray(d.socialLinks) ? [...d.socialLinks] : [];
    renderSocialDraft();
  });
  unsubs.push(unsub);
}

document.getElementById("settings-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("settings-msg");
  try {
    await setDoc(
      doc(db, "settings", "config"),
      {
        siteName: document.getElementById("cfg-site-name").value.trim(),
        tagline: document.getElementById("cfg-tagline").value.trim(),
        logoUrl: document.getElementById("cfg-logo-url").value.trim(),
        currency: document.getElementById("cfg-currency").value.trim() || "৳",
        aboutText: document.getElementById("cfg-about").value.trim(),
        footerText: document.getElementById("cfg-footer").value.trim(),
        adsEnabled: document.getElementById("cfg-ads-enabled").checked,
        adsenseClient: document.getElementById("cfg-adsense-client").value.trim(),
        topAdCode: document.getElementById("cfg-top-ad").value,
        middleAdCode: document.getElementById("cfg-middle-ad").value,
        bottomAdCode: document.getElementById("cfg-bottom-ad").value,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    msgEl.textContent = "ওয়েবসাইট ও অ্যাড সেটিংস সফলভাবে সেভ হয়েছে!";
  } catch (err) {
    msgEl.textContent = `ত্রুটি: ${err.message}`;
  }
});

// Social Media Links
document.getElementById("social-add-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("social-name").value.trim();
  const url = document.getElementById("social-url").value.trim();
  if (!name || !url) return;
  socialLinksDraft.push({ name, url });
  e.target.reset();
  renderSocialDraft();
});

function renderSocialDraft() {
  const wrap = document.getElementById("social-list");
  wrap.innerHTML = socialLinksDraft.length
    ? socialLinksDraft
        .map(
          (item, idx) => `
          <div class="row-item">
            <div><strong>${escapeHtml(item.name)}</strong> — <span class="muted-small">${escapeHtml(item.url)}</span></div>
            <button type="button" class="btn btn-danger btn-small" data-rm-social="${idx}">মুছুন</button>
          </div>`
        )
        .join("")
    : `<p class="muted-small">কোনো সোশ্যাল লিংক যোগ করা হয়নি।</p>`;

  wrap.querySelectorAll("[data-rm-social]").forEach((btn) => {
    btn.addEventListener("click", () => {
      socialLinksDraft.splice(Number(btn.dataset.rmSocial), 1);
      renderSocialDraft();
    });
  });
}

document.getElementById("save-social-btn").addEventListener("click", async () => {
  const msgEl = document.getElementById("social-msg");
  try {
    await setDoc(
      doc(db, "settings", "config"),
      { socialLinks: socialLinksDraft, updatedAt: serverTimestamp() },
      { merge: true }
    );
    msgEl.textContent = "সোশ্যাল লিংকগুলো সেভ হয়েছে!";
  } catch (err) {
    msgEl.textContent = `ত্রুটি: ${err.message}`;
  }
});

// Growth & Payment Config
document.getElementById("growth-config-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("growth-msg");
  const methodsRaw = document.getElementById("cfg-payment-methods").value;
  const paymentMethods = methodsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    await setDoc(
      doc(db, "settings", "config"),
      {
        dailyBonusAmount: Number(document.getElementById("cfg-daily-bonus").value) || 0,
        referralBonusAmount: Number(document.getElementById("cfg-ref-bonus").value) || 0,
        paymentMethods,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    msgEl.textContent = "রেফারেল, বোনাস ও পেমেন্ট সেটিংস সেভ হয়েছে!";
  } catch (err) {
    msgEl.textContent = `ত্রুটি: ${err.message}`;
  }
});

// 2. Users Management
function listenUsers() {
  const unsub = onSnapshot(collection(db, "users"), (snap) => {
    const users = [];
    snap.forEach((d) => users.push({ id: d.id, ...d.data() }));
    document.getElementById("kpi-users").textContent = users.length;

    const wrap = document.getElementById("users-table-wrap");
    if (!users.length) {
      wrap.innerHTML = `<p class="muted-small">কোনো ইউজার নেই।</p>`;
      return;
    }

    wrap.innerHTML = `
      <table>
        <thead>
          <tr>
            <th>নাম / ইমেইল</th>
            <th>ব্যালেন্স</th>
            <th>স্ট্যাটাস</th>
            <th>অ্যাকশন</th>
          </tr>
        </thead>
        <tbody>
          ${users
            .map(
              (u) => `
              <tr>
                <td><strong>${escapeHtml(u.name || "")}</strong><br><span class="muted-small">${escapeHtml(u.email || "")}</span></td>
                <td>${Number(u.balance || 0).toFixed(2)}</td>
                <td><span class="badge badge-${u.status || "active"}">${u.status || "active"}</span></td>
                <td>
                  <button class="btn btn-warning btn-small" data-add-bal="${u.id}">+10 ব্যালেন্স</button>
                  <button class="btn btn-ghost btn-small" data-toggle-user="${u.id}" data-status="${u.status || "active"}">
                    ${u.status === "blocked" ? "সক্রিয় করুন" : "ব্লক করুন"}
                  </button>
                </td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>`;

    wrap.querySelectorAll("[data-add-bal]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await updateDoc(doc(db, "users", btn.dataset.addBal), {
          balance: increment(10),
          totalEarned: increment(10)
        });
      });
    });

    wrap.querySelectorAll("[data-toggle-user]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextStatus = btn.dataset.status === "blocked" ? "active" : "blocked";
        await updateDoc(doc(db, "users", btn.dataset.toggleUser), { status: nextStatus });
      });
    });
  });
  unsubs.push(unsub);
}

// 3. Tasks & Submissions
document.getElementById("task-create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "tasks"), {
    title: document.getElementById("task-title").value.trim(),
    description: document.getElementById("task-desc").value.trim(),
    link: document.getElementById("task-link").value.trim(),
    reward: Number(document.getElementById("task-reward").value) || 0,
    active: true,
    createdAt: serverTimestamp()
  });
  e.target.reset();
});

function listenTasksAdmin() {
  const unsub = onSnapshot(collection(db, "tasks"), (snap) => {
    const tasks = [];
    snap.forEach((d) => tasks.push({ id: d.id, ...d.data() }));
    document.getElementById("kpi-tasks").textContent = tasks.length;

    const wrap = document.getElementById("admin-tasks-list");
    wrap.innerHTML = tasks.length
      ? tasks
          .map(
            (t) => `
            <div class="row-item">
              <div>
                <strong>${escapeHtml(t.title)}</strong> — ${Number(t.reward || 0).toFixed(2)}
                <span class="badge ${t.active ? "badge-approved" : "badge-rejected"}">${t.active ? "Active" : "Paused"}</span>
              </div>
              <div>
                <button class="btn btn-ghost btn-small" data-toggle-task="${t.id}" data-active="${t.active}">
                  ${t.active ? "বন্ধ করুন" : "চালু করুন"}
                </button>
                <button class="btn btn-danger btn-small" data-del-task="${t.id}">মুছুন</button>
              </div>
            </div>`
          )
          .join("")
      : `<p class="muted-small">কোনো টাস্ক তৈরি করা হয়নি।</p>`;

    wrap.querySelectorAll("[data-toggle-task]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await updateDoc(doc(db, "tasks", btn.dataset.toggleTask), {
          active: btn.dataset.active !== "true"
        });
      });
    });

    wrap.querySelectorAll("[data-del-task]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await deleteDoc(doc(db, "tasks", btn.dataset.delTask));
      });
    });
  });
  unsubs.push(unsub);
}

function listenSubmissionsAdmin() {
  const unsub = onSnapshot(collection(db, "submissions"), (snap) => {
    const subs = [];
    snap.forEach((d) => subs.push({ id: d.id, ...d.data() }));
    const pendingCount = subs.filter((s) => s.status === "pending").length;
    document.getElementById("kpi-subs").textContent = pendingCount;

    const wrap = document.getElementById("admin-submissions-list");
    wrap.innerHTML = subs.length
      ? subs
          .map(
            (s) => `
            <div class="row-item">
              <div>
                <strong>${escapeHtml(s.taskTitle || "টাস্ক")}</strong> — <span class="muted-small">${escapeHtml(s.userEmail || "")}</span>
                <span class="badge badge-${s.status}">${s.status}</span>
                <p class="muted-small">${escapeHtml(s.proof || "")}</p>
              </div>
              ${
                s.status === "pending"
                  ? `<div>
                      <button class="btn btn-success btn-small" data-approve-sub="${s.id}" data-uid="${s.userId}" data-tid="${s.taskId}">Approve</button>
                      <button class="btn btn-danger btn-small" data-reject-sub="${s.id}">Reject</button>
                    </div>`
                  : ""
              }
            </div>`
          )
          .join("")
      : `<p class="muted-small">কোনো সাবমিশন নেই।</p>`;

    wrap.querySelectorAll("[data-approve-sub]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const taskSnap = await getDoc(doc(db, "tasks", btn.dataset.tid));
        const reward = taskSnap.exists() ? Number(taskSnap.data().reward || 0) : 0;

        await updateDoc(doc(db, "submissions", btn.dataset.approveSub), { status: "approved" });
        if (reward > 0 && btn.dataset.uid) {
          await updateDoc(doc(db, "users", btn.dataset.uid), {
            balance: increment(reward),
            totalEarned: increment(reward)
          });
        }
      });
    });

    wrap.querySelectorAll("[data-reject-sub]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await updateDoc(doc(db, "submissions", btn.dataset.rejectSub), { status: "rejected" });
      });
    });
  });
  unsubs.push(unsub);
}

// 4. Withdrawals
function listenWithdrawalsAdmin() {
  const unsub = onSnapshot(collection(db, "withdrawals"), (snap) => {
    const list = [];
    snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
    document.getElementById("kpi-wd").textContent = list.filter((w) => w.status === "pending").length;

    const wrap = document.getElementById("admin-withdrawals-list");
    wrap.innerHTML = list.length
      ? list
          .map(
            (w) => `
            <div class="row-item">
              <div>
                <strong>${escapeHtml(w.method)} — ${Number(w.amount || 0).toFixed(2)}</strong>
                <span class="badge badge-${w.status}">${w.status}</span>
                <p class="muted-small">ইউজার: ${escapeHtml(w.userEmail || "")} | নম্বর: ${escapeHtml(w.account || "")}</p>
              </div>
              ${
                w.status === "pending"
                  ? `<div>
                      <button class="btn btn-success btn-small" data-wd-approve="${w.id}">Approve</button>
                      <button class="btn btn-danger btn-small" data-wd-reject="${w.id}" data-uid="${w.userId}" data-amt="${w.amount}">Reject & Refund</button>
                    </div>`
                  : ""
              }
            </div>`
          )
          .join("")
      : `<p class="muted-small">কোনো উইথড্র রিকোয়েস্ট নেই।</p>`;

    wrap.querySelectorAll("[data-wd-approve]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await updateDoc(doc(db, "withdrawals", btn.dataset.wdApprove), { status: "approved" });
      });
    });

    wrap.querySelectorAll("[data-wd-reject]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const amt = Number(btn.dataset.amt || 0);
        await updateDoc(doc(db, "withdrawals", btn.dataset.wdReject), { status: "rejected" });
        if (amt > 0 && btn.dataset.uid) {
          await updateDoc(doc(db, "users", btn.dataset.uid), { balance: increment(amt) });
        }
      });
    });
  });
  unsubs.push(unsub);
}

// 5. Banners & Notifications
document.getElementById("banner-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "banners"), {
    title: document.getElementById("banner-title").value.trim(),
    message: document.getElementById("banner-msg").value.trim(),
    link: document.getElementById("banner-link").value.trim(),
    active: true,
    createdAt: serverTimestamp()
  });
  e.target.reset();
});

function listenBannersAdmin() {
  const unsub = onSnapshot(collection(db, "banners"), (snap) => {
    const list = [];
    snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
    const wrap = document.getElementById("admin-banners-list");
    wrap.innerHTML = list
      .map(
        (b) => `
        <div class="row-item">
          <div><strong>${escapeHtml(b.title)}</strong> — <span class="muted-small">${escapeHtml(b.message)}</span></div>
          <button class="btn btn-danger btn-small" data-del-banner="${b.id}">মুছুন</button>
        </div>`
      )
      .join("");
    wrap.querySelectorAll("[data-del-banner]").forEach((btn) => {
      btn.addEventListener("click", () => deleteDoc(doc(db, "banners", btn.dataset.delBanner)));
    });
  });
  unsubs.push(unsub);
}

document.getElementById("notif-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "notifications"), {
    title: document.getElementById("notif-title").value.trim(),
    message: document.getElementById("notif-msg").value.trim(),
    createdAt: serverTimestamp()
  });
  e.target.reset();
});

function listenNotificationsAdmin() {
  const unsub = onSnapshot(collection(db, "notifications"), (snap) => {
    const list = [];
    snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
    const wrap = document.getElementById("admin-notifs-list");
    wrap.innerHTML = list
      .map(
        (n) => `
        <div class="row-item">
          <div><strong>${escapeHtml(n.title)}</strong> — <span class="muted-small">${escapeHtml(n.message)}</span></div>
          <button class="btn btn-danger btn-small" data-del-notif="${n.id}">মুছুন</button>
        </div>`
      )
      .join("");
    wrap.querySelectorAll("[data-del-notif]").forEach((btn) => {
      btn.addEventListener("click", () => deleteDoc(doc(db, "notifications", btn.dataset.delNotif)));
    });
  });
  unsubs.push(unsub);
}

// 6. Referrals List
function listenReferralsAdmin() {
  const unsub = onSnapshot(collection(db, "referrals"), (snap) => {
    const list = [];
    snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
    const wrap = document.getElementById("admin-referrals-list");
    wrap.innerHTML = list.length
      ? list
          .map(
            (r) => `
            <div class="row-item">
              <div>
                <strong>কোড: ${escapeHtml(r.usedCode || "")}</strong> — <span class="muted-small">${escapeHtml(r.referredEmail || "")}</span>
                <span class="badge badge-${r.status || "pending"}">${r.status || "pending"}</span>
              </div>
              ${
                r.status 