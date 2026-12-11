// The desktop app opens the hosted platform. `npm run start:local` runs the old mode with its own SQLite server.
require(process.argv.includes('--local') ? './main.cjs' : './cloud.cjs');
