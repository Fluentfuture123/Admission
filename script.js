// ============================================
// Fluent Future - script.js (Form Submission)
// ============================================

const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbyDQ6U8AePO5mwcLEwj1ZjCZyYGYD84KTA-6eqPNEXTpZe4GSe5MmjbQx1IPHQM80E/exec";

// ============================================
// CLOUD CONFIG (Same as admin.js)
// ============================================
async function saveAdmission(data){
  const user=await window.parentAccess.verified();
  if(user.email!==data.email) throw Error("Please review the signed-in email.");
  const db=window.parentAccess.app.database();
  const stamp='parentAdmissionTime/'+user.uid;
  const previous=(await db.ref(stamp).once('value')).val();
  const offset=(await db.ref('.info/serverTimeOffset').once('value')).val()||0;
  if(previous && previous+30000>Date.now()+offset)throw Error('WAIT');
  const counter=db.ref('lastAdmissionNumber');
  for(let attempt=0;attempt<5;attempt++){
    const last=(await counter.once('value')).val();
    if(!Number.isSafeInteger(last)||last<1000||last>=Number.MAX_SAFE_INTEGER)throw Error('Check lastAdmissionNumber');
    const admissionNumber='FF-'+(last+1);
    const sheetData={...data,action:'submit',status:'Active',admissionNumber};
    try{
      const permit=await window.admissionPermit();
      await db.ref().update({
        ...permit.update,
        lastAdmissionNumber:last+1,
        [stamp]:firebase.database.ServerValue.TIMESTAMP,
        ['submissions/'+admissionNumber]:{...permit.fields,...sheetData,parentUid:user.uid,timestamp:new Date().toISOString()}
      });
      return sheetData;
    }catch(e){
      if(!/permission.denied/i.test(e.code||e.message)||(await counter.once('value')).val()===last)throw e;
    }
  }
  throw Error('Admission service busy, please retry shortly');
}

/* ============================================================ */
/*  CUSTOM CALENDAR PICKER with Month/Year Dropdown             */
/* ============================================================ */

let calCurrentDate = new Date();
let calSelectedDate = null;

function initCalendar() {
  const dobInput = document.getElementById("dob");
  const calendar = document.getElementById("customCalendar");
  const calDays = document.getElementById("calDays");
  const calMonthBtn = document.getElementById("calMonthBtn");
  const calYearBtn = document.getElementById("calYearBtn");
  const calMonthDropdown = document.getElementById("calMonthDropdown");
  const calYearDropdown = document.getElementById("calYearDropdown");
  const calMonthOptions = document.getElementById("calMonthOptions");
  const calYearOptions = document.getElementById("calYearOptions");
  const calPrev = document.getElementById("calPrev");
  const calNext = document.getElementById("calNext");
  const calClear = document.getElementById("calClear");
  const calToday = document.getElementById("calToday");

  if (!dobInput || !calendar) return;

  const monthNames = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];

  let openDropdown = null;

  function closeAllDropdowns() {
    if (openDropdown) {
      openDropdown.classList.remove("open");
      openDropdown.closest(".cal-select-wrapper").classList.remove("open");
      openDropdown = null;
    }
  }

  function toggleDropdown(dropdown) {
    if (openDropdown === dropdown) {
      closeAllDropdowns();
    } else {
      closeAllDropdowns();
      dropdown.classList.add("open");
      dropdown.closest(".cal-select-wrapper").classList.add("open");
      openDropdown = dropdown;
    }
  }

  function populateMonthDropdown() {
    calMonthOptions.innerHTML = "";
    monthNames.forEach((name, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-option";
      btn.textContent = name;
      if (idx === calCurrentDate.getMonth()) {
        btn.classList.add("active");
      }
      btn.addEventListener("click", () => {
        calCurrentDate.setMonth(idx);
        closeAllDropdowns();
        renderCalendar();
      });
      calMonthOptions.appendChild(btn);
    });
  }

  function populateYearDropdown() {
    calYearOptions.innerHTML = "";
    const currentYear = new Date().getFullYear();
    const startYear = currentYear - 50;
    const endYear = currentYear + 10;

    for (let year = endYear; year >= startYear; year--) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-option";
      btn.textContent = year;
      if (year === calCurrentDate.getFullYear()) {
        btn.classList.add("active");
      }
      btn.addEventListener("click", () => {
        calCurrentDate.setFullYear(year);
        closeAllDropdowns();
        renderCalendar();
      });
      calYearOptions.appendChild(btn);
    }
  }

  function renderCalendar() {
    const year = calCurrentDate.getFullYear();
    const month = calCurrentDate.getMonth();

    calMonthBtn.textContent = monthNames[month];
    calYearBtn.textContent = year;

    calDays.innerHTML = "";

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    // Previous month days
    for (let i = firstDay - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day other-month";
      btn.textContent = day;
      btn.addEventListener("click", () => {
        calCurrentDate.setMonth(month - 1);
        calCurrentDate.setDate(day);
        selectDate(day);
      });
      calDays.appendChild(btn);
    }

    // Current month days
    const today = new Date();
    for (let day = 1; day <= daysInMonth; day++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      btn.textContent = day;

      if (year === today.getFullYear() && month === today.getMonth() && day === today.getDate()) {
        btn.classList.add("today");
      }

      if (calSelectedDate &&
          calSelectedDate.getDate() === day &&
          calSelectedDate.getMonth() === month &&
          calSelectedDate.getFullYear() === year) {
        btn.classList.add("selected");
      }

      btn.addEventListener("click", () => selectDate(day));
      calDays.appendChild(btn);
    }

    // Next month days
    const totalCells = firstDay + daysInMonth;
    const remainingCells = 42 - totalCells;
    for (let day = 1; day <= remainingCells; day++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day other-month";
      btn.textContent = day;
      btn.addEventListener("click", () => {
        calCurrentDate.setMonth(month + 1);
        calCurrentDate.setDate(day);
        selectDate(day);
      });
      calDays.appendChild(btn);
    }
  }

  function selectDate(day) {
    calSelectedDate = new Date(calCurrentDate.getFullYear(), calCurrentDate.getMonth(), day);
    const dd = String(day).padStart(2, '0');
    const mm = String(calSelectedDate.getMonth() + 1).padStart(2, '0');
    const yyyy = calSelectedDate.getFullYear();
    dobInput.value = `${dd}-${mm}-${yyyy}`;
    dobInput.classList.add("has-value");
    closeCalendar();
    dobInput.blur(); // remove focus highlight after a date is chosen
  }

  function openCalendar() {
    calendar.classList.add("open");
    populateMonthDropdown();
    populateYearDropdown();
    renderCalendar();
  }

  function closeCalendar() {
    calendar.classList.remove("open");
    closeAllDropdowns();
  }

  function toggleCalendar() {
    if (calendar.classList.contains("open")) {
      closeCalendar();
    } else {
      openCalendar();
    }
  }

  // Event listeners
  dobInput.addEventListener("click", (e) => {
    e.preventDefault();
    toggleCalendar();
  });

  calMonthBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    populateMonthDropdown();
    toggleDropdown(calMonthDropdown);
  });

  calYearBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    populateYearDropdown();
    toggleDropdown(calYearDropdown);
  });

  calPrev.addEventListener("click", () => {
    calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
    renderCalendar();
  });

  calNext.addEventListener("click", () => {
    calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
    renderCalendar();
  });

  calClear.addEventListener("click", () => {
    calSelectedDate = null;
    dobInput.value = "";
    dobInput.classList.remove("has-value");
    renderCalendar();
  });

  calToday.addEventListener("click", () => {
    calCurrentDate = new Date();
    selectDate(calCurrentDate.getDate());
  });

  // Close when clicking outside
  document.addEventListener("click", (e) => {
    if (!dobInput.closest(".dob-wrapper").contains(e.target)) {
      closeCalendar();
    }
  });

  // Prevent form submit on calendar buttons
  calendar.addEventListener("click", (e) => {
    e.stopPropagation();
  });
}

/* ============================================================ */
/*  FORM SUBMISSION                                             */
/* ============================================================ */

/* ============================================================ */
/*  GRADE PICKER (custom UI, same style as the calendar)        */
/* ============================================================ */
function initGradePicker() {
  const picker = document.getElementById("gradePicker");
  const btn = document.getElementById("gradeBtn");
  const panel = document.getElementById("gradePanel");
  const grid = document.getElementById("gradeGrid");
  const native = document.getElementById("grade");
  const btnText = document.getElementById("gradeBtnText");
  if (!picker || !btn || !panel || !grid || !native) return;

  Array.from(native.options).forEach(opt => {
    if (!opt.value) return;
    const num = (opt.value.match(/\d+/) || [opt.value])[0];
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "grade-chip";
    chip.setAttribute("role", "option");
    chip.setAttribute("aria-label", opt.value);
    chip.dataset.value = opt.value;
    chip.innerHTML = '<span class="gc-cap">Grade</span><span class="gc-num">' + num + "</span>";
    chip.addEventListener("click", () => {
      native.value = opt.value;
      native.dispatchEvent(new Event("change", { bubbles: true }));
      closePanel();
    });
    grid.appendChild(chip);
  });

  function sync() {
    const v = native.value;
    btnText.textContent = v || "Select grade";
    picker.classList.toggle("has-value", !!v);
    grid.querySelectorAll(".grade-chip").forEach(c => {
      const on = c.dataset.value === v;
      c.classList.toggle("active", on);
      c.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function openPanel() {
    picker.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
  }
  function closePanel() {
    picker.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
  }

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    picker.classList.contains("open") ? closePanel() : openPanel();
  });
  panel.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", closePanel);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
  native.addEventListener("change", sync);
  native.addEventListener("invalid", (e) => {
    e.preventDefault(); // hide the browser bubble, our picker opens instead
    picker.classList.add("invalid");
    btn.scrollIntoView({ behavior: "smooth", block: "center" });
    openPanel();
  });
  native.addEventListener("change", () => picker.classList.remove("invalid"));
  sync();
}

/* ============================================================ */
/*  REVIEW & CONFIRM                                            */
/* ============================================================ */
function escHtml(str) {
  return String(str == null ? "" : str).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

let pendingData = null;
let isSubmitting = false;

function collectFormData() {
  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const age = document.getElementById("age").value.trim();
  const dob = document.getElementById("dob").value.trim();
  const genderInput = document.querySelector('input[name="gender"]:checked');
  const gender = genderInput ? genderInput.value : "";
  const address = document.getElementById("address").value.trim();

  if (!name || !email || !phone || !age || !dob || !gender) {
    if (typeof window.ffAlert === "function") window.ffAlert("Please fill in all required fields before submitting.", { title: "Missing details", tone: "warn" });
    else window.alert("Please fill in all required fields before submitting.");
    return null;
  }

  const subjectCheckboxes = document.querySelectorAll('input[name="subjects[]"]:checked');
  const subjects = Array.from(subjectCheckboxes).map(cb => cb.value).join(", ");

  return {
    name, age, dob, gender, email, phone, address, subjects,
    school: document.getElementById("school").value.trim(),
    grade: document.getElementById("grade").value,
    message: document.getElementById("message").value.trim()
  };
}

function openPreview(data) {
  const modal = document.getElementById("previewModal");
  const body = document.getElementById("previewBody");
  if (!modal || !body) return;

  const row = (label, value, full) =>
    '<div class="pv-field' + (full ? " full" : "") + '"><div class="pv-label">' + label +
    '</div><div class="pv-value">' + (value ? escHtml(value) : "&mdash;") + "</div></div>";
  const section = (title, icon, rows) =>
    '<section class="pv-section"><div class="pv-section-head"><span data-icon="' + icon + '"></span>' + title +
    '</div><div class="pv-grid">' + rows.join("") + "</div></section>";

  body.innerHTML =
    section("Student", "user", [
      row("Full Name", data.name, true),
      row("Age", data.age),
      row("Date of Birth", data.dob),
      row("Gender", data.gender)
    ]) +
    section("Contact", "phone", [
      row("Email", data.email, true),
      row("Phone", data.phone),
      row("School", data.school),
      row("Address", data.address, true)
    ]) +
    section("Academic", "book-open", [
      row("Grade", data.grade),
      row("Subjects", data.subjects)
    ]) +
    (data.message ? section("Comments", "pencil", [row("Additional Comments", data.message, true)]) : "");

  if (window.FFIcons) FFIcons.hydrate(body);
  body.scrollTop = 0;

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  setTimeout(() => {
    const c = document.getElementById("previewConfirm");
    if (c) c.focus({ preventScroll: true });
  }, 250);
}

function closePreview() {
  if (isSubmitting) return;
  const modal = document.getElementById("previewModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

/* ============================================================ */
/*  FINAL SUBMISSION (runs only after the parent confirms)      */
/* ============================================================ */
async function finalSubmit(data) {
  if (isSubmitting) return;
  isSubmitting = true;

  const confirmBtn = document.getElementById("previewConfirm");
  const editBtn = document.getElementById("previewEdit");
  const label = confirmBtn ? confirmBtn.querySelector(".pc-label") : null;
  if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.classList.add("loading"); }
  if (editBtn) editBtn.disabled = true;
  if (label) label.textContent = "Submitting...";

  try {
    const sheetData=await saveAdmission(data);
    const admissionNumber=sheetData.admissionNumber;
    // Sheets backup
    fetch(WEB_APP_URL, {
      method: "POST",
      body: JSON.stringify(sheetData),
      headers: { "Content-Type": "application/json" },
      mode: "no-cors",
      keepalive: true
    })
    .then(() => console.log("Sent to Google Sheets"))
    .catch(err => console.error("Error sending to Sheets:", err));

    window.location.href = "thanks.html?id=" + encodeURIComponent(admissionNumber);
  } catch (err) {
    console.error("Submit error:", err);
    isSubmitting = false;
    if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.classList.remove("loading"); }
    if (editBtn) editBtn.disabled = false;
    if (label) label.textContent = "Confirm & Submit";
    const errMsg = err.message==='WAIT'?'Please wait 30 seconds between applications.':'Application not saved. Check your permission, connection and Google sign-in. If this continues, contact the academy.';
    if (typeof window.ffAlert === 'function') await window.ffAlert(errMsg, { title: err.message==='WAIT'?'Please wait':'Submission not saved', tone: err.message==='WAIT'?'warn':'error' });
    else window.alert(errMsg);
  }
}

document.addEventListener("DOMContentLoaded", function () {
  initCalendar();
  initGradePicker();

  const form = document.getElementById("admissionForm");
  if (!form) return;

  // Step 1: validate + show the review screen (nothing is saved yet)
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    const data = collectFormData();
    if (!data) return;
    pendingData = data;
    openPreview(data);
  });

  const submit = document.getElementById("submitBtn");
  if (submit) submit.disabled = false;

  // Step 2: parent confirms -> real submission
  const confirmBtn = document.getElementById("previewConfirm");
  const editBtn = document.getElementById("previewEdit");
  const overlay = document.getElementById("previewOverlay");
  if (confirmBtn) confirmBtn.addEventListener("click", () => { if (pendingData) finalSubmit(pendingData); });
  if (editBtn) editBtn.addEventListener("click", closePreview);
  if (overlay) overlay.addEventListener("click", closePreview);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePreview(); });
});
