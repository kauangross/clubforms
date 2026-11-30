// Chama a análise em Python (analytics/historico.py), que calcula os alertas de dor
// e as semanas de recuperação abaixo do normal de um atleta.
// Se o Python ou as dependências não estiverem disponíveis, a página de histórico
// continua funcionando: só os alertas ficam de fora, com uma mensagem explicando o motivo.
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(PROJECT_ROOT, 'analytics', 'historico.py');
const TIMEOUT_MS = 20_000;

// Ordem de busca: PYTHON_BIN do .env, o ambiente virtual .venv do projeto, o Python do sistema.
function pythonCommand() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const venvPython = process.platform === 'win32'
    ? path.join(PROJECT_ROOT, '.venv', 'Scripts', 'python.exe')
    : path.join(PROJECT_ROOT, '.venv', 'bin', 'python');
  if (fs.existsSync(venvPython)) return venvPython;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function explainFailure(error, stderr) {
  if (error.code === 'ENOENT') {
    return 'Python não encontrado. Crie o ambiente virtual do projeto e instale as dependências (seção 8 do README).';
  }
  if (error.killed) return 'A análise em Python demorou demais e foi interrompida.';
  const lines = String(stderr || '').trim().split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return 'A análise em Python falhou sem mensagem de erro.';
  // Erro inesperado: mostra só a última linha do traceback. Mensagens do script vão inteiras.
  const message = lines[0].startsWith('Traceback') ? lines[lines.length - 1] : lines.join(' ');
  return message.slice(0, 400);
}

function analyzeAthlete(athleteId, referenceDate) {
  return new Promise((resolve) => {
    execFile(
      pythonCommand(),
      [SCRIPT, '--atleta', athleteId, '--data', referenceDate],
      {
        cwd: PROJECT_ROOT,
        timeout: TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' }
      },
      (error, stdout, stderr) => {
        if (error) {
          resolve({ available: false, message: explainFailure(error, stderr), alerts: [], dropWeeks: [] });
          return;
        }
        try {
          const result = JSON.parse(stdout);
          resolve({ available: true, alerts: result.alertas, dropWeeks: result.semanas_em_queda });
        } catch {
          // Mostra o começo do que o script escreveu, para ajudar a achar a causa.
          const output = `${stdout || ''} ${stderr || ''}`.replace(/\s+/g, ' ').trim().slice(0, 300);
          resolve({
            available: false,
            message: `A análise em Python devolveu uma resposta inválida${output ? `: ${output}` : ' (saída vazia)'}.`,
            alerts: [],
            dropWeeks: []
          });
        }
      }
    );
  });
}

module.exports = { analyzeAthlete, pythonCommand, explainFailure, SCRIPT };
