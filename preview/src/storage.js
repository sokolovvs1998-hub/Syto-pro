(function (root) {
  "use strict";
  const sources = ["syto-pro-preview-v2", "syto-pro-v1"];
  const format = "syto-pro-backup-v3";

  function legacySnapshot(storage, valid, migrate, blank) {
    for (const key of sources) {
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const parsed = JSON.parse(raw);
      const value = key === sources[0] ? parsed : migrate(parsed);
      if (!valid(value)) throw new Error("Invalid legacy snapshot");
      return value;
    }
    return blank();
  }

  function open(factory) {
    return new Promise((resolve, reject) => {
      const request = factory.open("syto-pro-v03", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("snapshots");
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Database upgrade blocked"));
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
    });
  }

  function access(db, write, operation) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction("snapshots", write ? "readwrite" : "readonly");
      const store = tx.objectStore("snapshots");
      let result, failure;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () =>
        reject(failure || tx.error || new Error("Transaction aborted"));
      const request = store.get("current");
      request.onsuccess = () => {
        try {
          result = operation(request.result, store);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  }

  function read(db, key = "current") {
    return access(
      db,
      false,
      (current) => current && (key === "current" ? current : current.previous),
    );
  }

  function initialize(db, loadLegacy) {
    return access(db, true, (current, store) => {
      if (current) return current;
      const first = { schema: 3, revision: 1, data: loadLegacy() };
      store.add(first, "current");
      return first;
    });
  }

  function put(db, expectedRevision, data, keepPrevious = false) {
    return access(db, true, (current, store) => {
      if ((current?.revision ?? 0) !== expectedRevision) {
        const error = new Error("Concurrent edit");
        error.name = "RevisionConflict";
        throw error;
      }
      const next = {
        schema: 3,
        revision: expectedRevision + 1,
        data,
        previous: keepPrevious ? current?.data : current?.previous,
      };
      store.put(next, "current");
      return next;
    });
  }

  function eraseHealth(db, expectedRevision, provider) {
    return access(db, true, (current, store) => {
      if (!current || current.revision !== expectedRevision) {
        const error = new Error("Concurrent edit");
        error.name = "RevisionConflict";
        throw error;
      }
      const next = structuredClone(current);
      for (const data of [next.data, next.previous])
        if (data?.healthData) root.SytoHealthData.removeProvider(data, provider);
      next.revision++;
      store.put(next, "current");
      return next;
    });
  }

  async function checksum(payload) {
    const bytes = new TextEncoder().encode(payload);
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  }

  async function encode(data) {
    const payload = JSON.stringify(data);
    return JSON.stringify({ format, sha256: await checksum(payload), payload });
  }

  async function decode(text, valid, migrate) {
    let candidate = JSON.parse(text);
    if (candidate && typeof candidate==="object" && Object.hasOwn(candidate,"format")) {
      if(candidate.format!==format)throw new Error("Unsupported backup format");
      if (
        typeof candidate.payload !== "string" ||
        typeof candidate.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(candidate.sha256) ||
        (await checksum(candidate.payload)) !== candidate.sha256
      ) {
        throw new Error("Invalid checksum");
      }
      candidate = JSON.parse(candidate.payload);
      if(!valid(candidate))throw new Error("Invalid backup: version 3 schema");
      return candidate;
    }
    if (valid(candidate)) return candidate;
    const extensions = [
      "nutritionPlan",
      "foodPhotos",
      "person",
      "goalHistory",
      "supps",
      "templates",
      "favorites",
      "recipes",
      "workoutTemplates",
      "athlete",
      "wellbeing",
      "measurements",
      "completedDays",
      "dayPlans",
      "recommendations",
      "healthData",
    ];
    if (
      !candidate ||
      typeof candidate !== "object" ||
      extensions.some((key) => Object.hasOwn(candidate, key))
    ) {
      throw new Error("Invalid backup");
    }
    const migrated = migrate(candidate);
    if (!valid(migrated)) throw new Error("Invalid migration");
    return migrated;
  }

  root.SytoStorage = {
    sources,
    legacySnapshot,
    open,
    initialize,
    read,
    put,
    eraseHealth,
    encode,
    decode,
  };
})(globalThis);
