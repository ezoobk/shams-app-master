/** Formats a size in megabytes for plan cards and usage meters (e.g. "512 ميجابايت", "10 جيجابايت"). */
export function formatStorageMb(mb: number): string {
  if (mb >= 1024) return `${Number((mb / 1024).toFixed(1))} جيجابايت`;
  return `${Math.round(mb)} ميجابايت`;
}
