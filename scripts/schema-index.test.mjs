import assert from "node:assert/strict";
import test from "node:test";

import { buildSchemaIndex } from "./generate-schema-index.mjs";

const FIXTURE = `// MODULE 01: Identity
enum Status {
  ACTIVE
  DISABLED @map("disabled")
}

model User {
  id       String @id @default(uuid())
  email    String @unique
  posts    Post[] @relation("UserPosts")
  status   Status

  @@unique([email, status], name: "user_email_status")
}

model Post {
  id     String @id
  userId String
  user   User @relation("UserPosts", fields: [userId], references: [id], onDelete: Cascade)
}
`;

test("extracts models, fields, enums, relations, constraints, and line ranges", () => {
  const index = buildSchemaIndex(FIXTURE, {
    schemaPath: "fixture/schema.prisma",
    schemaSha256: "fixture-hash",
  });
  assert.equal(index.models.length, 2);
  assert.equal(index.enums.length, 1);
  assert.deepEqual(
    index.enums[0].values.map((value) => value.name),
    ["ACTIVE", "DISABLED"],
  );

  const user = index.models.find((model) => model.name === "User");
  assert.ok(user);
  assert.equal(user.source.start, 7);
  assert.equal(user.fields.find((field) => field.name === "posts").isList, true);
  assert.equal(user.relationships[0].targetModel, "Post");
  assert.equal(user.relationships[0].relationName, "UserPosts");
  assert.deepEqual(user.uniqueConstraints.at(-1).fields, ["email", "status"]);

  const post = index.models.find((model) => model.name === "Post");
  assert.deepEqual(post.relationships[0].fields, ["userId"]);
  assert.deepEqual(post.relationships[0].references, ["id"]);
  assert.equal(post.relationships[0].onDelete, "Cascade");
  assert.equal(index.modelIndex.User.fieldCount, 4);
});
