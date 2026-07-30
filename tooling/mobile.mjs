import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packages = [
  'apps/customer_app',
  'apps/runner_app',
  'packages/mobile_core',
  'packages/mobile_design_system',
  'packages/api_client',
];

function resolveDartCommand() {
  if (process.platform !== 'win32') {
    return 'dart';
  }

  const lookup = spawnSync('where.exe', ['flutter'], { encoding: 'utf8' });
  const flutterPath = lookup.stdout?.split(/\r?\n/u).find(Boolean);
  if (flutterPath) {
    const dartExe = path.join(path.dirname(flutterPath), 'cache', 'dart-sdk', 'bin', 'dart.exe');
    if (fs.existsSync(dartExe)) {
      return dartExe;
    }
  }

  return 'dart';
}

const dartCommand = resolveDartCommand();
const operations = {
  format: [dartCommand, ['format', 'lib', 'test']],
  'format-check': [
    dartCommand,
    ['format', '--output=none', '--set-exit-if-changed', 'lib', 'test'],
  ],
  analyze: ['flutter', ['analyze']],
  test: ['flutter', ['test']],
};

const operation = process.argv[2];
const command = operations[operation];

if (!command) {
  console.error(`Unknown mobile operation: ${operation ?? '(missing)'}`);
  process.exit(2);
}

for (const packagePath of packages) {
  console.log(`\n[mobile:${operation}] ${packagePath}`);
  const result = spawnSync(command[0], command[1], {
    cwd: path.join(root, packagePath),
    env: {
      ...process.env,
      ...(process.platform === 'win32' ? { APPDATA: path.join(root, '.tooling-state') } : {}),
      DART_SUPPRESS_ANALYTICS: 'true',
    },
    shell: process.platform === 'win32' && command[0] === 'flutter',
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
