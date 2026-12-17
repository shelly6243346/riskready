(function () {
  "use strict";
  var KEY = "riskready.waitlist.v1";
  var form = document.getElementById("waitlist-form");
  var success = document.getElementById("waitlist-success");
  if (!form || !success) return;

  function field(name) {
    return form.querySelector('[name="' + name + '"]');
  }

  var memoryRows = null;

  function read() {
    try {
      var parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return Array.isArray(memoryRows) ? memoryRows : [];
    }
  }

  function write(rows) {
    try { localStorage.setItem(KEY, JSON.stringify(rows)); }
    catch (err) { memoryRows = rows; }
  }

  function showSuccess(row, count) {
    form.hidden = true;
    success.hidden = false;
    document.getElementById("success-name").textContent = row.name;
    document.getElementById("success-email").textContent = row.email;
    document.getElementById("success-practice").textContent = row.practice + " · " + row.type + " · " + row.size;
    document.getElementById("success-count").textContent = String(count);
  }

  var existing = read();
  if (existing.length) showSuccess(existing[existing.length - 1], existing.length);

  document.getElementById("waitlist-another").addEventListener("click", function () {
    success.hidden = true;
    form.hidden = false;
    ["name", "email", "practice", "type", "size", "note"].forEach(function (key) {
      var err = document.getElementById("err-" + key);
      if (err) err.textContent = "";
      var input = field(key);
      if (input) input.removeAttribute("aria-invalid");
    });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var values = {
      name: field("name").value.trim(),
      email: field("email").value.trim(),
      practice: field("practice").value.trim(),
      type: field("type").value,
      size: field("size").value,
      note: field("note").value.trim()
    };
    var errors = {};
    if (values.name.length < 2) errors.name = "Enter your name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      errors.email = "Enter a work email, such as dana@willowcreek.example.";
    }
    if (values.practice.length < 2) errors.practice = "Enter the practice name.";
    if (!values.type) errors.type = "Choose a practice type.";
    if (!values.size) errors.size = "Choose a staff size.";
    if (values.note.length > 600) errors.note = "Keep the note under 600 characters.";

    ["name", "email", "practice", "type", "size", "note"].forEach(function (key) {
      var err = document.getElementById("err-" + key);
      var input = field(key);
      if (err) err.textContent = errors[key] || "";
      if (!input) return;
      if (errors[key]) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    });
    if (Object.keys(errors).length) {
      var first = field(Object.keys(errors)[0]);
      if (first && first.focus) first.focus();
      return;
    }

    var rows = read().filter(function (row) {
      return String(row.email || "").toLowerCase() !== values.email.toLowerCase();
    });
    var saved = {
      id: "w-" + Date.now().toString(36),
      name: values.name,
      email: values.email,
      practice: values.practice,
      type: values.type,
      size: values.size,
      note: values.note,
      createdAt: new Date().toISOString()
    };
    rows.push(saved);
    write(rows);
    showSuccess(saved, rows.length);
  });
})();
