
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // Harus sama dengan CACHE_NAME di sw.js
  const CACHE_NAME = "lgs-host-static-v5";
  const PROGRESS_KEY = "lgs-host-progress-v2";
  const TIMER_DURATION = 180;

  const REQUIRED_FILES = [
    "./",
    "./index.html",
    "./styles.css",
    "./app.js"
  ];

  const el = {
    overall: $("overallStatus"),

    indicators: [0, 1, 2, 3, 4].map(
      (i) => $("stepIndicator" + i)
    ),

    lines: [0, 1, 2, 3].map(
      (i) => $("workflowLine" + i)
    ),

    panels: [0, 1, 2, 3, 4].map(
      (i) => $("step" + i + "Panel")
    ),

    cacheStatus: $("cacheStatus"),
    cacheMessage: $("cacheSupportMessage"),
    cacheProgress: $("cacheProgress"),
    cacheButton: $("cacheButton"),
    cacheHint: $("cacheHint"),

    offlineStatus: $("offlineStatus"),
    offlineMessage: $("offlineLockMessage"),
    offlineButton: $("offlineCheckButton"),
    offlineHint: $("offlineHint"),

    prepStatus: $("prepStatus"),
    prepTimer: $("prepTimer"),
    prepProgress: $("prepProgress"),
    prepButton: $("prepButton"),
    prepHint: $("prepHint"),

    activationStatus: $("activationStatus"),
    activationTitle: $("activationTitle"),
    activationCopy: $("activationCopy"),
    activationButton: $("activationButton"),
    confirmationArea: $("confirmationArea"),
    confirmButton: $("confirmActivationButton"),
    activationMessage: $("activationLockMessage"),

    cooldownStatus: $("cooldownStatus"),
    cooldownTimer: $("cooldownTimer"),
    cooldownButton: $("cooldownButton"),
    cooldownHint: $("cooldownHint"),
    cooldownMessage: $("cooldownLockMessage")
  };

  const state = {
    currentStep: 0,
    cacheReady: false,
    offlineVerified: false,
    prepStartedAt: null,
    prepCompleted: false,
    timerInterval: null,
    busy: false
  };

  function setStatus(node, text, type) {
    if (!node) return;

    node.textContent = text;
    node.className = "status " + type;
  }

  function setProgress(node, value) {
    if (!node) return;

    node.style.width =
      Math.max(0, Math.min(100, value)) + "%";
  }

  function updateOverall(text, type) {
    setStatus(el.overall, text, type);
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    return (
      String(minutes).padStart(2, "0") +
      ":" +
      String(remainder).padStart(2, "0")
    );
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        PROGRESS_KEY,
        JSON.stringify({
          prepStartedAt: state.prepStartedAt,
          prepCompleted: state.prepCompleted
        })
      );

      return true;
    } catch (error) {
      console.error("LGS Save Error:", error);
      return false;
    }
  }

  function loadProgress() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(PROGRESS_KEY) || "null"
      );

      if (!saved || typeof saved !== "object") return;

      state.prepCompleted =
        saved.prepCompleted === true;

      state.prepStartedAt =
        Number.isFinite(saved.prepStartedAt) &&
        saved.prepStartedAt > 0
          ? saved.prepStartedAt
          : null;

    } catch (error) {
      console.error("LGS Restore Error:", error);
    }
  }

  function renderWorkflow() {
    el.indicators.forEach((node, index) => {
      if (!node) return;

      node.classList.remove(
        "active",
        "complete",
        "locked"
      );

      if (index < state.currentStep) {
        node.classList.add("complete");
      } else if (index === state.currentStep) {
        node.classList.add("active");
      } else {
        node.classList.add("locked");
      }
    });

    el.lines.forEach((node, index) => {
      if (!node) return;

      node.classList.toggle(
        "complete",
        index < state.currentStep
      );
    });

    el.panels.forEach((node, index) => {
      if (!node) return;

      node.classList.remove(
        "current-step",
        "completed-step",
        "locked-panel"
      );

      if (index === state.currentStep) {
        node.classList.add("current-step");
      } else if (index < state.currentStep) {
        node.classList.add("completed-step");
      } else {
        node.classList.add("locked-panel");
      }
    });
  }

  function setStep(step) {
    state.currentStep = Math.max(
      0,
      Math.min(4, step)
    );

    renderWorkflow();
  }

  function isSupported() {
    return (
      "serviceWorker" in navigator &&
      "caches" in window &&
      window.isSecureContext
    );
  }

  function updateInitialStatus() {
    if (!isSupported()) {
      setStatus(
        el.cacheStatus,
        "TIDAK DIDUKUNG",
        "status-error"
      );

      el.cacheMessage.textContent =
        "Browser tidak mendukung persyaratan dasar penyimpanan offline.";

      el.cacheButton.disabled = true;

      el.cacheHint.textContent =
        "Persiapan cache tidak dapat dijalankan.";

      return;
    }

    setStatus(
      el.cacheStatus,
      "BELUM DIPERIKSA",
      "status-warning"
    );

    el.cacheMessage.textContent =
      "Resource website harus disimpan dan diverifikasi sebelum melanjutkan.";

    el.cacheButton.disabled = false;
  }

  async function waitForController(worker) {
    if (navigator.serviceWorker.controller === worker) {
      return;
    }

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onChange
        );

        reject(
          new Error(
            "Service Worker belum mengendalikan halaman."
          )
        );
      }, 20000);

      function onChange() {
        if (navigator.serviceWorker.controller === worker) {
          clearTimeout(timeout);

          navigator.serviceWorker.removeEventListener(
            "controllerchange",
            onChange
          );

          resolve();
        }
      }

      navigator.serviceWorker.addEventListener(
        "controllerchange",
        onChange
      );

      onChange();
    });
  }

  
async function verifyCachedFiles() {
  const worker = navigator.serviceWorker.controller;

  if (!worker) {
    throw new Error(
      "Service Worker belum aktif pada halaman ini."
    );
  }

  // Memastikan identitas worker yang mengendalikan halaman.
  const versionInfo = await new Promise((resolve, reject) => {
    const channel = new MessageChannel();

    const timeout = setTimeout(() => {
      channel.port1.close();

      reject(
        new Error("Tidak ada jawaban versi dari Service Worker.")
      );
    }, 10000);

    channel.port1.onmessage = (event) => {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(event.data);
    };

    worker.postMessage(
      { type: "LGS_GET_VERSION" },
      [channel.port2]
    );
  });

  if (
    !versionInfo ||
    versionInfo.type !== "LGS_VERSION" ||
    versionInfo.buildVersion !== "v5" ||
    versionInfo.cacheName !== CACHE_NAME
  ) {
    throw new Error(
      "Versi Service Worker tidak cocok. Muat ulang halaman dan periksa pembaruan."
    );
  }

  const cache = await caches.open(CACHE_NAME);

  for (const file of REQUIRED_FILES) {
    const url = new URL(
      file,
      window.location.href
    ).href;

    const stored = await cache.match(url);

    if (!stored || !stored.ok) {
      throw new Error(
        "Resource tidak ditemukan di cache v5: " + file
      );
    }

    const response = await fetch(url, {
      method: "GET",
      cache: "no-store"
    });

    if (
      !response.ok ||
      response.headers.get("X-LGS-Source") !== "cache" ||
      response.headers.get("X-LGS-Cache-Version") !== CACHE_NAME ||
      response.headers.get("X-LGS-Worker-Version") !== "v5"
    ) {
      throw new Error(
        "Resource belum terverifikasi menggunakan worker dan cache v5: " + file
      );
    }
  }

  return true;
}

  async function prepareCache() {
    if (state.busy || state.cacheReady) return;

    if (!isSupported()) return;

    if (navigator.onLine === false) {
      el.cacheHint.textContent =
        "Hubungkan PS4 ke internet sebelum menyiapkan cache.";

      return;
    }

    state.busy = true;
    el.cacheButton.disabled = true;

    setStatus(
      el.cacheStatus,
      "MENYIAPKAN",
      "status-checking"
    );

    setProgress(el.cacheProgress, 10);

    el.cacheHint.textContent =
      "Mendaftarkan Service Worker dan menyimpan resource...";

    try {
      const registration =
        await navigator.serviceWorker.register("./sw.js", {
          updateViaCache: "none"
        });

      await registration.update();
      await navigator.serviceWorker.ready;

      const worker = registration.active;

      if (!worker || worker.state !== "activated") {
        throw new Error(
          "Service Worker belum berhasil diaktifkan."
        );
      }

      await waitForController(worker);

      setProgress(el.cacheProgress, 50);

      const cache = await caches.open(CACHE_NAME);

      for (const file of REQUIRED_FILES) {
        const url = new URL(
          file,
          window.location.href
        ).href;

        const response = await fetch(url, {
          method: "GET",
          cache: "no-store"
        });

        if (!response.ok) {
          throw new Error(
            "Gagal mengambil resource: " + file
          );
        }

        await cache.put(url, response.clone());
      }

      await verifyCachedFiles();

      state.cacheReady = true;

      setProgress(el.cacheProgress, 100);

      setStatus(
        el.cacheStatus,
        "RESOURCE TERVERIFIKASI",
        "status-success"
      );

      el.cacheMessage.textContent =
        "Seluruh resource website ditemukan dan berhasil diperiksa.";

      el.cacheButton.disabled = true;

      el.cacheHint.textContent =
        "Persiapan cache berhasil. Tombol persiapan telah dikunci.";

      if (state.prepCompleted) {
        updateOverall(
          "PERSIAPAN SEBELUMNYA SELESAI",
          "status-success"
        );

        setStep(3);
      } else {
        el.offlineButton.disabled = false;

        el.offlineMessage.textContent =
          "Matikan koneksi internet PS4, lalu lakukan pemeriksaan offline.";

        updateOverall(
          "CACHE BERHASIL DISIAPKAN",
          "status-success"
        );

        setStep(1);
      }

    } catch (error) {
      state.cacheReady = false;

      setProgress(el.cacheProgress, 0);

      setStatus(
        el.cacheStatus,
        "PERSIAPAN GAGAL",
        "status-error"
      );

      el.cacheMessage.textContent =
        "Resource belum berhasil diverifikasi.";

      el.cacheButton.disabled = false;

      el.cacheHint.textContent =
        error.message;

      updateOverall(
        "PERSIAPAN CACHE GAGAL",
        "status-error"
      );

      console.error("LGS Cache Error:", error);

    } finally {
      state.busy = false;
    }
  }

  async function restoreCacheState() {
    if (!isSupported()) return false;

    try {
      const registration =
        await navigator.serviceWorker.getRegistration();

      if (!registration || !registration.active) {
        return false;
      }

      if (
        registration.active.state !== "activated" ||
        navigator.serviceWorker.controller !== registration.active
      ) {
        return false;
      }

      await verifyCachedFiles();

      state.cacheReady = true;

      setStatus(
        el.cacheStatus,
        "RESOURCE TERVERIFIKASI",
        "status-success"
      );

      setProgress(el.cacheProgress, 100);

      el.cacheButton.disabled = true;

      el.cacheMessage.textContent =
        "Cache sebelumnya ditemukan dan seluruh resource berhasil diverifikasi.";

      el.cacheHint.textContent =
        "Resource website tersedia dari cache lokal.";

      return true;

    } catch (error) {
      state.cacheReady = false;

      console.warn(
        "LGS Cache Restore:",
        error.message
      );

      setStatus(
        el.cacheStatus,
        "CACHE PERLU DISIAPKAN",
        "status-warning"
      );

      el.cacheMessage.textContent =
        "Cache tidak lengkap atau belum dapat diverifikasi.";

      el.cacheHint.textContent =
        "Jalankan kembali persiapan cache saat internet tersedia.";

      el.cacheButton.disabled = false;

      return false;
    }
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function elementsPreparationComplete() {
    el.prepTimer.textContent = "00:00";

    setProgress(el.prepProgress, 100);

    setStatus(
      el.prepStatus,
      "SELESAI",
      "status-success"
    );

    el.prepButton.disabled = true;

    el.prepHint.textContent =
      "Persiapan konsol selesai.";
  }

  function completePreparation() {
    stopTimer();

    const previousStartedAt = state.prepStartedAt;

    state.prepCompleted = true;
    state.prepStartedAt = null;

    if (!saveProgress()) {
      state.prepCompleted = false;
      state.prepStartedAt = previousStartedAt;

      el.prepHint.textContent =
        "Progress gagal disimpan. Periksa penyimpanan browser sebelum melanjutkan.";

      updateOverall(
        "PROGRESS GAGAL DISIMPAN",
        "status-error"
      );

      return;
    }

    elementsPreparationComplete();

    updateOverall(
      "PERSIAPAN SELESAI - AKTIVASI BELUM TERSEDIA",
      "status-warning"
    );

    setStep(3);
  }

  function updatePreparationTimer() {
    if (!state.prepStartedAt) return;

    const elapsed = Math.floor(
      (Date.now() - state.prepStartedAt) / 1000
    );

    const remaining = Math.max(
      0,
      TIMER_DURATION - elapsed
    );

    el.prepTimer.textContent =
      formatTime(remaining);

    setProgress(
      el.prepProgress,
      (elapsed / TIMER_DURATION) * 100
    );

    if (remaining <= 0) {
      completePreparation();
    }
  }

  function startPreparationTimer() {
    if (
      !state.offlineVerified ||
      state.prepStartedAt ||
      state.prepCompleted
    ) {
      return;
    }

    stopTimer();

    state.prepStartedAt = Date.now();

    if (!saveProgress()) {
      state.prepStartedAt = null;

      el.prepButton.disabled = false;

      el.prepHint.textContent =
        "Progress tidak dapat disimpan. Persiapan belum dimulai.";

      updateOverall(
        "GAGAL MENYIMPAN PROGRESS",
        "status-error"
      );

      return;
    }

    el.prepButton.disabled = true;

    setStatus(
      el.prepStatus,
      "SEDANG BERJALAN",
      "status-checking"
    );

    el.prepHint.textContent =
      "Persiapan konsol sedang berlangsung.";

    updatePreparationTimer();

    if (!state.prepCompleted) {
      state.timerInterval = setInterval(
        updatePreparationTimer,
        1000
      );
    }
  }

  function restorePreparation() {
    stopTimer();

    if (state.prepCompleted) {
      elementsPreparationComplete();
      return;
    }

    if (!state.prepStartedAt) return;

    if (navigator.onLine !== false) {
      state.prepStartedAt = null;
      saveProgress();

      return;
    }

    state.offlineVerified = true;

    setStatus(
      el.prepStatus,
      "MELANJUTKAN TIMER",
      "status-checking"
    );

    el.prepHint.textContent =
      "Timer dilanjutkan berdasarkan waktu mulai sebelumnya.";

    el.prepButton.disabled = true;

    updatePreparationTimer();

    if (!state.prepCompleted) {
      state.timerInterval = setInterval(
        updatePreparationTimer,
        1000
      );
    }
  }

  async function checkOffline() {
    if (
      state.busy ||
      !state.cacheReady ||
      state.prepCompleted ||
      state.prepStartedAt
    ) {
      return;
    }

    if (navigator.onLine !== false) {
      state.offlineVerified = false;

      setStatus(
        el.offlineStatus,
        "MASIH ONLINE",
        "status-warning"
      );

      el.offlineHint.textContent =
        "Matikan koneksi internet PS4 terlebih dahulu.";

      return;
    }

    state.busy = true;
    el.offlineButton.disabled = true;

    setStatus(
      el.offlineStatus,
      "MEMERIKSA",
      "status-checking"
    );

    el.offlineHint.textContent =
      "Memeriksa ketersediaan seluruh resource lokal...";

    try {
      await verifyCachedFiles();

      if (navigator.onLine !== false) {
        throw new Error(
          "Koneksi internet kembali terdeteksi."
        );
      }

      state.offlineVerified = true;

      setStatus(
        el.offlineStatus,
        "TERSEDIA OFFLINE",
        "status-success"
      );

      el.offlineHint.textContent =
        "Resource berhasil dilayani dari cache lokal.";

      updateOverall(
        "PEMERIKSAAN OFFLINE BERHASIL",
        "status-success"
      );

      setStep(2);

      // Timer otomatis dimulai setelah verifikasi berhasil.
      startPreparationTimer();

    } catch (error) {
      state.offlineVerified = false;

      setStatus(
        el.offlineStatus,
        "PEMERIKSAAN GAGAL",
        "status-error"
      );

      el.offlineHint.textContent =
        error.message;

      el.offlineButton.disabled = false;

      updateOverall(
        "PEMERIKSAAN OFFLINE GAGAL",
        "status-error"
      );

      console.error("LGS Offline Error:", error);

    } finally {
      state.busy = false;
    }
  }

  function initializeActivation() {
    setStatus(
      el.activationStatus,
      "BELUM TERSEDIA",
      "status-warning"
    );

    el.activationTitle.textContent =
      "Mesin Aktivasi Belum Tersedia";

    el.activationCopy.textContent =
      "LGS belum memiliki mesin aktivasi GoldHEN yang telah diuji dan diverifikasi untuk firmware 13.52.";

    el.activationButton.disabled = true;
    el.confirmationArea.hidden = true;
    el.confirmButton.disabled = true;

    el.activationMessage.textContent =
      "Aktivasi GoldHEN belum tersedia pada versi ini.";
  }

  function initialize() {
    updateInitialStatus();

    loadProgress();

    setStatus(
      el.offlineStatus,
      "TERKUNCI",
      "status-idle"
    );

    el.offlineButton.disabled = true;
    el.prepButton.disabled = true;

    el.prepTimer.textContent = "03:00";
    el.cooldownTimer.textContent = "03:00";

    el.cooldownButton.disabled = true;

    setStatus(
      el.prepStatus,
      "TERKUNCI",
      "status-idle"
    );

    setStatus(
      el.cooldownStatus,
      "TERKUNCI",
      "status-idle"
    );

    initializeActivation();

    if (state.prepCompleted) {
      elementsPreparationComplete();
    }

    updateOverall(
      "MEMERIKSA KESIAPAN WEBSITE",
      "status-warning"
    );

    setStep(0);
  }

  async function start() {
    initialize();

    const cacheValid = await restoreCacheState();

    if (!cacheValid) {
      updateOverall(
        "CACHE PERLU DIPERIKSA",
        "status-warning"
      );

      setStep(0);
      return;
    }

    if (state.prepCompleted) {
      updateOverall(
        "PERSIAPAN SEBELUMNYA SELESAI - AKTIVASI BELUM TERSEDIA",
        "status-warning"
      );

      setStep(3);
      return;
    }

    if (state.prepStartedAt) {
      if (navigator.onLine === false) {
        state.offlineVerified = true;

        updateOverall(
          "MELANJUTKAN PERSIAPAN KONSOL",
          "status-checking"
        );

        setStep(2);
        restorePreparation();
        return;
      }

      // Jika koneksi kembali Online, timer lama dibatalkan.
      state.prepStartedAt = null;
      saveProgress();
    }

    if (navigator.onLine === false) {
      updateOverall(
        "KONEKSI OFFLINE TERDETEKSI - MEMERIKSA CACHE",
        "status-checking"
      );

      // Pemeriksaan otomatis saat halaman dibuka kembali Offline.
      await checkOffline();
      return;
    }

    state.offlineVerified = false;

    el.offlineButton.disabled = false;

    updateOverall(
      "CACHE DITEMUKAN - MENUNGGU OFFLINE",
      "status-success"
    );

    setStep(1);
  }

  el.cacheButton.addEventListener(
    "click",
    prepareCache
  );

  el.offlineButton.addEventListener(
    "click",
    checkOffline
  );

  el.prepButton.addEventListener(
    "click",
    startPreparationTimer
  );

  window.addEventListener("online", () => {
    state.offlineVerified = false;

    if (state.prepCompleted) return;

    stopTimer();

    state.prepStartedAt = null;
    saveProgress();

    el.prepButton.disabled = true;
    el.offlineButton.disabled = false;

    el.prepTimer.textContent = "03:00";
    setProgress(el.prepProgress, 0);

    setStatus(
      el.prepStatus,
      "TERKUNCI",
      "status-idle"
    );

    setStatus(
      el.offlineStatus,
      "MASIH ONLINE",
      "status-warning"
    );

    el.offlineHint.textContent =
      "Koneksi kembali aktif. Matikan internet dan lakukan pemeriksaan ulang.";

    updateOverall(
      "MENUNGGU KONEKSI OFFLINE",
      "status-warning"
    );

    setStep(state.cacheReady ? 1 : 0);
  });

  window.addEventListener("offline", () => {
    if (
      state.cacheReady &&
      !state.prepCompleted &&
      !state.prepStartedAt
    ) {
      checkOffline();
    }
  });

  start();

})();
