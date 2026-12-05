import {
  auth, db, functions
} from "./firebase.js";

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import {
  httpsCallable
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js";

const $ = id => document.getElementById(id);

const call = (name, data) =>
  httpsCallable(functions, name)(data);

$("tabLogin").onclick = () => {
  $("loginForm").hidden = false;
  $("registerForm").hidden = true;
};

$("tabRegister").onclick = () => {
  $("loginForm").hidden = true;
  $("registerForm").hidden = false;
};

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    await signInWithEmailAndPassword(
      auth,
      $("loginEmail").value,
      $("loginPassword").value
    );
  } catch (error) {
    $("authMsg").textContent = error.message;
  }
});

$("registerForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    const credential =
      await createUserWithEmailAndPassword(
        auth,
        $("regEmail").value,
        $("regPassword").value
      );

    await updateProfile(credential.user, {
      displayName: $("regName").value.trim()
    });

    await call("createProfile", {
      name: $("regName").value.trim()
    });

  } catch (error) {
    $("authMsg").textContent = error.message;
  }
});

$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async user => {
  $("authState").textContent =
    user ? "লগইন করা" : "অতিথি";

  $("authCard").hidden = !!user;
  $("userArea").hidden = !user;

  if (!user) return;

  $("welcome").textContent =
    `স্বাগতম, ${user.displayName || user.email}`;

  onSnapshot(
    doc(db, "users", user.uid),
    snapshot => {
      $("balance").textContent =
        Number(snapshot.data()?.balance || 0).toFixed(2);
    }
  );

  loadTasks();
  loadSubs(user.uid);
});

async function loadTasks() {
  const snapshot = await getDocs(
    query(
      collection(db, "tasks"),
      where("active", "==", true)
    )
  );

  $("tasks").innerHTML = "";

  snapshot.forEach(d => {
    const task = d.data();

    const el = document.createElement("article");
    el.className = "task";

    const title = document.createElement("h3");
    title.textContent = task.title || "Task";

    const desc = document.createElement("p");
    desc.textContent = task.description || "";

    const reward = document.createElement("p");
    reward.textContent =
      `Reward: ৳${Number(task.reward || 0).toFixed(2)}`;

    const button = document.createElement("button");
    button.textContent = "জমা দিন";
    button.onclick = () => submitTask(d.id);

    el.append(title, desc, reward, button);
    $("tasks").append(el);
  });

  if (!$("tasks").children.length) {
    $("tasks").textContent = "এখন কোনো কাজ নেই।";
  }
}

async function submitTask(taskId) {
  const proof = prompt("প্রমাণের লিংক দিন:");

  if (proof === null) return;

  try {
    await call("submitTask", {
      taskId,
      proof
    });

    alert("জমা হয়েছে। Admin যাচাই করবেন।");

  } catch (error) {
    alert(error.message);
  }
}

async function loadSubs(uid) {
  const snapshot = await getDocs(
    query(
      collection(db, "submissions"),
      where("uid", "==", uid)
    )
  );

  $("mySubs").innerHTML = "";

  snapshot.forEach(d => {
    const p = document.createElement("p");

    p.textContent =
      `${d.data().taskTitle || "Task"} — ${d.data().status || "pending"}`;

    $("mySubs").append(p);
  });

  if (!$("mySubs").children.length) {
    $("mySubs").textContent = "এখনো কোনো জমা নেই।";
  }
}

$("withdrawForm").addEventListener("submit", async e => {
  e.preventDefault();

  try {
    await call("requestWithdrawal", {
      method: $("method").value,
      wallet: $("wallet").value.trim(),
      amount: Number($("amount").value)
    });

    $("withdrawMsg").textContent =
      "অনুরোধ জমা হয়েছে।";

    e.target.reset();

  } catch (error) {
    $("withdrawMsg").textContent = error.message;
  }
});