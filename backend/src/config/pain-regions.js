// Catálogo transcrito do documento base do ClubForms (39 regiões).
const PAIN_REGIONS = [
  { code: '1', name: 'Anterior de Coxa Direito' },
  { code: '2', name: 'Anterior de Coxa Esquerdo' },
  { code: '3', name: 'Adutor de Coxa Direito' },
  { code: '4', name: 'Adutor de Coxa Esquerdo' },
  { code: '5', name: 'Tibial Anterior Direito' },
  { code: '6', name: 'Tibial Anterior Esquerdo' },
  { code: '7', name: 'Posterior de Coxa Direito' },
  { code: '8', name: 'Posterior de Coxa Esquerdo' },
  { code: '9', name: 'Panturrilha Direita' },
  { code: '10', name: 'Panturrilha Esquerda' },
  { code: '11', name: 'Glúteo Esquerdo' },
  { code: '12', name: 'Glúteo Direito' },
  { code: '13', name: 'Flexores do Quadril Direito' },
  { code: '14', name: 'Flexores do Quadril Esquerdo' },
  { code: '15', name: 'Peitoral Direito' },
  { code: '16', name: 'Peitoral Esquerdo' },
  { code: '17', name: 'Dorso Esquerdo' },
  { code: '18', name: 'Dorso Direito' },
  { code: '19', name: 'Bíceps Direito' },
  { code: '20', name: 'Bíceps Esquerdo' },
  { code: '21', name: 'Tríceps Esquerdo' },
  { code: '22', name: 'Tríceps Direito' },
  { code: 'A', name: 'Abdome' },
  { code: 'B', name: 'Joelho Anterior Direito' },
  { code: 'C', name: 'Joelho Anterior Esquerdo' },
  { code: 'D', name: 'Tornozelo Direito' },
  { code: 'E', name: 'Tornozelo Esquerdo' },
  { code: 'F', name: 'Lombar' },
  { code: 'G', name: 'Joelho Posterior Esquerdo' },
  { code: 'H', name: 'Joelho Posterior Direito' },
  { code: 'I', name: 'Tendão Calcâneo Esquerdo' },
  { code: 'J', name: 'Tendão Calcâneo Direito' },
  { code: 'L', name: 'Deltoide Direito' },
  { code: 'M', name: 'Deltoide Esquerdo' },
  { code: 'N', name: 'Punho Direito' },
  { code: 'O', name: 'Punho Esquerdo' },
  { code: 'P', name: 'Cervical' },
  { code: 'Q', name: 'Cotovelo Esquerdo' },
  { code: 'R', name: 'Cotovelo Direito' }
];

const NO_PAIN_CODE = 'NONE';
const OTHER_PAIN_CODE = 'OTHER';

module.exports = { PAIN_REGIONS, NO_PAIN_CODE, OTHER_PAIN_CODE };
