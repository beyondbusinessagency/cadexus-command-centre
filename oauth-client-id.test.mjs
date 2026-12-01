/**
 * Guards PUT /api/data against OAuth/MCP tokens that consent calls read-only.
 *
 * Run: node --test oauth-client-id.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { oauthClientId } from "./api/data.js";

function fakeJwt(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `hdr.${body}.sig`;
}

test("first-party session tokens without client_id are allowed to write", () => {
  assert.equal(oauthClientId(fakeJwt({ sub: "user-1", role: "authenticated", email: "a@b.co" })), "");
});

test("OAuth / MCP tokens with client_id are detected", () => {
  assert.equal(oauthClientId(fakeJwt({ sub: "user-1", client_id: "mcp-agent-1", role: "authenticated" })), "mcp-agent-1");
});

test("malformed tokens do not look like OAuth clients", () => {
  assert.equal(oauthClientId(""), "");
  assert.equal(oauthClientId("not-a-jwt"), "");
  assert.equal(oauthClientId("a.b"), "");
});
