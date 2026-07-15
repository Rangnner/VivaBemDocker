const API_BASE = "/api";

const specialtySelect = document.getElementById("specialty-select");
const professionalSelect = document.getElementById("professional-select");
const availabilitySection = document.getElementById("availability-section");
const availabilityStatus = document.getElementById("availability-status");
const availabilityGrid = document.getElementById("availability-grid");
const bookingFormSection = document.getElementById("booking-form-section");
const selectedSummary = document.getElementById("selected-summary");
const bookingForm = document.getElementById("booking-form");
const bookingStatus = document.getElementById("booking-status");
const patientCpfInput = document.getElementById("patient-cpf");
const lookupForm = document.getElementById("lookup-form");
const lookupCpfInput = document.getElementById("lookup-cpf");
const lookupStatus = document.getElementById("lookup-status");
const appointmentsList = document.getElementById("appointments-list");

let allProfessionals = [];
let selectedProfessional = null;
let selectedDate = null;
let selectedTime = null;

// --- Máscara simples de CPF (000.000.000-00) ---
function maskCPF(value) {
  return value
    .replace(/\D/g, "")
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

[patientCpfInput, lookupCpfInput].forEach((input) => {
  input.addEventListener("input", (e) => {
    e.target.value = maskCPF(e.target.value);
  });
});

// --- Carrega especialidades e profissionais ---

async function loadSpecialties() {
  const res = await fetch(`${API_BASE}/specialties`);
  const specialties = await res.json();
  specialties.forEach((s) => {
    const option = document.createElement("option");
    option.value = s.name;
    option.textContent = `${s.name} (${s.total})`;
    specialtySelect.appendChild(option);
  });

  const allRes = await fetch(`${API_BASE}/professionals`);
  const data = await allRes.json();
  allProfessionals = data.professionals;
}

specialtySelect.addEventListener("change", () => {
  const specialty = specialtySelect.value;
  professionalSelect.innerHTML = "";
  resetAvailability();
  resetBookingForm();

  if (!specialty) {
    professionalSelect.disabled = true;
    professionalSelect.innerHTML = '<option value="">Selecione a especialidade primeiro</option>';
    return;
  }

  const filtered = allProfessionals.filter((p) => p.specialty === specialty);
  professionalSelect.disabled = false;
  professionalSelect.innerHTML = '<option value="">Selecione um profissional</option>';
  filtered.forEach((p) => {
    const option = document.createElement("option");
    option.value = p.id;
    option.textContent = p.name;
    professionalSelect.appendChild(option);
  });
});

professionalSelect.addEventListener("change", () => {
  const id = professionalSelect.value;
  resetBookingForm();
  if (!id) {
    resetAvailability();
    return;
  }
  loadAvailability(id);
});

// --- Disponibilidade ---

function resetAvailability() {
  availabilitySection.hidden = true;
  availabilityGrid.innerHTML = "";
  selectedDate = null;
  selectedTime = null;
}

async function loadAvailability(professionalId) {
  availabilitySection.hidden = false;
  availabilityStatus.textContent = "Carregando horários disponíveis...";
  availabilityStatus.className = "status-message";
  availabilityGrid.innerHTML = "";

  try {
    const res = await fetch(`${API_BASE}/professionals/${professionalId}/availability`);
    if (!res.ok) throw new Error("Falha ao buscar disponibilidade.");
    const data = await res.json();
    selectedProfessional = data.professional;
    availabilityStatus.textContent = "";
    renderAvailability(data.availability);
  } catch (err) {
    availabilityStatus.textContent = "Não foi possível carregar os horários. Tente novamente.";
    availabilityStatus.className = "status-message error";
  }
}

function renderAvailability(availability) {
  availabilityGrid.innerHTML = "";

  availability.forEach((day) => {
    const block = document.createElement("div");
    block.className = "day-block";

    const dateLabel = formatDateLabel(day.date);

    if (day.times.length === 0) {
      block.innerHTML = `<h4>${dateLabel}</h4><p class="no-slots">Sem horários disponíveis</p>`;
    } else {
      const timesHtml = day.times
        .map((time) => `<button type="button" class="time-slot-btn" data-date="${day.date}" data-time="${time}">${time}</button>`)
        .join("");
      block.innerHTML = `<h4>${dateLabel}</h4><div class="time-slots">${timesHtml}</div>`;
    }

    availabilityGrid.appendChild(block);
  });

  availabilityGrid.querySelectorAll(".time-slot-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      availabilityGrid.querySelectorAll(".time-slot-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      selectedDate = btn.dataset.date;
      selectedTime = btn.dataset.time;
      showBookingForm();
    });
  });
}

function formatDateLabel(isoDate) {
  const [year, month, day] = isoDate.split("-");
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
}

// --- Formulário de agendamento ---

function resetBookingForm() {
  bookingFormSection.hidden = true;
  bookingForm.reset();
  bookingStatus.textContent = "";
  bookingStatus.className = "status-message";
}

function showBookingForm() {
  bookingFormSection.hidden = false;
  selectedSummary.textContent = `${selectedProfessional.name} — ${selectedProfessional.specialty} — ${formatDateLabel(selectedDate)} às ${selectedTime}`;
  bookingStatus.textContent = "";
  bookingStatus.className = "status-message";
}

bookingForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const patientName = document.getElementById("patient-name").value.trim();
  const cpf = patientCpfInput.value;

  bookingStatus.textContent = "Enviando...";
  bookingStatus.className = "status-message";

  try {
    const res = await fetch(`${API_BASE}/appointments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        professionalId: selectedProfessional.id,
        patientName,
        cpf,
        date: selectedDate,
        time: selectedTime,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      bookingStatus.textContent = data.error || "Erro ao agendar. Tente novamente.";
      bookingStatus.className = "status-message error";
      return;
    }

    bookingStatus.textContent = `Consulta agendada com sucesso para ${formatDateLabel(data.date)} às ${data.time}!`;
    bookingStatus.className = "status-message success";
    bookingForm.reset();

    // Atualiza a grade de disponibilidade para refletir o novo agendamento
    loadAvailability(selectedProfessional.id);
  } catch (err) {
    bookingStatus.textContent = "Erro de conexão. Tente novamente.";
    bookingStatus.className = "status-message error";
  }
});

// --- Consulta e cancelamento por CPF ---

lookupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cpf = lookupCpfInput.value;

  lookupStatus.textContent = "Buscando...";
  lookupStatus.className = "status-message";
  appointmentsList.innerHTML = "";

  try {
    const res = await fetch(`${API_BASE}/appointments?cpf=${encodeURIComponent(cpf)}`);
    const data = await res.json();

    if (!res.ok) {
      lookupStatus.textContent = data.error || "Erro ao consultar agendamentos.";
      lookupStatus.className = "status-message error";
      return;
    }

    if (data.appointments.length === 0) {
      lookupStatus.textContent = "Nenhum agendamento encontrado para esse CPF.";
      lookupStatus.className = "status-message";
      return;
    }

    lookupStatus.textContent = "";
    renderAppointments(data.appointments, cpf);
  } catch (err) {
    lookupStatus.textContent = "Erro de conexão. Tente novamente.";
    lookupStatus.className = "status-message error";
  }
});

function renderAppointments(appointments, cpf) {
  appointmentsList.innerHTML = "";

  appointments.forEach((a) => {
    const item = document.createElement("div");
    item.className = `appointment-item ${a.status}`;
    item.innerHTML = `
      <div class="appointment-info">
        <strong>${a.professionalName} — ${a.specialty}</strong>
        <span>${formatDateLabel(a.date)} às ${a.time} • Paciente: ${a.patientName}</span>
      </div>
      <div>
        <span class="status-tag ${a.status}">${a.status}</span>
        ${a.status === "agendado" ? `<button class="btn-cancel" data-id="${a.id}">Cancelar</button>` : ""}
      </div>
    `;
    appointmentsList.appendChild(item);
  });

  appointmentsList.querySelectorAll(".btn-cancel").forEach((btn) => {
    btn.addEventListener("click", () => cancelAppointment(btn.dataset.id, cpf));
  });
}

async function cancelAppointment(id, cpf) {
  if (!confirm("Tem certeza que deseja cancelar este agendamento?")) return;

  try {
    const res = await fetch(`${API_BASE}/appointments/${id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cpf }),
    });
    const data = await res.json();

    if (!res.ok) {
      alert(data.error || "Erro ao cancelar agendamento.");
      return;
    }

    lookupForm.dispatchEvent(new Event("submit"));
  } catch (err) {
    alert("Erro de conexão. Tente novamente.");
  }
}

loadSpecialties();
