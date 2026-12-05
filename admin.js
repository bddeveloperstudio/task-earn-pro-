import {
  auth, db, functions
} from "../firebase.js";

import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import {
  httpsCallable
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js";

const $ = id => document.getElementById(id);

const call = (name, data) =>
  httpsCallable(functions, name)(data);

$("adminLogin").onsubmit = async e => {
  e.preventDefault();

  try {
    await signInWithEmailAndPassword(
      auth,
      $("email").value,
      $("password").value
    );
  } catch (error) {
    $("msg").textContent = error.message;
  }
};

$("logout").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {

  if (!user) {
    $("loginBox").hidden = false;
    $("panel").hidden = true;
    return;
  }

  const token = await user.getIdTokenResult(true);

  if (token.claims.admin !== true) {
    $("msg").textContent =
      "এই অ্যাকাউন্টে Admin অনুমতি নেই।";

    await signOut(auth);
    return;
  }

  $("loginBox").hidden = true;
  $("panel").hidden = false;

  load();
});

$("taskForm").onsubmit = async e => {
  e.preventDefault();

  try {
    await addDoc(collection(db, "tasks"), {
      title: $("title").value.trim(),
      description: $("description").value.trim(),
      reward: Number($("reward").value),
      active: true,
      createdAt: serverTimestamp()
    });

    e.target.reset();
    load();

    $("status").textContent = "Task তৈরি হয়েছে";

  } catch (error) {
    $("status").textContent = error.message;
  }
};

async function load() {

  const ts = await getDocs(
    collection(db, "tasks")
  );

  $("tasks").innerHTML = "";

  ts.forEach(d => {

    const t = d.data();

    const el = document.createElement("div");
    el.className = "item";

    el.textContent =
      `${t.title} | ৳${t.reward} | ${t.active ? "Active" : "Inactive"} `;

    const toggle = document.createElement("button");

    toggle.textContent =
      t.active ? "বন্ধ করুন" : "চালু করুন";

    toggle.onclick = async () => {
      await updateDoc(doc(db, "tasks", d.id), {
        active: !t.active
      });

      load();
    };

    const del = document.createElement("button");

    del.textContent = "Delete";

    del.onclick = async () => {
      if (confirm("Task মুছবেন?")) {
        await deleteDoc(doc(db, "tasks", d.id));
        load();
      }
    };

    el.append(toggle, del);
    $("tasks").append(el);
  });

  const ss = await getDocs(
    query(
      collection(db, "submissions"),
      where("status", "==", "pending")
    )
  );

  $("subs").innerHTML = "";

  ss.forEach(d => {

    const x = d.data();

    const el = document.createElement("div");
    el.className = "item";

    el.textContent =
      `${x.taskTitle} — ${x.uid} — ${x.proof || "প্রমাণ নেই"} `;

    for (const action of [
      "approveSubmission",
      "rejectSubmission"
    ]) {

      const b = document.createElement("button");

      b.textContent =
        action === "approveSubmission"
          ? "Approve"
          : "Reject";

      b.onclick = async () => {
        try {
          await call(action, {
            submissionId: d.id
          });

          load();

        } catch (error) {
          $("status").textContent = error.message;
        }
      };

      el.append(b);
    }

    $("subs").append(el);
  });

  const ws = await getDocs(
    query(
      collection(db, "withdrawals"),
      where("status", "==", "pending")
    )
  );

  $("withdrawals").innerHTML = "";

  ws.forEach(d => {

    const w = d.data();

    const el = document.createElement("div");
    el.className = "item";

    el.textContent =
      `${w.uid} — ${w.method} — ${w.wallet} — ৳${w.amount} `;

    for (const action of [
      "approveWithdrawal",
      "rejectWithdrawal"
    ]) {

      const b = document.createElement("button");

      b.textContent =
        action === "approveWithdrawal"
          ? "Paid / Approve"
          : "Reject";

      b.onclick = async () => {
        try {
          await call(action, {
            withdrawalId: d.id
          });

          load();

        } catch (error) {
          $("status").textContent = error.message;
        }
      };

      el.append(b);
    }

    $("withdrawals").append(el);
  });
}