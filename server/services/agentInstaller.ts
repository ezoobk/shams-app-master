import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const TICKET_TTL_MS = 2 * 60 * 1000;
const tickets = new Map<string, number>();

/** Built by `npm run agent:package` on the server's own machine; not kept in git. */
export function agentInstallerPath(): string {
  return path.resolve(process.cwd(), process.env.AGENT_INSTALLER_PATH?.trim() || 'agent/release/DuhaAgentSetup.exe');
}

export function agentInstallerSize(): number | null {
  try {
    return fs.statSync(agentInstallerPath()).size;
  } catch {
    return null;
  }
}

/** The browser downloads the file by a plain link, so the admin's request leaves a short-lived ticket in it. */
export function issueInstallerTicket(now = Date.now()): string {
  for (const [ticket, expiresAt] of tickets) if (expiresAt <= now) tickets.delete(ticket);
  const ticket = crypto.randomBytes(24).toString('hex');
  tickets.set(ticket, now + TICKET_TTL_MS);
  return ticket;
}

export function isInstallerTicketValid(ticket: string, now = Date.now()): boolean {
  const expiresAt = tickets.get(ticket);
  return expiresAt !== undefined && expiresAt > now;
}
