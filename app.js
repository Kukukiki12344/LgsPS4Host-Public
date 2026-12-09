
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // ==========================================
  // ELEMENTS
  // ==========================================

  const elements = {
    overallStatus: $("overallStatus"),

    step1Panel: $("step1Panel"),
    step2Panel: $("step2Panel"),
    step3Panel: $("step3Panel"),

    stepIndicator1: $("stepIndicator1"),
    stepIndicator2: $("stepIndicator2"),
    stepIndicator3: $("stepIndicator3"),

    workflowLine1: $("workflowLine1"),
    workflowLine2: $("workflowLine2"),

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

  // Pastikan semua elemen HTML tersedia.
  for (const [name, element] of Object.entries(elements)) {
    if (!element) {
      console.error("LGS Host: Elemen HTML tidak ditemukan:", name);
      return;
    }
  }

  // ==========================================
  // STATE
  // ==========================================

  const state = {
    currentStep: 1,
    prepStarted: false,
    prepCompleted: false,
    activationConfirmed: false,
    cooldownStarted: false,
    cooldownCompleted: false,
    prepInterval: null,
    cooldownInterval: null
  };

  // ==========================================
  // HELPER
  // ==========================================

  function setStatus(element, text) {
    element.textContent = text;
  }

  function setStepIndicator(element, status) {
    element.classList.remove("active", "complete", "locked");

    if (status === "active") {
      element.classList.add("active");
    } else if (status === "complete") {
      element.classList.add("complete");
    } else {
      element.classList.add("locked");
    }
  }

  function updateOverallStatus(text) {
    setStatus(elements.overallStatus, text);
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return (
      String(minutes).padStart(2, "0") +
      ":" +
      String(remainingSeconds).padStart(2, "0")
    );
  }

  function renderWorkflow() {
    // Step 1
    if (state.prepCompleted) {
      setStepIndicator(elements.stepIndicator1, "complete");
      elements.step1Panel.classList.add("completed-step");
      elements.step1Panel.classList.remove("current-step");
    } else {
      setStepIndicator(elements.stepIndicator1, "active");
      elements.step1Panel.classList.add("current-step");
    }

    // Step 2
    if (state.activationConfirmed) {
      setStepIndicator(elements.stepIndicator2, "complete");
      elements.step2Panel.classList.remove("locked-panel", "current-step");
      elements.step2Panel.classList.add("completed-step");
      elements.workflowLine1.classList.add("complete");
    } else if (state.prepCompleted) {
      setStepIndicator(elements.stepIndicator2, "active");
      elements.step2Panel.classList.remove("locked-panel");
      elements.step2Panel.classList.add("current-step");
      elements.workflowLine1.classList.add("complete");
    } else {
      setStepIndicator(elements.stepIndicator2, "locked");
      elements.step2Panel.classList.add("locked-panel");
      elements.step2Panel.classList.remove("current-step");
    }

    // Step 3
    if (state.cooldownCompleted) {
      setStepIndicator(elements.stepIndicator3, "complete");
      elements.step3Panel.classList.remove("locked-panel", "current-step");
      elements.step3Panel.classList.add("completed-step");
      elements.workflowLine2.classList.add("complete");
    } else if (state.activationConfirmed) {
      setStepIndicator(elements.stepIndicator3, "active");
      elements.step3Panel.classList.remove("locked-panel");
      elements.step3Panel.classList.add("current-step");
      elements.workflowLine2.classList.add("complete");
    } else {
      setStepIndicator(elements.stepIndicator3, "locked");
      elements.step3Panel.classList.add("locked-panel");
      elements.step3Panel.classList.remove("current-step");
    }
  }

  // ==========================================
  // TIMER ENGINE
  // ==========================================

  function startTimer({
    duration,
    display,
    progress,
    button,
    status,
    originalLabel,
    onComplete
  }) {
    let remaining = duration;

    button.disabled = true;
    button.textContent = "Sedang berjalan...";

    function render() {
      display.textContent = formatTime(remaining);

      if (progress) {
        const percentage =
          ((duration - remaining) / duration) * 100;

        progress.style.width = percentage + "%";
      }
    }

    render();

    const interval = window.setInterval(() => {
      remaining -= 1;
      render();

      if (remaining <= 0) {
        window.clearInterval(interval);

        display.textContent = "00:00";

        if (progress) {
          progress.style.width = "100%";
        }

        button.disabled = true;
        button.textContent = originalLabel;

        setStatus(status, "SELESAI");

        onComplete();
      }
    }, 1000);

    return interval;
  }

  // ==========================================
  // STEP 1 - PREPARATION
  // ==========================================

  elements.prepButton.addEventListener("click", () => {
    if (state.prepStarted || state.prepCompleted) {
      return;
    }

    state.prepStarted = true;

    elements.prepButton.disabled = true;

    setStatus(elements.prepStatus, "SEDANG BERJALAN");
    elements.prepStatus.className = "status status-idle";

    elements.prepHint.textContent =
      "Biarkan PS4 dalam keadaan diam selama proses persiapan.";

    updateOverallStatus("PERSIAPAN BERJALAN");

    state.prepInterval = startTimer({
      duration: 180,
      display: elements.prepTimer,
      progress: elements.prepProgress,
      button: elements.prepButton,
      status: elements.prepStatus,
      originalLabel: "Persiapan Selesai",

      onComplete: () => {
        state.prepCompleted = true;
        state.currentStep = 2;

        setStatus(elements.prepStatus, "SELESAI");

        elements.prepStatus.className =
          "status status-idle";

        elements.prepHint.textContent =
          "Persiapan selesai. Step 2 sekarang sudah terbuka.";

        // Buka Step 2
        elements.activationButton.disabled = true;

        elements.confirmationArea.hidden = false;

        elements.confirmActivationButton.disabled = false;

        elements.activationLockMessage.hidden = true;

        setStatus(
          elements.activationStatus,
          "MENUNGGU AKTIVASI"
        );

        elements.activationTitle.textContent =
          "Silakan lakukan aktivasi GoldHEN";

        elements.activationCopy.textContent =
          "Mesin aktivasi belum terpasang pada versi ini. " +
          "Lakukan aktivasi melalui metode kompatibel dan " +
          "periksa langsung hasilnya di PS4.";

        updateOverallStatus("MENUNGGU AKTIVASI");

        renderWorkflow();
      }
    });
  });

  // ==========================================
  // STEP 2 - MANUAL GOLDHEN CONFIRMATION
  // ==========================================

  elements.confirmActivationButton.addEventListener(
    "click",
    () => {
      if (!state.prepCompleted) {
        return;
      }

      if (state.activationConfirmed) {
        return;
      }

      if (!window.confirm(
        "Apakah kamu sudah memeriksa langsung di PS4 " +
        "dan memastikan GoldHEN benar-benar aktif?"
      )) {
        return;
      }

      state.activationConfirmed = true;
      state.currentStep = 3;

      elements.confirmActivationButton.disabled = true;

      elements.activationButton.disabled = true;

      setStatus(
        elements.activationStatus,
        "DIKONFIRMASI"
      );

      elements.activationTitle.textContent =
        "GoldHEN dikonfirmasi oleh pengguna";

      elements.activationCopy.textContent =
        "Konfirmasi dilakukan secara manual. " +
        "Halaman host tidak melakukan pemeriksaan otomatis.";

      elements.confirmationArea.hidden = true;

      // Buka Step 3
      elements.cooldownButton.disabled = false;

      elements.cooldownLockMessage.hidden = true;

      setStatus(
        elements.cooldownStatus,
        "SIAP DIMULAI"
      );

      elements.cooldownHint.textContent =
        "GoldHEN sudah dikonfirmasi. Mulai timer stabilisasi 3 menit.";

      updateOverallStatus("STABILISASI");

      renderWorkflow();
    }
  );

  // ==========================================
  // STEP 3 - COOLDOWN
  // ==========================================

  elements.cooldownButton.addEventListener("click", () => {
    if (!state.activationConfirmed) {
      return;
    }

    if (state.cooldownStarted || state.cooldownCompleted) {
      return;
    }

    state.cooldownStarted = true;

    elements.cooldownButton.disabled = true;

    setStatus(
      elements.cooldownStatus,
      "SEDANG BERJALAN"
    );

    updateOverallStatus("STABILISASI BERJALAN");

    elements.cooldownHint.textContent =
      "Tunggu sampai timer selesai sebelum menggunakan konsol.";

    state.cooldownInterval = startTimer({
      duration: 180,
      display: elements.cooldownTimer,
      progress: null,
      button: elements.cooldownButton,
      status: elements.cooldownStatus,
      originalLabel: "Waktu Tunggu Selesai",

      onComplete: () => {
        state.cooldownCompleted = true;
        state.currentStep = 4;

        setStatus(
          elements.cooldownStatus,
          "SELESAI"
        );

        elements.cooldownHint.textContent =
          "Waktu tunggu telah selesai.";

        elements.completionMessage.hidden = false;

        updateOverallStatus("PROSEDUR SELESAI");

        renderWorkflow();
      }
    });
  });

  // ==========================================
  // INITIAL STATE
  // ==========================================

  elements.prepButton.disabled = false;

  elements.activationButton.disabled = true;

  elements.confirmActivationButton.disabled = true;

  elements.confirmationArea.hidden = true;

  elements.activationLockMessage.hidden = false;

  elements.cooldownButton.disabled = true;

  elements.cooldownLockMessage.hidden = false;

  elements.completionMessage.hidden = true;

  elements.prepTimer.textContent = "03:00";
  elements.cooldownTimer.textContent = "03:00";

  elements.prepProgress.style.width = "0%";

  setStatus(elements.prepStatus, "BELUM DIMULAI");
  setStatus(elements.activationStatus, "TERKUNCI");
  setStatus(elements.cooldownStatus, "TERKUNCI");

  updateOverallStatus("BELUM DIMULAI");

  renderWorkflow();

})();
