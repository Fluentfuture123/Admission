function ffAsk(msg, opts) {
  return typeof window.ffConfirm === "function" ? window.ffConfirm(msg, opts) : Promise.resolve(window.confirm(msg));
}
function ffTell(msg, opts) {
  return typeof window.ffAlert === "function" ? window.ffAlert(msg, opts) : Promise.resolve(window.alert(msg));
}
function authProblem(message){
 const guard=document.getElementById('authChecking');
 if(!guard||guard.classList.contains('hidden'))return;
 guard.querySelector('.auth-spinner').style.display='none';
 guard.querySelector('.auth-text').textContent='Unable to open the admin panel';
 guard.querySelector('#authNotice').textContent=message;
 guard.querySelector('.auth-help').hidden=false;
}
const missingSdk=['initializeApp','auth','database'].filter(k=>typeof window.firebase?.[k]!=='function');
if(missingSdk.length){
 const files=missingSdk.map(k=>'ff-firebase-'+(k==='initializeApp'?'app':k)+'-compat.js');
 authProblem('Check these files beside admin.html and retry: '+files.join(', '));
 throw Error('Firebase library unavailable');
}
const authTimeout=setTimeout(()=>authProblem('The sign-in check is taking longer than expected. Check the connection and retry.'),20000);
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

// In-memory view only. Never persist student records in browser storage.
let submissionsInMemory = [];
function getSubmissions() { return submissionsInMemory; }
function setSubmissions(arr) { submissionsInMemory = arr; }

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
function admissionMatches(s){
 const query=document.getElementById('searchInput')?.value.trim().toLowerCase()||'';
 return (!window.inAdmissionClass||window.inAdmissionClass(s.cloudKey||s.admissionNumber))&&
  (!query||[s.name,s.admissionNumber].some(x=>String(x||'').toLowerCase().includes(query)));
}
function filterSubmissions(){renderSubmissions()}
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
  const allSubs = getSubmissions();
  const activeSubs = allSubs.filter(s => s.status !== "Deleted");
  const subs = activeSubs.filter(admissionMatches);
  if(subs.length!==activeSubs.length)filteredSubs=subs;

  const list = document.getElementById("submissionsList");
  const totalCountEl = document.getElementById("totalCount");
  const lastIdEl = document.getElementById("lastId");

  if (totalCountEl) totalCountEl.textContent = activeSubs.length;
  if (lastIdEl) {
    const highest = allSubs.reduce((max, row) => {
      const match = /^FF-(\d+)$/.exec(String(row.admissionNumber || ""));
      const n = match ? Number(match[1]) : 0;
      return Number.isSafeInteger(n) ? Math.max(max, n) : max;
    }, 0);
    lastIdEl.textContent = highest ? `FF-${highest}` : "-";
    // Display the persisted high-water mark even after a deletion.
    db.ref('lastAdmissionNumber').once('value').then(snapshot => {
      const n = snapshot.val();
      if (Number.isSafeInteger(n) && n >= 1000) {
        const displayed = Number((lastIdEl.textContent.match(/^FF-(\d+)$/) || [0, 0])[1]);
        const max = Math.max(highest, displayed, n);
        lastIdEl.textContent = max > 1000 ? `FF-${max}` : "-";
      }
    }).catch(err => console.warn('Counter display unavailable:', err));
  }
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
          <button class="student-open btn-edit-single-alt" data-student="${escapeHtml(s.cloudKey||s.admissionNumber)}">Manage</button>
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
  const subs = getSubmissions();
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
  const subs = getSubmissions();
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
    await academy('edit',{id:subsKey(admission),changes});
  } catch (err) {
    console.error("[EDIT] Save failed:", err);
    if (btn) btn.disabled = false;
    if (label) label.textContent = "Save Changes";
    showEditError("Could not save. Please check your internet connection and try again.");
    return;
  }

  const subs = getSubmissions();
  const idx = subs.findIndex(x => x.admissionNumber === admission);
  if (idx !== -1) {
    Object.assign(subs[idx], changes);
    setSubmissions(subs);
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
async function deleteSubmission(index) {
  const item = getSubmissions()[index];
  if (!item) return;
  const subLabel = item.admissionNumber ? item.admissionNumber + (item.name ? " (" + item.name + ")" : "") : "this submission";
  if (!await ffAsk("Delete " + subLabel + "?", { title: "Delete submission?", confirmText: "Delete", cancelText: "Cancel", tone: "danger" })) return;
  const admissionNumber = item.admissionNumber;
  const safeKey = item.cloudKey || admissionNumber.replace(/[.#$[\]]/g, '_');
  try {
    await academy('remove',{ids:[safeKey]});
  } catch (err) {
    console.error("Cloud delete error:", err);
    showAdminToast("Could not delete. Please try again.", "error");
    return;
  }
  fetch(WEB_APP_URL, {
    method: "POST", body: JSON.stringify({ action: "delete", id: admissionNumber }),
    headers: { "Content-Type": "application/json" }, mode: "no-cors"
  }).catch(err => console.error("Sheets delete error:", err));
  closeModal();
}

/* ============================================================ */
/*  CLEAR ALL - Cloud + Google Sheets                           */
/* ============================================================ */
async function clearAll() {
  if (!await ffAsk("Delete all submissions? This removes every active admission record.", { title: "Delete all submissions?", confirmText: "Delete all", cancelText: "Cancel", tone: "danger" })) return;
  const updates = {};
  getSubmissions().filter(s => s.status !== "Deleted").forEach(s => {
    const key = s.cloudKey || (s.admissionNumber || "").replace(/[.#$[\]]/g, '_');
    if (key) {
      updates[key + '/status'] = "Deleted";
      updates[key + '/deletedAt'] = new Date().toISOString();
    }
  });
  if (!Object.keys(updates).length) return;
  try {
    await academy('remove',{ids:Object.keys(updates).filter(k=>k.endsWith('/status')).map(k=>k.split('/')[0])});
  } catch (err) {
    console.error("Cloud clear error:", err);
    showAdminToast("Could not delete records. Please try again.", "error");
    return;
  }
  fetch(WEB_APP_URL, {
    method: "POST", body: JSON.stringify({ action: "clearAll" }),
    headers: { "Content-Type": "application/json" }, mode: "no-cors"
  }).catch(err => console.error("Sheets clear error:", err));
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

async function exportAdmissions(){
 const subs=getSubmissions().filter(s=>s.status!=='Deleted'&&admissionMatches(s));
 if(!subs.length)return await ffTell('No admissions to export.', { title: 'Nothing to export', tone: 'info' });
 const {exportExcel}=await import('./excel.js?v=spark3');
 exportExcel('Admissions',['No','Admission No','Student Name','Age','Date of Birth','Gender','Email','Phone','School','Grade','Subjects','Address','Comments','Submitted'],
   subs.map((s,i)=>[i+1,s.admissionNumber,s.name,s.age,formatDOB(s.dob),s.gender,s.email,String(s.phone||''),s.school,formatGrade(s.grade),getSubjectsValue(s),s.address,s.message,formatTimestamp(s.timestamp)]),'Selected applications');
}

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
  if (!currentSubmission) { await ffTell("No submission selected.", { title: "No submission", tone: "info" }); return; }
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
    await ffTell("Image export failed.\nError: " + (err.message || err), { title: "Export failed", tone: "error" });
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
  if (!currentSubmission) { await ffTell("No submission selected.", { title: "No submission", tone: "info" }); return; }
  if (!window.jspdf || !window.jspdf.jsPDF) {
    await ffTell("PDF tool could not be loaded. Please check your internet connection and refresh the page.", { title: "PDF unavailable", tone: "error" });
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
    await ffTell("PDF export failed.\nError: " + (err.message || err), { title: "Export failed", tone: "error" });
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove("ff-spin"); btn.innerHTML = original; if (window.FFIcons) FFIcons.hydrate(btn); }
  }
}

/* ============================================================ */
/*  CLOUD REALTIME SYNC - Primary Data Source                   */
/* ============================================================ */
let cloudSyncStarted = false;
function applyCloudSnapshot(snapshot) {
  if (!firebase.auth().currentUser) return;
  const data = snapshot.val();
  const records = Object.entries(data || {}).filter(([, value]) => value && typeof value === 'object').map(([key, value]) => ({
    ...value, cloudKey: key
  }));
  setSubmissions(records);
  renderSubmissions();
}
function showCloudError(err) {
  console.error("[SYNC] Cloud error:", err);
  setSubmissions([]);
  closeModal();
  closeEdit();
  renderSubmissions();
  const list = document.getElementById("submissionsList");
  if (list) list.textContent = "Unable to load Firebase records. Check access and refresh.";
  showAdminToast("Could not load Firebase records.", "error");
}
function setupCloudSync() {
  if (cloudSyncStarted) return;
  cloudSyncStarted = true;
  submissionsRef.on('value', applyCloudSnapshot, err => {
    cloudSyncStarted = false;
    showCloudError(err);
  });
}

/* ============================================================ */
/*  AUTH GUARD & LOGOUT                                         */
/* ============================================================ */
function subsKey(id){return getSubmissions().find(s=>s.admissionNumber===id)?.cloudKey || id}
async function initAuthGuard(){
 const auth=firebase.auth();
 try{await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)}
 catch{clearTimeout(authTimeout);authProblem('Enable site storage in this browser, then retry.');return}
 let activeUid=null;
 auth.onAuthStateChanged(async user=>{
  if(!user){
    window.ffStopAlerts?.();
    if(location.hash==='#requests')try{sessionStorage.setItem('ff-open-requests','1')}catch{}
    const id=new URLSearchParams(location.hash.slice(1)).get('attend');
    if(id&&id.length<=128)try{sessionStorage.setItem('ff-attendance',JSON.stringify({id,until:Date.now()+600000}))}catch{}
    location.replace('admin-login.html');return
   }
  if(activeUid&&activeUid!==user.uid){location.reload();return}
  activeUid=user.uid;
  const denied=()=>{document.body.textContent="No staff role assigned. Contact the administrator."; firebase.auth().signOut()};
  let record;
  try{record=await adminRecord(user)}
  catch(e){
    if(auth.currentUser?.uid!==user.uid)return;
    if(e.message==='denied'||/permission[_ ]denied/i.test(e.code||e.message)){denied();return}
    clearTimeout(authTimeout);authProblem('Unable to check permissions. Check your connection and retry.');return;
  }
  if(auth.currentUser?.uid!==user.uid)return;
  record.on('value',snap=>{
   const role=snap.val()===user.uid?'admin':null;
   if(!['admin','accountant','teacher'].includes(role))return denied();
   if(window.staffRole && staffRole!==role)return location.reload();
   window.staffRole=role;
   if(role==='admin')setupCloudSync();
   window.startInstitute(role);
   authOverlayHide();
  },()=>{
    clearTimeout(authTimeout);
    const guard=document.getElementById('authChecking');
    if(!guard||!auth.currentUser)return;
    document.body.replaceChildren(guard);
    guard.classList.remove('hidden');
    authProblem('Could not confirm admin access. Check your connection and retry.');
  });
 },()=>{clearTimeout(authTimeout);authProblem('Sign-in could not be checked. Please sign in again.')});
}
function authOverlayHide(){clearTimeout(authTimeout);document.getElementById('authChecking').classList.add('hidden')}

window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
async function handleLogout() {
  if (!await ffAsk("Are you sure you want to logout?", { title: "Log out?", confirmText: "Log out", cancelText: "Stay", tone: "warn" })) return;

  await window.ffStopAlerts?.(true).catch(()=>{});
  // Unsubscribe from Cloud listeners before logout
  submissionsRef.off();
  cloudSyncStarted = false;
  setSubmissions([]);
  closeModal();
  closeEdit();
  renderSubmissions();

  firebase.auth().signOut().then(() => {
    try{sessionStorage.removeItem("ff-attendance")}catch{}
  }).catch((error) => {
    console.error("Logout error:", error);
    if (window.staffRole==='admin') setupCloudSync();
    ffTell("Logout failed. Please try again.", { title: "Logout failed", tone: "error" });
  });
}

/* ============================================================ */
/*  INIT                                                        */
/* ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  // AUTH GUARD FIRST - Protect admin panel
  if(typeof window.startInstitute!=='function'||typeof window.academy!=='function'){
    clearTimeout(authTimeout);
    authProblem('The panel files did not finish loading. Check the uploaded JavaScript files and retry.');
    return;
  }
  initAuthGuard();

  const btnExport = document.getElementById("btnExportExcel");
  if (btnExport) btnExport.addEventListener("click", exportAdmissions);

  const btnClear = document.getElementById("btnClearAll");
  if (btnClear) btnClear.addEventListener("click", clearAll);

  const btnRefresh = document.getElementById('btnRefresh');
  const status = document.getElementById('admissionSync');
  const section = document.getElementById('legacy');
  if (btnRefresh && status && section) {
    let checking=false, lastCheck=0, connected=false, timer;
    const delay=120000;
    db.ref('.info/connected').on('value', snap=>{connected=snap.val()===true});
    const visible=()=>!section.hidden&&!document.hidden&&window.staffRole==='admin'&&firebase.auth().currentUser;
    function schedule(){
      clearTimeout(timer);
      if(visible()&&!checking)timer=setTimeout(check,Math.max(0,lastCheck+delay-Date.now()));
    }
    async function check(){
      const user=visible();
      if(!user||checking)return;
      checking=true;
      clearTimeout(timer);
      const start=Date.now();
      setRefreshState('Checking…',true);
      status.textContent='Checking for new admissions…';
      let timeout;
      try{
        setupCloudSync();
        if(!connected||!navigator.onLine)throw Error('Offline');
        const snap=await Promise.race([submissionsRef.get(),new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('Timeout')),15000);
        })]);
        if(!connected)throw Error('Disconnected');
        if(firebase.auth().currentUser!==user||window.staffRole!=='admin')return;
        applyCloudSnapshot(snap);
        status.textContent='Last checked '+new Date().toLocaleTimeString('en-GB')+' · '+document.getElementById('totalCount').textContent+' admissions · Auto refresh every 2 min';
      }catch{
        status.textContent='Refresh failed. Check your connection and tap Refresh to retry.';
      }finally{
        clearTimeout(timeout);
        lastCheck=start;
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,550-(Date.now()-start))));
        checking=false;
        setRefreshState('Refresh',false);
        schedule();
      }
    }
    btnRefresh.addEventListener('click',check);
    document.addEventListener('visibilitychange',schedule);
    window.addEventListener('online',()=>{lastCheck=0;schedule()});
    new MutationObserver(schedule).observe(section,{attributes:true,attributeFilter:['hidden']});
    schedule();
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
    const idx = getSubmissions().findIndex(x => x.admissionNumber === currentSubmission.admissionNumber);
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

async function adminRecord(user){
  const primary=firebase.database().ref('admin_uid');
  try{
    if((await primary.once('value')).val()===user.uid)return primary;
  }catch(e){
    if(!/permission[_ ]denied/i.test(e.code||e.message))throw e;
  }
  const token=await user.getIdTokenResult();
  if(token.signInProvider==='password'){
    const secondary=firebase.database().ref('admin_password_uid');
    if((await secondary.once('value')).val()===user.uid)return secondary;
  }
  throw Error('denied');
}
