import {
  auth, db, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  doc, getDoc, setDoc, updateDoc, deleteDoc, collection, onSnapshot, addDoc, serverTimestamp, increment
} from "./firebase.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

let currentAdmin = null;
let socials = [];
let unsubs = [];

// ট্যাব সুইচ
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".admin-tab").forEach((s) => s.classList.add("hidden"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.remove("hidden");
    $("active-tab-title").textContent = btn.textContent.trim();
  });
});

// লগইন / লগআউট
$("admin-login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("admin-login-msg").textContent = "যাচাই হচ্ছে...";
  try {
    await signInWithEmailAndPassword(auth, $("admin-email").value.trim(), $("admin-password").value);
    $("admin-login-msg").textContent = "";
  } catch (err) {
    $("admin-login-msg").textContent = `ত্রুটি: ${err.message}`;
  }
});

$("admin-logout-btn").addEventListener("click", () => {
  unsubs.forEach((fn) => fn?.());
  unsubs = [];
  signOut(auth);
});

async function isAdminUser(user) {
  if (!user) return false;
  const tok = await user.getIdTokenResult(true);
  if (tok.claims?.admin === true) return true;
  const snap = await getDoc(doc(db, "admins", user.uid));
  return snap.exists() && snap.data().active === true;
}

onAuthStateChanged(auth, async (user) => {
  unsubs.forEach((fn) => fn?.());
  unsubs = [];

  if (!user) {
    currentAdmin = null;
    $("admin-login-screen").classList.remove("hidden");
    $("admin-panel").classList.add("hidden");
    return;
  }

  if (!(await isAdminUser(user))) {
    $("admin-login-msg").textContent = "অননুমোদিত অ্যাকাউন্ট! অ্যাডমিন অনুমতি নেই।";
    await signOut(auth);
    return;
  }

  currentAdmin = user;
  $("admin-user-email").textContent = user.email;
  $("admin-login-screen").classList.add("hidden");
  $("admin-panel").classList.remove("hidden");
  initListeners();
});

const saveConfig = (data, msgId, okText) =>
  setDoc(doc(db, "settings", "config"), { ...data, updatedAt: serverTimestamp() }, { merge: true })
    .then(() => ($(msgId).textContent = okText))
    .catch((err) => ($(msgId).textContent = `ত্রুটি: ${err.message}`));

function renderSocials() {
  $("social-list").innerHTML = socials.length
    ? socials.map((s, i) => `<div class="row-item"><div><strong>${esc(s.name)}</strong> — <span class="muted-small">${esc(s.url)}</span></div><button type="button" class="btn btn-danger btn-small" data-rm="${i}">মুছুন</button></div>`).join("")
    : `<p class="muted-small">কোনো সোশ্যাল লিংক নেই।</p>`;
  $("social-list").querySelectorAll("[data-rm]").forEach((b) => {
    b.onclick = () => { socials.splice(+b.dataset.rm, 1); renderSocials(); };
  });
}

function initListeners() {
  // সেটিংস, অ্যাডস, গ্রোথ
  unsubs.push(onSnapshot(doc(db, "settings", "config"), (snap) => {
    const d = snap.exists() ? snap.data() : {};
    $("cfg-site-name").value = d.siteName || "BD developer.com";
    $("cfg-tagline").value = d.tagline || "Task & Earn Platform";
    $("cfg-logo-url").value = d.logoUrl || "";
    $("cfg-currency").value = d.currency || "৳";
    $("cfg-about").value = d.aboutText || "";
    $("cfg-footer").value = d.footerText || "";
    $("cfg-ads-enabled").checked = Boolean(d.adsEnabled);
    $("cfg-adsense-client").value = d.adsenseClient || "";
    $("cfg-top-ad").value = d.topAdCode || "";
    $("cfg-middle-ad").value = d.middleAdCode || "";
    $("cfg-bottom-ad").value = d.bottomAdCode || "";
    $("cfg-daily-bonus").value = d.dailyBonusAmount ?? 5;
    $("cfg-ref-bonus").value = d.referralBonusAmount ?? 10;
    $("cfg-payment-methods").value = (d.paymentMethods || ["bKash", "Nagad", "Rocket"]).join(", ");
    socials = Array.isArray(d.socialLinks) ? [...d.socialLinks] : [];
    renderSocials();
  }));

  // ইউজার
  unsubs.push(onSnapshot(collection(db, "users"), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $("kpi-users").textContent = list.length;
    $("users-table-wrap").innerHTML = list.length
      ? `<table><thead><tr><th>নাম / ইমেইল</th><th>ব্যালেন্স</th><th>স্ট্যাটাস</th><th>অ্যাকশন</th></tr></thead><tbody>${list.map((u) => `
          <tr>
            <td><strong>${esc(u.name)}</strong><br><span class="muted-small">${esc(u.email)}</span></td>
            <td>${Number(u.balance || 0).toFixed(2)}</td>
            <td><span class="badge badge-${u.status || "active"}">${u.status || "active"}</span></td>
            <td>
              <button class="btn btn-warning btn-small" data-bal="${u.id}">+10</button>
              <button class="btn btn-ghost btn-small" data-blk="${u.id}" data-st="${u.status || "active"}">${u.status === "blocked" ? "চালু" : "ব্লক"}</button>
            </td>
          </tr>`).join("")}</tbody></table>`
      : `<p class="muted-small">কোনো ইউজার নেই।</p>`;

    $("users-table-wrap").querySelectorAll("[data-bal]").forEach((b) => {
      b.onclick = () => updateDoc(doc(db, "users", b.dataset.bal), { balance: increment(10), totalEarned: increment(10) });
    });
    $("users-table-wrap").querySelectorAll("[data-blk]").forEach((b) => {
      b.onclick = () => updateDoc(doc(db, "users", b.dataset.blk), { status: b.dataset.st === "blocked" ? "active" : "blocked" });
    });
  }));

  // টাস্ক
  unsubs.push(onSnapshot(collection(db, "tasks"), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $("kpi-tasks").textContent = list.length;
    $("admin-tasks-list").innerHTML = list.length
      ? list.map((t) => `<div class="row-item"><div><strong>${esc(t.title)}</strong> (${Number(t.reward || 0).toFixed(2)}) <span class="badge ${t.active ? "badge-approved" : "badge-rejected"}">${t.active ? "Active" : "Paused"}</span></div><div><button class="btn btn-ghost btn-small" data-tt="${t.id}" data-a="${t.active}">${t.active ? "বন্ধ" : "চালু"}</button><button class="btn btn-danger btn-small" data-dt="${t.id}">মুছুন</button></div></div>`).join("")
      : `<p class="muted-small">কোনো টাস্ক নেই।</p>`;
    $("admin-tasks-list").querySelectorAll("[data-tt]").forEach((b) => (b.onclick = () => updateDoc(doc(db, "tasks", b.dataset.tt), { active: b.dataset.a !== "true" })));
    $("admin-tasks-list").querySelectorAll("[data-dt]").forEach((b) => (b.onclick = () => deleteDoc(doc(db, "tasks", b.dataset.dt))));
  }));