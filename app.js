(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var printerSaved = false;
  var fileReady = false;

  // PDF.js worker (loaded from the same CDN as the library)
  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  /* ---------------- printer step ---------------- */

  function setPrinterStatus(saved) {
    var name = $("printerName").value.trim();
    printerSaved = saved && name.length > 0;
    var el = $("printerStatus");
    if (printerSaved) {
      el.textContent = "SAVED: " + name.toUpperCase();
      el.classList.add("ok");
      $("step1").classList.add("done");
      $("printerShow").textContent = name;
    } else {
      el.textContent = "NOT SAVED";
      el.classList.remove("ok");
      $("step1").classList.remove("done");
      $("printerShow").textContent = "your printer";
    }
    refresh();
  }

  try {
    var stored = localStorage.getItem("printerName");
    if (stored) {
      $("printerName").value = stored;
      setPrinterStatus(true);
    }
  } catch (e) { /* storage may be blocked; ignore */ }

  $("saveBtn").addEventListener("click", function () {
    var name = $("printerName").value.trim();
    if (!name) { setPrinterStatus(false); return; }
    try { localStorage.setItem("printerName", name); } catch (e) {}
    setPrinterStatus(true);
  });

  $("printerName").addEventListener("input", function () {
    setPrinterStatus(false);
  });

  function refresh() {
    $("printBtn").disabled = !(printerSaved && fileReady);
  }

  /* ---------------- file step ---------------- */

  var drop = $("drop");
  var input = $("fileInput");

  drop.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); }
  });

  ["dragenter", "dragover"].forEach(function (t) {
    drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); });
  });
  ["dragleave", "drop"].forEach(function (t) {
    drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); });
  });
  drop.addEventListener("drop", function (e) {
    if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  });

  input.addEventListener("change", function () {
    if (input.files[0]) loadFile(input.files[0]);
  });

  $("clearBtn").addEventListener("click", resetFile);

  function resetFile() {
    input.value = "";
    $("preview").innerHTML = "";
    $("sheet").innerHTML = "";
    $("previewBox").hidden = true;
    $("clearBtn").hidden = true;
    $("fileInfo").textContent = "NO FILE";
    $("fileInfo").classList.remove("ok");
    $("error").textContent = "";
    $("step2").classList.remove("done");
    fileReady = false;
    refresh();
  }

  function makePage(extraClass) {
    var d = document.createElement("div");
    d.className = "page" + (extraClass ? " " + extraClass : "");
    return d;
  }

  async function loadFile(file) {
    $("error").textContent = "";
    $("fileInfo").textContent = "LOADING: " + file.name.toUpperCase();
    $("fileInfo").classList.remove("ok");
    fileReady = false;
    refresh();

    var pages = [];
    var lower = file.name.toLowerCase();

    try {
      if (file.type.indexOf("image/") === 0) {
        var img = new Image();
        var url = URL.createObjectURL(file);
        await new Promise(function (resolve, reject) {
          img.onload = resolve;
          img.onerror = function () { reject(new Error("Could not read this image.")); };
          img.src = url;
        });
        var ip = makePage();
        ip.appendChild(img);
        pages.push(ip);

      } else if (lower.endsWith(".pdf")) {
        if (!window.pdfjsLib) throw new Error("PDF reader did not load. Check your internet and reload.");
        var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        for (var i = 1; i <= pdf.numPages; i++) {
          var pg = await pdf.getPage(i);
          var vp = pg.getViewport({ scale: 2 });
          var cv = document.createElement("canvas");
          cv.width = vp.width;
          cv.height = vp.height;
          await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
          var pp = makePage();
          pp.appendChild(cv);
          pages.push(pp);
        }

      } else if (lower.endsWith(".docx")) {
        if (!window.mammoth) throw new Error("Word reader did not load. Check your internet and reload.");
        var result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
        var dp = makePage("doc");
        dp.innerHTML = result.value;
        pages.push(dp);

      } else if (file.type.indexOf("text/") === 0 || lower.endsWith(".txt") || lower.endsWith(".csv")) {
        var tp = makePage();
        var pre = document.createElement("pre");
        pre.textContent = await file.text();
        tp.appendChild(pre);
        pages.push(tp);

      } else {
        throw new Error("This file type is not supported. Use JPG, PNG, PDF, DOCX or TXT.");
      }
    } catch (err) {
      $("error").textContent = "ERROR: " + (err.message || "Could not read this file.");
      $("fileInfo").textContent = "NO FILE";
      $("previewBox").hidden = true;
      return;
    }

    var prev = $("preview");
    var sheet = $("sheet");
    prev.innerHTML = "";
    sheet.innerHTML = "";
    pages.forEach(function (p) {
      prev.appendChild(p);
      sheet.appendChild(cloneWithCanvas(p));
    });

    $("pageCount").textContent = pages.length + (pages.length === 1 ? " PAGE" : " PAGES");
    $("previewBox").hidden = false;
    $("fileInfo").textContent = "READY: " + file.name.toUpperCase();
    $("fileInfo").classList.add("ok");
    $("clearBtn").hidden = false;
    $("step2").classList.add("done");
    fileReady = true;
    refresh();
  }

  // Canvas pixels are lost on cloneNode, so copy them across.
  function cloneWithCanvas(src) {
    var copy = src.cloneNode(true);
    var from = src.querySelectorAll("canvas");
    var to = copy.querySelectorAll("canvas");
    for (var i = 0; i < from.length; i++) {
      to[i].width = from[i].width;
      to[i].height = from[i].height;
      to[i].getContext("2d").drawImage(from[i], 0, 0);
    }
    return copy;
  }

  /* ---------------- print step ---------------- */

  $("printBtn").addEventListener("click", function () {
    window.print();
  });
})();
