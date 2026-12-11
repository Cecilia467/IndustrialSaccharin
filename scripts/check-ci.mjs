import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

/** 校验 CI 工作流结构：避免 YAML 写错或矩阵漏平台。 */
const file = path.resolve('.github/workflows/ci.yml');
const workflow = parse(readFileSync(file, 'utf8'));

const problems = [];

if (!workflow?.jobs) problems.push('缺少 jobs');
const quality = workflow?.jobs?.quality;
const matrix = workflow?.jobs?.matrix;

if (!quality) problems.push('缺少 quality job');
if (!matrix) problems.push('缺少 matrix job');

const osList = matrix?.strategy?.matrix?.os ?? [];
for (const required of ['ubuntu-latest', 'windows-latest', 'macos-latest']) {
  if (!osList.includes(required)) problems.push(`矩阵缺少 ${required}`);
}

const qualitySteps = quality?.steps ?? [];
const qualityCommands = qualitySteps.map((step) => step.run ?? '').join('\n');
for (const command of [
  'pnpm install --frozen-lockfile',
  'pnpm run lint',
  'pnpm run typecheck',
  'pnpm test',
  'pnpm run format:check',
  'pnpm run export:web',
]) {
  if (!qualityCommands.includes(command)) problems.push(`quality 缺少步骤：${command}`);
}

if (qualitySteps.some((step) => String(step.uses ?? '').startsWith('pnpm/action-setup@')) === false) {
  problems.push('quality 没有配置 pnpm/action-setup');
}

if (/\bnpm\b/.test(qualityCommands)) {
  problems.push('quality 仍在使用 npm，包管理器应统一为 pnpm');
}

if (qualitySteps.some((step) => step.uses === 'actions/upload-artifact@v4') === false) {
  problems.push('quality 没有上传构建产物');
}

if (problems.length > 0) {
  console.error('CI 工作流校验失败：');
  problems.forEach((problem) => console.error(` - ${problem}`));
  process.exit(1);
}

console.log(`CI 工作流校验通过：${Object.keys(workflow.jobs).length} 个 job，矩阵 ${osList.length} 个平台`);
