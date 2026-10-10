import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clearOtherUsersData, keysToClear, userKey } from "./user-storage";

function storageWith(keys: string[]) {
  const data = new Set(keys);
  return {
    data,
    getAllKeys: async () => [...data],
    multiRemove: async (remove: readonly string[]) => {
      for (const k of remove) data.delete(k);
    },
  };
}

const A = "user_2aAAA";
const B = "user_2bBBB";
const everything = [
  userKey(A, "query-cache"),
  userKey(A, "queue"),
  userKey(A, "active-pet"),
  userKey(B, "query-cache"),
  userKey(B, "queue"),
  // The app's own settings stay: they aren't anyone's pets.
  "petto-appearance",
  "petto-language",
];

describe("clearing an owner's data", () => {
  it("removes every owner's cache, queue and selected pet on sign-out", async () => {
    const storage = storageWith(everything);
    await clearOtherUsersData(storage, null);
    assert.deepEqual([...storage.data], ["petto-appearance", "petto-language"]);
  });

  it("keeps only the signed-in owner's data after an account switch", async () => {
    const storage = storageWith(everything);
    await clearOtherUsersData(storage, B);
    assert.deepEqual([...storage.data], [
      userKey(B, "query-cache"),
      userKey(B, "queue"),
      "petto-appearance",
      "petto-language",
    ]);
  });

  it("doesn't take one owner's id as the start of another's", () => {
    assert.deepEqual(keysToClear([userKey("user_1", "queue"), userKey("user_12", "queue")], "user_1"), [
      userKey("user_12", "queue"),
    ]);
  });
});
