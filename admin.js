/* ============================================ */
/* admin.js - Fluent Future Admin Panel         */
/* Secure Auth + Realtime Database + Sheets     */
/* ============================================ */

const appConfig = {
  apiKey: "AIzaSyAXTPxNngR3i6wwJv6kfNqJn6jrjKLQgHk",
  authDomain: "fluent-future-academy.firebaseapp.com",
  projectId: "fluent-future-academy",
  storageBucket: "fluent-future-academy.firebasestorage.app",
  messagingSenderId: "228748850828",
  appId: "1:228748850828:web:06e285e99cdc1eca9f2da9",
  databaseURL: "https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app"
};

// Initialize backend
if (typeof firebase !== 'undefined' && !firebase.apps.length) {
  firebase.initializeApp(appConfig);
}

const db = firebase.database();
const submissionsRef = db.ref('submissions');

// Google Sheets URL (backup)
const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbyDQ6U8AePO5mwcLEwj1ZjCZyYGYD84KTA-6eqPNEXTpZe4GSe5MmjbQx1IPHQM80E/exec";

function loadLocal() {
  try { return JSON.parse(localStorage.getItem("submissions") || "[]"); }
  catch (e) { return []; }
}

function saveLocal(arr) { 
  localStorage.setItem("submissions", JSON.stringify(arr)); 
}

let currentSubmission = null;
let listAnimated = false;

function escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Time zone used for every date/time shown or exported.
// null = the device's own time zone (recommended). Example: "Asia/Colombo"
const DISPLAY_TIMEZONE = null;

// Turns any stored timestamp (ISO string with Z / offset, local string, number, Date)
// into a real Date object. ISO strings ending in "Z" are UTC and are converted properly.
function parseTimestamp(ts) {
  if (ts === null || ts === undefined || ts === "") return null;
  if (ts instanceof Date) return isNaN(ts) ? null : ts;
  if (typeof ts === "number") {
    const dn = new Date(ts < 1e12 ? ts * 1000 : ts);
    return isNaN(dn) ? null : dn;
  }
  const str = String(ts).trim();
  if (!str) return null;

  // yyyy-mm-dd only  -> local midnight
  let m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);

  // ISO date-time (with or without Z / +05:30)
  if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(str)) {
    const d = new Date(str.replace(" ", "T"));
    if (!isNaN(d)) return d;
  }

  // dd/mm/yyyy or mm/dd/yyyy  (+ optional time, optional AM/PM)
  m = str.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i);
  if (m) {
    const a1 = +m[1], b1 = +m[2], year = +m[3];
    let hour = m[4] ? +m[4] : 0;
    const minute = m[5] ? +m[5] : 0;
    const second = m[6] ? +m[6] : 0;
    const ap = m[7] ? m[7].toUpperCase() : "";
    if (ap === "PM" && hour < 12) hour += 12;
    if (ap === "AM" && hour === 12) hour = 0;
    let day, month;
    if (a1 > 12) { day = a1; month = b1; }
    else if (b1 > 12) { day = b1; month = a1; }
    else if (ap) { month = a1; day = b1; }      // en-US style (has AM/PM)
    else { day = a1; month = b1; }              // dd/mm/yyyy
    return new Date(year, month - 1, day, hour, minute, second);
  }

  const parsed = Date.parse(str);
  return isNaN(parsed) ? null : new Date(parsed);
}

// Date parts in the display time zone
function getDateParts(date) {
  if (DISPLAY_TIMEZONE) {
    try {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: DISPLAY_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
      }).formatToParts(date);
      const o = {};
      parts.forEach(p => { o[p.type] = p.value; });
      return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, s: +o.second };
    } catch (e) { /* fall back to device time */ }
  }
  return { y: date.getFullYear(), mo: date.getMonth() + 1, d: date.getDate(),
           h: date.getHours(), mi: date.getMinutes(), s: date.getSeconds() };
}

// Output: 25/11/2026, 01:30:45 PM
function formatTimestamp(ts) {
  if (ts === null || ts === undefined || ts === "") return "";
  const date = parseTimestamp(ts);
  if (!date) return String(ts);
  const p = getDateParts(date);
  const pad = n => String(n).padStart(2, "0");
  const ampm = p.h >= 12 ? "PM" : "AM";
  const h12 = p.h % 12 || 12;
  return `${pad(p.d)}/${pad(p.mo)}/${p.y}, ${pad(h12)}:${pad(p.mi)}:${pad(p.s)} ${ampm}`;
}

// "Now" in the same format (used for the "Generated on" line)
function formatNow() {
  return formatTimestamp(new Date());
}

function getSubjectsValue(s) {
  if (!s) return "";
  const raw = s.subjects ?? s.Subjects ?? s.subject ?? "";
  if (!raw) return "";
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "string") return raw;
  try { return String(raw); } catch (e) { return ""; }
}

function formatDOB(dobValue) {
  if (!dobValue) return "";
  const str = String(dobValue).trim();
  if (/^\d{2}-\d{2}-\d{4}$/.test(str)) return str;
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
  }
  const usMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (usMatch) {
    const day = String(usMatch[2]).padStart(2, '0');
    const month = String(usMatch[1]).padStart(2, '0');
    return `${day}-${month}-${usMatch[3]}`;
  }
  return str;
}

// "Grade 4" -> "4"  (the form keeps "Grade 4", the admin panel shows only the number)
function formatGrade(g) {
  if (g === null || g === undefined) return "";
  const str = String(g).trim();
  const m = str.match(/\d+/);
  return m ? m[0] : str;
}

/* ============================================================ */
/*  SEARCH / FILTER                                             */
/* ============================================================ */
function filterSubmissions() {
  const query = document.getElementById("searchInput").value.trim().toLowerCase();
  if (!query) {
    renderSubmissions();
    return;
  }
  const subs = loadLocal();
  const filtered = subs.filter(s => {
    const name = (s.name || "").toLowerCase();
    const admission = (s.admissionNumber || "").toLowerCase();
    return name.includes(query) || admission.includes(query);
  });
  renderSubmissions(filtered);
}

function clearSearch() {
  const input = document.getElementById("searchInput");
  if (input) {
    input.value = "";
    renderSubmissions();
  }
}

/* ============================================================ */
/*  RENDER LIST                                                 */
/* ============================================================ */
function renderSubmissions(filteredSubs = null) {
  const allSubs = loadLocal();
  const activeSubs = allSubs.filter(s => s.status !== "Deleted");
  const subs = filteredSubs != null ? filteredSubs.filter(s => s.status !== "Deleted") : activeSubs;

  const list = document.getElementById("submissionsList");
  const totalCountEl = document.getElementById("totalCount");
  const lastIdEl = document.getElementById("lastId");

  if (totalCountEl) totalCountEl.textContent = activeSubs.length;
  if (lastIdEl) lastIdEl.textContent = activeSubs.length ? activeSubs[activeSubs.length - 1].admissionNumber : "-";
  if (!list) return;

  if (!subs.length) {
    list.innerHTML = '<div class="no-submissions">' + (filteredSubs != null ? 'No matching submissions found' : 'No submissions yet') + '</div>';
    return;
  }

  const firstPaint = !listAnimated;
  list.innerHTML = subs.map((s, rowNo) => {
    const originalIndex = allSubs.findIndex(x => x.admissionNumber === s.admissionNumber);
    const ts = formatTimestamp(s.timestamp) || "Unknown";
    return `
      <div class="submission-item" data-index="${originalIndex}"${firstPaint ? ` style="animation-delay:${Math.min(rowNo, 8) * 45}ms"` : ""}>
        <div>
          <div class="submission-id">${escapeHtml(s.admissionNumber || "N/A")}</div>
          <div class="submission-meta">
            <span><strong>Student:</strong> ${escapeHtml(s.name || "N/A")}</span>
            <span><strong>Date:</strong> ${escapeHtml(ts)}</span>
            <span><strong>Subjects:</strong> ${escapeHtml(getSubjectsValue(s) || "—")}</span>
          </div>
        </div>
        <div class="submission-actions">
          <button class="btn-view" data-index="${originalIndex}">${FFIcons.svg("eye", {size: 16})} View</button>
          <button class="btn-edit-single" data-index="${originalIndex}">${FFIcons.svg("pencil", {size: 16})} Edit</button>
          <button class="btn-delete-single" data-index="${originalIndex}">${FFIcons.svg("trash", {size: 16})} Delete</button>
        </div>
      </div>
    `;
  }).join("");

  if (firstPaint) {
    listAnimated = true;
    setTimeout(() => list.classList.add("no-anim"), 900);
  }

  document.querySelectorAll(".btn-edit-single").forEach(btn => {
    btn.removeEventListener("click", onEditClick);
    btn.addEventListener("click", onEditClick);
  });
  document.querySelectorAll(".btn-view").forEach(btn => {
    btn.removeEventListener("click", onViewClick);
    btn.addEventListener("click", onViewClick);
  });
  document.querySelectorAll(".btn-delete-single").forEach(btn => {
    btn.removeEventListener("click", onDeleteClick);
    btn.addEventListener("click", onDeleteClick);
  });
}

function setRefreshState(text, busy) {
  const btn = document.getElementById("btnRefresh");
  if (!btn) return;
  const label = btn.querySelector(".btn-text");
  if (label) label.textContent = text;
  btn.classList.toggle("ff-spin", !!busy);
  btn.disabled = !!busy;
}

function onViewClick(e) { 
  const idx = parseInt(e.currentTarget.getAttribute("data-index"), 10); 
  viewDetails(idx); 
}

function onEditClick(e) {
  const idx = parseInt(e.currentTarget.getAttribute("data-index"), 10);
  openEdit(idx);
}

function onDeleteClick(e) { 
  const idx = parseInt(e.currentTarget.getAttribute("data-index"), 10); 
  deleteSubmission(idx); 
}

/* ============================================================ */
/*  MODAL                                                       */
/* ============================================================ */
function viewDetails(index) {
  const subs = loadLocal();
  const s = subs[index];
  if (!s) return;
  currentSubmission = s;
  const ts = formatTimestamp(s.timestamp) || "Unknown";
  const detailsContent = document.getElementById("detailsContent");
  if (!detailsContent) return;

  detailsContent.innerHTML = `
    <div class="detail-grid">
      <div class="detail-field"><div class="detail-label">Name</div><div class="detail-value">${escapeHtml(s.name)}</div></div>
      <div class="detail-field"><div class="detail-label">Age</div><div class="detail-value">${escapeHtml(s.age || "—")}</div></div>
      <div class="detail-field"><div class="detail-label">Date of Birth</div><div class="detail-value">${escapeHtml(formatDOB(s.dob) || "—")}</div></div>
      <div class="detail-field"><div class="detail-label">Gender</div><div class="detail-value">${escapeHtml(s.gender || "—")}</div></div>
      <div class="detail-field"><div class="detail-label">Email</div><div class="detail-value">${escapeHtml(s.email)}</div></div>
      <div class="detail-field"><div class="detail-label">Phone</div><div class="detail-value">${escapeHtml(s.phone)}</div></div>
      <div class="detail-field"><div class="detail-label">School</div><div class="detail-value">${escapeHtml(s.school)}</div></div>
      <div class="detail-field full"><div class="detail-label">Current Residential Address</div><div class="detail-value">${escapeHtml(s.address || "—")}</div></div>
      <div class="detail-field"><div class="detail-label">Grade</div><div class="detail-value">${escapeHtml(formatGrade(s.grade) || "—")}</div></div>
      <div class="detail-field"><div class="detail-label">Subjects</div><div class="detail-value">${escapeHtml(getSubjectsValue(s) || "-")}</div></div>
      <div class="detail-field"><div class="detail-label">Admission No</div><div class="detail-value">${escapeHtml(s.admissionNumber)}</div></div>
      <div class="detail-field"><div class="detail-label">Timestamp</div><div class="detail-value">${escapeHtml(ts)}</div></div>
      <div class="detail-field full"><div class="detail-label">Comments</div><div class="detail-value">${escapeHtml(s.message || "-")}</div></div>
    </div>
  `;

  const modal = document.getElementById("detailModal");
  if (modal) modal.style.display = "block";
  document.body.classList.add("modal-open");
}

function closeModal() {
  const modal = document.getElementById("detailModal");
  if (modal) modal.style.display = "none";
  document.body.classList.remove("modal-open");
  currentSubmission = null;
}

/* ============================================================ */
/*  EDIT STUDENT DETAILS                                        */
/* ============================================================ */
let editingAdmission = null;
const EDIT_SUBJECTS = ["English", "Science", "History", "Tamil", "Geography"];
const EDIT_GRADES = ["Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10"];

function showAdminToast(message, type) {
  let t = document.getElementById("adminToast");
  if (!t) {
    t = document.createElement("div");
    t.id = "adminToast";
    t.className = "admin-toast";
    document.body.appendChild(t);
  }
  t.innerHTML = FFIcons.svg(type === "error" ? "alert-triangle" : "check-circle", { size: 20 }) + "<span></span>";
  t.querySelector("span").textContent = message;
  t.classList.toggle("error", type === "error");
  void t.offsetWidth;
  t.classList.add("show");
  clearTimeout(showAdminToast._t);
  showAdminToast._t = setTimeout(() => t.classList.remove("show"), 3200);
}

function dobToInputValue(dobValue) {
  const m = String(formatDOB(dobValue)).match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

function inputValueToDob(v) {
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

function fillSelect(sel, options, value) {
  const list = options.slice();
  if (value && list.indexOf(value) === -1) list.push(value);
  sel.innerHTML = list.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join("");
  sel.value = value || list[0];
}

function openEdit(index) {
  const subs = loadLocal();
  const s = subs[index];
  if (!s) return;
  editingAdmission = s.admissionNumber;

  const gradeDigits = formatGrade(s.grade);
  const gradeValue = /^\d+$/.test(gradeDigits) ? "Grade " + gradeDigits : (s.grade || "Grade 1");

  document.getElementById("editAdm").textContent = s.admissionNumber || "";
  document.getElementById("ef_name").value = s.name || "";
  document.getElementById("ef_age").value = s.age || "";
  document.getElementById("ef_dob").value = dobToInputValue(s.dob);
  fillSelect(document.getElementById("ef_gender"), ["Male", "Female"], s.gender || "Male");
  fillSelect(document.getElementById("ef_grade"), EDIT_GRADES, gradeValue);
  document.getElementById("ef_email").value = s.email || "";
  document.getElementById("ef_phone").value = s.phone || "";
  document.getElementById("ef_school").value = s.school || "";
  document.getElementById("ef_address").value = s.address || "";
  document.getElementById("ef_message").value = s.message || "";

  const current = getSubjectsValue(s).split(/\s*,\s*/).filter(Boolean);
  const all = EDIT_SUBJECTS.slice();
  current.forEach(x => { if (all.indexOf(x) === -1) all.push(x); });
  document.getElementById("ef_subjects").innerHTML = all.map(sub =>
    `<label class="edit-chip"><input type="checkbox" value="${escapeHtml(sub)}"${current.indexOf(sub) !== -1 ? " checked" : ""}><span>${escapeHtml(sub)}</span></label>`
  ).join("");

  const err = document.getElementById("editError");
  if (err) { err.textContent = ""; err.classList.remove("show"); }

  const detail = document.getElementById("detailModal");
  if (detail) detail.style.display = "none";
  const modal = document.getElementById("editModal");
  if (modal) modal.style.display = "block";
  document.body.classList.add("modal-open");
  setTimeout(() => { const n = document.getElementById("ef_name"); if (n) n.focus({ preventScroll: true }); }, 200);
}

function closeEdit() {
  const modal = document.getElementById("editModal");
  if (modal) modal.style.display = "none";
  document.body.classList.remove("modal-open");
  editingAdmission = null;
}

function showEditError(msg) {
  const err = document.getElementById("editError");
  if (!err) return;
  err.textContent = msg;
  err.classList.add("show");
  const body = document.getElementById("editForm");
  if (body) body.scrollTop = body.scrollHeight;
}

async function saveEdit() {
  if (!editingAdmission) return;

  const val = id => document.getElementById(id).value.trim();
  const name = val("ef_name");
  const email = val("ef_email");
  const phone = val("ef_phone");
  const age = val("ef_age");
  const dob = inputValueToDob(document.getElementById("ef_dob").value);

  if (!name) return showEditError("Please enter the student name.");
  if (!age || isNaN(parseInt(age, 10)) || parseInt(age, 10) < 1) return showEditError("Please enter a valid age.");
  if (!dob) return showEditError("Please choose the date of birth.");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showEditError("Please enter a valid email address.");
  if (!phone) return showEditError("Please enter the phone number.");

  const subjects = Array.from(document.querySelectorAll("#ef_subjects input:checked")).map(c => c.value).join(", ");
  const changes = {
    name: name,
    age: age,
    dob: dob,
    gender: document.getElementById("ef_gender").value,
    email: email,
    phone: phone,
    school: val("ef_school"),
    address: val("ef_address"),
    grade: document.getElementById("ef_grade").value,
    subjects: subjects,
    message: val("ef_message"),
    editedAt: new Date().toISOString()
  };

  const btn = document.getElementById("btnSaveEdit");
  const label = btn ? btn.querySelector(".save-label") : null;
  if (btn) btn.disabled = true;
  if (label) label.textContent = "Saving...";

  const admission = editingAdmission;
  const key = String(admission).replace(/[.#$[\]]/g, "_");

  try {
    await submissionsRef.child(key).update(changes);
  } catch (err) {
    console.error("[EDIT] Save failed:", err);
    if (btn) btn.disabled = false;
    if (label) label.textContent = "Save Changes";
    showEditError("Could not save. Please check your internet connection and try again.");
    return;
  }

  const subs = loadLocal();
  const idx = subs.findIndex(x => x.admissionNumber === admission);
  if (idx !== -1) {
    Object.assign(subs[idx], changes);
    saveLocal(subs);
  }

  if (btn) btn.disabled = false;
  if (label) label.textContent = "Save Changes";
  closeEdit();
  renderSubmissions();
  showAdminToast("Student details updated successfully");
  if (idx !== -1) viewDetails(idx);
}

/* ============================================================ */
/*  DELETE - Cloud + Google Sheets                           */
/* ============================================================ */
function deleteSubmission(index) {
  if (!confirm("Delete this submission?")) return;

  const subs = loadLocal();
  if (index < 0 || index >= subs.length) return;

  const item = subs[index];
  const admissionNumber = item.admissionNumber;
  const safeKey = admissionNumber.replace(/[.#$[\]]/g, '_');

  // 1. Update Cloud - mark as deleted
  submissionsRef.child(safeKey).update({
    status: "Deleted",
    deletedAt: new Date().toISOString()
  })
  .then(() => console.log("Cloud: Deleted", admissionNumber))
  .catch(err => console.error("Cloud delete error:", err));

  // 2. Sync with Google Sheets (soft delete)
  fetch(WEB_APP_URL, {
    method: "POST",
    body: JSON.stringify({ action: "delete", id: admissionNumber }),
    headers: { "Content-Type": "application/json" },
    mode: "no-cors"
  })
  .then(() => console.log("Sheets: Delete synced"))
  .catch(err => console.error("Sheets delete error:", err));

  // 3. Mark as deleted locally
  subs[index].status = "Deleted";
  saveLocal(subs);
  renderSubmissions();
  closeModal();
}

/* ============================================================ */
/*  CLEAR ALL - Cloud + Google Sheets                        */
/* ============================================================ */
function clearAll() {
  if (!confirm("Delete all submissions?")) return;

  const subs = loadLocal();
  
  // 1. Update all in Cloud
  const updates = {};
  subs.forEach(s => {
    const key = (s.admissionNumber || "").replace(/[.#$[\]]/g, '_');
    if (key) {
      updates[key + '/status'] = "Deleted";
      updates[key + '/deletedAt'] = new Date().toISOString();
    }
  });
  
  submissionsRef.update(updates)
    .then(() => console.log("Cloud: All marked deleted"))
    .catch(err => console.error("Cloud clear error:", err));

  // 2. Sync with Google Sheets
  fetch(WEB_APP_URL, {
    method: "POST",
    body: JSON.stringify({ action: "clearAll" }),
    headers: { "Content-Type": "application/json" },
    mode: "no-cors"
  })
  .then(() => console.log("Sheets: Clear all synced"))
  .catch(err => console.error("Sheets clear error:", err));

  // 3. Mark all as deleted locally
  subs.forEach(s => s.status = "Deleted");
  saveLocal(subs);
  renderSubmissions();
  closeModal();
}

/* ============================================================ */
/*  EXPORT EXCEL  (Submission dd-mm-yyyy.xlsx)                  */
/* ============================================================ */
function getExportFileBase() {
  const p = getDateParts(new Date());
  const pad = n => String(n).padStart(2, "0");
  // "/" is not allowed in file names, so the date uses "-"
  return `Submission ${pad(p.d)}-${pad(p.mo)}-${p.y}`;
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// dd-mm-yyyy (or any stored format) -> Date at UTC midnight (so Excel shows the same day)
function dobToExcelDate(dobValue) {
  const str = formatDOB(dobValue);
  const m = String(str).match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  return new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
}

// Timestamp -> Date whose UTC clock equals the displayed clock (Excel has no time zones)
function timestampToExcelDate(ts) {
  const d = parseTimestamp(ts);
  if (!d) return null;
  const p = getDateParts(d);
  return new Date(Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s));
}

async function exportCSV() {
  const subs = loadLocal();
  const activeSubs = subs.filter(s => s.status !== "Deleted");

  if (!activeSubs.length) return alert("No submissions!");

  if (typeof ExcelJS === "undefined") {
    exportCSVFallback(activeSubs);
    return;
  }

  try {
    const COLS = [
      { header: "No",             width: 6,  align: "center" },
      { header: "Admission No",   width: 15, align: "center" },
      { header: "Student Name",   width: 28, align: "left"   },
      { header: "Age",            width: 7,  align: "center" },
      { header: "Date of Birth",  width: 15, align: "center" },
      { header: "Gender",         width: 10, align: "center" },
      { header: "Email",          width: 32, align: "left"   },
      { header: "Phone",          width: 16, align: "center" },
      { header: "School",         width: 28, align: "left"   },
      { header: "Grade",          width: 8,  align: "center" },
      { header: "Subjects",       width: 26, align: "left"   },
      { header: "Address",        width: 36, align: "left"   },
      { header: "Comments",       width: 36, align: "left"   },
      { header: "Submitted On",   width: 22, align: "center" }
    ];
    const lastColLetter = String.fromCharCode(64 + COLS.length); // N
    const HEADER_ROW = 4;

    const wb = new ExcelJS.Workbook();
    wb.creator = "Fluent Future Academy";
    wb.created = new Date();

    const ws = wb.addWorksheet("Submissions", {
      views: [{ state: "frozen", ySplit: HEADER_ROW, xSplit: 3, showGridLines: false }],
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 }
    });
    COLS.forEach((c, i) => { ws.getColumn(i + 1).width = c.width; });

    const thin = { style: "thin", color: { argb: "FFCBD5E1" } };
    const border = { top: thin, left: thin, bottom: thin, right: thin };

    // Title
    ws.mergeCells(`A1:${lastColLetter}1`);
    const title = ws.getCell("A1");
    title.value = "Fluent Future Academy  -  Student Submissions";
    title.font = { name: "Calibri", size: 18, bold: true, color: { argb: "FFFFFFFF" } };
    title.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    title.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1B5E20" } };
    ws.getRow(1).height = 36;

    // Sub title
    ws.mergeCells(`A2:${lastColLetter}2`);
    const sub = ws.getCell("A2");
    sub.value = `Exported on ${formatNow()}     |     Total students: ${activeSubs.length}     |     fluentfuture.edu.lk`;
    sub.font = { name: "Calibri", size: 11, italic: true, color: { argb: "FF166534" } };
    sub.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    sub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };
    ws.getRow(2).height = 22;
    ws.getRow(3).height = 8;

    // Header row
    const headerRow = ws.getRow(HEADER_ROW);
    COLS.forEach((c, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = c.header;
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2F8F3A" } };
      cell.border = border;
    });
    headerRow.height = 28;

    // Data rows
    activeSubs.forEach((s, idx) => {
      const ageNum = parseInt(s.age, 10);
      const gradeText = formatGrade(s.grade);
      const gradeNum = /^\d+$/.test(gradeText) ? parseInt(gradeText, 10) : gradeText;
      const dobDate = dobToExcelDate(s.dob);
      const tsDate = timestampToExcelDate(s.timestamp);

      const values = [
        idx + 1,
        s.admissionNumber || "",
        s.name || "",
        isNaN(ageNum) ? (s.age || "") : ageNum,
        dobDate || formatDOB(s.dob) || "",
        s.gender || "",
        s.email || "",
        String(s.phone || ""),
        s.school || "",
        gradeNum,
        getSubjectsValue(s) || "",
        s.address || "",
        (s.message || "").replace(/\r?\n/g, " "),
        tsDate || formatTimestamp(s.timestamp) || ""
      ];

      const row = ws.getRow(HEADER_ROW + 1 + idx);
      const zebra = idx % 2 === 1 ? "FFF8FAFC" : "FFFFFFFF";
      values.forEach((v, i) => {
        const cell = row.getCell(i + 1);
        cell.value = v;
        cell.font = { name: "Calibri", size: 11, color: { argb: "FF1E293B" }, bold: i === 1 };
        cell.alignment = { vertical: "middle", horizontal: COLS[i].align, wrapText: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
        cell.border = border;
      });
      row.getCell(5).numFmt = "dd/mm/yyyy";
      row.getCell(8).numFmt = "@";
      row.getCell(14).numFmt = "dd/mm/yyyy hh:mm AM/PM";
      row.height = 24;
    });

    // Filter on header row
    ws.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW + activeSubs.length, column: COLS.length }
    };

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    downloadBlob(blob, getExportFileBase() + ".xlsx");
  } catch (err) {
    console.error("[EXPORT] Excel export failed, using CSV fallback:", err);
    exportCSVFallback(activeSubs);
  }
}

// Fallback only if the Excel library could not be loaded
function exportCSVFallback(activeSubs) {
  const headers = ["No", "Admission No", "Student Name", "Age", "Date of Birth", "Gender", "Email", "Phone", "School", "Grade", "Subjects", "Address", "Comments", "Submitted On"];
  const rows = activeSubs.map((s, i) => [
    i + 1,
    s.admissionNumber || "",
    s.name || "",
    s.age || "",
    formatDOB(s.dob) || "",
    s.gender || "",
    s.email || "",
    s.phone ? "\t" + s.phone : "",
    s.school || "",
    formatGrade(s.grade) || "",
    getSubjectsValue(s) || "",
    (s.address || "").replace(/\r?\n/g, " "),
    (s.message || "").replace(/\r?\n/g, " "),
    formatTimestamp(s.timestamp) || ""
  ]);
  const csv = [headers].concat(rows)
    .map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  downloadBlob(blob, getExportFileBase() + ".csv");
}

/* ============================================================ */
/*  A4 HTML BUILDER                                             */
/* ============================================================ */
function buildA4HTML(s) {
  const ts = formatTimestamp(s.timestamp) || "";
  const generatedAt = formatNow();
  const subjects = getSubjectsValue(s) || "—";
  const ic = (name, size, color) => FFIcons.svg(name, { size: size, color: color, stroke: 2 });
  const logoPath = "IMG/logo.jpeg";

  const fallbackSvg = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2748%27 height=%2748%27%3E%3Cdefs%3E%3ClinearGradient id=%27g%27 x1=%270%25%27 y1=%270%25%27 x2=%27100%25%27 y2=%27100%25%27%3E%3Cstop offset=%270%25%27 stop-color=%27%234CAF50%27/%3E%3Cstop offset=%27100%25%27 stop-color=%27%232f8f3a%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Ccircle cx=%2724%27 cy=%2724%27 r=%2724%27 fill=%27url(%23g)%27/%3E%3Ctext x=%2724%27 y=%2730%27 text-anchor=%27middle%27 fill=%27white%27 font-size=%2720%27 font-weight=%27bold%27 font-family=%27Arial%27%3EFF%3C/text%3E%3C/svg%3E";

  return `
<div id="a4page" style="width:794px;height:1123px;background:#f8fafb;font-family:'Segoe UI',Arial,sans-serif;color:#1a202c;position:relative;overflow:hidden;box-sizing:border-box;margin:0;padding:0;line-height:1.4;">

  <div style="height:6px;background:linear-gradient(90deg,#1b5e20,#2f8f3a,#4CAF50,#2f8f3a,#1b5e20);"></div>

  <div style="display:flex;align-items:center;gap:16px;padding:24px 32px;background:#ffffff;border-bottom:2px solid #e2e8f0;">
    <div style="width:64px;height:64px;flex-shrink:0;background:#fff;border-radius:12px;box-shadow:0 4px 12px rgba(0,0,0,0.08);display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid #e2e8f0;">
      <img src="${logoPath}" style="width:56px;height:56px;object-fit:contain;display:block;"
        onerror="this.src='${fallbackSvg}';this.onerror=null;">
    </div>
    <div style="flex:1;min-width:0;">
      <div style="font-size:22px;font-weight:800;color:#1b5e20;letter-spacing:1px;line-height:1.2;">FLUENT FUTURE ACADEMY</div>
      <div style="font-size:12px;color:#64748b;font-style:italic;margin-top:3px;letter-spacing:0.3px;">Shaping Minds, Building Futures</div>
      <div style="font-size:11px;color:#94a3b8;margin-top:4px;font-weight:500;"><span style="display:inline-flex;align-items:center;gap:5px;vertical-align:middle;">${ic("phone",12,"#64748b")}+94 768 980 815</span> &nbsp;|&nbsp; <span style="display:inline-flex;align-items:center;gap:5px;vertical-align:middle;">${ic("mail",12,"#64748b")}fluentfutureacademylk@gmail.com</span></div>
    </div>
    <div style="background:linear-gradient(135deg,#1b5e20,#2f8f3a);color:#fff;padding:14px 18px;border-radius:10px;text-align:center;box-shadow:0 4px 15px rgba(27,94,32,0.25);flex-shrink:0;min-width:130px;">
      <div style="font-size:10px;text-transform:uppercase;letter-spacing:1.2px;opacity:0.9;font-weight:700;">Admission No</div>
      <div style="font-size:18px;font-weight:800;margin-top:3px;letter-spacing:0.5px;">${escapeHtml(s.admissionNumber || "")}</div>
      <div style="font-size:10px;opacity:0.85;margin-top:3px;font-weight:500;">${escapeHtml(ts)}</div>
    </div>
  </div>

  <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-30deg);font-size:72px;font-weight:900;color:rgba(27,94,32,0.025);letter-spacing:6px;pointer-events:none;z-index:0;white-space:nowrap;">FLUENT FUTURE</div>

  <div style="padding:24px 32px;position:relative;z-index:1;">

    <div style="margin-bottom:16px;background:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
      <div style="display:flex;align-items:center;gap:8px;padding:10px 16px;background:linear-gradient(90deg,#f0fdf4,#ffffff);border-bottom:2px solid #bbf7d0;">
        <span style="display:flex;align-items:center;">${ic("user",18,"#166534")}</span>
        <span style="font-size:11px;font-weight:800;color:#166534;text-transform:uppercase;letter-spacing:1px;">Personal Information</span>
      </div>
      <div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:12px;padding:14px 16px;">
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Full Name</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;line-height:1.3;">${escapeHtml(s.name || "—")}</div>
        </div>
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Age</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;">${escapeHtml(s.age || "—")}</div>
        </div>
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Date of Birth</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;">${escapeHtml(formatDOB(s.dob) || "—")}</div>
        </div>
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Gender</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;">${escapeHtml(s.gender || "—")}</div>
        </div>
      </div>
    </div>

    <div style="margin-bottom:16px;background:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
      <div style="display:flex;align-items:center;gap:8px;padding:10px 16px;background:linear-gradient(90deg,#f0fdf4,#ffffff);border-bottom:2px solid #bbf7d0;">
        <span style="display:flex;align-items:center;">${ic("phone",18,"#166534")}</span>
        <span style="font-size:11px;font-weight:800;color:#166534;text-transform:uppercase;letter-spacing:1px;">Contact Information</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:14px 16px;">
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Email Address</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;line-height:1.3;word-break:break-all;">${escapeHtml(s.email || "—")}</div>
        </div>
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Phone Number</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;">${escapeHtml(s.phone || "—")}</div>
        </div>
      </div>
      <div style="padding:0 16px 14px 16px;">
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">School Name</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;">${escapeHtml(s.school || "—")}</div>
        </div>
      </div>
      <div style="padding:0 16px 14px 16px;">
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Current Residential Address</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;line-height:1.4;">${escapeHtml(s.address || "—")}</div>
        </div>
      </div>
    </div>

    <div style="margin-bottom:16px;background:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
      <div style="display:flex;align-items:center;gap:8px;padding:10px 16px;background:linear-gradient(90deg,#f0fdf4,#ffffff);border-bottom:2px solid #bbf7d0;">
        <span style="display:flex;align-items:center;">${ic("book-open",18,"#166534")}</span>
        <span style="font-size:11px;font-weight:800;color:#166534;text-transform:uppercase;letter-spacing:1px;">Academic Information</span>
      </div>
      <div style="display:grid;grid-template-columns:0.6fr 1.4fr;gap:12px;padding:14px 16px;">
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Grade</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;">${escapeHtml(formatGrade(s.grade) || "—")}</div>
        </div>
        <div style="background:#f8fafb;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;font-weight:700;margin-bottom:3px;letter-spacing:0.5px;">Selected Subjects</div>
          <div style="font-size:14px;color:#1a202c;font-weight:700;line-height:1.4;">${escapeHtml(subjects)}</div>
        </div>
      </div>
    </div>

    <div style="margin-bottom:16px;background:#ffffff;border-radius:10px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
      <div style="display:flex;align-items:center;gap:8px;padding:10px 16px;background:linear-gradient(90deg,#f0fdf4,#ffffff);border-bottom:2px solid #bbf7d0;">
        <span style="display:flex;align-items:center;">${ic("pencil",18,"#166534")}</span>
        <span style="font-size:11px;font-weight:800;color:#166534;text-transform:uppercase;letter-spacing:1px;">Additional Comments</span>
      </div>
      <div style="padding:14px 16px;">
        <div style="background:#f8fafb;border:1px dashed #cbd5e1;border-radius:6px;padding:10px 12px;min-height:40px;font-size:14px;color:#1a202c;font-weight:700;line-height:1.5;">
          ${escapeHtml(s.message || "No additional comments provided.")}
        </div>
      </div>
    </div>

  </div>

  <div style="position:absolute;bottom:70px;left:32px;right:32px;z-index:1;">
    <div style="display:flex;justify-content:space-between;gap:40px;">
      <div style="flex:1;text-align:center;">
        <div style="border-bottom:2px solid #334155;height:30px;"></div>
        <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-top:6px;">Student / Parent Signature</div>
      </div>
      <div style="flex:1;text-align:center;">
        <div style="border-bottom:2px solid #334155;height:30px;"></div>
        <div style="font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;margin-top:6px;">Authorized By</div>
      </div>
    </div>
  </div>

  <div style="position:absolute;bottom:24px;left:32px;right:32px;z-index:1;">
    <div style="text-align:center;font-size:9px;color:#94a3b8;line-height:1.6;border-top:1px solid #e2e8f0;padding-top:8px;">
      <div style="display:flex;align-items:center;justify-content:center;gap:6px;">${ic("clock",11,"#94a3b8")}<span>Generated on: ${escapeHtml(generatedAt)} &nbsp;|&nbsp; Fluent Future Academy &nbsp;|&nbsp; fluentfuture.edu.lk</span></div>
      <div style="margin-top:2px;">This is a computer generated document. No signature required for digital copy.</div>
    </div>
  </div>

  <div style="height:4px;background:linear-gradient(90deg,#1b5e20,#2f8f3a,#4CAF50,#2f8f3a,#1b5e20);position:absolute;bottom:0;left:0;right:0;"></div>
</div>
  `;
}

function makeExportEl(html) {
  const old = document.getElementById("__exportTemp");
  if (old) old.remove();

  const wrap = document.createElement("div");
  wrap.id = "__exportTemp";
  wrap.innerHTML = html;
  wrap.style.position = "absolute";
  wrap.style.left = "-9999px";
  wrap.style.top = "0";
  wrap.style.width = "794px";
  wrap.style.height = "1123px";
  wrap.style.overflow = "hidden";
  wrap.style.visibility = "visible";
  wrap.style.display = "block";
  document.body.appendChild(wrap);
  return wrap;
}

function waitImages(el) {
  const imgs = el.querySelectorAll("img");
  return Promise.all(Array.from(imgs).map(img => {
    return new Promise(resolve => {
      if (img.complete && img.naturalHeight !== 0) { resolve(); return; }
      img.onload = () => resolve();
      img.onerror = () => resolve();
      setTimeout(resolve, 1200);
    });
  }));
}

async function downloadImage() {
  if (!currentSubmission) { alert("No submission selected."); return; }
  console.log("[IMG] Starting export...");

  const el = makeExportEl(buildA4HTML(currentSubmission));

  try {
    await waitImages(el);
    await new Promise(r => setTimeout(r, 500));
    console.log("[IMG] Images ready, capturing...");

    const canvas = await html2canvas(el.firstElementChild, {
      scale: 2,
      useCORS: false,
      backgroundColor: "#ffffff",
      logging: false,
      width: 794,
      height: 1123
    });

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `admission-${(currentSubmission.admissionNumber || "form")}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    console.log("[IMG] Saved successfully!");
  } catch (err) {
    console.error("[IMG] Error:", err);
    alert("Image export failed.\nError: " + (err.message || err));
  } finally {
    el.remove();
    console.log("[IMG] Cleanup done.");
  }
}

/* ============================================================ */
/*  PDF DOWNLOAD (same A4 design as the image)                  */
/* ============================================================ */
async function captureCurrentA4(scale) {
  const el = makeExportEl(buildA4HTML(currentSubmission));
  try {
    await waitImages(el);
    await new Promise(r => setTimeout(r, 500));
    return await html2canvas(el.firstElementChild, {
      scale: scale,
      useCORS: false,
      backgroundColor: "#ffffff",
      logging: false,
      width: 794,
      height: 1123
    });
  } finally {
    el.remove();
  }
}

async function downloadPDF() {
  if (!currentSubmission) { alert("No submission selected."); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("PDF tool could not be loaded. Please check your internet connection and refresh the page.");
    return;
  }
  const btn = document.getElementById("btnDownloadPDF");
  const original = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.classList.add("ff-spin"); btn.innerHTML = FFIcons.svg("loader", { size: 16 }) + " Preparing PDF..."; }

  try {
    const canvas = await captureCurrentA4(3);
    const img = canvas.toDataURL("image/png");
    const pdf = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
    // The page is built at exactly A4 proportions, so it fills one page edge to edge
    pdf.addImage(img, "PNG", 0, 0, 210, 297, undefined, "FAST");
    pdf.save(`admission-${(currentSubmission.admissionNumber || "form")}.pdf`);
  } catch (err) {
    console.error("[PDF] Error:", err);
    alert("PDF export failed.\nError: " + (err.message || err));
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove("ff-spin"); btn.innerHTML = original; if (window.FFIcons) FFIcons.hydrate(btn); }
  }
}

/* ============================================================ */
/*  CLOUD REALTIME SYNC - Primary Data Source                   */
/* ============================================================ */
function setupCloudSync() {
  console.log("[SYNC] Setting up Cloud Realtime sync...");
  
  submissionsRef.on('value', (snapshot) => {
    console.log("[SYNC] Cloud data received");
    const data = snapshot.val();
    
    if (!data) {
      console.log("[SYNC] No data in Cloud, trying Google Sheets fallback...");
      fetchFromGoogleSheets();
      return;
    }
    
    // Convert Cloud object to array
    const cloudSubs = Object.entries(data).map(([key, value]) => ({
      ...value,
      cloudKey: key
    })).filter(s => s.status !== "Deleted");
    
    console.log("[SYNC] Cloud submissions count:", cloudSubs.length);
    
    // Merge with local - Cloud is the SOURCE OF TRUTH
    const local = loadLocal();
    const merged = [...local];
    
    cloudSubs.forEach(cloudSub => {
      const existingIndex = merged.findIndex(x => x.admissionNumber === cloudSub.admissionNumber);
      if (existingIndex !== -1) {
        merged[existingIndex] = cloudSub; // Update existing
      } else {
        merged.push(cloudSub); // Add new
      }
    });
    
    // Remove deleted items that might exist locally
    const cleaned = merged.filter(s => s.status !== "Deleted");
    
    saveLocal(cleaned);
    renderSubmissions();
    
  }, (err) => {
    console.error("[SYNC] Cloud error:", err);
    console.log("[SYNC] Falling back to Google Sheets...");
    fetchFromGoogleSheets();
  });
}

/* ============================================================ */
/*  GOOGLE SHEETS FALLBACK                                      */
/* ============================================================ */
function fetchFromGoogleSheets() {
  setRefreshState("Loading...", true);

  fetch(WEB_APP_URL + "?action=getAll")
    .then(async r => {
      const text = await r.text();
      console.log("[SHEETS] Response preview:", text.substring(0, 200));
      
      if (text.trim().startsWith('<')) {
        throw new Error("Server returned HTML instead of JSON");
      }
      
      let data;
      try {
        data = JSON.parse(text);
      } catch (e) {
        throw new Error("Invalid JSON response");
      }
      
      return data;
    })
    .then(data => {
      if (data && data.error) {
        throw new Error("Server error: " + data.error);
      }
      
      let rows = data;
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        rows = data.data || data.result || data.rows || [];
      }
      
      if (!Array.isArray(rows)) {
        throw new Error("Invalid data format");
      }

      console.log("[SHEETS] Rows received:", rows.length);

      const local = loadLocal();
      const existing = new Set(local.map(x => x.admissionNumber));

      rows.forEach(raw => {
        const admissionNumber = raw.AdmissionNumber || raw.admissionNumber || "";
        const status = raw.Status || raw.status || "Active";

        if (status === "Deleted" || !admissionNumber) return;

        if (!existing.has(admissionNumber)) {
          local.push({
            admissionNumber: admissionNumber,
            name: raw.Name || raw.name || "",
            age: raw.Age || raw.age || "",
            dob: raw.DOB || raw.dob || "",
            gender: raw.Gender || raw.gender || "",
            email: raw.Email || raw.email || "",
            phone: raw.Phone || raw.phone || "",
            school: raw.School || raw.school || "",
            address: raw.Address || raw.address || "",
            grade: raw.Grade || raw.grade || "",
            subjects: raw.Subjects || raw.subjects || "",
            message: raw.Message || raw.message || "",
            timestamp: raw.Timestamp || raw.timestamp || new Date().toLocaleString(),
            status: "Active"
          });
        }
      });

      saveLocal(local);
      renderSubmissions();
    })
    .catch(err => {
      console.error("[SHEETS] Fetch failed:", err);
      renderSubmissions(); // Show local data only
    })
    .finally(() => {
      setRefreshState("Refresh", false);
    });
}

/* ============================================================ */
/*  AUTH GUARD & LOGOUT                                         */
/* ============================================================ */
function initAuthGuard() {
  const authOverlay = document.getElementById("authChecking");

  if (typeof firebase === 'undefined' || !firebase.auth) {
    console.error("[AUTH] Cloud not loaded!");
    if (authOverlay) {
      authOverlay.innerHTML = '<div style="color:#f44336;font-weight:600;display:flex;align-items:center;gap:8px;font-size:16px;">' + FFIcons.svg("alert-triangle", {size: 20}) + 'Failed to load. Please refresh the page.</div>';
    }
    setTimeout(() => {
      window.location.replace("Naz235.html");
    }, 3000);
    return;
  }

  firebase.auth().onAuthStateChanged((user) => {
    if (!user) {
      window.location.replace("Naz235.html");
    } else {
      if (authOverlay) authOverlay.classList.add("hidden");
      // Start Cloud sync after successful auth
      setupCloudSync();
    }
  });

  setTimeout(() => {
    const user = firebase.auth().currentUser;
    if (!user) {
      window.location.replace("Naz235.html");
    } else {
      if (authOverlay) authOverlay.classList.add("hidden");
      setupCloudSync();
    }
  }, 3000);
}

function handleLogout() {
  if (!confirm("Are you sure you want to logout?")) return;

  // Unsubscribe from Cloud listeners before logout
  submissionsRef.off();

  firebase.auth().signOut().then(() => {
    localStorage.removeItem("ff_admin_session");
    sessionStorage.removeItem("ff_admin_session");
    window.location.replace("Naz235.html");
  }).catch((error) => {
    console.error("Logout error:", error);
    alert("Logout failed. Please try again.");
  });
}

/* ============================================================ */
/*  INIT                                                        */
/* ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  // AUTH GUARD FIRST - Protect admin panel
  initAuthGuard();

  const btnExport = document.getElementById("btnExportCSV");
  if (btnExport) btnExport.addEventListener("click", exportCSV);

  const btnClear = document.getElementById("btnClearAll");
  if (btnClear) btnClear.addEventListener("click", clearAll);

  const btnRefresh = document.getElementById("btnRefresh");
  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => {
      setRefreshState("Syncing...", true);
      // Force cloud re-sync
      submissionsRef.once('value').then(() => {
        setRefreshState("Refresh", false);
      }).catch(() => {
        // Fallback to Sheets
        fetchFromGoogleSheets();
      });
    });
  }

  const btnClose = document.getElementById("btnClose");
  if (btnClose) btnClose.addEventListener("click", closeModal);

  const btnImage = document.getElementById("btnDownloadImage");
  if (btnImage) btnImage.addEventListener("click", downloadImage);

  const btnPdf = document.getElementById("btnDownloadPDF");
  if (btnPdf) btnPdf.addEventListener("click", downloadPDF);

  const btnEditDetail = document.getElementById("btnEditFromDetail");
  if (btnEditDetail) btnEditDetail.addEventListener("click", () => {
    if (!currentSubmission) return;
    const idx = loadLocal().findIndex(x => x.admissionNumber === currentSubmission.admissionNumber);
    if (idx !== -1) openEdit(idx);
  });

  const btnSaveEdit = document.getElementById("btnSaveEdit");
  if (btnSaveEdit) btnSaveEdit.addEventListener("click", saveEdit);
  const btnCancelEdit = document.getElementById("btnCancelEdit");
  if (btnCancelEdit) btnCancelEdit.addEventListener("click", closeEdit);
  const editOverlay = document.getElementById("editOverlay");
  if (editOverlay) editOverlay.addEventListener("click", closeEdit);
  const editForm = document.getElementById("editForm");
  if (editForm) editForm.addEventListener("submit", (e) => { e.preventDefault(); saveEdit(); });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const em = document.getElementById("editModal");
    if (em && em.style.display === "block") { closeEdit(); return; }
    const dm = document.getElementById("detailModal");
    if (dm && dm.style.display === "block") closeModal();
  });

  const btnLogout = document.getElementById("btnLogout");
  if (btnLogout) btnLogout.addEventListener("click", handleLogout);

  const searchInput = document.getElementById("searchInput");
  const btnClearSearch = document.getElementById("btnClearSearch");
  let searchTimer;
  if (searchInput) searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(filterSubmissions, 120);
  });
  if (btnClearSearch) btnClearSearch.addEventListener("click", clearSearch);

  // Initial render (will be updated by Cloud sync)
  renderSubmissions();
});
