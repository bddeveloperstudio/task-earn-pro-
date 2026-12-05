const {
  onCall,
  HttpsError
} = require("firebase-functions/v2/https");

const {
  initializeApp
} = require("firebase-admin/app");

const {
  getFirestore,
  FieldValue
} = require("firebase-admin/firestore");

initializeApp();

const db = getFirestore();

function requireUser(req) {
  if (!req.auth) {
    throw new HttpsError(
      "unauthenticated",
      "লগইন করুন"
    );
  }

  return req.auth.uid;
}

function requireAdmin(req) {
  const uid = requireUser(req);

  if (req.auth.token.admin !== true) {
    throw new HttpsError(
      "permission-denied",
      "Admin অনুমতি প্রয়োজন"
    );
  }

  return uid;
}

// Create User Profile
exports.createProfile = onCall(async req => {

  const uid = requireUser(req);

  const name = String(
    req.data.name || ""
  ).trim().slice(0, 80);

  if (!name) {
    throw new HttpsError(
      "invalid-argument",
      "নাম দিন"
    );
  }

  const ref = db.doc(`users/${uid}`);
  const snap = await ref.get();

  if (!snap.exists) {
    await ref.create({
      name,
      email: req.auth.token.email || "",
      balance: 0,
      status: "active",
      createdAt: FieldValue.serverTimestamp()
    });
  }

  return { ok: true };
});

// Submit Task
exports.submitTask = onCall(async req => {

  const uid = requireUser(req);

  const taskId = String(req.data.taskId || "");
  const proof = String(req.data.proof || "").slice(0, 1000);

  if (!taskId) {
    throw new HttpsError(
      "invalid-argument",
      "Task নির্বাচন করুন"
    );
  }

  const task = await db.doc(`tasks/${taskId}`).get();

  if (!task.exists || task.data().active !== true) {
    throw new HttpsError(
      "not-found",
      "Task পাওয়া যায়নি"
    );
  }

  const user = await db.doc(`users/${uid}`).get();

  if (!user.exists || user.data().status !== "active") {
    throw new HttpsError(
      "permission-denied",
      "অ্যাকাউন্ট সক্রিয় নয়"
    );
  }

  const prior = await db.collection("submissions")
    .where("uid", "==", uid)
    .where("taskId", "==", taskId)
    .where("status", "==", "pending")
    .limit(1)
    .get();

  if (!prior.empty) {
    throw new HttpsError(
      "already-exists",
      "এই Task-এর জমা Pending আছে"
    );
  }

  const ref = await db.collection("submissions").add({
    uid,
    taskId,
    taskTitle: task.data().title,
    proof,
    status: "pending",
    createdAt: FieldValue.serverTimestamp()
  });

  return { id: ref.id };
});

// Request Withdrawal
exports.requestWithdrawal = onCall(async req => {

  const uid = requireUser(req);

  const amount = Number(req.data.amount);
  const method = String(req.data.method || "");
  const wallet = String(req.data.wallet || "").trim();

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 100000 ||
    !["bKash", "Nagad", "Rocket"].includes(method) ||
    wallet.length < 8 ||
    wallet.length > 30
  ) {
    throw new HttpsError(
      "invalid-argument",
      "তথ্য সঠিকভাবে দিন"
    );
  }

  const userRef = db.doc(`users/${uid}`);
  const withdrawRef = db.collection("withdrawals").doc();

  await db.runTransaction(async tx => {

    const u = await tx.get(userRef);

    if (!u.exists || u.data().status !== "active") {
      throw new HttpsError(
        "failed-precondition",
        "অ্যাকাউন্ট সক্রিয় নয়"
      );
    }

    const balance = Number(u.data().balance || 0);

    if (balance < amount) {
      throw new HttpsError(
        "failed-precondition",
        "পর্যাপ্ত ব্যালেন্স নেই"
      );
    }

    tx.update(userRef, {
      balance: balance - amount
    });

    tx.create(withdrawRef, {
      uid,
      amount,
      method,
      wallet,
      status: "pending",
      createdAt: FieldValue.serverTimestamp()
    });

  });

  return { ok: true };
});

// Approve Submission
exports.approveSubmission = onCall(async req => {

  const admin = requireAdmin(req);
  const id = String(req.data.submissionId || "");

  if (!id) {
    throw new HttpsError("invalid-argument", "ID নেই");
  }

  await db.runTransaction(async tx => {

    const sr = db.doc(`submissions/${id}`);
    const s = await tx.get(sr);

    if (!s.exists || s.data().status !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "Submission pending নয়"
      );
    }

    const d = s.data();

    const tr = db.doc(`tasks/${d.taskId}`);
    const ur = db.doc(`users/${d.uid}`);

    const t = await tx.get(tr);
    const u = await tx.get(ur);

    if (!t.exists || !u.exists) {
      throw new HttpsError(
        "not-found",
        "Task/User নেই"
      );
    }

    const reward = Number(t.data().reward);

    if (!Number.isFinite(reward) || reward < 0) {
      throw new HttpsError(
        "failed-precondition",
        "Reward ভুল"
      );
    }

    tx.update(ur, {
      balance: Number(u.data().balance || 0) + reward
    });

    tx.update(sr, {
      status: "approved",
      reviewedAt: FieldValue.serverTimestamp(),
      reviewedBy: admin,
      reward
    });

    tx.create(db.collection("adminLogs").doc(), {
      admin,
      action: "approveSubmission",
      target: id,
      createdAt: FieldValue.serverTimestamp()
    });

  });

  return { ok: true };
});

// Reject Submission
exports.rejectSubmission = onCall(async req => {

  const admin = requireAdmin(req);
  const id = String(req.data.submissionId || "");

  const ref = db.doc(`submissions/${id}`);

  await db.runTransaction(async tx => {

    const s = await tx.get(ref);

    if (!s.exists || s.data().status !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "Pending নয়"
      );
    }

    tx.update(ref, {
      status: "rejected",
      reviewedBy: admin,
      reviewedAt: FieldValue.serverTimestamp()
    });

    tx.create(db.collection("adminLogs").doc(), {
      admin,
      action: "rejectSubmission",
      target: id,
      createdAt: FieldValue.serverTimestamp()
    });

  });

  return { ok: true };
});

// Approve Withdrawal
exports.approveWithdrawal = onCall(async req => {

  const admin = requireAdmin(req);
  const id = String(req.data.withdrawalId || "");

  const ref = db.doc(`withdrawals/${id}`);

  await db.runTransaction(async tx => {

    const s = await tx.get(ref);

    if (!s.exists || s.data().status !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "Pending নয়"
      );
    }

    tx.update(ref, {
      status: "paid",
      reviewedBy: admin,
      reviewedAt: FieldValue.serverTimestamp()
    });

    tx.create(db.collection("adminLogs").doc(), {
      admin,
      action: "approveWithdrawal",
      target: id,
      createdAt: FieldValue.serverTimestamp()
    });

  });

  return { ok: true };
});

// Reject Withdrawal and Refund
exports.rejectWithdrawal = onCall(async req => {

  const admin = requireAdmin(req);
  const id = String(req.data.withdrawalId || "");

  const ref = db.doc(`withdrawals/${id}`);

  await db.runTransaction(async tx => {

    const s = await tx.get(ref);

    if (!s.exists || s.data().status !== "pending") {
      throw new HttpsError(
        "failed-precondition",
        "Pending নয়"
      );
    }

    const d = s.data();

    const userRef = db.doc(`users/${d.uid}`);
    const u = await tx.get(userRef);

    if (!u.exists) {
      throw new HttpsError(
        "not-found",
        "User নেই"
      );
    }

    tx.update(userRef, {
      balance: Number(u.data().balance || 0) +
        Number(d.amount)
    });

    tx.update(ref, {
      status: "rejected",
      reviewedBy: admin,
      reviewedAt: FieldValue.serverTimestamp()
    });

    tx.create(db.collection("adminLogs").doc(), {
      admin,
      action: "rejectWithdrawal",
      target: id,
      createdAt: FieldValue.serverTimestamp()
    });

  });

  return { ok: true };
});