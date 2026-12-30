import assert from "node:assert/strict";
import { fixturePost } from "./runtime-fixture.mjs";

export const cover = "https://covers.invalid/public.svg";
export const broken = "https://covers.invalid/broken.svg";
export const excluded =
  /withdrawn-post|withdrawn\.svg|unsafe\.svg|Full native body/;

export const visible = [
  fixturePost("illustrated", {
    title:
      "A long title that wraps across several lines in a narrow writing list",
    cover_image: cover,
    post_date: "2025-05-01T00:00:00Z",
  }),
  fixturePost("no-illustration", { post_date: "2025-04-01T00:00:00Z" }),
  fixturePost("failed-download", {
    cover_image: broken,
    post_date: "2025-03-01T00:00:00Z",
  }),
  fixturePost("invalid-protocol", {
    cover_image: "file:///unsafe.svg",
    post_date: "2025-02-01T00:00:00Z",
  }),
];

const withdrawn = fixturePost("withdrawn-post", {
  cover_image: "https://covers.invalid/withdrawn.svg",
});

// Reuse the local handler after the parity sweep. Prime a real public copy
// before the archive revokes it, then expire the five-minute fresh window.
export async function prepareCovers(server) {
  server.state.posts = [...visible, withdrawn];
  server.advance(3_600_001);
  const response = await server.fetch("/prism/content.json");
  const { writing } = await response.json();
  assert.equal(
    writing.posts.find((post) => post.slug === withdrawn.slug)?.cover,
    withdrawn.cover_image,
  );
  server.state.posts = [...visible, { ...withdrawn, audience: "only_paid" }];
  server.advance(300_001);
}

export function assertCoverIndex(writing) {
  assert.equal(writing.status, "available");
  assert.equal(writing.entry, undefined);
  assert.deepEqual(
    writing.posts.map(({ slug, cover }) => [slug, cover]),
    [
      ["illustrated", cover],
      ["no-illustration", undefined],
      ["failed-download", broken],
      ["invalid-protocol", undefined],
    ],
  );
  assert.doesNotMatch(JSON.stringify(writing), excluded);
}
