import { probe } from "../server/productionChecks";
const checks = await probe();
for (const c of checks) console.log(c.ok ? "PASS" : "FAIL", c.name);
if (checks.some(c => !c.ok)) process.exitCode = 1;
