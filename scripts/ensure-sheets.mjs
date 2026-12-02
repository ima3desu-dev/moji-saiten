// public/sheets/ に印刷用 PDF がなければ作る(画面のテストの前に使う)
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

if (!existsSync(new URL('../public/sheets/sheet-000.pdf', import.meta.url))) execSync('npm run sheets', { stdio: 'inherit' });
