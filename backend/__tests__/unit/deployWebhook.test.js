jest.mock("child_process", () => ({
  spawn: jest.fn(() => ({ unref: jest.fn() })),
}));

const crypto = require("crypto");
const { spawn } = require("child_process");

const SECRET = "test-deploy-secret";
process.env.DEPLOY_WEBHOOK_SECRET = SECRET;
const { githubDeployHandler, _resetState } = require("../../deployWebhook");

const sign = (body) => "sha256=" + crypto.createHmac("sha256", SECRET).update(body).digest("hex");

const mockRes = () => ({
  statusCode: 0,
  body: undefined,
  status(c) { this.statusCode = c; return this; },
  send(b) { this.body = b; return this; },
});

beforeEach(() => {
  jest.clearAllMocks();
  _resetState();
});

describe("github deploy webhook", () => {
  test("rejects non-Buffer bodies safely", () => {
    const res = mockRes();
    githubDeployHandler({ headers: { "x-github-event": "push" }, body: { ref: "refs/heads/main" } }, res);
    expect(res.statusCode).toBe(400);
    expect(spawn).not.toHaveBeenCalled();
  });

  test("rejects a missing signature", () => {
    const body = Buffer.from(JSON.stringify({ ref: "refs/heads/main" }));
    const res = mockRes();
    githubDeployHandler({ headers: { "x-github-event": "push" }, body }, res);
    expect(res.statusCode).toBe(401);
    expect(spawn).not.toHaveBeenCalled();
  });

  test("rejects a wrong signature", () => {
    const body = Buffer.from(JSON.stringify({ ref: "refs/heads/main" }));
    const res = mockRes();
    githubDeployHandler({ headers: { "x-hub-signature-256": "sha256=deadbeef", "x-github-event": "push" }, body }, res);
    expect(res.statusCode).toBe(401);
    expect(spawn).not.toHaveBeenCalled();
  });

  test("answers a ping", () => {
    const body = Buffer.from(JSON.stringify({ zen: "hello" }));
    const res = mockRes();
    githubDeployHandler({ headers: { "x-hub-signature-256": sign(body), "x-github-event": "ping" }, body }, res);
    expect(res.statusCode).toBe(200);
    expect(spawn).not.toHaveBeenCalled();
  });

  test("ignores pushes to other branches", () => {
    const body = Buffer.from(JSON.stringify({ ref: "refs/heads/dev" }));
    const res = mockRes();
    githubDeployHandler({ headers: { "x-hub-signature-256": sign(body), "x-github-event": "push" }, body }, res);
    expect(res.statusCode).toBe(202);
    expect(res.body).toBe("ignored");
    expect(spawn).not.toHaveBeenCalled();
  });

  test("deploys via spawn without shell on a valid push to main", () => {
    const body = Buffer.from(JSON.stringify({ ref: "refs/heads/main" }));
    const res = mockRes();
    githubDeployHandler(
      {
        headers: {
          "x-hub-signature-256": sign(body),
          "x-github-event": "push",
          "x-github-delivery": "delivery-1",
        },
        body,
      },
      res
    );
    expect(res.statusCode).toBe(202);
    expect(res.body).toBe("deploying");
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(spawn.mock.calls[0][0]).toBe("setsid");
  });

  test("blocks replayed X-GitHub-Delivery ids", () => {
    const body = Buffer.from(JSON.stringify({ ref: "refs/heads/main" }));
    const headers = {
      "x-hub-signature-256": sign(body),
      "x-github-event": "push",
      "x-github-delivery": "delivery-replay-1",
    };
    const r1 = mockRes();
    const r2 = mockRes();
    githubDeployHandler({ headers, body }, r1);
    githubDeployHandler({ headers, body }, r2);
    expect(r1.statusCode).toBe(202);
    expect(r2.statusCode).toBe(200);
    expect(r2.body).toBe("duplicate delivery ignored");
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  test("enforces deploy cooldown to prevent concurrent overlapping deploys", () => {
    const body = Buffer.from(JSON.stringify({ ref: "refs/heads/main" }));
    const r1 = mockRes();
    const r2 = mockRes();
    githubDeployHandler(
      { headers: { "x-hub-signature-256": sign(body), "x-github-event": "push", "x-github-delivery": "d-1" }, body },
      r1
    );
    githubDeployHandler(
      { headers: { "x-hub-signature-256": sign(body), "x-github-event": "push", "x-github-delivery": "d-2" }, body },
      r2
    );
    expect(r1.body).toBe("deploying");
    expect(r2.body).toBe("deploy already in progress");
    expect(spawn).toHaveBeenCalledTimes(1);
  });
});
