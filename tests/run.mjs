import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const requiredFiles = [
  'src/App.tsx',
  'src/views/Dashboard.tsx',
  'src/views/LeadsView.tsx',
  'src/views/DeveloperView.tsx',
  'src/views/SettingsView.tsx',
  'src/views/StatisticsView.tsx',
  'src/views/AiStrategistView.tsx',
  'src/components/LeadDrawer.tsx',
  'src/components/LeadFormModal.tsx',
];

for (const rel of requiredFiles) {
  assert.ok(fs.existsSync(path.join(root, rel)), `Missing required frontend file: ${rel}`);
}

const settingsSrc = fs.readFileSync(path.join(root, 'src/views/SettingsView.tsx'), 'utf8');
assert.equal(settingsSrc.includes('Add temperature'), false, 'Manual temperature editor should not exist in SettingsView');

const leadFormSrc = fs.readFileSync(path.join(root, 'src/components/LeadFormModal.tsx'), 'utf8');
assert.equal(leadFormSrc.includes('<Field label="Temperature">'), false, 'Manual temperature selector should not exist in LeadFormModal');

const leadDrawerSrc = fs.readFileSync(path.join(root, 'src/components/LeadDrawer.tsx'), 'utf8');
assert.ok(leadDrawerSrc.includes('Temperature (AI)'), 'LeadDrawer should display AI-classified temperature');

execSync('npx tsc --noEmit', { cwd: root, stdio: 'inherit' });
console.log('✓ Frontend verification tests passed');
