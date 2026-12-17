/* RiskReady desk. Static demo. No network calls. Not legal advice.
   Unedited sample priority score is 45:
   3 open high risks x 6 = 18
   5 other open risks x 3 = 15
   2 overdue fixes x 4 = 8
   6 people unfinished x 1 = 6
   2 vendors missing a BAA x 4 = 8
   100 - 55 = 45. A way to order work, not a compliance grade. */
(function () {
  "use strict";

  var STORAGE_KEY = "riskready.app.v1";
  var WEIGHTS = { high: 6, other: 3, overdue: 4, training: 1, baa: 4 };
  var VIEWS = ["dashboard", "assessment", "assets", "risks", "plan", "vendors", "training", "binder"];
  var TITLES = {
    dashboard: "Dashboard",
    assessment: "Risk assessment",
    assets: "Asset inventory",
    risks: "Risk register",
    plan: "Remediation plan",
    vendors: "Vendors and BAAs",
    training: "Staff training",
    binder: "Evidence binder"
  };
  var ASSET_TYPES = ["Practice software", "Workstation", "Imaging workstation", "Laptop", "Tablet", "Email", "Network", "Backup", "Website", "Other"];
  var PHI_HINT = "Do not enter patient names, birth dates, diagnoses, or record numbers.";

  var state = null;
  var ui = { drawer: null, focusDrawer: false, query: "", cell: null, expanded: null, gapOnly: false, toastTimer: 0, holdExpanded: false, scrollToRisk: false };
  var keepScroll = false;
  var bound = false;
  var memoryStore = {};

  function storageGet(key) {
    try { return localStorage.getItem(key); }
    catch (err) { return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null; }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); }
    catch (err) { memoryStore[key] = String(value); }
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function pad(n) { return String(n).padStart(2, "0"); }

  function todayISO() {
    var now = new Date();
    return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  }

  function isoOffset(days) {
    var date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function pretty(iso) {
    if (!iso) return "—";
    var parts = String(iso).split("-");
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var month = Number(parts[1]);
    if (!month || parts.length < 3) return String(iso);
    return months[month - 1] + " " + Number(parts[2]) + ", " + parts[0];
  }

  function uid(prefix) {
    return prefix + "-" + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  }

  function byId(list, id) {
    return (list || []).find(function (row) { return row.id === id; }) || null;
  }

  function slug(value) {
    return String(value || "riskready").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "riskready";
  }

  function sensitiveText(text) {
    if (/\b\d{3}-\d{2}-\d{4}\b/.test(text) || /\b\d{3}\s\d{2}\s\d{4}\b/.test(text)) {
      return "Remove numbers that look like a Social Security number. This desk is not a place for those identifiers.";
    }
    return "";
  }

  function scoreOf(risk) { return Number(risk.likelihood) * Number(risk.impact); }

  function level(score) {
    if (score >= 15) return "high";
    if (score >= 8) return "medium";
    return "low";
  }

  function levelLabel(score) {
    if (score >= 15) return "High";
    if (score >= 8) return "Medium";
    return "Low";
  }

  function isOverdue(task) {
    return task.status !== "done" && !!task.due && task.due < todayISO();
  }

  function statusLabel(status) {
    return { open: "Open", treating: "In progress", closed: "Closed", todo: "Not started", doing: "In progress", done: "Done", signed: "Signed", missing: "Missing", review: "Needs review", not_required: "Not required" }[status] || status;
  }

  function bandLabel(score) {
    if (score >= 70) return "On track";
    if (score >= 55) return "Manageable gaps";
    if (score >= 40) return "Needs a focused quarter";
    return "Serious gaps";
  }

  function trainingSummary(data) {
    var total = data.staff.length;
    var done = data.staff.filter(function (person) {
      return data.training.some(function (row) {
        return row.staffId === person.id && row.moduleId === "m-annual" && row.completedOn;
      });
    }).length;
    return { done: done, total: total, unfinished: total - done, pct: total ? Math.round((100 * done) / total) : 0 };
  }

  function readiness(data) {
    var open = data.risks.filter(function (risk) { return risk.status !== "closed"; });
    var high = open.filter(function (risk) { return scoreOf(risk) >= 15; });
    var other = open.filter(function (risk) { return scoreOf(risk) < 15; });
    var overdue = data.tasks.filter(isOverdue);
    var training = trainingSummary(data);
    var missing = data.vendors.filter(function (vendor) { return vendor.baa === "missing"; }).length;
    var review = data.vendors.filter(function (vendor) { return vendor.baa === "review"; }).length;
    var rows = [
      { label: "Open high risks", calc: high.length + " × " + WEIGHTS.high, points: high.length * WEIGHTS.high },
      { label: "Other open risks", calc: other.length + " × " + WEIGHTS.other, points: other.length * WEIGHTS.other },
      { label: "Overdue fixes", calc: overdue.length + " × " + WEIGHTS.overdue, points: overdue.length * WEIGHTS.overdue },
      { label: "Annual training unfinished", calc: training.unfinished + " × " + WEIGHTS.training, points: training.unfinished * WEIGHTS.training },
      { label: "Vendors missing a BAA", calc: missing + " × " + WEIGHTS.baa, points: missing * WEIGHTS.baa }
    ];
    var penalty = rows.reduce(function (sum, row) { return sum + row.points; }, 0);
    var score = Math.max(0, Math.min(100, 100 - penalty));
    return { score: score, band: bandLabel(score), rows: rows, penalty: penalty, high: high, other: other, overdue: overdue, training: training, missing: missing, review: review };
  }

  function completions(moduleId, ids, baseDay) {
    return ids.map(function (id, index) {
      return { id: "t-" + moduleId + "-" + id, staffId: id, moduleId: moduleId, completedOn: isoOffset(baseDay - index) };
    });
  }

  function seed() {
    var annual = ["s1", "s2", "s3", "s4", "s5", "s7", "s8", "s9", "s10", "s12", "s13", "s15"];
    var phish = ["s1", "s2", "s3", "s4", "s7", "s8", "s9", "s13", "s15"];
    var policy = ["s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12", "s13", "s15"];
    return {
      practice: {
        name: "Willow Creek Family Dental",
        type: "Dental",
        city: "Bend, Oregon",
        address: "1200 Sample Avenue, Suite 200, Bend, OR 97702",
        phone: "(541) 555-0148",
        staffCount: 18,
        locations: 1,
        leadName: "Dana Okonkwo",
        leadRole: "Office manager",
        clinician: "Dr. Priya Shah",
        sample: true,
        lastAnalysis: isoOffset(-280),
        approvedBy: "Dr. Priya Shah",
        approvedOn: isoOffset(-278),
        narrative: "Single-location dental practice. Eighteen people. No IT staff. Charts are in a hosted practice system. X-rays are captured on a computer in the panoramic room. Email is a hosted suite. Appointment reminders go out by text through a vendor."
      },
      modules: [
        { id: "m-annual", name: "Annual security awareness", kind: "Training", detail: "How to spot a phishing email, how to report a lost device, and what not to put in a text." },
        { id: "m-phish", name: "Phishing drill", kind: "Training", detail: "A practice message sent to the office. Credit is for reporting it." },
        { id: "m-policy", name: "Workstation and sanction policy", kind: "Acknowledgement", detail: "Written rules for passwords, locking a screen, and what happens if they are ignored." }
      ],
      staff: [
        { id: "s1", name: "Dr. Priya Shah", role: "Owner dentist", started: "2014-06-02" },
        { id: "s2", name: "Dr. Evan Cho", role: "Associate dentist", started: "2019-08-12" },
        { id: "s3", name: "Dana Okonkwo", role: "Office manager", started: "2016-02-01" },
        { id: "s4", name: "Luis Ortega", role: "Billing lead", started: "2018-04-16" },
        { id: "s5", name: "Hannah Brooks", role: "Front desk", started: "2021-01-11" },
        { id: "s6", name: "Mia Chen", role: "Front desk", started: "2022-05-23" },
        { id: "s7", name: "Grace Adeyemi", role: "Hygienist", started: "2017-09-05" },
        { id: "s8", name: "Noah Patel", role: "Hygienist", started: "2020-03-02" },
        { id: "s9", name: "Sofia Alvarez", role: "Hygienist", started: "2019-11-18" },
        { id: "s10", name: "Jonah Berg", role: "Dental assistant", started: "2021-07-07" },
        { id: "s11", name: "Aisha Rahman", role: "Dental assistant", started: "2018-10-15" },
        { id: "s12", name: "Caleb Nguyen", role: "Dental assistant", started: "2023-02-27" },
        { id: "s13", name: "Ruth Keller", role: "Dental assistant", started: "2015-05-19" },
        { id: "s14", name: "Omar Farouk", role: "Sterilization assistant", started: "2022-08-08" },
        { id: "s15", name: "Ellen Price", role: "Insurance coordinator", started: "2020-06-30" },
        { id: "s16", name: "Ben Ito", role: "Hygienist (part-time)", started: isoOffset(-44) },
        { id: "s17", name: "Claire Dubois", role: "Front desk", started: isoOffset(-29) },
        { id: "s18", name: "Patrick Yeung", role: "Floater assistant", started: "2024-01-09" }
      ],
      training: completions("m-annual", annual, -100).concat(completions("m-phish", phish, -60), completions("m-policy", policy, -120)),
      assets: [
        { id: "a1", name: "LumenChart Dental", type: "Practice software", location: "Vendor-hosted", ephi: "Full chart", owner: "Dana Okonkwo", encrypted: "Yes — vendor states disks are encrypted", notes: "Scheduling, charting, claims, and the image index. Fictional product." },
        { id: "a2", name: "Front desk PC", type: "Workstation", location: "Reception", ephi: "Full chart", owner: "Hannah Brooks", encrypted: "Yes", notes: "Windows workstation. The chart opens in the browser." },
        { id: "a3", name: "Operatory 1 PC", type: "Workstation", location: "Operatory 1", ephi: "Full chart", owner: "Jonah Berg", encrypted: "Yes", notes: "Auto-lock is set to 5 minutes." },
        { id: "a4", name: "Operatory 2 PC", type: "Workstation", location: "Operatory 2", ephi: "Full chart", owner: "Aisha Rahman", encrypted: "Yes", notes: "Auto-lock is set to 5 minutes." },
        { id: "a5", name: "Operatory 3 PC", type: "Workstation", location: "Operatory 3", ephi: "Full chart", owner: "Caleb Nguyen", encrypted: "Yes", notes: "Auto-lock is set to 5 minutes." },
        { id: "a6", name: "Panoramic and sensor PC", type: "Imaging workstation", location: "Panoramic room", ephi: "Images and name", owner: "Dr. Evan Cho", encrypted: "No", notes: "BrightSensor capture software, a fictional on-prem product. Shared local admin password. Disk encryption is off." },
        { id: "a7", name: "Dr. Shah laptop", type: "Laptop", location: "Leaves the office", ephi: "Full chart when signed in", owner: "Dr. Priya Shah", encrypted: "Yes", notes: "Used for after-hours chart review." },
        { id: "a8", name: "Dr. Cho laptop", type: "Laptop", location: "Leaves the office", ephi: "Full chart when signed in", owner: "Dr. Evan Cho", encrypted: "No", notes: "Sometimes used for charts. Disk encryption has not been confirmed." },
        { id: "a9", name: "Office manager laptop", type: "Laptop", location: "Leaves the office", ephi: "Full chart and billing", owner: "Dana Okonkwo", encrypted: "Yes", notes: "Vendor admin and billing reports." },
        { id: "a10", name: "Front desk iPad", type: "Tablet", location: "Reception", ephi: "Intake: name, date of birth, reason, insurance", owner: "Mia Chen", encrypted: "Passcode only", notes: "Shared passcode. The browser stays signed into the intake form." },
        { id: "a11", name: "Practice email", type: "Email", location: "Hosted email suite", ephi: "Referrals, images, names", owner: "Dana Okonkwo", encrypted: "Vendor states yes, in transit and at rest", notes: "18 mailboxes. 11 have a second sign-in step. 7 do not, including a shared billing alias. This sample does not name a real email company." },
        { id: "a12", name: "Office Wi-Fi", type: "Network", location: "Suite 200", ephi: "Path to the charts", owner: "Dana Okonkwo", encrypted: "WPA2, one shared password", notes: "Waiting-room guests use the same network name as the operatories. The password is on a card at the front desk." },
        { id: "a13", name: "Lockbox backup", type: "Backup", location: "Vendor cloud", ephi: "Chart export and images", owner: "Luis Ortega", encrypted: "Yes", notes: "Nightly job reports success. The last restore test was about fourteen months ago. Fictional vendor." },
        { id: "a14", name: "Website appointment form", type: "Website", location: "SiteNest", ephi: "Name, phone, reason for visit", owner: "Hannah Brooks", encrypted: "HTTPS", notes: "Submissions are emailed to the front desk. The patient types the reason. Fictional host." }
      ],
      vendors: [
        { id: "v1", name: "LumenChart Dental", service: "Chart, schedule, and claims", ephi: "Full chart", baa: "signed", signed: "2024-03-12", review: isoOffset(90), contact: "support@lumenchart.example", notes: "BAA on file. Fictional vendor." },
        { id: "v2", name: "Northline Claims", service: "Clearinghouse", ephi: "Claims and attachments", baa: "review", signed: "2022-01-08", review: isoOffset(-40), contact: "baa@northline.example", notes: "Signed in 2022. A subprocessor list arrived this fall and has not been compared to the agreement. Fictional vendor." },
        { id: "v3", name: "RecallPath", service: "Text reminders", ephi: "Name, phone, procedure nickname", baa: "missing", signed: "", review: "", contact: "hello@recallpath.example", notes: "Texts include phrases such as crown prep and perio maintenance. No BAA in the file. Fictional vendor." },
        { id: "v4", name: "Lockbox Backup", service: "Encrypted backup", ephi: "Chart exports and images", baa: "signed", signed: "2025-06-01", review: isoOffset(160), contact: "baa@lockbox.example", notes: "BAA signed when the backup was turned on. Fictional vendor." },
        { id: "v5", name: "SiteNest", service: "Practice website", ephi: "Name, phone, reason for visit", baa: "missing", signed: "", review: "", contact: "privacy@sitenest.example", notes: "The form stores submissions in the vendor inbox tool. No BAA. Fictional vendor." },
        { id: "v6", name: "Nightbell", service: "After-hours answering", ephi: "Name, callback number, sometimes symptoms", baa: "signed", signed: "2024-11-02", review: isoOffset(200), contact: "baa@nightbell.example", notes: "BAA signed before go-live. Fictional vendor." },
        { id: "v7", name: "Cascade Shred", service: "Paper shredding", ephi: "Paper records and labels", baa: "signed", signed: "2023-09-15", review: isoOffset(120), contact: "dispatch@cascadeshred.example", notes: "Locked console in the back hall. Destruction certificates arrive quarterly. Fictional vendor." },
        { id: "v8", name: "Hosted email provider", service: "Email hosting", ephi: "Whatever staff email", baa: "signed", signed: "2025-02-01", review: isoOffset(70), contact: "Admin console", notes: "Sample record only. This is not a statement about any real email company." },
        { id: "v9", name: "BrightSensor", service: "Imaging software support", ephi: "Could see images if remote access is turned on", baa: "not_required", signed: "", review: "", contact: "None on file", notes: "On-prem software. Remote access is off. Revisit if support asks to log in. Fictional vendor." }
      ],
      risks: [
        { id: "R-104", theme: "phishing", title: "Seven email accounts can be opened with only a password", assetId: "a11", vendorId: "v8", threat: "A phishing email tricks someone into giving away a mailbox that receives referrals and images.", vulnerability: "A second sign-in step is on 11 of 18 mailboxes. The shared billing alias does not have it.", safeguards: "Hosted email, a BAA marked signed, spam filtering, and a second step on 11 mailboxes.", likelihood: 4, impact: 4, status: "open", owner: "Dana Okonkwo", openedOn: isoOffset(-280), updatedOn: isoOffset(-280), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-108", theme: "shared-login", title: "The front desk shares one chart username", assetId: "a2", vendorId: "", threat: "Nobody can tell who opened a chart, and a shared password stays alive after someone leaves.", vulnerability: "A login named frontdesk is written on a card in the reception drawer and used on the front desk PC and the iPad.", safeguards: "The operatory PCs use named logins.", likelihood: 4, impact: 4, status: "open", owner: "Dana Okonkwo", openedOn: isoOffset(-280), updatedOn: isoOffset(-20), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-111", theme: "leaver", title: "Former hygienist Jordan Hale can still open the chart", assetId: "a1", vendorId: "", threat: "A person who no longer works here can read and change charts.", vulnerability: "Jordan Hale last worked in August. The departure checklist was not used. The chart login and the mailbox are still active.", safeguards: "A paper checklist exists. It was not followed this time.", likelihood: 3, impact: 5, status: "open", owner: "Dana Okonkwo", openedOn: isoOffset(-110), updatedOn: isoOffset(-110), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-116", theme: "baa", title: "RecallPath texts procedure names and has no BAA", assetId: "", vendorId: "v3", threat: "A reminder vendor receives clinical hints without a business associate agreement on file.", vulnerability: "Nobody collected an agreement before texts were turned on. Messages are not limited to date and time.", safeguards: "Patients opt in on the intake form. The form does not name this vendor.", likelihood: 3, impact: 4, status: "open", owner: "Dr. Priya Shah", openedOn: isoOffset(-280), updatedOn: isoOffset(-280), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-120", theme: "encryption", title: "Two devices that hold images or charts are not encrypted", assetId: "a8", vendorId: "", threat: "A lost laptop or a stolen panoramic computer exposes names and images.", vulnerability: "Dr. Cho’s laptop and the panoramic PC do not have disk encryption. The panoramic PC has a shared local admin password.", safeguards: "The other laptops and the operatory PCs are encrypted. The suite is locked after hours.", likelihood: 3, impact: 4, status: "treating", owner: "Luis Ortega", openedOn: isoOffset(-280), updatedOn: isoOffset(-12), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-122", theme: "wifi", title: "Patient Wi-Fi and the clinical computers share one network", assetId: "a12", vendorId: "", threat: "Someone in the waiting room is on the same network as the chart computers.", vulnerability: "One Wi-Fi name. The password is printed at the front desk. There is no separate guest network.", safeguards: "The Wi-Fi uses WPA2. The chart still requires its own password.", likelihood: 3, impact: 3, status: "open", owner: "Dana Okonkwo", openedOn: isoOffset(-280), updatedOn: isoOffset(-280), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-125", theme: "backup", title: "Backups run, but a restore has not been tested in over a year", assetId: "a13", vendorId: "v4", threat: "After ransomware or a bad update, the office discovers the backup cannot be restored.", vulnerability: "The nightly job says success. The last restore test was about fourteen months ago and was not written up.", safeguards: "The backup vendor BAA is signed. Luis gets a success email.", likelihood: 2, impact: 5, status: "open", owner: "Luis Ortega", openedOn: isoOffset(-280), updatedOn: isoOffset(-280), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-130", theme: "website", title: "The public form collects a reason for visit and has no BAA", assetId: "a14", vendorId: "v5", threat: "Reasons for visit sit in a website vendor’s tool and in the front-desk inbox.", vulnerability: "No BAA with SiteNest. The form asks why the patient is coming, not only for a callback number.", safeguards: "The page uses HTTPS. Some emails get deleted. There is no retention rule.", likelihood: 2, impact: 3, status: "open", owner: "Hannah Brooks", openedOn: isoOffset(-280), updatedOn: isoOffset(-280), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: "" },
        { id: "R-134", theme: "autolock", title: "Operatory computers used to stay unlocked", assetId: "a3", vendorId: "", threat: "A patient or a vendor in the hall could see an open chart.", vulnerability: "Auto-lock was not set. The screen saver was treated as enough.", safeguards: "Auto-lock is now 5 minutes on the operatory PCs. Jonah checked it.", likelihood: 2, impact: 2, status: "closed", owner: "Jonah Berg", openedOn: isoOffset(-280), updatedOn: isoOffset(-36), approvedBy: "Dr. Priya Shah", approvedOn: isoOffset(-278), origin: "annual-analysis", closedOn: isoOffset(-36) }
      ],
      tasks: [
        { id: "k1", riskId: "R-111", title: "Disable Jordan Hale’s chart login and mailbox", owner: "Dana Okonkwo", due: isoOffset(-6), status: "todo", notes: "Remove the login and record the date and time.", origin: "annual-analysis" },
        { id: "k2", riskId: "R-104", title: "Turn on a second sign-in step for the 7 remaining mailboxes", owner: "Dana Okonkwo", due: isoOffset(-13), status: "todo", notes: "Include the shared billing alias. Write down the date each mailbox was finished.", origin: "annual-analysis" },
        { id: "k3", riskId: "R-108", title: "Replace the shared frontdesk login with named accounts", owner: "Dana Okonkwo", due: isoOffset(23), status: "doing", notes: "Hannah, Mia, and Claire each get a login. Remove the password card from the drawer.", origin: "annual-analysis" },
        { id: "k4", riskId: "R-116", title: "Get a signed BAA from RecallPath, or stop sending procedure names", owner: "Dr. Priya Shah", due: isoOffset(30), status: "todo", notes: "Until then, templates should say only the date and time.", origin: "annual-analysis" },
        { id: "k5", riskId: "R-120", title: "Turn on disk encryption for Dr. Cho’s laptop and the panoramic PC", owner: "Luis Ortega", due: isoOffset(34), status: "doing", notes: "Confirm encryption is on. Keep the proof in the office file, not in this demo.", origin: "annual-analysis" },
        { id: "k6", riskId: "R-122", title: "Create a guest Wi-Fi network separate from the operatories", owner: "Dana Okonkwo", due: isoOffset(44), status: "todo", notes: "Remove the password card. Give the clinical password only to staff.", origin: "annual-analysis" },
        { id: "k7", riskId: "R-125", title: "Restore one file from Lockbox and write down the result", owner: "Luis Ortega", due: isoOffset(51), status: "todo", notes: "Use a non-production export. Record how long it took and whether the file opened.", origin: "annual-analysis" },
        { id: "k8", riskId: "R-130", title: "Ask SiteNest for a BAA, or remove the reason-for-visit question", owner: "Hannah Brooks", due: isoOffset(58), status: "todo", notes: "If they will not sign, keep the form to name and phone only.", origin: "annual-analysis" },
        { id: "k9", riskId: "R-134", title: "Set a 5-minute auto-lock on operatory PCs", owner: "Jonah Berg", due: isoOffset(-36), status: "done", notes: "Done on all three operatories. Dana spot-checked.", origin: "annual-analysis" }
      ],
      activity: [
        { id: "act-1", on: isoOffset(-29), who: "Dana Okonkwo", what: "Added Claire Dubois to the roster and assigned annual security awareness." },
        { id: "act-2", on: isoOffset(-36), who: "Jonah Berg", what: "Set a 5-minute auto-lock on the operatory computers. Risk R-134 was marked closed." },
        { id: "act-3", on: isoOffset(-278), who: "Dr. Priya Shah", what: "Reviewed the annual analysis and accepted the scores." },
        { id: "act-4", on: isoOffset(-280), who: "Dana Okonkwo", what: "Completed the annual security risk analysis and scored the register." }
      ],
      wizard: {
        step: 0,
        dismissed: [],
        answers: {
          ehr: "yes", imaging: "yes", email: "yes", texting: "yes", laptops: "yes", sharedDevice: "yes", backups: "yes", website: "yes", personalEmail: "no",
          sharedLogins: "yes", leaver: "sometimes", mfa: "some", encryption: "some", autolock: "some", baa: "some",
          threats: ["phishing", "lost", "ransomware", "leaver", "baa", "backup", "wifi", "unlocked"]
        }
      }
    };
  }

  function load() {
    try {
      var raw = storageGet(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.practice || !Array.isArray(data.risks)) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function ensure(data) {
    ["assets", "risks", "tasks", "vendors", "staff", "modules", "training", "activity"].forEach(function (key) {
      if (!Array.isArray(data[key])) data[key] = [];
    });
    if (!data.wizard) data.wizard = seed().wizard;
    if (!data.wizard.answers) data.wizard.answers = seed().wizard.answers;
    if (!Array.isArray(data.wizard.answers.threats)) data.wizard.answers.threats = [];
    if (!Array.isArray(data.wizard.dismissed)) data.wizard.dismissed = [];
    data.wizard.step = Math.max(0, Math.min(5, Number(data.wizard.step) || 0));
    return data;
  }

  function save() {
    if (state.practice && Array.isArray(state.staff)) state.practice.staffCount = state.staff.length;
    storageSet(STORAGE_KEY, JSON.stringify(state));
  }

  function logActivity(what, who) {
    state.activity.unshift({ id: uid("act"), on: todayISO(), who: who || state.practice.leadName || "Office", what: what });
    save();
  }

  function toast(text) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = text;
    el.classList.add("is-on");
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(function () { el.classList.remove("is-on"); }, 3200);
  }

  function currentView() {
    var hash = (location.hash || "#dashboard").replace("#", "");
    return VIEWS.indexOf(hash) === -1 ? "dashboard" : hash;
  }

  function assetName(id) {
    var row = byId(state.assets, id);
    return row ? row.name : "—";
  }

  function vendorName(id) {
    var row = byId(state.vendors, id);
    return row ? row.name : "—";
  }

  function originLabel(origin) {
    if (origin === "simulated-draft") return "Simulated draft, approved by a person";
    if (origin === "annual-analysis") return "Annual analysis";
    return origin || "Entered by the office";
  }

  function opts(pairs, current) {
    return pairs.map(function (pair) {
      var selected = String(pair[0]) === String(current) ? " selected" : "";
      return '<option value="' + esc(pair[0]) + '"' + selected + ">" + esc(pair[1]) + "</option>";
    }).join("");
  }

  function scaleOptions() {
    return [["1", "1 — rare or small"], ["2", "2 — unlikely or limited"], ["3", "3 — possible or meaningful"], ["4", "4 — likely or serious"], ["5", "5 — expected or severe"]];
  }

  function banner() {
    return '<p class="sample-banner"><strong>Sample data.</strong> Seeded with a fictional dental office. Edits stay in this browser. Do not enter patient records. RiskReady is not legal advice.</p>';
  }

  function pageHead(title, lede) {
    return '<header class="page-head"><h1>' + esc(title) + "</h1><p>" + esc(lede) + "</p></header>";
  }

  function searchBox(label) {
    return '<input id="list-search" type="search" aria-label="' + esc(label) + '" placeholder="' + esc(label) + '" value="' + esc(ui.query) + '">';
  }

  function matches(parts) {
    if (!ui.query.trim()) return true;
    return parts.join(" ").toLowerCase().indexOf(ui.query.trim().toLowerCase()) !== -1;
  }

  function pill(kind, text) {
    return '<span class="pill pill-' + esc(kind) + '">' + esc(text) + "</span>";
  }

  function matrixHtml() {
    var open = state.risks.filter(function (risk) { return risk.status !== "closed"; });
    var html = '<div class="matrix" role="grid" aria-label="Likelihood times impact. Rows are likelihood, 5 at the top. Columns are impact, 5 at the right."><div></div>';
    var impact;
    var likelihood;
    for (impact = 1; impact <= 5; impact += 1) html += '<div class="axis">' + impact + "</div>";
    for (likelihood = 5; likelihood >= 1; likelihood -= 1) {
      html += '<div class="axis">' + likelihood + "</div>";
      for (impact = 1; impact <= 5; impact += 1) {
        var count = open.filter(function (risk) { return risk.likelihood === likelihood && risk.impact === impact; }).length;
        var on = ui.cell && ui.cell.l === likelihood && ui.cell.i === impact;
        html += '<button type="button" class="cell ' + level(likelihood * impact) + (on ? " is-on" : "") + (count ? "" : " is-empty") + '" data-action="filter-cell" data-l="' + likelihood + '" data-i="' + impact + '" aria-pressed="' + (on ? "true" : "false") + '" aria-label="Likelihood ' + likelihood + ", impact " + impact + ", " + count + ' open">' + count + "</button>";
      }
    }
    return html + "</div><p class=\"hint\">Rows are likelihood, 5 at the top. Columns are impact, 5 at the right. A cell’s number is how many open risks sit there.</p>";
  }

  function dashboardView() {
    var snap = readiness(state);
    var highs = snap.high.slice().sort(function (a, b) { return scoreOf(b) - scoreOf(a); });
    var html = banner() + pageHead("Dashboard", state.practice.name + " · " + state.practice.city + ". The priority score orders the work. It is not a compliance grade.");
    html += '<section class="stats">';
    html += '<article class="stat"><span>Priority score</span><strong id="stat-score">' + snap.score + "</strong><em>" + esc(snap.band) + "</em></article>";
    html += '<article class="stat"><span>Open high risks</span><strong id="stat-high">' + snap.high.length + "</strong><em>Score 15 or higher</em></article>";
    html += '<article class="stat"><span>Overdue fixes</span><strong id="stat-overdue">' + snap.overdue.length + "</strong><em>Past the due date</em></article>";
    html += '<article class="stat"><span>Training</span><strong id="stat-training">' + snap.training.pct + '%</strong><em id="stat-training-detail">' + snap.training.done + " of " + snap.training.total + " finished annual awareness</em></article>";
    html += '<article class="stat"><span>BAAs missing</span><strong id="stat-baa">' + snap.missing + "</strong><em>" + (snap.review ? snap.review + (snap.review === 1 ? " needs review" : " need review") : "No review waiting") + "</em></article>";
    html += "</section>";
    html += '<div class="split"><section class="panel"><h2>Open high risks</h2>';
    if (!highs.length) html += '<p class="empty">No open high risks.</p>';
    highs.forEach(function (risk) {
      html += '<p><button type="button" class="linkish" data-action="jump-risk" data-id="' + esc(risk.id) + '">' + esc(risk.id) + " · " + esc(risk.title) + "</button> " + pill("high", "High " + scoreOf(risk)) + "</p>";
    });
    html += "<h2>Overdue fixes</h2>";
    if (!snap.overdue.length) html += '<p class="empty">Nothing is past due.</p>';
    snap.overdue.forEach(function (task) {
      html += "<p class=\"late\">" + esc(task.title) + " · " + esc(task.owner) + " · due " + esc(pretty(task.due)) + "</p>";
    });
    html += "</section><section class=\"panel\"><h2>Heat map</h2>" + matrixHtml() + "</section></div>";
    html += '<details class="panel formula"><summary>How ' + snap.score + " is built</summary><p>Starts at 100. Points come off for open risks, overdue fixes, unfinished annual training, and vendors missing a business associate agreement. High means likelihood × impact is 15 or more.</p><table><tbody>";
    snap.rows.forEach(function (row) {
      html += "<tr><td>" + esc(row.label) + "</td><td>" + esc(row.calc) + "</td><td>−" + row.points + "</td></tr>";
    });
    html += "</tbody></table><p>100 − " + snap.penalty + " = " + snap.score + ". " + esc(snap.band) + ".</p></details>";
    html += '<section class="panel"><h2>Recent record</h2>';
    state.activity.slice(0, 4).forEach(function (item) {
      html += "<p><strong>" + esc(pretty(item.on)) + "</strong> · " + esc(item.who) + " — " + esc(item.what) + "</p>";
    });
    html += '<p><a href="#binder">Open the evidence binder</a></p></section>';
    return html;
  }

  function choices(name, options, current) {
    return '<div class="choices">' + options.map(function (option) {
      var checked = current === option[0] ? " checked" : "";
      return '<label><input type="radio" name="' + esc(name) + '" value="' + esc(option[0]) + '"' + checked + "> " + esc(option[1]) + "</label>";
    }).join("") + "</div>";
  }

  function question(name, legend, hint, options, current) {
    return '<fieldset class="q"><legend>' + esc(legend) + "</legend>" + (hint ? '<p class="hint">' + esc(hint) + "</p>" : "") + choices(name, options, current) + "</fieldset>";
  }

  var YN = [["yes", "Yes"], ["no", "No"], ["unsure", "Not sure"]];

  function wizardForm(step) {
    var answers = state.wizard.answers;
    var practice = state.practice;
    var html = '<form id="wizard" data-step="' + step + '"><p class="form-error" role="alert"></p><p class="hint">' + esc(PHI_HINT) + "</p>";
    if (step === 0) {
      html += '<label class="field">Practice name<input name="practiceName" value="' + esc(practice.name) + '" required></label>';
      html += '<label class="field">Type<select name="practiceType">' + opts([["Dental", "Dental"], ["Therapy or behavioral health", "Therapy or behavioral health"], ["Chiropractic", "Chiropractic"], ["Physical therapy", "Physical therapy"], ["Primary care", "Primary care"], ["Other", "Other"]], practice.type) + "</select></label>";
      html += '<label class="field">City<input name="city" value="' + esc(practice.city) + '"></label>';
      html += '<label class="field">Address<input name="address" value="' + esc(practice.address) + '"></label>';
      html += '<label class="field">Your name<input name="leadName" value="' + esc(practice.leadName) + '"></label>';
      html += '<label class="field">Your role<input name="leadRole" value="' + esc(practice.leadRole) + '"></label>';
      html += '<label class="field">Locations<input name="locations" type="number" min="1" max="20" value="' + esc(practice.locations) + '"></label>';
      html += "<p class=\"hint\">People on the training roster: " + state.staff.length + ". Add or remove people on the Training page. Last signed analysis: " + esc(pretty(practice.lastAnalysis)) + ".</p>";
    }
    if (step === 1) {
      html += question("ehr", "Do you keep charts in software, not only on paper?", "", YN, answers.ehr);
      html += question("imaging", "Do x-rays, photos, or scans sit on a computer in the office?", "", YN, answers.imaging);
      html += question("email", "Does email ever include a patient name, a referral, or an image?", "", YN, answers.email);
      html += question("texting", "Do you text or email patients about appointments?", "", YN, answers.texting);
      html += question("laptops", "Do any laptops or phones that can open the chart leave the building?", "", YN, answers.laptops);
      html += question("sharedDevice", "Is there a computer or tablet at the front desk that several people use?", "", YN, answers.sharedDevice);
      html += question("backups", "Do you back up charts or images?", "", YN, answers.backups);
      html += question("website", "Does your website ask visitors for a name or a reason for the visit?", "", YN, answers.website);
      html += question("personalEmail", "Does anyone use a personal email account or a personal texting app for patient information?", "", YN, answers.personalEmail);
    }
    if (step === 2) {
      html += question("sharedLogins", "Does more than one person share a username for the chart?", "", YN, answers.sharedLogins);
      html += question("leaver", "When someone leaves, is their access removed the same day?", "", [["yes", "Yes"], ["sometimes", "Sometimes"], ["no", "No"], ["unsure", "Not sure"]], answers.leaver);
      html += question("mfa", "Does every email account require a second step to sign in?", "A code, an app prompt, or a hardware key.", [["all", "All of them"], ["some", "Some"], ["none", "None"], ["unsure", "Not sure"]], answers.mfa);
      html += question("encryption", "Are the laptops that leave the office encrypted?", "", [["all", "All of them"], ["some", "Some"], ["none", "None"], ["unsure", "Not sure"]], answers.encryption);
      html += question("autolock", "Do the office computers lock themselves when someone walks away?", "", [["yes", "Yes"], ["some", "Some of them"], ["no", "No"], ["unsure", "Not sure"]], answers.autolock);
    }
    if (step === 3) {
      html += question("baa", "Do you have a signed business associate agreement with every vendor that could see patient information?", "Whether a specific vendor needs an agreement is a legal question. This desk only records what you tell it.", [["all", "Yes, all of them"], ["some", "Some are missing"], ["unchecked", "We have not checked"], ["unsure", "Not sure"]], answers.baa);
    }
    if (step === 4) {
      html += "<fieldset class=\"q\"><legend>Which of these could realistically happen here?</legend><p class=\"hint\">Check every one that belongs on the list. You can change the scores on the next step.</p><div class=\"choices\">";
      [["phishing", "A phishing email"], ["lost", "A lost or stolen laptop"], ["ransomware", "Ransomware, or the charts unavailable"], ["leaver", "A former employee’s login still works"], ["baa", "A vendor with no signed agreement"], ["backup", "A backup nobody has restored"], ["wifi", "Patients and staff on the same Wi-Fi"], ["unlocked", "An unlocked computer in a treatment room"]].forEach(function (item) {
        var checked = answers.threats.indexOf(item[0]) !== -1 ? " checked" : "";
        html += '<label><input type="checkbox" name="threats" value="' + esc(item[0]) + '"' + checked + "> " + esc(item[1]) + "</label>";
      });
      html += "</div></fieldset>";
    }
    html += '<div class="form-actions">';
    if (step > 0) html += '<button type="button" class="btn btn-line" data-action="wizard-back">Back</button>';
    html += '<button type="submit" class="btn btn-primary">' + (step === 4 ? "Review drafts" : "Continue") + "</button></div></form>";
    return html;
  }

  function draftCatalog() {
    return [
      { theme: "ransomware", title: "No written plan if the chart system is unavailable", threat: "Ransomware, a long outage, or a lost admin login could stop the office from seeing the schedule and the charts.", vulnerability: "You flagged this scenario. Backups exist, but there is no one-page plan for who prints the day’s schedule, who tells patients, and how a restore starts.", safeguards: "A nightly backup and a signed backup agreement are on the inventory. A restore test is still an open fix.", likelihood: 2, impact: 5, owner: "Dana Okonkwo", task: "Write a one-page downtime plan and pick a date to try it.", assetId: "a13", vendorId: "", show: function (a) { return a.threats.indexOf("ransomware") !== -1; } },
      { theme: "personal-email", title: "Patient information is moving through a personal inbox", threat: "A personal mailbox or texting app is outside the practice’s agreements, retention, and ability to close access when someone leaves.", vulnerability: "Someone answered yes to personal email or personal texting for patient information.", safeguards: "The practice mailbox exists. This path bypasses it.", likelihood: 3, impact: 4, owner: "Dana Okonkwo", task: "Stop using personal email and personal texting for patient information, and move current threads into the practice mailbox.", assetId: "a11", vendorId: "", show: function (a) { return a.personalEmail === "yes"; } },
      { theme: "phishing", title: "Email can be opened without a second step", threat: "A phishing email exposes a mailbox that receives referrals or images.", vulnerability: "Second-step sign-in is missing on some or all mailboxes.", safeguards: "Some mailboxes may already have a second step.", likelihood: 4, impact: 4, owner: "Dana Okonkwo", task: "Turn on a second sign-in step for every mailbox, including shared aliases.", assetId: "a11", vendorId: "v8", show: function (a) { return a.mfa === "some" || a.mfa === "none"; } },
      { theme: "shared-login", title: "More than one person shares a chart username", threat: "The office cannot tell who opened a chart.", vulnerability: "A shared username is still in use.", safeguards: "Some computers may already use named logins.", likelihood: 4, impact: 4, owner: "Dana Okonkwo", task: "Replace the shared login with a named account for each person.", assetId: "a2", vendorId: "", show: function (a) { return a.sharedLogins === "yes"; } },
      { theme: "leaver", title: "Access is not always removed when someone leaves", threat: "A former employee can still open charts or email.", vulnerability: "The departure checklist is skipped some of the time, or it does not exist.", safeguards: "A checklist may exist on paper.", likelihood: 3, impact: 5, owner: "Dana Okonkwo", task: "Close chart and email access on the day someone leaves, and record the time.", assetId: "a1", vendorId: "", show: function (a) { return a.leaver === "sometimes" || a.leaver === "no"; } },
      { theme: "encryption", title: "A laptop that leaves the office is not encrypted", threat: "A lost laptop exposes charts or images.", vulnerability: "Disk encryption is missing on one or more laptops.", safeguards: "Other devices may already be encrypted.", likelihood: 3, impact: 4, owner: "Luis Ortega", task: "Turn on disk encryption for every laptop that can open the chart.", assetId: "a8", vendorId: "", show: function (a) { return a.encryption === "some" || a.encryption === "none"; } },
      { theme: "baa", title: "A vendor that can see patient information has no signed agreement", threat: "Information is leaving the practice without a business associate agreement on file.", vulnerability: "The agreement file is incomplete or has not been checked.", safeguards: "Some vendors may already have a signed agreement.", likelihood: 3, impact: 4, owner: state.practice.clinician, task: "List every vendor that can see patient information and file a signed agreement, or stop the flow.", assetId: "", vendorId: "v3", show: function (a) { return a.baa === "some" || a.baa === "unchecked"; } },
      { theme: "backup", title: "A backup has not been restored as a test", threat: "The office finds out the backup failed only when it is needed.", vulnerability: "Nobody has restored a file and written down the result.", safeguards: "A backup job may already be running.", likelihood: 2, impact: 5, owner: "Luis Ortega", task: "Restore one file and record whether it opened.", assetId: "a13", vendorId: "", show: function (a) { return a.threats.indexOf("backup") !== -1; } },
      { theme: "wifi", title: "Guests and clinical computers share a network", threat: "A person in the waiting room is on the same network as the charts.", vulnerability: "There is no separate guest Wi-Fi.", safeguards: "The chart password is still required.", likelihood: 3, impact: 3, owner: "Dana Okonkwo", task: "Create a guest network and take the clinical password off the front desk.", assetId: "a12", vendorId: "", show: function (a) { return a.threats.indexOf("wifi") !== -1; } },
      { theme: "website", title: "The website form collects a reason for visit", threat: "A patient-typed reason is stored by the website vendor.", vulnerability: "The vendor agreement file does not cover that form.", safeguards: "The page may already use HTTPS.", likelihood: 2, impact: 3, owner: "Hannah Brooks", task: "Get an agreement from the website vendor, or ask only for a name and a phone number.", assetId: "a14", vendorId: "v5", show: function (a) { return a.website === "yes" && a.baa !== "all"; } },
      { theme: "autolock", title: "A treatment-room computer can be left unlocked", threat: "Someone walking the hall can see an open chart.", vulnerability: "Auto-lock is off, or only some computers have it.", safeguards: "Staff may lock screens by hand.", likelihood: 2, impact: 2, owner: "Jonah Berg", task: "Set computers to lock after a few idle minutes and spot-check a treatment room.", assetId: "a3", vendorId: "", show: function (a) { return a.autolock === "no" || a.threats.indexOf("unlocked") !== -1; } }
    ];
  }

  function reviewStep() {
    var answers = state.wizard.answers;
    var fresh = [];
    var known = [];
    draftCatalog().forEach(function (draft) {
      if (!draft.show(answers)) return;
      var existing = state.risks.find(function (risk) { return risk.theme === draft.theme; });
      if (!existing && state.wizard.dismissed.indexOf(draft.theme) !== -1) return;
      if (existing) known.push({ draft: draft, existing: existing });
      else fresh.push(draft);
    });
    var html = '<div class="sim-banner"><strong>Simulated drafts.</strong> These suggestions are fixed templates in this demo, written from your answers. They are not from a live model, not from a lawyer, and not legal advice. A person has to approve one before it is saved.</div>';
    html += "<h2>New drafts to review (" + fresh.length + ")</h2>";
    if (!fresh.length) html += '<p class="empty">Nothing new. Your answers match risks already on the register, or you dismissed the new drafts.</p>';
    fresh.forEach(function (draft) {
      html += '<article class="draft-new"><p>' + pill("sim", "Simulated draft") + "</p>";
      html += '<label class="field">Title<input data-field="title" value="' + esc(draft.title) + '"></label>';
      html += '<label class="field">What could go wrong<textarea data-field="threat">' + esc(draft.threat) + "</textarea></label>";
      html += '<label class="field">Why it could happen<textarea data-field="vulnerability">' + esc(draft.vulnerability) + "</textarea></label>";
      html += '<label class="field">What you already do<textarea data-field="safeguards">' + esc(draft.safeguards) + "</textarea></label>";
      html += '<div class="split"><label class="field">Likelihood<select data-field="likelihood" data-live="score">' + opts(scaleOptions(), draft.likelihood) + '</select></label><label class="field">Impact<select data-field="impact" data-live="score">' + opts(scaleOptions(), draft.impact) + "</select></label></div>";
      html += '<p class="hint">Score <strong data-score-out>' + (draft.likelihood * draft.impact) + " · " + levelLabel(draft.likelihood * draft.impact) + "</strong></p>";
      html += '<label class="field">Fix to put on the plan<input data-field="task" value="' + esc(draft.task) + '"></label>';
      html += '<div class="split"><label class="field">Owner<input data-field="owner" list="people" value="' + esc(draft.owner) + '"></label><label class="field">Due<input data-field="due" type="date" value="' + esc(isoOffset(30)) + '"></label></div>';
      html += '<label class="field">Approver<input data-field="approver" value="' + esc(state.practice.leadName) + '"></label>';
      html += '<label class="choices"><input data-field="agree" type="checkbox"> I reviewed this draft. I understand it is a simulated template, not legal advice, and it may be wrong.</label>';
      html += '<p class="form-error" role="alert"></p><div class="form-actions">';
      html += '<button type="button" class="btn btn-primary" data-action="approve-draft" data-theme="' + esc(draft.theme) + '" data-asset="' + esc(draft.assetId) + '" data-vendor="' + esc(draft.vendorId) + '">Approve and add to the register</button>';
      html += '<button type="button" class="btn btn-line" data-action="dismiss-draft" data-theme="' + esc(draft.theme) + '">Dismiss</button></div></article>';
    });
    html += "<h2>Already on the register (" + known.length + ")</h2><ul class=\"draft-list\">";
    known.forEach(function (item) {
      var risk = item.existing;
      html += "<li>" + pill("sim", "Simulated wording") + "<strong>" + esc(item.draft.title) + "</strong><span>Tracked as " + esc(risk.id) + " · " + levelLabel(scoreOf(risk)) + " · " + esc(statusLabel(risk.status)) + '</span><button type="button" class="btn btn-line btn-sm" data-action="jump-risk" data-id="' + esc(risk.id) + '">Open</button></li>';
    });
    html += "</ul>";
    if (state.wizard.dismissed.length) html += '<p><button type="button" class="btn btn-line btn-sm" data-action="restore-dismissed">Show dismissed suggestions</button></p>';
    html += '<p><button type="button" class="btn btn-line" data-action="wizard-back">Back</button></p>';
    return html;
  }

  function assessmentView() {
    var labels = ["Practice", "Where it lives", "Who can open it", "Vendors", "What could go wrong", "Review drafts"];
    var step = state.wizard.step;
    var html = banner() + pageHead("Risk assessment", "A plain-English interview. The last step shows simulated drafts. Nothing is added until a person approves it.");
    html += '<div class="wizard-steps">';
    labels.forEach(function (label, index) {
      html += '<button type="button" class="btn btn-line btn-sm" data-action="wizard-go" data-step="' + index + '"' + (index === step ? ' aria-current="step"' : "") + ">" + (index + 1) + ". " + esc(label) + "</button>";
    });
    html += "</div>";
    html += step === 5 ? reviewStep() : wizardForm(step);
    return html;
  }

  function assetsView() {
    var rows = state.assets.filter(function (asset) {
      return matches([asset.name, asset.type, asset.location, asset.ephi, asset.owner, asset.notes]);
    });
    var html = banner() + pageHead("Asset inventory", "Every place electronic patient information is created, stored, or sent. No patient names.");
    html += '<div class="toolbar">' + '<button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-type="asset">Add an asset</button>' + searchBox("Search assets") + "</div>";
    if (!rows.length) return html + '<p class="empty">No assets match.</p>';
    html += '<div class="table-wrap"><table><thead><tr><th>Asset</th><th>Type</th><th>Where</th><th>ePHI</th><th>Owner</th><th>Encryption</th><th></th></tr></thead><tbody>';
    rows.forEach(function (asset) {
      html += "<tr><td><strong>" + esc(asset.name) + "</strong><br><span class=\"hint\">" + esc(asset.notes) + "</span></td><td>" + esc(asset.type) + "</td><td>" + esc(asset.location) + "</td><td>" + esc(asset.ephi) + "</td><td>" + esc(asset.owner) + "</td><td>" + esc(asset.encrypted) + '</td><td><button type="button" class="btn btn-line btn-sm" data-action="open-drawer" data-type="asset" data-id="' + esc(asset.id) + '">Edit</button></td></tr>';
    });
    return html + "</tbody></table></div>";
  }

  function visibleRisks() {
    return state.risks.filter(function (risk) {
      if (ui.cell && (risk.status === "closed" || risk.likelihood !== ui.cell.l || risk.impact !== ui.cell.i)) return false;
      return matches([risk.id, risk.title, risk.threat, risk.owner, risk.status]);
    }).sort(function (a, b) {
      if ((a.status === "closed") !== (b.status === "closed")) return a.status === "closed" ? 1 : -1;
      return scoreOf(b) - scoreOf(a);
    });
  }

  function riskDetail(risk) {
    var tasks = state.tasks.filter(function (task) { return task.riskId === risk.id; });
    var allDone = tasks.length && tasks.every(function (task) { return task.status === "done"; });
    var html = '<form class="risk-detail" data-form="risk-inline" data-id="' + esc(risk.id) + '"><p class="form-error" role="alert"></p>';
    html += '<label class="field">Title<input name="title" value="' + esc(risk.title) + '"></label>';
    html += '<label class="field">What could go wrong<textarea name="threat">' + esc(risk.threat) + "</textarea></label>";
    html += '<label class="field">Why it could happen<textarea name="vulnerability">' + esc(risk.vulnerability) + "</textarea></label>";
    html += '<label class="field">What you already do<textarea name="safeguards">' + esc(risk.safeguards) + "</textarea></label>";
    html += '<div class="split"><label class="field">Likelihood<select name="likelihood" data-live="score">' + opts(scaleOptions(), risk.likelihood) + '</select></label><label class="field">Impact<select name="impact" data-live="score">' + opts(scaleOptions(), risk.impact) + "</select></label></div>";
    html += '<p class="hint">Score <strong data-score-out>' + scoreOf(risk) + " · " + levelLabel(scoreOf(risk)) + "</strong>. Source: " + esc(originLabel(risk.origin)) + ". Approved by " + esc(risk.approvedBy || "—") + " on " + esc(pretty(risk.approvedOn)) + ".</p>";
    html += '<div class="split"><label class="field">Status<select name="status">' + opts([["open", "Open"], ["treating", "In progress"], ["closed", "Closed"]], risk.status) + '</select></label><label class="field">Owner<input name="owner" list="people" value="' + esc(risk.owner) + '"></label></div>';
    html += '<div class="split"><label class="field">Asset<select name="assetId"><option value="">None</option>' + opts(state.assets.map(function (asset) { return [asset.id, asset.name]; }), risk.assetId) + '</select></label><label class="field">Vendor<select name="vendorId"><option value="">None</option>' + opts(state.vendors.map(function (vendor) { return [vendor.id, vendor.name]; }), risk.vendorId) + "</select></label></div>";
    if (allDone && risk.status !== "closed") html += '<p class="hint">Every linked fix is done. Close the risk if you accept what remains.</p>';
    html += '<div class="form-actions"><button class="btn btn-primary btn-sm" type="submit">Save risk</button><button class="btn btn-line btn-sm" type="button" data-action="open-drawer" data-type="task" data-risk="' + esc(risk.id) + '" data-simulated="true">Draft a fix (simulated)</button><button class="btn btn-line btn-sm" type="button" data-action="delete-risk-ask" data-id="' + esc(risk.id) + '">Remove</button></div>';
    html += "<h3>Linked fixes</h3>";
    if (!tasks.length) html += '<p class="empty">No fix on the plan yet.</p>';
    tasks.forEach(function (task) {
      html += "<p>" + esc(task.title) + " · " + esc(task.owner) + " · " + esc(pretty(task.due)) + " · " + esc(statusLabel(task.status)) + (isOverdue(task) ? ' <span class="late">Overdue</span>' : "") + "</p>";
    });
    return html + "</form>";
  }

  function risksView() {
    var rows = visibleRisks();
    var html = banner() + pageHead("Risk register", "Likelihood times impact. High starts at 15. Closed risks stay on the list so the packet still shows them.");
    html += '<div class="toolbar"><button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-type="risk">Add a risk</button>' + (ui.cell ? '<button type="button" class="btn btn-line btn-sm" data-action="clear-cell">Clear cell filter (likelihood ' + ui.cell.l + ", impact " + ui.cell.i + ")</button>" : "") + searchBox("Search risks") + "</div>";
    html += '<section class="panel">' + matrixHtml() + "</section>";
    if (!rows.length) return html + '<p class="empty">No risks match.</p>';
    rows.forEach(function (risk) {
      var open = ui.expanded === risk.id;
      html += '<article class="risk" id="risk-' + esc(risk.id) + '"><button type="button" class="risk-toggle" data-action="toggle-risk" data-id="' + esc(risk.id) + '" aria-expanded="' + (open ? "true" : "false") + '"><strong>' + esc(risk.id) + "</strong><span>" + esc(risk.title) + "</span>" + pill(level(scoreOf(risk)), levelLabel(scoreOf(risk)) + " " + scoreOf(risk)) + pill(risk.status, statusLabel(risk.status)) + "</button>";
      if (open) html += riskDetail(risk);
      html += "</article>";
    });
    return html;
  }

  function planView() {
    var columns = [["todo", "Not started"], ["doing", "In progress"], ["done", "Done"]];
    var html = banner() + pageHead("Remediation plan", "Each fix has an owner and a due date. Overdue items stay marked until the status is Done.");
    html += '<div class="toolbar"><button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-type="task">Add a fix</button></div><div class="board">';
    columns.forEach(function (column) {
      var tasks = state.tasks.filter(function (task) { return task.status === column[0]; });
      html += '<section class="column"><h2>' + esc(column[1]) + " (" + tasks.length + ")</h2>";
      if (!tasks.length) html += '<p class="empty">Nothing in this column.</p>';
      tasks.forEach(function (task) {
        var late = isOverdue(task);
        html += '<article class="task' + (late ? " overdue" : "") + '"><strong>' + esc(task.title) + "</strong><p>" + (late ? '<span class="late">Overdue</span> · ' : "") + '<button type="button" class="linkish" data-action="jump-risk" data-id="' + esc(task.riskId) + '">' + esc(task.riskId) + "</button></p>";
        html += '<label>Owner<input id="owner-' + esc(task.id) + '" data-action="task-owner" data-id="' + esc(task.id) + '" list="people" value="' + esc(task.owner) + '"></label>';
        html += '<label>Due<input type="date" data-action="task-due" data-id="' + esc(task.id) + '" value="' + esc(task.due) + '"></label>';
        html += '<label>Status<select data-action="task-status" data-id="' + esc(task.id) + '">' + opts([["todo", "Not started"], ["doing", "In progress"], ["done", "Done"]], task.status) + "</select></label>";
        if (task.notes) html += '<p class="hint">' + esc(task.notes) + "</p>";
        if (task.origin === "simulated-draft") html += "<p>" + pill("sim", "From a simulated draft") + "</p>";
        html += '<button type="button" class="linkish" data-action="delete-task-ask" data-id="' + esc(task.id) + '">Remove</button></article>';
      });
      html += "</section>";
    });
    return html + "</div>";
  }

  function vendorsView() {
    var rows = state.vendors.filter(function (vendor) {
      return matches([vendor.name, vendor.service, vendor.ephi, vendor.baa, vendor.contact, vendor.notes]);
    });
    var html = banner() + pageHead("Vendors and BAAs", "Track who could see patient information and whether an agreement is signed. This list does not decide the legal question for you.");
    html += '<div class="toolbar"><button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-type="vendor">Add a vendor</button>' + searchBox("Search vendors") + "</div>";
    if (!rows.length) return html + '<p class="empty">No vendors match.</p>';
    html += '<div class="table-wrap"><table><thead><tr><th>Vendor</th><th>What they do</th><th>ePHI they can see</th><th>BAA</th><th>Signed</th><th>Review</th><th></th></tr></thead><tbody>';
    rows.forEach(function (vendor) {
      html += "<tr><td><strong>" + esc(vendor.name) + "</strong><br><span class=\"hint\">" + esc(vendor.notes) + "</span></td><td>" + esc(vendor.service) + "</td><td>" + esc(vendor.ephi) + "</td><td>" + pill(vendor.baa, statusLabel(vendor.baa)) + "</td><td>" + esc(pretty(vendor.signed)) + "</td><td>" + esc(pretty(vendor.review)) + '</td><td><button type="button" class="btn btn-line btn-sm" data-action="open-drawer" data-type="vendor" data-id="' + esc(vendor.id) + '">Edit</button></td></tr>';
    });
    return html + "</tbody></table></div>";
  }

  function isDone(staffId, moduleId) {
    return state.training.some(function (row) { return row.staffId === staffId && row.moduleId === moduleId && row.completedOn; });
  }

  function doneOn(staffId, moduleId) {
    var row = state.training.find(function (item) { return item.staffId === staffId && item.moduleId === moduleId && item.completedOn; });
    return row ? row.completedOn : "";
  }

  function trainingView() {
    var people = state.staff.filter(function (person) {
      if (ui.gapOnly && isDone(person.id, "m-annual")) return false;
      return matches([person.name, person.role]);
    });
    var snap = trainingSummary(state);
    var html = banner() + pageHead("Staff training", snap.done + " of " + snap.total + " people have finished annual security awareness (" + snap.pct + "%). Click a cell to mark it done or to clear it.");
    html += '<div class="toolbar"><button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-type="staff">Add a person</button><button type="button" class="btn btn-line btn-sm" data-action="toggle-gap">' + (ui.gapOnly ? "Show everyone" : "Show unfinished annual training") + "</button>" + searchBox("Search staff") + "</div>";
    if (!people.length) return html + '<p class="empty">No one matches.</p>';
    html += '<div class="table-wrap"><table><thead><tr><th>Person</th><th>Role</th>';
    state.modules.forEach(function (mod) { html += "<th>" + esc(mod.name) + "</th>"; });
    html += "<th></th></tr></thead><tbody>";
    people.forEach(function (person) {
      html += "<tr><td><strong>" + esc(person.name) + "</strong><br><span class=\"hint\">Started " + esc(pretty(person.started)) + "</span></td><td>" + esc(person.role) + "</td>";
      state.modules.forEach(function (mod) {
        var done = isDone(person.id, mod.id);
        html += '<td><button type="button" class="tick' + (done ? " is-done" : "") + '" data-action="toggle-training" data-staff="' + esc(person.id) + '" data-module="' + esc(mod.id) + '" aria-pressed="' + (done ? "true" : "false") + '">' + (done ? esc(pretty(doneOn(person.id, mod.id))) : "Mark done") + "</button></td>";
      });
      html += '<td><button type="button" class="linkish" data-action="delete-staff-ask" data-id="' + esc(person.id) + '">Remove</button></td></tr>';
    });
    return html + "</tbody></table></div>";
  }

  function packetTable(headers, rows) {
    var html = "<table><thead><tr>" + headers.map(function (header) { return "<th>" + esc(header) + "</th>"; }).join("") + "</tr></thead><tbody>";
    rows.forEach(function (row) {
      html += "<tr>" + row.map(function (cell) { return "<td>" + cell + "</td>"; }).join("") + "</tr>";
    });
    return html + "</tbody></table>";
  }

  function binderView() {
    var practice = state.practice;
    var snap = readiness(state);
    var html = banner();
    html += '<div class="toolbar no-print"><button type="button" class="btn btn-primary btn-sm" data-action="print-binder">Print binder</button><button type="button" class="btn btn-line btn-sm" data-action="export-json">Download JSON</button><label class="fine">Table <select id="csv-kind"><option value="risks">Risks</option><option value="assets">Assets</option><option value="tasks">Fixes</option><option value="vendors">Vendors</option><option value="training">Training</option></select></label><button type="button" class="btn btn-line btn-sm" data-action="export-csv">Download CSV</button></div>';
    html += '<article class="packet">';
    html += '<header class="packet-cover"><p class="stamp">Sample data</p><h1>Security risk analysis packet</h1><p>' + esc(practice.name) + "</p><p>" + esc(practice.address) + " · " + esc(practice.phone) + "</p><p>Prepared in RiskReady on " + esc(pretty(todayISO())) + " from the copy saved in this browser.</p><p>Recorded approval of the last annual analysis: " + esc(practice.approvedBy) + " on " + esc(pretty(practice.approvedOn)) + ".</p><p><strong>RiskReady is not legal advice. This packet is not a certification of HIPAA compliance. No patient records are included.</strong></p></header>";
    html += "<section><h2>1. Practice and scope</h2><p>" + esc(practice.narrative) + "</p><p>Type: " + esc(practice.type) + ". Locations: " + esc(practice.locations) + ". People on the roster: " + state.staff.length + ". Prepared with " + esc(practice.leadName) + ", " + esc(practice.leadRole) + ". Lead clinician: " + esc(practice.clinician) + ".</p><p>Scope is every place this office creates, receives, keeps, or sends electronic patient information: the chart system, imaging computers, email, texting, backups, the website form, and the vendors behind them.</p></section>";
    html += "<section><h2>2. How the scores were made</h2><p>Each threat is likelihood × impact, both from 1 to 5. High means 15 or more. The dashboard priority score starts at 100 and subtracts points for open risks, overdue fixes, unfinished annual training, and vendors missing a BAA. Today that score is " + snap.score + " (" + esc(snap.band) + "). It orders the work. It is not a compliance grade.</p><p>The questions follow the shape in HHS risk-analysis guidance: where electronic patient information lives, what could go wrong, what protections exist, how likely it is, how bad it would be, and what will be done. HHS does not require this format. <a href=\"https://www.hhs.gov/hipaa/for-professionals/security/guidance/guidance-risk-analysis/index.html\">HHS guidance</a>. Many small practices also use the free <a href=\"https://healthit.gov/resources/security-risk-assessment-sra-tool/\">ONC SRA Tool</a>.</p><p>Simulated drafts are templates. A named person approves them before they are part of this register.</p></section>";
    html += "<section><h2>3. Asset inventory</h2>" + packetTable(["Asset", "Type", "Where", "ePHI", "Owner", "Encryption"], state.assets.map(function (asset) {
      return [esc(asset.name), esc(asset.type), esc(asset.location), esc(asset.ephi), esc(asset.owner), esc(asset.encrypted)];
    })) + "</section>";
    html += "<section><h2>4. Risk register</h2>" + packetTable(["ID", "Risk", "L", "I", "Score", "Status", "Owner", "Source"], state.risks.map(function (risk) {
      return [esc(risk.id), esc(risk.title), String(risk.likelihood), String(risk.impact), String(scoreOf(risk)) + " " + levelLabel(scoreOf(risk)), esc(statusLabel(risk.status)), esc(risk.owner), esc(originLabel(risk.origin))];
    })) + "</section>";
    html += "<section><h2>5. Remediation plan</h2>" + packetTable(["Fix", "Risk", "Owner", "Due", "Status"], state.tasks.map(function (task) {
      return [esc(task.title), esc(task.riskId), esc(task.owner), esc(pretty(task.due)) + (isOverdue(task) ? " (overdue)" : ""), esc(statusLabel(task.status))];
    })) + "</section>";
    html += "<section><h2>6. Workforce training and acknowledgements</h2>" + packetTable(["Person", "Role"].concat(state.modules.map(function (mod) { return mod.name; })), state.staff.map(function (person) {
      return [esc(person.name), esc(person.role)].concat(state.modules.map(function (mod) {
        return esc(doneOn(person.id, mod.id) ? pretty(doneOn(person.id, mod.id)) : "Not done");
      }));
    })) + "</section>";
    html += "<section><h2>7. Vendors and business associate agreements</h2>" + packetTable(["Vendor", "Service", "ePHI", "BAA", "Signed", "Review"], state.vendors.map(function (vendor) {
      return [esc(vendor.name), esc(vendor.service), esc(vendor.ephi), esc(statusLabel(vendor.baa)), esc(pretty(vendor.signed)), esc(pretty(vendor.review))];
    })) + "</section>";
    html += "<section><h2>8. Activity</h2>";
    state.activity.forEach(function (item) {
      html += "<p>" + esc(pretty(item.on)) + " · " + esc(item.who) + " — " + esc(item.what) + "</p>";
    });
    html += "</section><section class=\"signoff\"><h2>9. Sign-off</h2><p>I have reviewed this analysis and the fix plan. Signing does not certify compliance.</p><p>Prepared by</p><div class=\"sign-line\"></div><p>Date</p><div class=\"sign-line\"></div><p>Reviewed by</p><div class=\"sign-line\"></div><p>Date</p><div class=\"sign-line\"></div><p><strong>Sample data. Fictional practice. RiskReady is not legal advice and this packet is not a HIPAA certification.</strong></p></section></article>";
    return html;
  }

  function field(label, inner) {
    return '<label class="field">' + esc(label) + inner + "</label>";
  }

  function input(name, value, extra) {
    return '<input name="' + esc(name) + '" value="' + esc(value == null ? "" : value) + '"' + (extra || "") + ">";
  }

  function area(name, value) {
    return '<textarea name="' + esc(name) + '">' + esc(value || "") + "</textarea>";
  }

  function drawerShell(title, body) {
    return '<div class="drawer-backdrop"><div class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title"><div class="form-actions"><button type="button" class="btn btn-line btn-sm" data-action="close-drawer">Close</button></div><h2 id="drawer-title">' + esc(title) + "</h2>" + body + "</div></div>";
  }

  function assetOptions(current) {
    return '<option value="">None</option>' + opts(state.assets.map(function (asset) { return [asset.id, asset.name]; }), current);
  }

  function vendorOptions(current) {
    return '<option value="">None</option>' + opts(state.vendors.map(function (vendor) { return [vendor.id, vendor.name]; }), current);
  }

  function riskOptions(current) {
    return opts(state.risks.map(function (risk) { return [risk.id, risk.id + " · " + risk.title]; }), current);
  }

  function suggestedFix(risk) {
    var map = {
      phishing: ["Turn on a second sign-in step for every mailbox that still lacks one", "Include shared mailboxes. Write down the date each one was finished."],
      "shared-login": ["Replace the shared chart login with a named account for each person", "Remove any password written down at the front desk."],
      leaver: ["Disable the former employee’s chart login and mailbox", "Record the time access was removed."],
      baa: ["Get a signed BAA, or stop sending the vendor anything clinical", "Until the agreement is filed, limit messages to date and time."],
      encryption: ["Turn on disk encryption for every device that leaves the office or stores images", "Confirm it, and keep the proof in the office file rather than this demo."],
      wifi: ["Put guests on a separate Wi-Fi name from the treatment rooms", "Stop posting the clinical password where patients can see it."],
      backup: ["Restore one backup file and write down whether it opened", "Note how long the restore took and who watched it."],
      website: ["Remove the reason-for-visit question, or get a BAA from the website vendor", "Name and phone are enough for a callback."],
      autolock: ["Set computers to lock after a few idle minutes", "Spot-check a treatment room."],
      ransomware: ["Write a one-page downtime plan and pick a date to try it", "Name who prints the schedule, who calls patients, and how the backup is reached."],
      "personal-email": ["Stop using personal email and personal texting for patient information", "Move the thread into the practice mailbox."]
    };
    var pair = map[risk.theme] || ["Write the specific fix for " + risk.title, "Name the person who will do it and the date it will be done."];
    return { title: pair[0], notes: pair[1], owner: risk.owner || state.practice.leadName, due: isoOffset(21) };
  }

  function drawerHtml(drawer) {
    if (drawer.type === "confirm") {
      return drawerShell("Please confirm", "<p>" + esc(drawer.message) + '</p><div class="form-actions"><button type="button" class="btn btn-line" data-action="close-drawer">Cancel</button><button type="button" class="btn btn-clay" data-action="' + esc(drawer.confirmAction) + '" data-id="' + esc(drawer.id) + '">Remove</button></div>');
    }
    var error = '<p class="form-error" role="alert"></p><p class="hint">' + esc(PHI_HINT) + "</p>";
    if (drawer.type === "asset") {
      var asset = byId(state.assets, drawer.id) || { name: "", type: "Workstation", location: "", ephi: "", owner: state.practice.leadName, encrypted: "", notes: "" };
      return drawerShell(drawer.id ? "Edit asset" : "Add an asset", '<form class="form-grid" data-form="asset" data-id="' + esc(drawer.id || "") + '">' + error + field("Name", input("name", asset.name, " required")) + field("Type", '<select name="type">' + opts(ASSET_TYPES.map(function (type) { return [type, type]; }), asset.type) + "</select>") + field("Where it lives", input("location", asset.location)) + field("What patient information is on it", input("ephi", asset.ephi)) + field("Owner", input("owner", asset.owner, ' list="people"')) + field("Encryption or access protection", input("encrypted", asset.encrypted)) + field("Notes", area("notes", asset.notes)) + '<div class="form-actions"><button class="btn btn-primary" type="submit">Save asset</button>' + (drawer.id ? '<button class="btn btn-line" type="button" data-action="delete-asset-ask" data-id="' + esc(drawer.id) + '">Remove</button>' : "") + "</div></form>");
    }
    if (drawer.type === "risk") {
      var risk = byId(state.risks, drawer.id) || { title: "", threat: "", vulnerability: "", safeguards: "", likelihood: 3, impact: 3, status: "open", owner: state.practice.leadName, assetId: "", vendorId: "" };
      return drawerShell(drawer.id ? "Edit risk" : "Add a risk", '<form class="form-grid" data-form="risk" data-id="' + esc(drawer.id || "") + '">' + error + field("Title", input("title", risk.title, " required")) + field("What could go wrong", area("threat", risk.threat)) + field("Why it could happen", area("vulnerability", risk.vulnerability)) + field("What you already do", area("safeguards", risk.safeguards)) + field("Likelihood", '<select name="likelihood" data-live="score">' + opts(scaleOptions(), risk.likelihood) + "</select>") + field("Impact", '<select name="impact" data-live="score">' + opts(scaleOptions(), risk.impact) + "</select>") + '<p class="hint">Score <strong data-score-out>' + (Number(risk.likelihood) * Number(risk.impact)) + "</strong></p>" + field("Status", '<select name="status">' + opts([["open", "Open"], ["treating", "In progress"], ["closed", "Closed"]], risk.status) + "</select>") + field("Owner", input("owner", risk.owner, ' list="people"')) + field("Asset", '<select name="assetId">' + assetOptions(risk.assetId) + "</select>") + field("Vendor", '<select name="vendorId">' + vendorOptions(risk.vendorId) + "</select>") + '<div class="form-actions"><button class="btn btn-primary" type="submit">Save risk</button></div></form>');
    }
    if (drawer.type === "task") {
      var task = byId(state.tasks, drawer.id);
      var linked = byId(state.risks, drawer.riskId || (task && task.riskId));
      var suggestion = drawer.simulated && linked ? suggestedFix(linked) : null;
      var model = task || suggestion || { title: "", notes: "", owner: state.practice.leadName, due: isoOffset(21), status: "todo", riskId: drawer.riskId || (state.risks[0] && state.risks[0].id) || "" };
      var bannerSim = drawer.simulated ? '<p class="sim-banner"><strong>Simulated draft.</strong> This fix is a template based on the risk. It is not from a live model. Check the box to approve it.</p>' : "";
      var agree = drawer.simulated ? '<label class="choices"><input type="checkbox" name="agree"> I reviewed this simulated fix and approve adding it to the plan.</label>' : "";
      return drawerShell(task ? "Edit fix" : "Add a fix", '<form class="form-grid" data-form="task" data-id="' + esc(drawer.id || "") + '" data-simulated="' + (drawer.simulated ? "true" : "false") + '">' + bannerSim + error + field("Fix", input("title", model.title, " required")) + field("Risk", '<select name="riskId">' + riskOptions(model.riskId || drawer.riskId) + "</select>") + field("Owner", input("owner", model.owner, ' list="people" required')) + field("Due", input("due", model.due, ' type="date" required')) + field("Status", '<select name="status">' + opts([["todo", "Not started"], ["doing", "In progress"], ["done", "Done"]], model.status || "todo") + "</select>") + field("Notes", area("notes", model.notes)) + agree + '<div class="form-actions"><button class="btn btn-primary" type="submit">' + (drawer.simulated ? "Approve and add the fix" : "Save fix") + "</button></div></form>");
    }
    if (drawer.type === "vendor") {
      var vendor = byId(state.vendors, drawer.id) || { name: "", service: "", ephi: "", baa: "missing", signed: "", review: "", contact: "", notes: "" };
      return drawerShell(drawer.id ? "Edit vendor" : "Add a vendor", '<form class="form-grid" data-form="vendor" data-id="' + esc(drawer.id || "") + '">' + error + field("Vendor", input("name", vendor.name, " required")) + field("What they do", input("service", vendor.service)) + field("Patient information they can see", input("ephi", vendor.ephi)) + field("BAA", '<select name="baa">' + opts([["signed", "Signed"], ["missing", "Missing"], ["review", "Needs review"], ["not_required", "Not required"]], vendor.baa) + "</select>") + field("Date signed", input("signed", vendor.signed, ' type="date"')) + field("Review date", input("review", vendor.review, ' type="date"')) + field("Contact", input("contact", vendor.contact)) + field("Notes", area("notes", vendor.notes)) + '<div class="form-actions"><button class="btn btn-primary" type="submit">Save vendor</button>' + (drawer.id ? '<button class="btn btn-line" type="button" data-action="delete-vendor-ask" data-id="' + esc(drawer.id) + '">Remove</button>' : "") + "</div></form>");
    }
    if (drawer.type === "staff") {
      return drawerShell("Add a person", '<form class="form-grid" data-form="staff">' + error + field("Name", input("name", "", " required")) + field("Role", input("role", "", " required")) + field("Start date", input("started", todayISO(), ' type="date"')) + '<div class="form-actions"><button class="btn btn-primary" type="submit">Add to the roster</button></div></form>');
    }
    return drawerShell("Edit", "<p>This panel is empty.</p>");
  }

  function showError(form, message) {
    var box = form.querySelector(".form-error");
    if (box) box.textContent = message;
  }

  function val(form, name) {
    var el = form.elements[name];
    return el ? String(el.value || "").trim() : "";
  }

  function joined(form, names) {
    return names.map(function (name) { return val(form, name); }).join("\n");
  }

  function readRisk(form) {
    return {
      title: val(form, "title"),
      threat: val(form, "threat"),
      vulnerability: val(form, "vulnerability"),
      safeguards: val(form, "safeguards"),
      likelihood: Number(val(form, "likelihood")),
      impact: Number(val(form, "impact")),
      status: val(form, "status") || "open",
      owner: val(form, "owner"),
      assetId: val(form, "assetId"),
      vendorId: val(form, "vendorId")
    };
  }

  function applyRisk(risk, next) {
    var closing = next.status === "closed" && risk.status !== "closed";
    var reopening = next.status !== "closed";
    Object.assign(risk, next, { updatedOn: todayISO() });
    if (closing) risk.closedOn = todayISO();
    if (reopening) risk.closedOn = "";
  }

  function saveDrawer(kind, form) {
    var id = form.dataset.id || "";
    if (kind === "asset") {
      var asset = { name: val(form, "name"), type: val(form, "type"), location: val(form, "location"), ephi: val(form, "ephi"), owner: val(form, "owner"), encrypted: val(form, "encrypted"), notes: val(form, "notes") };
      var assetSensitive = sensitiveText(Object.keys(asset).map(function (key) { return asset[key]; }).join("\n"));
      if (asset.name.length < 2) return showError(form, "Name the asset.");
      if (asset.notes.length > 2000) return showError(form, "Keep notes under 2,000 characters.");
      if (assetSensitive) return showError(form, assetSensitive);
      if (id && byId(state.assets, id)) Object.assign(byId(state.assets, id), asset);
      else { asset.id = uid("a"); state.assets.push(asset); }
      logActivity((id ? "Updated asset " : "Added asset ") + asset.name + ".");
      ui.drawer = null;
      toast("Asset saved.");
      keepScroll = true;
      render();
      return;
    }
    if (kind === "risk" || kind === "risk-inline") {
      var next = readRisk(form);
      var riskSensitive = sensitiveText(joined(form, ["title", "threat", "vulnerability", "safeguards", "owner"]));
      if (next.title.length < 3) return showError(form, "Add a title.");
      if (!(next.likelihood >= 1 && next.likelihood <= 5 && next.impact >= 1 && next.impact <= 5)) return showError(form, "Likelihood and impact must be from 1 to 5.");
      if (!next.owner) return showError(form, "Name an owner.");
      if (riskSensitive) return showError(form, riskSensitive);
      var existing = byId(state.risks, id);
      if (existing) applyRisk(existing, next);
      else {
        existing = Object.assign({ id: nextRiskId(), theme: "custom", openedOn: todayISO(), approvedBy: state.practice.leadName, approvedOn: todayISO(), origin: "entered", closedOn: "" }, next);
        if (existing.status === "closed") existing.closedOn = todayISO();
        state.risks.push(existing);
      }
      logActivity("Updated " + existing.id + " on the register.");
      ui.drawer = null;
      ui.expanded = existing.id;
      toast("Risk saved.");
      keepScroll = true;
      render();
      return;
    }
    if (kind === "task") {
      if (form.dataset.simulated === "true" && !(form.elements.agree && form.elements.agree.checked)) {
        return showError(form, "Check the box. A simulated draft is added only after a person approves it.");
      }
      var taskNext = { title: val(form, "title"), riskId: val(form, "riskId"), owner: val(form, "owner"), due: val(form, "due"), status: val(form, "status") || "todo", notes: val(form, "notes") };
      if (taskNext.title.length < 3) return showError(form, "Describe the fix.");
      if (!taskNext.owner || !taskNext.due) return showError(form, "Add an owner and a due date.");
      if (!byId(state.risks, taskNext.riskId)) return showError(form, "Choose a risk on the register.");
      var taskSensitive = sensitiveText(taskNext.title + "\n" + taskNext.notes + "\n" + taskNext.owner);
      if (taskSensitive) return showError(form, taskSensitive);
      var existingTask = byId(state.tasks, id);
      if (existingTask) Object.assign(existingTask, taskNext);
      else {
        existingTask = Object.assign({ id: uid("k"), origin: form.dataset.simulated === "true" ? "simulated-draft" : "entered" }, taskNext);
        state.tasks.push(existingTask);
      }
      logActivity((form.dataset.simulated === "true" ? "Approved a simulated fix for " : "Updated a fix for ") + existingTask.riskId + ".");
      ui.drawer = null;
      toast("Fix saved.");
      keepScroll = true;
      render();
      return;
    }
    if (kind === "vendor") {
      var vendorNext = { name: val(form, "name"), service: val(form, "service"), ephi: val(form, "ephi"), baa: val(form, "baa"), signed: val(form, "signed"), review: val(form, "review"), contact: val(form, "contact"), notes: val(form, "notes") };
      if (vendorNext.name.length < 2) return showError(form, "Name the vendor.");
      if ((vendorNext.baa === "signed" || vendorNext.baa === "review") && !vendorNext.signed) return showError(form, "Enter the date the agreement was signed.");
      var vendorSensitive = sensitiveText(Object.keys(vendorNext).map(function (key) { return vendorNext[key]; }).join("\n"));
      if (vendorSensitive) return showError(form, vendorSensitive);
      if (id && byId(state.vendors, id)) Object.assign(byId(state.vendors, id), vendorNext);
      else { vendorNext.id = uid("v"); state.vendors.push(vendorNext); }
      logActivity((id ? "Updated vendor " : "Added vendor ") + vendorNext.name + ".");
      ui.drawer = null;
      toast("Vendor saved.");
      keepScroll = true;
      render();
      return;
    }
    if (kind === "staff") {
      var person = { name: val(form, "name"), role: val(form, "role"), started: val(form, "started") || todayISO() };
      if (person.name.length < 2 || person.role.length < 2) return showError(form, "Enter a name and a role.");
      if (sensitiveText(person.name + " " + person.role)) return showError(form, sensitiveText(person.name + " " + person.role));
      person.id = uid("s");
      state.staff.push(person);
      logActivity("Added " + person.name + " to the roster.");
      ui.drawer = null;
      toast("Person added. Annual training is not marked done.");
      keepScroll = true;
      render();
    }
  }

  function nextRiskId() {
    var max = 100;
    state.risks.forEach(function (risk) {
      var n = parseInt(String(risk.id).replace(/\D/g, ""), 10);
      if (!isNaN(n) && n > max) max = n;
    });
    return "R-" + (max + 1);
  }

  function captureWizard(form) {
    if (!form) return;
    if (form.dataset.step === "0") {
      if (val(form, "practiceName")) state.practice.name = val(form, "practiceName");
      if (val(form, "practiceType")) state.practice.type = val(form, "practiceType");
      if (val(form, "city")) state.practice.city = val(form, "city");
      if (val(form, "address")) state.practice.address = val(form, "address");
      if (val(form, "leadName")) state.practice.leadName = val(form, "leadName");
      if (val(form, "leadRole")) state.practice.leadRole = val(form, "leadRole");
      var locations = parseInt(val(form, "locations"), 10);
      if (locations >= 1 && locations <= 20) state.practice.locations = locations;
      return;
    }
    Array.prototype.forEach.call(form.querySelectorAll('input[type="radio"]'), function (input) {
      if (input.checked) state.wizard.answers[input.name] = input.value;
    });
    if (form.querySelector('input[name="threats"]')) {
      state.wizard.answers.threats = Array.prototype.map.call(form.querySelectorAll('input[name="threats"]:checked'), function (input) { return input.value; });
    }
  }

  function failStep(form, message) {
    var box = form.querySelector(".form-error");
    if (box) box.textContent = message;
    return false;
  }

  function validateStep(step, form) {
    if (!form) return true;
    var box = form.querySelector(".form-error");
    if (box) box.textContent = "";
    if (step === 0) {
      if (val(form, "practiceName").length < 2) return failStep(form, "Enter the practice name.");
      if (val(form, "city").length < 2) return failStep(form, "Enter the city.");
      if (val(form, "leadName").length < 2) return failStep(form, "Enter the name of the person filling this out.");
      return true;
    }
    var required = {
      1: ["ehr", "imaging", "email", "texting", "laptops", "sharedDevice", "backups", "website", "personalEmail"],
      2: ["sharedLogins", "leaver", "mfa", "encryption", "autolock"],
      3: ["baa"]
    }[step] || [];
    for (var i = 0; i < required.length; i += 1) {
      if (!form.querySelector('input[name="' + required[i] + '"]:checked')) return failStep(form, "Answer every question on this step.");
    }
    return true;
  }

  function moveWizard(target) {
    var form = document.getElementById("wizard");
    if (target > state.wizard.step && !validateStep(state.wizard.step, form)) return;
    captureWizard(form);
    state.wizard.step = Math.max(0, Math.min(5, target));
    save();
    keepScroll = false;
    render();
  }

  function confirmRemove(message, action, id) {
    ui.drawer = { type: "confirm", message: message, confirmAction: action, id: id };
    ui.focusDrawer = true;
    keepScroll = true;
    render();
  }

  function csvCell(value) {
    var text = String(value == null ? "" : value);
    if (/[",\n\r]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function toCsv(headers, rows) {
    return [headers].concat(rows).map(function (row) { return row.map(csvCell).join(","); }).join("\r\n");
  }

  function buildCsv(kind) {
    if (kind === "assets") return toCsv(["Name", "Type", "Location", "ePHI", "Owner", "Encryption", "Notes"], state.assets.map(function (asset) { return [asset.name, asset.type, asset.location, asset.ephi, asset.owner, asset.encrypted, asset.notes]; }));
    if (kind === "tasks") return toCsv(["Title", "Risk", "Owner", "Due", "Status", "Notes", "Origin"], state.tasks.map(function (task) { return [task.title, task.riskId, task.owner, task.due, task.status, task.notes, originLabel(task.origin)]; }));
    if (kind === "vendors") return toCsv(["Vendor", "Service", "ePHI", "BAA", "Signed", "Review", "Contact", "Notes"], state.vendors.map(function (vendor) { return [vendor.name, vendor.service, vendor.ephi, statusLabel(vendor.baa), vendor.signed, vendor.review, vendor.contact, vendor.notes]; }));
    if (kind === "training") {
      var headers = ["Name", "Role", "Started"].concat(state.modules.map(function (mod) { return mod.name; }));
      var rows = state.staff.map(function (person) {
        return [person.name, person.role, person.started].concat(state.modules.map(function (mod) { return doneOn(person.id, mod.id); }));
      });
      return toCsv(headers, rows);
    }
    return toCsv(["ID", "Title", "Status", "Likelihood", "Impact", "Score", "Level", "Owner", "Asset", "Threat", "Vulnerability", "Safeguards", "Source"], state.risks.map(function (risk) {
      return [risk.id, risk.title, risk.status, risk.likelihood, risk.impact, scoreOf(risk), levelLabel(scoreOf(risk)), risk.owner, assetName(risk.assetId), risk.threat, risk.vulnerability, risk.safeguards, originLabel(risk.origin)];
    }));
  }

  function download(filename, content, type) {
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function exportJson() {
    var pack = {
      disclaimer: "RiskReady export. Not legal advice. Not a HIPAA certification. Do not put patient records in this file.",
      exportedAt: new Date().toISOString(),
      practice: state.practice,
      assets: state.assets,
      risks: state.risks,
      tasks: state.tasks,
      vendors: state.vendors,
      staff: state.staff,
      modules: state.modules,
      training: state.training,
      activity: state.activity
    };
    download(slug(state.practice.name) + "-evidence.json", JSON.stringify(pack, null, 2), "application/json");
    logActivity("Exported the evidence JSON from this browser.");
    toast("JSON downloaded to this computer.");
    keepScroll = true;
    render();
  }

  function resetSample() {
    state = seed();
    ui.drawer = null;
    ui.cell = null;
    ui.query = "";
    ui.expanded = null;
    ui.gapOnly = false;
    save();
    var box = document.getElementById("reset-box");
    if (box) box.hidden = true;
    toast("Sample data restored.");
    if (location.hash && location.hash !== "#dashboard") location.hash = "#dashboard";
    else render();
  }

  function approveDraft(button) {
    var card = button.closest(".draft-new");
    var box = card.querySelector(".form-error");
    function complain(message) { if (box) box.textContent = message; }
    if (!card.querySelector('[data-field="agree"]').checked) return complain("Check the box to confirm a person reviewed this draft.");
    var title = card.querySelector('[data-field="title"]').value.trim();
    var threat = card.querySelector('[data-field="threat"]').value.trim();
    var vulnerability = card.querySelector('[data-field="vulnerability"]').value.trim();
    var safeguards = card.querySelector('[data-field="safeguards"]').value.trim();
    var likelihood = Number(card.querySelector('[data-field="likelihood"]').value);
    var impact = Number(card.querySelector('[data-field="impact"]').value);
    var owner = card.querySelector('[data-field="owner"]').value.trim();
    var taskTitle = card.querySelector('[data-field="task"]').value.trim();
    var due = card.querySelector('[data-field="due"]').value;
    var approver = card.querySelector('[data-field="approver"]').value.trim();
    if (!title || !taskTitle || !owner || !approver) return complain("Add a title, a fix, an owner, and the approver’s name.");
    if (!(likelihood >= 1 && likelihood <= 5 && impact >= 1 && impact <= 5)) return complain("Likelihood and impact must be from 1 to 5.");
    if (!due) return complain("Choose a due date.");
    var sensitive = sensitiveText([title, threat, vulnerability, safeguards, taskTitle, owner, approver].join("\n"));
    if (sensitive) return complain(sensitive);
    var id = nextRiskId();
    state.risks.push({
      id: id, theme: button.dataset.theme, title: title, assetId: button.dataset.asset || "", vendorId: button.dataset.vendor || "",
      threat: threat, vulnerability: vulnerability, safeguards: safeguards, likelihood: likelihood, impact: impact, status: "open", owner: owner,
      openedOn: todayISO(), updatedOn: todayISO(), approvedBy: approver, approvedOn: todayISO(), origin: "simulated-draft", closedOn: ""
    });
    state.tasks.push({ id: uid("k"), riskId: id, title: taskTitle, owner: owner, due: due, status: "todo", notes: "Approved with the simulated draft.", origin: "simulated-draft" });
    logActivity(approver + " approved simulated draft " + id + " and added it to the register.", approver);
    toast(id + " added to the register and the fix plan.");
    keepScroll = true;
    render();
  }

  function onClick(event) {
    if (event.target.classList && event.target.classList.contains("drawer-backdrop")) {
      ui.drawer = null;
      keepScroll = true;
      render();
      return;
    }
    var nav = event.target.closest("[data-nav]");
    if (nav) {
      ui.cell = null;
      ui.query = "";
      ui.drawer = null;
      ui.expanded = null;
      var href = nav.getAttribute("href") || "";
      if (href === location.hash || (!location.hash && nav.dataset.nav === "dashboard")) {
        keepScroll = false;
        render();
      }
      return;
    }
    var button = event.target.closest("[data-action]");
    if (!button) return;
    var action = button.dataset.action;
    if (action === "reset-ask") { document.getElementById("reset-box").hidden = false; return; }
    if (action === "reset-cancel") { document.getElementById("reset-box").hidden = true; return; }
    if (action === "reset-confirm") { resetSample(); return; }
    if (action === "close-drawer") { ui.drawer = null; keepScroll = true; render(); return; }
    if (action === "open-drawer") {
      ui.drawer = { type: button.dataset.type, id: button.dataset.id || "", riskId: button.dataset.risk || "", simulated: button.dataset.simulated === "true" };
      ui.focusDrawer = true;
      keepScroll = true;
      render();
      return;
    }
    if (action === "filter-cell") {
      var likelihood = Number(button.dataset.l);
      var impact = Number(button.dataset.i);
      if (ui.cell && ui.cell.l === likelihood && ui.cell.i === impact && currentView() === "risks") ui.cell = null;
      else ui.cell = { l: likelihood, i: impact };
      if (currentView() !== "risks") { location.hash = "#risks"; return; }
      keepScroll = true;
      render();
      return;
    }
    if (action === "clear-cell") { ui.cell = null; keepScroll = true; render(); return; }
    if (action === "toggle-risk") {
      ui.expanded = ui.expanded === button.dataset.id ? null : button.dataset.id;
      keepScroll = true;
      render();
      return;
    }
    if (action === "jump-risk") {
      ui.expanded = button.dataset.id;
      ui.cell = null;
      ui.scrollToRisk = true;
      ui.holdExpanded = true;
      if (location.hash !== "#risks") location.hash = "#risks";
      else { ui.holdExpanded = false; render(); }
      return;
    }
    if (action === "wizard-next") { moveWizard(state.wizard.step + 1); return; }
    if (action === "wizard-back") { moveWizard(state.wizard.step - 1); return; }
    if (action === "wizard-go") { moveWizard(Number(button.dataset.step)); return; }
    if (action === "dismiss-draft") {
      if (state.wizard.dismissed.indexOf(button.dataset.theme) === -1) state.wizard.dismissed.push(button.dataset.theme);
      save();
      keepScroll = true;
      render();
      toast("Draft dismissed.");
      return;
    }
    if (action === "restore-dismissed") { state.wizard.dismissed = []; save(); keepScroll = true; render(); return; }
    if (action === "approve-draft") { approveDraft(button); return; }
    if (action === "toggle-training") {
      var staffId = button.dataset.staff;
      var moduleId = button.dataset.module;
      if (isDone(staffId, moduleId)) state.training = state.training.filter(function (row) { return !(row.staffId === staffId && row.moduleId === moduleId); });
      else state.training.push({ id: uid("t"), staffId: staffId, moduleId: moduleId, completedOn: todayISO() });
      var person = byId(state.staff, staffId);
      var mod = byId(state.modules, moduleId);
      logActivity((isDone(staffId, moduleId) ? "Marked " : "Cleared ") + (person ? person.name : "a person") + " for " + (mod ? mod.name : "a module") + ".");
      keepScroll = true;
      render();
      return;
    }
    if (action === "toggle-gap") { ui.gapOnly = !ui.gapOnly; keepScroll = true; render(); return; }
    if (action === "delete-risk-ask") { confirmRemove("Remove this risk and its linked fixes from the browser copy?", "delete-risk-yes", button.dataset.id); return; }
    if (action === "delete-risk-yes") {
      state.tasks = state.tasks.filter(function (task) { return task.riskId !== button.dataset.id; });
      state.risks = state.risks.filter(function (risk) { return risk.id !== button.dataset.id; });
      logActivity("Removed " + button.dataset.id + " from the register.");
      ui.drawer = null;
      ui.expanded = null;
      toast("Risk removed.");
      keepScroll = true;
      render();
      return;
    }
    if (action === "delete-task-ask") { confirmRemove("Remove this fix from the plan?", "delete-task-yes", button.dataset.id); return; }
    if (action === "delete-task-yes") {
      state.tasks = state.tasks.filter(function (task) { return task.id !== button.dataset.id; });
      logActivity("Removed a fix from the plan.");
      ui.drawer = null;
      toast("Fix removed.");
      keepScroll = true;
      render();
      return;
    }
    if (action === "delete-asset-ask") {
      if (state.risks.some(function (risk) { return risk.assetId === button.dataset.id; })) { toast("This asset is on the risk register. Edit that risk first."); return; }
      confirmRemove("Remove this asset from the inventory?", "delete-asset-yes", button.dataset.id);
      return;
    }
    if (action === "delete-asset-yes") {
      var asset = byId(state.assets, button.dataset.id);
      state.assets = state.assets.filter(function (row) { return row.id !== button.dataset.id; });
      logActivity("Removed asset " + (asset ? asset.name : "") + ".");
      ui.drawer = null;
      toast("Asset removed.");
      keepScroll = true;
      render();
      return;
    }
    if (action === "delete-vendor-ask") {
      if (state.risks.some(function (risk) { return risk.vendorId === button.dataset.id; })) { toast("This vendor is on the risk register. Edit that risk first."); return; }
      confirmRemove("Remove this vendor from the tracker?", "delete-vendor-yes", button.dataset.id);
      return;
    }
    if (action === "delete-vendor-yes") {
      var vendor = byId(state.vendors, button.dataset.id);
      state.vendors = state.vendors.filter(function (row) { return row.id !== button.dataset.id; });
      logActivity("Removed vendor " + (vendor ? vendor.name : "") + ".");
      ui.drawer = null;
      toast("Vendor removed.");
      keepScroll = true;
      render();
      return;
    }
    if (action === "delete-staff-ask") { confirmRemove("Remove this person and their training rows from the browser copy?", "delete-staff-yes", button.dataset.id); return; }
    if (action === "delete-staff-yes") {
      var staff = byId(state.staff, button.dataset.id);
      state.staff = state.staff.filter(function (row) { return row.id !== button.dataset.id; });
      state.training = state.training.filter(function (row) { return row.staffId !== button.dataset.id; });
      logActivity("Removed " + (staff ? staff.name : "a person") + " from the roster.");
      ui.drawer = null;
      toast("Person removed.");
      keepScroll = true;
      render();
      return;
    }
    if (action === "export-json") { exportJson(); return; }
    if (action === "export-csv") {
      var kind = (document.getElementById("csv-kind") || {}).value || "risks";
      download(slug(state.practice.name) + "-" + kind + ".csv", "\uFEFF" + buildCsv(kind), "text/csv;charset=utf-8");
      logActivity("Exported the " + kind + " table as CSV.");
      toast("CSV downloaded.");
      keepScroll = true;
      render();
      return;
    }
    if (action === "print-binder") {
      if (currentView() !== "binder") {
        location.hash = "#binder";
        setTimeout(function () { window.print(); }, 300);
      } else window.print();
    }
  }

  function onChange(event) {
    var target = event.target;
    if (target.form && target.form.id === "wizard") {
      captureWizard(target.form);
      save();
      return;
    }
    if (target.dataset && target.dataset.live === "score") {
      var form = target.form || target.closest("form") || target.closest(".draft-new");
      if (!form) return;
      var likelihoodEl = form.querySelector('[name="likelihood"], [data-field="likelihood"]');
      var impactEl = form.querySelector('[name="impact"], [data-field="impact"]');
      var out = form.querySelector("[data-score-out]");
      if (!likelihoodEl || !impactEl || !out) return;
      var score = Number(likelihoodEl.value) * Number(impactEl.value);
      out.textContent = score + " · " + levelLabel(score);
      return;
    }
    if (!target.dataset || !target.dataset.action) return;
    var task = byId(state.tasks, target.dataset.id);
    if (!task) return;
    if (target.dataset.action === "task-owner") {
      if (!target.value.trim()) { target.value = task.owner; toast("An owner is required."); return; }
      task.owner = target.value.trim();
      save();
      toast("Owner saved.");
      return;
    }
    if (target.dataset.action === "task-due") {
      if (!target.value) { target.value = task.due; toast("A due date is required."); return; }
      task.due = target.value;
    }
    if (target.dataset.action === "task-status") task.status = target.value;
    if (target.dataset.action === "task-due" || target.dataset.action === "task-status") {
      save();
      keepScroll = true;
      render();
      toast("Fix updated.");
    }
  }

  function onSubmit(event) {
    var form = event.target;
    if (!form || !form.getAttribute) return;
    if (form.id === "wizard") {
      event.preventDefault();
      moveWizard(state.wizard.step + 1);
      return;
    }
    if (!form.dataset.form) return;
    event.preventDefault();
    saveDrawer(form.dataset.form, form);
  }

  function onInput(event) {
    if (event.target.id !== "list-search") return;
    ui.query = event.target.value;
    keepScroll = true;
    render();
  }

  function onKey(event) {
    if (event.key === "Escape" && ui.drawer) {
      ui.drawer = null;
      keepScroll = true;
      render();
      return;
    }
    if (event.key !== "Tab" || !ui.drawer) return;
    var root = document.querySelector(".drawer");
    if (!root) return;
    var items = root.querySelectorAll("button, input, select, textarea, a");
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function render() {
    var active = document.activeElement;
    var focusId = active && active.id ? active.id : "";
    var caret = active && typeof active.selectionStart === "number" ? active.selectionStart : null;
    var scrollY = window.scrollY;
    var view = currentView();
    document.title = "RiskReady · " + TITLES[view];
    document.body.dataset.view = view;
    var views = { dashboard: dashboardView, assessment: assessmentView, assets: assetsView, risks: risksView, plan: planView, vendors: vendorsView, training: trainingView, binder: binderView };
    document.getElementById("view").innerHTML = views[view]();
    document.getElementById("drawer-slot").innerHTML = ui.drawer ? drawerHtml(ui.drawer) : "";
    document.body.classList.toggle("drawer-open", !!ui.drawer);
    var side = document.getElementById("side-practice");
    if (side) side.textContent = state.practice.name;
    var people = document.getElementById("people");
    if (people) people.innerHTML = state.staff.map(function (person) { return '<option value="' + esc(person.name) + '"></option>'; }).join("");
    document.querySelectorAll("[data-nav]").forEach(function (link) {
      var on = link.dataset.nav === view;
      link.classList.toggle("is-on", on);
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    if (ui.scrollToRisk) {
      var node = document.getElementById("risk-" + ui.expanded);
      if (node) node.scrollIntoView({ block: "start" });
      ui.scrollToRisk = false;
    } else if (keepScroll) window.scrollTo(0, scrollY);
    else window.scrollTo(0, 0);
    keepScroll = false;
    if (ui.focusDrawer) {
      var focus = document.querySelector("#drawer-slot input, #drawer-slot select, #drawer-slot textarea, #drawer-slot button");
      if (focus) focus.focus();
      ui.focusDrawer = false;
    } else if (focusId) {
      var again = document.getElementById(focusId);
      if (again) {
        again.focus();
        if (caret != null && again.setSelectionRange) {
          try { again.setSelectionRange(caret, caret); } catch (err) { /* some inputs reject a caret */ }
        }
      }
    }
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    document.addEventListener("submit", onSubmit);
    document.addEventListener("input", onInput);
    document.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", function () {
      ui.drawer = null;
      ui.query = "";
      if (!ui.holdExpanded) ui.expanded = null;
      ui.holdExpanded = false;
      keepScroll = false;
      render();
    });
  }

  function init() {
    state = load();
    if (!state) state = seed();
    else ensure(state);
    save();
    bind();
    render();
  }

  if (typeof document !== "undefined") init();
})();
