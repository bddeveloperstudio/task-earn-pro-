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
// সাবমিশন
  unsubs.push(onSnapshot(collection(db, "submissions"), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $("kpi-subs").textContent = list.filter((s) => s.status === "pending").length;
    $("admin-submissions-list").innerHTML = list.length
      ? list.map((s) => `<div class="row-item"><div><strong>${esc(s.taskTitle)}</strong> — <span class="muted-small">${esc(s.userEmail)}</span> <span class="badge badge-${s.status}">${s.status}</span><p class="muted-small">${esc(s.proof)}</p></div>${s.status === "pending" ? `<div><button class="btn btn-success btn-small" data-ap="${s.id}" data-u="${s.userId}" data-t="${s.taskId}">Approve</button><button class="btn btn-danger btn-small" data-rj="${s.id}">Reject</button></div>` : ""}</div>`).join("")
      : `<p class="muted-small">কোনো সাবমিশন নেই।</p>`;

    $("admin-submissions-list").querySelectorAll("[data-ap]").forEach((b) => {
      b.onclick = async () => {
        const tSnap = await getDoc(doc(db, "tasks", b.dataset.t));
        const rew = tSnap.exists() ? Number(tSnap.data().reward || 0) : 0;
        await updateDoc(doc(db, "submissions", b.dataset.ap), { status: "approved" });
        if (rew > 0 && b.dataset.u) await updateDoc(doc(db, "users", b.dataset.u), { balance: increment(rew), totalEarned: increment(rew) });
      };
    });
    $("admin-submissions-list").querySelectorAll("[data-rj]").forEach((b) => (b.onclick = () => updateDoc(doc(db, "submissions", b.dataset.rj), { status: "rejected" })));
  }));

  // উইথড্র
  unsubs.push(onSnapshot(collection(db, "withdrawals"), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $("kpi-wd").textContent = list.filter((w) => w.status === "pending").length;
    $("admin-withdrawals-list").innerHTML = list.length
      ? list.map((w) => `<div class="row-item"><div><strong>${esc(w.method)} — ${Number(w.amount || 0).toFixed(2)}</strong> <span class="badge badge-${w.status}">${w.status}</span><p class="muted-small">${esc(w.userEmail)} | ${esc(w.account)}</p></div>${w.status === "pending" ? `<div><button class="btn btn-success btn-small" data-wa="${w.id}">Approve</button><button class="btn btn-danger btn-small" data-wr="${w.id}" data-u="${w.userId}" data-a="${w.amount}">Reject</button></div>` : ""}</div>`).join("")
      : `<p class="muted-small">কোনো উইথড্র নেই।</p>`;

    $("admin-withdrawals-list").querySelectorAll("[data-wa]").forEach((b) => (b.onclick = () => updateDoc(doc(db, "withdrawals", b.dataset.wa), { status: "approved" })));
    $("admin-withdrawals-list").querySelectorAll("[data-wr]").forEach((b) => {
      b.onclick = async () => {
        await updateDoc(doc(db, "withdrawals", b.dataset.wr), { status: "rejected" });
        const amt = Number(b.dataset.a || 0);
        if (amt > 0 && b.dataset.u) await updateDoc(doc(db, "users", b.dataset.u), { balance: increment(amt) });
      };
    });
  }));

  // ব্যানার, নোটিশ, রেফারেল, অ্যাডমিন
  bindSimpleCollection("banners", "admin-banners-list", (b) => `<div><strong>${esc(b.title)}</strong> — <span class="muted-small">${esc(b.message)}</span></div>`, "del-ban");
  bindSimpleCollection("notifications", "admin-notifs-list", (n) => `<div><strong>${esc(n.title)}</strong> — <span class="muted-small">${esc(n.message)}</span></div>`, "del-not");

  unsubs.push(onSnapshot(collection(db, "referrals"), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $("admin-referrals-list").innerHTML = list.length
      ? list.map((r) => `<div class="row-item"><div><strong>${esc(r.usedCode)}</strong> — <span class="muted-small">${esc(r.referredEmail)}</span> <span class="badge badge-${r.status || "pending"}">${r.status || "pending"}</span></div>${r.status === "pending" ? `<button class="btn btn-success btn-small" data-rf="${r.id}" data-u="${r.referredId}" data-a="${r.bonusAmount || 0}">বোনাস দিন</button>` : ""}</div>`).join("")
      : `<p class="muted-small">কোনো রেফারেল নেই।</p>`;
    $("admin-referrals-list").querySelectorAll("[data-rf]").forEach((b) => {
      b.onclick = async () => {
        await updateDoc(doc(db, "referrals", b.dataset.rf), { status: "approved" });
        const amt = Number(b.dataset.a || 0);
        if (amt > 0 && b.dataset.u) await updateDoc(doc(db, "users", b.dataset.u), { balance: increment(amt), totalEarned: increment(amt) });
      };
    });
  }));

  unsubs.push(onSnapshot(collection(db, "admins"), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $("admins-list").innerHTML = list.map((a) => `<div class="row-item"><div><strong>${esc(a.email || a.id)}</strong> <span class="muted-small">(${esc(a.role || "admin")})</span> <span class="badge ${a.active ? "badge-approved" : "badge-blocked"}">${a.active ? "Active" : "Disabled"}</span></div><button class="btn btn-ghost btn-small" data-ta="${a.id}" data-ac="${a.active}">${a.active ? "বন্ধ" : "চালু"}</button></div>`).join("");
    $("admins-list").querySelectorAll("[data-ta]").forEach((b) => (b.onclick = () => updateDoc(doc(db, "admins", b.dataset.ta), { active: b.dataset.ac !== "true" })));
  }));
}

function bindSimpleCollection(colName, targetId, renderFn, attrKey) {
  unsubs.push(onSnapshot(collection(db, colName), (snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    $(targetId).innerHTML = list.map((item) => `<div class="row-item">${renderFn(item)}<button class="btn btn-danger btn-small" data-${attrKey}="${item.id}">মুছুন</button></div>`).join("");
    $(targetId).querySelectorAll(`[data-${attrKey}]`).forEach((b) => (b.onclick = () => deleteDoc(doc(db, colName, b.dataset[attrKey]))));
  }));
}

// ফর্ম সাবমিট হ্যান্ডলার
$("settings-form").addEventListener("submit", (e) => {
  e.preventDefault();
  saveConfig({
    siteName: $("cfg-site-name").value.trim(),
    tagline: $("cfg-tagline").value.trim(),
    logoUrl: $("cfg-logo-url").value.trim(),
    currency: $("cfg-currency").value.trim() || "৳",
    aboutText: $("cfg-about").value.trim(),
    footerText: $("cfg-footer").value.trim(),
    adsEnabled: $("cfg-ads-enabled").checked,
    adsenseClient: $("cfg-adsense-client").value.trim(),
    topAdCode: $("cfg-top-ad").value,
    middleAdCode: $("cfg-middle-ad").value,
    bottomAdCode: $("cfg-bottom-ad").value
  }, "settings-msg", "সেটিংস সেভ হয়েছে!");
});

$("social-add-form").addEventListener("submit", (e) => {
  e.preventDefault();
  socials.push({ name: $("social-name").value.trim(), url: $("social-url").value.trim() });
  e.target.reset();
  renderSocials();
});

$("save-social-btn").addEventListener("click", () => saveConfig({ socialLinks: socials }, "social-msg", "সোশ্যাল লিংক সেভ হয়েছে!"));

$("growth-config-form").addEventListener("submit", (e) => {
  e.preventDefault();
  saveConfig({
    dailyBonusAmount: Number($("cfg-daily-bonus").value) || 0,
    referralBonusAmount: Number($("cfg-ref-bonus").value) || 0,
    paymentMethods: $("cfg-payment-methods").value.split(",").map((s) => s.trim()).filter(Boolean)
  }, "growth-msg", "কনফিগ সেভ হয়েছে!");
});

$("task-create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "tasks"), {
    title: $("task-title").value.trim(),
    description: $("task-desc").value.trim(),
    link: $("task-link").value.trim(),
    reward: Number($("task-reward").value) || 0,
    active: true,
    createdAt: serverTimestamp()
  });
  e.target.reset();
});

$("banner-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "banners"), {
    title: $("banner-title").value.trim(),
    message: $("banner-msg").value.trim(),
    link: $("banner-link").value.trim(),
    active: true,
    createdAt: serverTimestamp()
  });
  e.target.reset();
});

$("notif-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "notifications"), {
    title: $("notif-title").value.trim(),
    message: $("notif-msg").value.trim(),
    createdAt: serverTimestamp()
  });
  e.target.reset();
});

$("add-admin-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const uid = $("new-admin-uid").value.trim();
  await setDoc(doc(db, "admins", uid), {
    uid,
    email: $("new-admin-email").value.trim(),
    role: $("new-admin-role").value,
    active: true,
    addedBy: currentAdmin?.uid || "",
    createdAt: serverTimestamp()
  });
  e.target.reset();
});