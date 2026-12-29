import assert from "node:assert/strict";
import test from "node:test";

import { parseAndInferCsv, sanitizeIdentifier } from "@/lib/csv-import";
import {
  decryptExternalConfig,
  encryptExternalConfig,
  isPrivateOrReservedIp,
  validateExternalPostgresUrl,
} from "@/lib/external-db";
import { validateSqlQuery } from "@/lib/security";

test("parseAndInferCsv infers types, handles quotes/escapes, and sanitizes duplicate headers", () => {
  const csv = [
    '\uFEFFItem Name,Price,Price,Qty,Active,Released At',
    '"Widget, ""Pro""",19.99,20.5,3,true,2026-01-15',
    'Gadget,5.0,6.0,10,false,2026-02-20',
    'Thing,,7.5,NA,yes,',
  ].join("\r\n");

  const parsed = parseAndInferCsv(csv);
  assert.deepEqual(parsed.columns, [
    "item_name",
    "price",
    "price_2",
    "qty",
    "active",
    "released_at",
  ]);
  assert.deepEqual(
    parsed.fields.map((f) => f.sqlType),
    ["TEXT", "DOUBLE PRECISION", "DOUBLE PRECISION", "INTEGER", "BOOLEAN", "DATE"],
  );
  assert.equal(parsed.rows[0][0], 'Widget, "Pro"');
  assert.equal(parsed.rows[2][1], null);
  assert.equal(parsed.rows[2][3], null);
  assert.equal(parsed.rows[2][4], true);
});

test("parseAndInferCsv rejects unclosed quotes, mismatched columns, and semicolon files", () => {
  assert.throws(() => parseAndInferCsv('a,b\n"unclosed,1'), /row 2/);
  assert.throws(() => parseAndInferCsv("a,b\n"), /at least one data row/);
  assert.throws(() => parseAndInferCsv("a,b\n1,2,3"), /Row 2 has 3 columns, expected 2/);
  assert.throws(() => parseAndInferCsv("a;b\n1;2"), /semicolon-separated/);
  assert.throws(() => parseAndInferCsv("a\tb\n1\t2"), /tab-separated/);
  assert.equal(sanitizeIdentifier("123 Total $", "col"), "c_123_total");
});

test("parseAndInferCsv preserves leading zeros in IDs and keeps 'None' in TEXT columns", () => {
  const csv = ["zip,note", "02138,None", "00701,Allergy free"].join("\n");
  const parsed = parseAndInferCsv(csv);
  assert.deepEqual(
    parsed.fields.map((f) => f.sqlType),
    ["TEXT", "TEXT"],
  );
  assert.equal(parsed.rows[0][0], "02138");
  assert.equal(parsed.rows[0][1], "None");
});

test("AES-256-GCM external DB config cookie round-trips and rejects tampering", () => {
  const config = {
    url: "postgresql://reader:secret@db.example.com:5432/analytics",
    label: "analytics (db.example.com)",
    allowWrites: false,
    ssl: true,
    sslRejectUnauthorized: true,
  };
  const token = encryptExternalConfig(config);
  assert.deepEqual(decryptExternalConfig(token), config);
  assert.equal(token.includes("secret"), false);
  const tampered = `${token.slice(0, -2)}aa`;
  assert.equal(decryptExternalConfig(tampered), null);
  assert.equal(decryptExternalConfig("invalid"), null);
});

test("SSRF guard blocks private, loopback, link-local, metadata, and IPv6 internal IPs", () => {
  for (const ip of [
    "127.0.0.1",
    "10.0.0.5",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.10",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fc00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPrivateOrReservedIp(ip), true, `Expected blocked IP: ${ip}`);
  }
  for (const ip of ["8.8.8.8", "1.1.1.1", "34.120.1.5"]) {
    assert.equal(isPrivateOrReservedIp(ip), false, `Expected public IP allowed: ${ip}`);
  }
});

test("validateExternalPostgresUrl rejects invalid schemes and internal hosts", async () => {
  await assert.rejects(() => validateExternalPostgresUrl("mysql://u:p@example.com/db"));
  await assert.rejects(() => validateExternalPostgresUrl("http://169.254.169.254/latest/meta-data/"));
  await assert.rejects(() => validateExternalPostgresUrl("postgresql://u:p@localhost:5432/echodb"));
  await assert.rejects(() => validateExternalPostgresUrl("postgresql://u:p@169.254.169.254:5432/db"));
  await assert.rejects(() => validateExternalPostgresUrl("postgresql://u:p@10.0.0.2:5432/db"));
});

test("validateSqlQuery enforces multi-table allowlist for external DBs while allowing JOINs and CTEs", () => {
  const allowed = ["orders", "customers"];
  assert.equal(
    validateSqlQuery(
      "WITH recent AS (SELECT * FROM orders) SELECT c.name, COUNT(*) FROM recent r JOIN customers c ON c.id = r.customer_id GROUP BY 1",
      allowed,
      { allowWrites: false, enforceAllowlist: true },
    ).ok,
    true,
  );
  assert.equal(
    validateSqlQuery("SELECT * FROM secrets", allowed, {
      allowWrites: false,
      enforceAllowlist: true,
    }).ok,
    false,
  );
  assert.equal(
    validateSqlQuery("SELECT * FROM orders, secrets", allowed, {
      allowWrites: false,
      enforceAllowlist: true,
    }).ok,
    false,
  );
  assert.equal(
    validateSqlQuery("SELECT * FROM orders, generate_series(1, 5) AS n, secrets", allowed, {
      allowWrites: false,
      enforceAllowlist: true,
    }).ok,
    false,
  );
  assert.equal(
    validateSqlQuery("SELECT * FROM orders o, customers c WHERE o.id = c.id", allowed, {
      allowWrites: false,
      enforceAllowlist: true,
    }).ok,
    true,
  );
  assert.equal(
    validateSqlQuery("SELECT * FROM csv_other_123", "csv_mine_456", {
      allowWrites: false,
    }).ok,
    false,
  );
});
