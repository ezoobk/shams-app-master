// Entry point used by run.ps1: loads the TypeScript API the same way `npm run server:start` does.
import { createJiti } from 'jiti';

createJiti(process.cwd())('./server/index.ts');
