// Builds agent/release/DuhaAgentSetup.exe: the fingerprint agent and Node in one Windows program, so the
// factory PC needs nothing installed. AGENT_SITE_URL is the address the agent links to.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

if (process.platform !== 'win32') throw new Error('The agent is built on Windows: it wraps this machine\'s node.exe.');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'agent', 'release');
const work = path.join(outDir, 'work');
const siteUrl = (process.env.AGENT_SITE_URL || 'https://duha.shams.com.ly').replace(/\/+$/, '');
fs.rmSync(work, { recursive: true, force: true });
fs.mkdirSync(work, { recursive: true });

const bundle = await rolldown({
  input: path.join(root, 'agent', 'src', 'index.ts'),
  platform: 'node',
  transform: { define: { __DUHA_SITE_URL__: JSON.stringify(siteUrl) } },
});
await bundle.write({ file: path.join(work, 'agent.cjs'), format: 'cjs' });
await bundle.close();

fs.writeFileSync(
  path.join(work, 'sea.json'),
  JSON.stringify({ main: 'agent.cjs', output: 'agent.blob', disableExperimentalSEAWarning: true })
);
execFileSync(process.execPath, ['--experimental-sea-config', 'sea.json'], { cwd: work, stdio: 'inherit' });

/** Drops Node's own signature (it no longer matches) and the console window. */
function preparePe(source) {
  const pe = source.readUInt32LE(0x3c);
  const optional = pe + 24;
  if (source.toString('latin1', pe, pe + 4) !== 'PE\0\0' || source.readUInt16LE(optional) !== 0x20b) {
    throw new Error('node.exe is not a 64-bit Windows program.');
  }
  const security = optional + 112 + 4 * 8;
  const signedAt = source.readUInt32LE(security);
  const image = Buffer.from(signedAt ? source.subarray(0, signedAt) : source);
  image.fill(0, security, security + 8);
  image.writeUInt32LE(0, optional + 64); // checksum
  image.writeUInt16LE(2, optional + 68); // windows program, not console
  return image;
}

const exe = path.join(work, 'DuhaAgentSetup.exe');
fs.writeFileSync(exe, preparePe(fs.readFileSync(process.execPath)));

// postject comes with electron-builder.
const { inject } = createRequire(import.meta.url)('postject');
await inject(exe, 'NODE_SEA_BLOB', fs.readFileSync(path.join(work, 'agent.blob')), {
  sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
});

const target = path.join(outDir, 'DuhaAgentSetup.exe');
fs.renameSync(exe, target);
fs.rmSync(work, { recursive: true, force: true });
console.log(`Built ${target} (${Math.round(fs.statSync(target).size / 1048576)} MB) for ${siteUrl}`);
