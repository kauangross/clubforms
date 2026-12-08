const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(PROJECT_ROOT, 'analytics', 'historico.py');
const TIMEOUT_MS = 20_000;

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
    return 'Python not found. Create the project virtual environment and install the dependencies (README, section 8).';
  }
  if (error.killed) return 'The Python analysis took too long and was stopped.';
  const lines = String(stderr || '').trim().split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return 'The Python analysis failed without an error message.';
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
          const output = `${stdout || ''} ${stderr || ''}`.replace(/\s+/g, ' ').trim().slice(0, 300);
          resolve({
            available: false,
            message: `The Python analysis returned an invalid response${output ? `: ${output}` : ' (empty output)'}.`,
            alerts: [],
            dropWeeks: []
          });
        }
      }
    );
  });
}

module.exports = { analyzeAthlete, pythonCommand, explainFailure, SCRIPT };
