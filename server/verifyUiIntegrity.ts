import fs from 'node:fs';
import path from 'node:path';

interface UiIntegritySummary {
  htmlLangDirOk: boolean;
  externalFontLinks: number;
  appTsxLines: number;
  oversizedNewFiles: Array<{ file: string; lines: number }>;
  anyHitsInNewFiles: number;
  alertCount: number;
  confirmCount: number;
}

const UI1_NEW_FILES = [
  'src/components/ui/PageContainer.tsx',
  'src/components/ui/PageHeader.tsx',
  'src/components/ui/EmptyState.tsx',
  'src/components/ui/LoadingSkeleton.tsx',
  'src/components/ui/ConfirmDialog.tsx',
  'src/components/ui/TenantBrandBadge.tsx',
  'src/context/ToastContext.tsx',
  'src/context/ConfirmContext.tsx',
  'src/hooks/useUIPreferences.ts',
  'src/views/Settings/AppearanceSettingsCard.tsx',
];

function walkTsFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

export function verifyUiIntegrityCLI(): void {
  const root = process.cwd();
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const htmlLangDirOk = /<html[^>]*\blang="ar"[^>]*\bdir="rtl"/.test(indexHtml);

  const srcFiles = walkTsFiles(path.join(root, 'src'));
  const allWebFiles = [path.join(root, 'index.html'), path.join(root, 'src/index.css'), ...srcFiles];

  let externalFontLinks = 0;
  for (const file of allWebFiles) {
    if (!fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('fonts.googleapis.com') || content.includes('fonts.gstatic.com')) {
      externalFontLinks += 1;
    }
  }

  const appTsxLines = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8').split(/\r?\n/).length;

  const oversizedNewFiles: Array<{ file: string; lines: number }> = [];
  let anyHitsInNewFiles = 0;
  for (const rel of UI1_NEW_FILES) {
    const full = path.join(root, rel);
    const content = fs.readFileSync(full, 'utf8');
    const lines = content.split(/\r?\n/).length;
    if (lines > 350) {
      oversizedNewFiles.push({ file: rel, lines });
    }
    const anyMatches = content.match(/:\s*any\b|\bas\s+any\b|<any>/g);
    if (anyMatches) {
      anyHitsInNewFiles += anyMatches.length;
    }
  }

  let alertCount = 0;
  let confirmCount = 0;
  for (const file of srcFiles) {
    const rawContent = fs.readFileSync(file, 'utf8');
    const codeOnly = rawContent
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    const aMatches = codeOnly.match(/(?<![.\w])(?:window\.)?(?:alert|prompt)\s*\(/g);
    // A bare `confirm(` is the in-app dialog, not the browser's, when the file binds it from useConfirm().
    const usesAppConfirm = /\bconst\s+confirm\s*=\s*useConfirm\s*\(/.test(codeOnly);
    const cMatches = codeOnly.match(
      usesAppConfirm ? /\bwindow\.confirm\s*\(/g : /\bwindow\.confirm\s*\(|(?<!await\s+)(?<![.\w])confirm\s*\(/g
    );
    if (aMatches) alertCount += aMatches.length;
    if (cMatches) confirmCount += cMatches.length;
  }

  const summary: UiIntegritySummary = {
    htmlLangDirOk,
    externalFontLinks,
    appTsxLines,
    oversizedNewFiles,
    anyHitsInNewFiles,
    alertCount,
    confirmCount,
  };

  console.log('UI_INTEGRITY_SUMMARY:', JSON.stringify(summary));
  console.log(`ALERT_CONFIRM_HITS=${alertCount + confirmCount} (alert=${alertCount}, confirm=${confirmCount})`);
  console.log(`ANY_HITS=${anyHitsInNewFiles}`);

  const sidebarContent = fs.readFileSync(path.join(root, 'src/components/layout/AppSidebar.tsx'), 'utf8');
  const headerContent = fs.readFileSync(path.join(root, 'src/components/layout/AppHeader.tsx'), 'utf8');
  const shamsLogoInShell = sidebarContent.includes('shamsLogo') || headerContent.includes('shamsLogo');

  const indexCss = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
  const printIsolationOk =
    indexCss.includes('data-font-scale="large"') &&
    indexCss.includes(':not(.print-page') &&
    indexCss.includes('@media print');

  const failures: string[] = [];
  if (!htmlLangDirOk) failures.push('index.html must have <html lang="ar" dir="rtl">');
  if (externalFontLinks > 0) failures.push(`Found ${externalFontLinks} external Google Fonts references`);
  if (appTsxLines >= 200) failures.push(`src/App.tsx has ${appTsxLines} lines (must be < 200)`);
  if (oversizedNewFiles.length > 0) {
    failures.push(`Oversized new UI files (> 350 lines): ${JSON.stringify(oversizedNewFiles)}`);
  }
  if (anyHitsInNewFiles > 0) failures.push(`Found ${anyHitsInNewFiles} 'any' usages in new UI files`);
  if (alertCount + confirmCount > 0) {
    failures.push(`Found ${alertCount + confirmCount} browser alert/confirm/prompt calls (must be 0)`);
  }
  if (shamsLogoInShell) failures.push('shamsLogo must NOT be used in AppSidebar.tsx or AppHeader.tsx');
  if (!printIsolationOk) failures.push('Print isolation rules missing in src/index.css');

  if (failures.length > 0) {
    console.error('UI_INTEGRITY_FAILED:\n- ' + failures.join('\n- '));
    process.exit(1);
  }
  console.log('UI_INTEGRITY_OK');
}
