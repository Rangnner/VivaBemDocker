const API_BASE = "/api";

const specialtySelect = document.getElementById("specialty-select");
const nameSearch = document.getElementById("name-search");
const clearFiltersBtn = document.getElementById("clear-filters");
const grid = document.getElementById("professionals-grid");
const statusMessage = document.getElementById("status-message");

let debounceTimer = null;

async function loadSpecialties() {
  try {
    const res = await fetch(`${API_BASE}/specialties`);
    const specialties = await res.json();
    specialties.forEach((s) => {
      const option = document.createElement("option");
      option.value = s.name;
      option.textContent = `${s.name} (${s.total})`;
      specialtySelect.appendChild(option);
    });
  } catch (err) {
    console.error("Erro ao carregar especialidades:", err);
  }
}

function renderProfessionals(professionals) {
  grid.innerHTML = "";

  if (professionals.length === 0) {
    statusMessage.hidden = false;
    statusMessage.textContent = "Nenhum profissional encontrado com esses filtros.";
    return;
  }

  statusMessage.hidden = true;

  professionals.forEach((p) => {
    const card = document.createElement("article");
    card.className = "professional-card";
    card.innerHTML = `
      <img src="${p.photo}" alt="Foto de ${p.name}" loading="lazy" />
      <div class="professional-info">
        <span class="badge">${p.specialty}</span>
        <h3>${p.name}</h3>
        <span class="crm">${p.crm}</span>
        <p class="bio">${p.bio}</p>
      </div>
    `;
    grid.appendChild(card);
  });
}

async function loadProfessionals() {
  const specialty = specialtySelect.value;
  const name = nameSearch.value.trim();

  const params = new URLSearchParams();
  if (specialty) params.set("specialty", specialty);
  if (name) params.set("name", name);

  statusMessage.hidden = false;
  statusMessage.textContent = "Carregando profissionais...";

  try {
    const res = await fetch(`${API_BASE}/professionals?${params.toString()}`);
    const data = await res.json();
    renderProfessionals(data.professionals);
  } catch (err) {
    statusMessage.hidden = false;
    statusMessage.textContent = "Erro ao carregar profissionais. Tente novamente.";
    console.error(err);
  }
}

specialtySelect.addEventListener("change", loadProfessionals);

nameSearch.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(loadProfessionals, 300);
});

clearFiltersBtn.addEventListener("click", () => {
  specialtySelect.value = "";
  nameSearch.value = "";
  loadProfessionals();
});

loadSpecialties();
loadProfessionals();
