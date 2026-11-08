import assert from "node:assert/strict";
import { canAccess, signalTiers } from "../lib/server/access";
import { matchRoute } from "../lib/server/http";

const student = { role: "student", tier: "free" };
const vip = { role: "student", tier: "vip" };
const smc = { role: "student", tier: "smc" };
const staff = { role: "admin", tier: "free" };

assert.equal(canAccess(student, { tiers: [], published: true }), true);
assert.equal(canAccess(student, { tiers: ["vip", "vvip"], published: true }), false);
assert.equal(canAccess(student, { tiers: ["vip"], published: true }, true), true);
assert.equal(canAccess(vip, { tiers: ["vip", "vvip"], published: true }), true);
assert.equal(canAccess(smc, { tiers: ["smc", "vvip"], published: true }), true);
assert.equal(canAccess(smc, { tiers: ["vip"], published: true }), false);
assert.equal(canAccess(student, { tiers: [], published: false }), false);
assert.equal(canAccess(staff, { tiers: ["vvip"], published: false }), true);
assert.deepEqual(signalTiers(smc), ["free"]);
assert.deepEqual(signalTiers(vip), ["free", "vip"]);
assert.deepEqual(signalTiers({ role: "student", tier: "vvip" }), ["free", "vip", "vvip"]);
assert.deepEqual(signalTiers(staff), ["free", "vip", "vvip"]);

const login = matchRoute("POST", ["auth", "login"]);
assert.equal(login && login !== "method" && login._pattern, "auth/login");
assert.equal(matchRoute("GET", ["auth", "login"]), "method");
assert.equal(matchRoute("POST", ["missing"]), null);
const media = matchRoute("GET", ["me", "media", "course", "lesson", "video"]);
assert.equal(media && media !== "method" && media.kind, "video");

console.log("access checks passed");
