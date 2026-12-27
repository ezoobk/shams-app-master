import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const TASK_NAME = 'Duha Fingerprint Agent';

export const installDir = (): string => path.join(process.env.ProgramFiles || 'C:\\Program Files', 'DuhaAgent');
export const installedExe = (): string => path.join(installDir(), 'DuhaAgent.exe');

const system32 = (exe: string): string => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', exe);

function run(exe: string, args: string[]): string {
  return execFileSync(system32(exe), args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
}

function tryRun(exe: string, args: string[]): boolean {
  try {
    run(exe, args);
    return true;
  } catch {
    return false;
  }
}

/** `fltmc` answers only administrators. */
export const isElevated = (): boolean => tryRun('fltmc.exe', []);

/** Opens this program again with the Windows administrator prompt. */
export function relaunchElevated(): void {
  const quoted = process.execPath.replace(/'/g, "''");
  spawn(
    path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoProfile', '-Command', `Start-Process -FilePath '${quoted}' -ArgumentList '--setup' -Verb RunAs`],
    { windowsHide: true, stdio: 'ignore' }
  ).unref();
}

export function openInBrowser(url: string): void {
  spawn(system32('rundll32.exe'), ['url.dll,FileProtocolHandler', url], { stdio: 'ignore', detached: true }).unref();
}

const xml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Starts with Windows, before anyone signs in, as the restricted LOCAL SERVICE account (by its number, so
 * it works on Arabic Windows too). The five-minute trigger brings the agent back if it ever stops.
 */
export function buildTaskXml(exePath: string): string {
  return `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Duha fingerprint agent</Description></RegistrationInfo>
  <Triggers>
    <BootTrigger><Enabled>true</Enabled></BootTrigger>
    <TimeTrigger>
      <Repetition><Interval>PT5M</Interval><StopAtDurationEnd>false</StopAtDurationEnd></Repetition>
      <StartBoundary>2026-01-01T00:00:00</StartBoundary>
      <Enabled>true</Enabled>
    </TimeTrigger>
  </Triggers>
  <Principals><Principal id="Author"><UserId>S-1-5-19</UserId><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author"><Exec><Command>${xml(exePath)}</Command><Arguments>--run</Arguments></Exec></Actions>
</Task>`;
}

export function stopTask(): void {
  tryRun('schtasks.exe', ['/End', '/TN', TASK_NAME]);
}

export function taskExists(): boolean {
  return tryRun('schtasks.exe', ['/Query', '/TN', TASK_NAME]);
}

export function registerAndStartTask(exePath: string): void {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'duha-agent-')), 'task.xml');
  try {
    fs.writeFileSync(file, `\ufeff${buildTaskXml(exePath)}`, 'utf16le');
    run('schtasks.exe', ['/Create', '/F', '/TN', TASK_NAME, '/XML', file]);
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
  run('schtasks.exe', ['/Run', '/TN', TASK_NAME]);
}

export function removeTask(): void {
  stopTask();
  tryRun('schtasks.exe', ['/Delete', '/F', '/TN', TASK_NAME]);
}

/** The folder holds the company's key: only Windows, administrators and the agent's own account may open it. */
export function lockDataDir(dataDir: string): void {
  run('icacls.exe', [dataDir, '/setowner', '*S-1-5-32-544', '/T', '/C']);
  run('icacls.exe', [
    dataDir,
    '/inheritance:r',
    '/grant:r',
    '*S-1-5-18:(OI)(CI)F',
    '*S-1-5-32-544:(OI)(CI)F',
    '*S-1-5-19:(OI)(CI)M',
  ]);
}

/** Copies this program into Program Files. The old copy may take a moment to close. */
export async function copyProgram(): Promise<string> {
  const target = installedExe();
  if (path.resolve(process.execPath).toLowerCase() === target.toLowerCase()) return target;
  fs.mkdirSync(installDir(), { recursive: true });
  for (let attempt = 1; ; attempt += 1) {
    try {
      fs.copyFileSync(process.execPath, target);
      return target;
    } catch (err) {
      if (attempt >= 20) throw err;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}
