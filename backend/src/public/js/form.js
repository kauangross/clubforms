(() => {
  const form = document.getElementById('wellness-form');
  if (!form) return;

  const noneCheckbox = document.getElementById('pain-none');
  const otherCheckbox = document.getElementById('pain-other');
  const regionCheckboxes = [...document.querySelectorAll('.pain-region-checkbox')];
  const detailsPanel = document.getElementById('pain-detail-panel');
  const intensityContainer = document.getElementById('pain-intensity-fields');
  const otherDescriptionField = document.getElementById('other-description-field');
  const otherDescriptionInput = document.getElementById('otherPainDescription');
  const NO_PAIN_SELECTION_MESSAGE = 'Selecione pelo menos uma região de dor ou a opção “0 – Sem dor”.';

  // Grau escolhido para cada região marcada (código -> valor). Os campos de grau são
  // redesenhados a cada mudança de seleção; este mapa guarda o que o jogador já escolheu
  // para que marcar/desmarcar outra região não apague os graus informados.
  const intensityByRegion = new Map();

  // Quando o servidor devolve o formulário com erro, os graus enviados chegam em
  // data-initial-intensity e são restaurados aqui.
  [...regionCheckboxes, otherCheckbox].forEach((input) => {
    if (input.checked && input.dataset.initialIntensity) {
      intensityByRegion.set(input.value, input.dataset.initialIntensity);
    }
  });

  const dateElement = document.getElementById('today-date');
  if (dateElement) {
    dateElement.textContent = new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'long'
    }).format(new Date());
  }

  function selectedPainRegions() {
    return [
      ...regionCheckboxes.filter((input) => input.checked).map((input) => ({
        code: input.dataset.regionCode,
        name: input.dataset.regionName
      })),
      ...(otherCheckbox.checked ? [{ code: 'OTHER', name: 'Outro' }] : [])
    ];
  }

  function createIntensityField(region) {
    const wrapper = document.createElement('div');
    wrapper.className = 'intensity-field';

    const label = document.createElement('label');
    label.className = 'field-label';
    label.htmlFor = `pain-intensity-${region.code}`;
    label.textContent = region.name;

    const select = document.createElement('select');
    select.className = 'select-control';
    select.id = `pain-intensity-${region.code}`;
    // Campo plano (painIntensity_<código>): com colchetes, o parser do Express
    // transformava códigos numéricos ("1", "7") em índices de array e a intensidade se perdia.
    select.name = `painIntensity_${region.code}`;
    select.required = true;

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Grau de 1 a 10';
    select.appendChild(placeholder);

    for (let value = 1; value <= 10; value += 1) {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = String(value);
      select.appendChild(option);
    }

    select.value = intensityByRegion.get(region.code) ?? '';
    select.addEventListener('change', () => {
      intensityByRegion.set(region.code, select.value);
    });

    wrapper.append(label, select);
    return wrapper;
  }

  function updatePainSelectionValidity() {
    const hasSelection = noneCheckbox.checked || selectedPainRegions().length > 0;
    noneCheckbox.setCustomValidity(hasSelection ? '' : NO_PAIN_SELECTION_MESSAGE);
  }

  function refreshPainFields() {
    const hasNoPain = noneCheckbox.checked;
    const selected = selectedPainRegions();

    // Esquece o grau das regiões que deixaram de estar marcadas.
    const selectedCodes = new Set(hasNoPain ? [] : selected.map((region) => region.code));
    [...intensityByRegion.keys()].forEach((code) => {
      if (!selectedCodes.has(code)) intensityByRegion.delete(code);
    });

    detailsPanel.hidden = hasNoPain || selected.length === 0;
    intensityContainer.replaceChildren();

    if (!detailsPanel.hidden) {
      selected.forEach((region) => intensityContainer.appendChild(createIntensityField(region)));
    }

    const showOtherDescription = otherCheckbox.checked && !hasNoPain;
    otherDescriptionField.hidden = !showOtherDescription;
    otherDescriptionInput.required = showOtherDescription;
    if (!showOtherDescription) otherDescriptionInput.value = '';

    updatePainSelectionValidity();
  }

  noneCheckbox.addEventListener('change', () => {
    if (noneCheckbox.checked) {
      regionCheckboxes.forEach((input) => { input.checked = false; });
      otherCheckbox.checked = false;
    }
    refreshPainFields();
  });

  [...regionCheckboxes, otherCheckbox].forEach((input) => {
    input.addEventListener('change', () => {
      if (input.checked) noneCheckbox.checked = false;
      refreshPainFields();
    });
  });

  form.addEventListener('submit', (event) => {
    updatePainSelectionValidity();
    if (!form.reportValidity()) {
      event.preventDefault();
    }
  });

  refreshPainFields();
})();
