
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const elements = {
    overallStatus: $("overallStatus"),

    indicators: [
      $("stepIndicator0"),
      $("stepIndicator1"),
      $("stepIndicator2"),
      $("stepIndicator3"),
      $("stepIndicator4")
    ],

    lines: [
      $("workflowLine0"),
      $("workflowLine1"),
      $("workflowLine2"),
      $("workflowLine3")
    ],

    panels: [
      $("step0Panel"),
      $("step1Panel"),
      $("step2Panel"),
      $("step3Panel"),
      $("step4Panel")
    ],

    cacheStatus: $("cacheStatus"),
    cacheSupportMessage: $("cacheSupportMessage"),
    cacheProgress: $("cacheProgress"),
    cacheButton: $("cacheButton"),
    cacheHint: $("cacheHint"),

    offlineStatus: $("offlineStatus"),
    offlineLockMessage: $("offlineLockMessage"),
    offlineCheckButton: $("offlineCheckButton"),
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
    confirmActivationButton: $("confirmActivationButton"),
    activationLockMessage: $("activationLockMessage"),

    cooldownStatus: $("cooldownStatus"),
    cooldownTimer: $("cooldownTimer"),
    cooldownButton: $("cooldownButton"),
    cooldownHint: $("cooldownHint"),
    completionMessage: $("completionMessage"),
    cooldownLockMessage: $("cooldownLockMessage")
  };

  const state = {
    currentStep: 0,
    cacheReady: false,
    offlineVerified: false,
    prepStarted: false,
    prepCompleted: false,
    activationConfirmed: false,
    cooldownStarted: false,
    cooldownCompleted: false,
    prepInterval: null,
    cooldownInterval: null
  };

  const TIMER_DURATION = 180;

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return (
      String(minutes).padStart(2, "0") +
      ":" +
      String(remainingSeconds).padStart(2, "0")
    );
  }

  function setStatus(element, text, className) {
    if (!element) return;

    element.textContent = text;
    element.className = "status " + className;
  }

  function setProgress(element, percentage) {
    if (!element) return;

    element.style.width =
      Math.max(0, Math.min(100, percentage)) + "%";
  }

  function renderWorkflow() {
    elements.indicators.forEach((indicator, index) => {
      if (!indicator) return;

      indicator.classList.remove("active", "complete", "locked");

      if (index < state.currentStep) {
        indicator.classList.add("complete");
      } else if (index === state.currentStep) {
        indicator.classList.add("active");
      } else {
        indicator.classList.add("locked");
      }
    });

    elements.lines.forEach((line, index) => {
      if (!line) return;

      line.classList.toggle("complete", index < state.currentStep);
    });

    elements.panels.forEach((panel, index) => {
      if (!panel) return;

      panel.classList.remove(
        "current-step",
        "completed-step",
        "locked-panel"
      );

      if (index < state.currentStep) {
        panel.classList.add("completed-step");
      } else if (index === state.currentStep) {
        panel.classList.add("current-step");
      } else {
        panel.classList.add("locked-panel");
      }
    });
  }

  function updateOverallStatus(text, className) {
    setStatus(elements.overallStatus, text, className);
  }

  function updateCacheStatus() {
    const supported =
      "caches" in window &&
      window.isSecureContext;

    if (!supported) {
      setStatus(
        elements.cacheStatus,
        "TIDAK DIDUKUNG",
        "status-error"
      );

      elements.cacheSupportMessage.textContent =
        "Browser ini belum memenuhi persyaratan dasar untuk pengujian penyimpanan offline.";

      elements.cacheButton.disabled = true;

      elements.cacheHint.textContent =
        "Belum ada resource host yang dapat disimpan atau diverifikasi.";

      return;
    }

    setStatus(
      elements.cacheStatus,
      "RESOURCE BELUM TERSEDIA",
      "status-warning"
    );

    elements.cacheSupportMessage.textContent =
      "Browser mendukung Cache API, tetapi LGS belum memiliki daftar resource host yang diperlukan.";

    elements.cacheButton.disabled = true;

    elements.cacheHint.textContent =
      "Penyimpanan offline belum dapat dimulai karena file resource host belum tersedia.";
  }

  function checkOffline() {
    if (!state.cacheReady) {
      setStatus(
        elements.offlineStatus,
        "TERKUNCI",
        "status-warning"
      );

      elements.offlineHint.textContent =
        "Pemeriksaan offline belum dapat diselesaikan karena resource host belum tersedia.";

      return;
    }

    if (navigator.onLine) {
      setStatus(
        elements.offlineStatus,
        "MASIH ONLINE",
        "status-warning"
      );

      elements.offlineHint.textContent =
        "Matikan koneksi internet PS4 terlebih dahulu, lalu periksa kembali.";

      return;
    }

    setStatus(
      elements.offlineStatus,
      "OFFLINE TERDETEKSI",
      "status-checking"
    );

    elements.offlineHint.textContent =
      "Status jaringan terdeteksi offline, tetapi ketersediaan seluruh resource belum dapat dipastikan.";

    state.offlineVerified = false;
  }

  function startTimer(type) {
    const isPrep = type === "prep";
    const timerElement = isPrep
      ? elements.prepTimer
      : elements.cooldownTimer;

    const progressElement = isPrep
      ? elements.prepProgress
      : null;

    const button = isPrep
      ? elements.prepButton
      : elements.cooldownButton;

    const status = isPrep
      ? elements.prepStatus
      : elements.cooldownStatus;

    let remaining = TIMER_DURATION;

    button.disabled = true;
    timerElement.textContent = formatTime(remaining);

    setStatus(
      status,
      "SEDANG BERJALAN",
      "status-checking"
    );

    const interval = window.setInterval(() => {
      remaining -= 1;

      timerElement.textContent = formatTime(remaining);

      if (progressElement) {
        setProgress(
          progressElement,
          ((TIMER_DURATION - remaining) / TIMER_DURATION) * 100
        );
      }

      if (remaining <= 0) {
        window.clearInterval(interval);

        timerElement.textContent = "00:00";

        setStatus(
          status,
          "SELESAI",
          "status-success"
        );

        if (isPrep) {
          state.prepCompleted = true;

          elements.prepHint.textContent =
            "Waktu persiapan selesai. Tahap berikutnya tetap memerlukan pemeriksaan resource yang valid.";

          state.currentStep = 3;
          updateOverallStatus(
            "AKTIVASI BELUM TERSEDIA",
            "status-warning"
          );
        } else {
          state.cooldownCompleted = true;

          elements.cooldownHint.textContent =
            "Waktu cooldown selesai.";

          elements.completionMessage.hidden = false;

          state.currentStep = 4;
          updateOverallStatus(
            "PROSEDUR UI SELESAI",
            "status-success"
          );
        }

        renderWorkflow();
      }
    }, 1000);

    if (isPrep) {
      state.prepInterval = interval;
    } else {
      state.cooldownInterval = interval;
    }
  }

  function initializeActivation() {
    setStatus(
      elements.activationStatus,
      "BELUM TERSEDIA",
      "status-warning"
    );

    elements.activationTitle.textContent =
      "Mesin Aktivasi Belum Tersedia";

    elements.activationCopy.textContent =
      "LGS belum memiliki mesin aktivasi GoldHEN yang telah diuji dan diverifikasi untuk firmware 13.52.";

    elements.activationButton.disabled = true;
    elements.confirmationArea.hidden = true;
    elements.confirmActivationButton.disabled = true;

    elements.activationLockMessage.textContent =
      "Aktivasi tidak dapat dilanjutkan sampai mesin aktivasi yang kompatibel tersedia dan telah diuji.";
  }

  function initializeCooldown() {
    elements.cooldownButton.disabled = true;
    elements.cooldownTimer.textContent = "03:00";

    setStatus(
      elements.cooldownStatus,
      "TERKUNCI",
      "status-idle"
    );

    elements.cooldownLockMessage.textContent =
      "Tahap cooldown belum dapat dimulai karena aktivasi GoldHEN belum tersedia.";
  }

  function initialize() {
    updateOverallStatus(
      "RESOURCE HOST BELUM TERSEDIA",
      "status-warning"
    );

    updateCacheStatus();

    setStatus(
      elements.offlineStatus,
      "TERKUNCI",
      "status-idle"
    );

    elements.offlineCheckButton.disabled = true;

    elements.offlineLockMessage.textContent =
      "Tahap ini terkunci sampai resource offline tersedia dan berhasil diverifikasi.";

    elements.prepTimer.textContent = "03:00";
    elements.prepButton.disabled = true;

    setStatus(
      elements.prepStatus,
      "TERKUNCI",
      "status-idle"
    );

    elements.prepHint.textContent =
      "Persiapan belum dapat dimulai karena resource host belum tersedia.";

    initializeActivation();
    initializeCooldown();

    renderWorkflow();
  }

  if (elements.cacheButton) {
    elements.cacheButton.addEventListener("click", () => {
      updateCacheStatus();
    });
  }

  if (elements.offlineCheckButton) {
    elements.offlineCheckButton.addEventListener("click", () => {
      checkOffline();
    });
  }

  if (elements.prepButton) {
    elements.prepButton.addEventListener("click", () => {
      if (
        !state.cacheReady ||
        !state.offlineVerified ||
        state.prepStarted
      ) {
        return;
      }

      state.prepStarted = true;
      startTimer("prep");
    });
  }

  if (elements.cooldownButton) {
    elements.cooldownButton.addEventListener("click", () => {
      if (
        !state.activationConfirmed ||
        state.cooldownStarted
      ) {
        return;
      }

      state.cooldownStarted = true;
      startTimer("cooldown");
    });
  }

  window.addEventListener("online", () => {
    state.offlineVerified = false;

    setStatus(
      elements.offlineStatus,
      "ONLINE",
      "status-warning"
    );

    elements.offlineHint.textContent =
      "Koneksi internet terdeteksi kembali.";
  });

  window.addEventListener("offline", () => {
    checkOffline();
  });

  initialize();
})();
