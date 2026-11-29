process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const request = require("supertest");
const { setupDb, clearDb, teardownDb } = require("./db");
const { makeApp, tokenFor, uniqueSuffix } = require("./helpers");

const User = require("../../models/User");
const Item = require("../../models/Item");
const Case = require("../../models/Case");
const Marketplace = require("../../models/Marketplace");
const { chargeUser } = require("../../utils/economy");

let app;

beforeAll(async () => {
  await setupDb();
  app = makeApp();
});
afterEach(clearDb);
afterAll(teardownDb);

const auth = (user) => ["Authorization", `Bearer ${tokenFor(user)}`];

async function makeUser(overrides = {}) {
  const s = uniqueSuffix();
  return User.create({
    username: `user-${s}`,
    email: `user-${s}@example.com`,
    password: "x",
    walletBalance: 1000,
    level: 20,
    ...overrides,
  });
}

async function makeListing(seller, price = 100) {
  const item = await Item.create({ name: "Knife", image: "k.png", rarity: "5" });
  return Marketplace.create({
    sellerId: seller._id,
    item: item._id,
    price,
    itemName: "Knife",
    itemImage: "k.png",
    rarity: "5",
    uniqueId: `uid-${uniqueSuffix()}`,
  });
}

describe("economy.chargeUser", () => {
  test("rejects an overdraw and leaves the balance untouched", async () => {
    const u = await makeUser({ walletBalance: 50 });
    expect(await chargeUser(u._id, 100)).toBeNull();
    expect((await User.findById(u._id)).walletBalance).toBe(50);
  });

  test("concurrent charges cannot drive the balance negative", async () => {
    const u = await makeUser({ walletBalance: 100 });
    const results = await Promise.all([
      chargeUser(u._id, 100),
      chargeUser(u._id, 100),
      chargeUser(u._id, 100),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const after = await User.findById(u._id);
    expect(after.walletBalance).toBe(0);
    expect(after.walletBalance).toBeGreaterThanOrEqual(0);
  });
});

describe("GET /users/:id", () => {
  test("does not leak sensitive fields", async () => {
    const u = await makeUser({ email: "secret@x.com", isAdmin: true, walletBalance: 555 });
    const res = await request(app).get(`/users/${u._id}`);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe(u.username);
    expect(res.body.email).toBeUndefined();
    expect(res.body.isAdmin).toBeUndefined();
    expect(res.body.walletBalance).toBeUndefined();
    expect(res.body.password).toBeUndefined();
  });
});

describe("marketplace buy", () => {
  test("you cannot buy your own listing", async () => {
    const seller = await makeUser({ walletBalance: 1000 });
    const listing = await makeListing(seller);
    const res = await request(app).post(`/marketplace/buy/${listing._id}`).set(...auth(seller));
    expect(res.status).toBe(400);
  });

  test("a buy transfers money + item and cannot be repeated", async () => {
    const seller = await makeUser({ walletBalance: 0 });
    const buyer = await makeUser({ walletBalance: 500 });
    const listing = await makeListing(seller, 100);

    const res = await request(app).post(`/marketplace/buy/${listing._id}`).set(...auth(buyer));
    expect(res.status).toBe(200);

    expect((await User.findById(buyer._id)).walletBalance).toBe(400);
    // seller gets the price minus the 5% market fee (burned)
    expect((await User.findById(seller._id)).walletBalance).toBe(95);
    const buyerInv = (await User.findById(buyer._id)).inventory;
    const bought = buyerInv.find((i) => i.uniqueId === listing.uniqueId);
    expect(bought).toBeDefined();
    // acquired now, so it sorts as newest (not the listing's createdAt)
    expect(Date.now() - new Date(bought.createdAt).getTime()).toBeLessThan(60000);

    const again = await request(app).post(`/marketplace/buy/${listing._id}`).set(...auth(buyer));
    expect(again.status).toBe(404);
  });

  test("two concurrent buyers cannot both win the same listing", async () => {
    const seller = await makeUser({ walletBalance: 0 });
    const b1 = await makeUser({ walletBalance: 500 });
    const b2 = await makeUser({ walletBalance: 500 });
    const listing = await makeListing(seller, 100);

    const [r1, r2] = await Promise.all([
      request(app).post(`/marketplace/buy/${listing._id}`).set(...auth(b1)),
      request(app).post(`/marketplace/buy/${listing._id}`).set(...auth(b2)),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([200, 404]);
    expect((await User.findById(seller._id)).walletBalance).toBe(95); // paid exactly once (minus 5% fee)
  });
});

describe("friends", () => {
  test("request then accept links both users", async () => {
    const a = await makeUser();
    const b = await makeUser();

    expect((await request(app).post(`/friends/request/${b._id}`).set(...auth(a))).status).toBe(200);
    expect((await request(app).post(`/friends/accept/${a._id}`).set(...auth(b))).status).toBe(200);

    const A = await User.findById(a._id);
    const B = await User.findById(b._id);
    expect(A.friends.map(String)).toContain(b._id.toString());
    expect(B.friends.map(String)).toContain(a._id.toString());
    expect(B.friendRequests.map(String)).not.toContain(a._id.toString());
  });

  test("cannot accept a request that was never sent", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const res = await request(app).post(`/friends/accept/${a._id}`).set(...auth(b));
    expect(res.status).toBe(400);
  });

  test("cannot friend yourself", async () => {
    const a = await makeUser();
    const res = await request(app).post(`/friends/request/${a._id}`).set(...auth(a));
    expect(res.status).toBe(400);
  });
});

describe("claimBonus", () => {
  test("can only be claimed once when fired concurrently", async () => {
    const u = await makeUser({ walletBalance: 0, bonusAmount: 200, nextBonus: new Date(Date.now() - 1000) });
    const [r1, r2] = await Promise.all([
      request(app).post(`/users/claimBonus`).set(...auth(u)),
      request(app).post(`/users/claimBonus`).set(...auth(u)),
    ]);
    expect([r1, r2].filter((r) => r.status === 200)).toHaveLength(1);
    expect((await User.findById(u._id)).walletBalance).toBe(200);
  });

  test("rejects bonus claim when walletBalance is at or above $1,500 liquidity rescue cap", async () => {
    const u = await makeUser({ walletBalance: 1500, bonusAmount: 200, nextBonus: new Date(Date.now() - 1000) });
    const res = await request(app).post(`/users/claimBonus`).set(...auth(u));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/under \$1,?500/i);
    expect((await User.findById(u._id)).walletBalance).toBe(1500);
  });
});

describe("openCase", () => {
  test("charges the price and adds the items", async () => {
    const item = await Item.create({ name: "Card", image: "c.png", rarity: "1" });
    const c = await Case.create({ title: "Box", image: "b.png", price: 50, items: [item._id] });
    const u = await makeUser({ walletBalance: 200, level: 1 });

    const res = await request(app).post(`/games/openCase/${c._id}`).set(...auth(u)).send({ quantity: 2 });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);

    const after = await User.findById(u._id);
    expect(after.walletBalance).toBe(100); // 200 - 2*50
    expect(after.inventory).toHaveLength(2);
  });

  test("a case you can't afford is rejected and nothing is charged", async () => {
    const item = await Item.create({ name: "Card", image: "c.png", rarity: "1" });
    const c = await Case.create({ title: "Box", image: "b.png", price: 500, items: [item._id] });
    const u = await makeUser({ walletBalance: 100 });

    const res = await request(app).post(`/games/openCase/${c._id}`).set(...auth(u)).send({ quantity: 1 });
    expect(res.status).toBe(400);
    expect((await User.findById(u._id)).walletBalance).toBe(100);
  });
});

describe("input guards", () => {
  test("GET /users/:id with a non-ObjectId returns 404, not a 500", async () => {
    const res = await request(app).get("/users/undefined");
    expect(res.status).toBe(404);
  });

  test("GET /users/inventory/:userId with a bad id returns 404, not a 500", async () => {
    const res = await request(app).get("/users/inventory/undefined");
    expect(res.status).toBe(404);
  });

  test("inventory search with regex-special characters doesn't error", async () => {
    const u = await makeUser();
    const res = await request(app).get(`/users/inventory/${u._id}?name=${encodeURIComponent("((")}`);
    expect(res.status).toBe(200);
  });

  test("login against a passwordless (Google) account returns 400, not a 500", async () => {
    const u = await makeUser({ password: undefined });
    const res = await request(app).post("/users/login").send({ email: u.email, password: "whatever" });
    expect(res.status).toBe(400);
  });
});

describe("HttpOnly cookie sessions & tokenVersion revocation", () => {
  const extractCookie = (res) => {
    const raw = (res.headers["set-cookie"] || []).find((c) => c.startsWith("crixus_session="));
    return raw ? raw.split(";")[0] : null;
  };

  test("register sets HttpOnly SameSite=Lax cookie without exposing token in JSON and authenticates /me", async () => {
    const s = uniqueSuffix().replace(/[^a-z0-9]/gi, "").slice(0, 10);
    const reg = await request(app)
      .post("/users/register")
      .send({ username: `Gladiador${s}`, email: `g${s}@example.com`, password: "secret123" });

    expect(reg.status).toBe(200);
    expect(reg.body.authenticated).toBe(true);
    expect(reg.body.token).toBeUndefined();

    const setCookieHeader = (reg.headers["set-cookie"] || []).find((c) =>
      c.startsWith("crixus_session=")
    );
    expect(setCookieHeader).toBeDefined();
    expect(setCookieHeader).toMatch(/HttpOnly/i);
    expect(setCookieHeader).toMatch(/SameSite=Lax/i);

    const cookie = extractCookie(reg);
    const meRes = await request(app).get("/users/me").set("Cookie", cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.username).toBe(`Gladiador${s}`);
  });

  test("logout increments tokenVersion and immediately revokes previously issued cookie", async () => {
    const s = uniqueSuffix().replace(/[^a-z0-9]/gi, "").slice(0, 10);
    const reg = await request(app)
      .post("/users/register")
      .send({ username: `Revoke${s}`, email: `r${s}@example.com`, password: "secret123" });
    const cookie = extractCookie(reg);

    // Valid before logout
    expect((await request(app).get("/users/me").set("Cookie", cookie)).status).toBe(200);

    // Logout clears cookie and increments tokenVersion
    const out = await request(app).post("/users/logout").set("Cookie", cookie);
    expect(out.status).toBe(200);

    // Replaying the captured cookie is immediately rejected with 401
    const replay = await request(app).get("/users/me").set("Cookie", cookie);
    expect(replay.status).toBe(401);
  });

  test("change-password revokes old sessions immediately while issuing a fresh valid cookie", async () => {
    const s = uniqueSuffix().replace(/[^a-z0-9]/gi, "").slice(0, 10);
    const reg = await request(app)
      .post("/users/register")
      .send({ username: `Pass${s}`, email: `p${s}@example.com`, password: "oldpassword" });
    const oldCookie = extractCookie(reg);

    const ch = await request(app)
      .post("/users/change-password")
      .set("Cookie", oldCookie)
      .send({ currentPassword: "oldpassword", newPassword: "newpassword99" });
    expect(ch.status).toBe(200);

    const newCookie = extractCookie(ch);
    expect(newCookie).toBeTruthy();

    // Old session cookie is immediately invalidated
    expect((await request(app).get("/users/me").set("Cookie", oldCookie)).status).toBe(401);
    // New session cookie works right away
    expect((await request(app).get("/users/me").set("Cookie", newCookie)).status).toBe(200);
  });

  test("POST /users/session/migrate exchanges a legacy Bearer token for an HttpOnly cookie", async () => {
    const u = await makeUser();
    const res = await request(app).post("/users/session/migrate").set(...auth(u));
    expect(res.status).toBe(200);
    expect(res.body.migrated).toBe(true);
    const cookie = extractCookie(res);
    expect(cookie).toBeTruthy();
    expect((await request(app).get("/users/me").set("Cookie", cookie)).status).toBe(200);
  });
});

describe("friend request rate limiter", () => {
  test("POST /friends/request/:id enforces per-user rate limit (429 after 20 attempts)", async () => {
    const sender = await makeUser();
    const otherSender = await makeUser();
    const target = await makeUser();

    for (let i = 0; i < 20; i++) {
      const r = await request(app).post(`/friends/request/${target._id}`).set(...auth(sender));
      expect([200, 400]).toContain(r.status);
    }

    const blocked = await request(app).post(`/friends/request/${target._id}`).set(...auth(sender));
    expect(blocked.status).toBe(429);

    // A different authenticated user is NOT blocked by sender's quota
    const otherRes = await request(app)
      .post(`/friends/request/${target._id}`)
      .set(...auth(otherSender));
    expect(otherRes.status).toBe(200);
  });
});

describe("private transferAlias on profile", () => {
  test("owner can save, read via /me, and clear transferAlias while public GET /users/:id never leaks it", async () => {
    const u = await makeUser();

    const save = await request(app)
      .put("/users/transferAlias")
      .set(...auth(u))
      .send({ alias: "  gladiador.crixus.mp  " });
    expect(save.status).toBe(200);
    expect(save.body.transferAlias).toBe("gladiador.crixus.mp");

    // Private /users/me includes the alias for the authenticated owner
    const meRes = await request(app).get("/users/me").set(...auth(u));
    expect(meRes.status).toBe(200);
    expect(meRes.body.transferAlias).toBe("gladiador.crixus.mp");

    // Public profile NEVER exposes transferAlias
    const pubRes = await request(app).get(`/users/${u._id}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.transferAlias).toBeUndefined();

    // Clearing alias with empty string works
    const cleared = await request(app)
      .put("/users/transferAlias")
      .set(...auth(u))
      .send({ alias: "" });
    expect(cleared.status).toBe(200);
    expect(cleared.body.transferAlias).toBe("");
  });

  test("rejects malformed or invalid transferAlias values with 400", async () => {
    const u = await makeUser();
    for (const bad of ["abc", "alias con espacios", "alias$invalido", "a".repeat(31), 123456]) {
      const res = await request(app)
        .put("/users/transferAlias")
        .set(...auth(u))
        .send({ alias: bad });
      expect(res.status).toBe(400);
    }
  });
});

describe("Balloon (Globo Imperial) API flow", () => {
  test("start deducts bet, hides popAt/serverSeed, blocks 0-pump cashout, and resolves cleanly", async () => {
    const u = await makeUser({ walletBalance: 500 });

    // Start game
    const startRes = await request(app)
      .post("/games/balloon/start")
      .set(...auth(u))
      .send({ betAmount: 100, mode: "bronze" });
    expect(startRes.status).toBe(200);
    expect(startRes.body.game.bet).toBe(100);
    expect(startRes.body.game.currentPump).toBe(0);
    expect(startRes.body.game.popAt).toBeUndefined();
    expect(startRes.body.game.serverSeed).toBeUndefined();
    expect(startRes.body.walletBalance).toBe(400);

    // Cashout before first pump is rejected
    const earlyCashout = await request(app).post("/games/balloon/cashout").set(...auth(u));
    expect(earlyCashout.status).toBe(400);

    // Pump once: either inflates (and then can cash out) or pops cleanly
    const pumpRes = await request(app).post("/games/balloon/pump").set(...auth(u));
    expect(pumpRes.status).toBe(200);
    expect(["inflated", "popped", "victory"]).toContain(pumpRes.body.result);

    if (pumpRes.body.result === "inflated") {
      expect(pumpRes.body.game.currentPump).toBe(1);
      const outRes = await request(app).post("/games/balloon/cashout").set(...auth(u));
      expect(outRes.status).toBe(200);
      expect(outRes.body.result).toBe("cashout");
      expect(outRes.body.payout).toBeGreaterThan(100);
      expect(outRes.body.serverSeed).toBeTruthy();
      expect(outRes.body.popAt).toBeGreaterThanOrEqual(2);
    } else {
      expect(pumpRes.body.serverSeed).toBeTruthy();
      expect(pumpRes.body.popAt).toBe(1);
    }

    // Active game should now be null
    const activeRes = await request(app).get("/games/balloon/active").set(...auth(u));
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.game).toBeNull();
  });
});

describe("Security hardening regressions", () => {
  test("POST /users/logout ignores already-revoked tokens so replaying old JWTs cannot DoS active sessions", async () => {
    const u = await makeUser({ tokenVersion: 2 });
    const oldRevokedToken = tokenFor({ _id: u._id, tokenVersion: 0 });
    const currentToken = tokenFor({ _id: u._id, tokenVersion: 2 });

    // Replaying an old revoked token must NOT increment tokenVersion
    const replayLogout = await request(app)
      .post("/users/logout")
      .set("Authorization", `Bearer ${oldRevokedToken}`);
    expect(replayLogout.status).toBe(200);

    // Current session must remain valid
    const stillValid = await request(app)
      .get("/users/me")
      .set("Authorization", `Bearer ${currentToken}`);
    expect(stillValid.status).toBe(200);
    expect((await User.findById(u._id)).tokenVersion).toBe(2);

    // Legitimate logout with the current token DOES revoke it
    const realLogout = await request(app)
      .post("/users/logout")
      .set("Authorization", `Bearer ${currentToken}`);
    expect(realLogout.status).toBe(200);
    expect((await User.findById(u._id)).tokenVersion).toBe(3);

    const revokedNow = await request(app)
      .get("/users/me")
      .set("Authorization", `Bearer ${currentToken}`);
    expect(revokedNow.status).toBe(401);
  });

  test("POST /users/login returns identical generic error for unknown email and wrong password", async () => {
    const u = await makeUser();
    const resUnknown = await request(app)
      .post("/users/login")
      .send({ email: "nobody-here@example.com", password: "wrongpassword" });
    const resWrongPass = await request(app)
      .post("/users/login")
      .send({ email: u.email, password: "wrongpassword" });

    expect(resUnknown.status).toBe(400);
    expect(resWrongPass.status).toBe(400);
    expect(resUnknown.body.message).toBe("Invalid credentials");
    expect(resWrongPass.body.message).toBe("Invalid credentials");
  });

  test("GET /users/:id does not expose nextBonus", async () => {
    const u = await makeUser();
    const res = await request(app).get(`/users/${u._id}`);
    expect(res.status).toBe(200);
    expect(res.body.nextBonus).toBeUndefined();
  });
});
