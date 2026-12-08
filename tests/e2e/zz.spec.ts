import { test } from "@playwright/test";
import { execFileSync } from "node:child_process";
test("x", () => { console.log(execFileSync("bash",["-c","FAULTLINE_PORT=1234 npm exec --silent -c \"node -e 'console.log(JSON.stringify(process.env.FAULTLINE_PORT), process.env.NODE_OPTIONS)'\" 2>&1; FAULTLINE_PORT=1234 npm run --silent env 2>&1 | grep -i 'port'; FAULTLINE_PORT=1234 npm start --silent 2>&1 | head -3 &  sleep 3; kill %1; echo done"],{encoding:"utf8"})); });
