"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");

const modulePromise = import(
  "../../../Frontend/js/integration/harimaga-client.mjs"
);

function fixture() {
  const events = [];
  const apps = [];
  const auth = {currentUser: null};
  const functions = {};

  const control = {
    context: {
      authenticated: true,
      uid: "synthetic-citizen",
      role: "citizen",
      departmentId: null
    },
    callError: null,
    logoutError: null,
    response: {prototype: true},
    pending: null
  };

  const persistence = Symbol("memory");

  const appSdk = {
    getApps: () => apps,
    initializeApp(config, name) {
      events.push(["app", config, name]);

      const app = {name, options: config};
      apps.push(app);

      return app;
    }
  };

  const authSdk = {
    inMemoryPersistence: persistence,

    initializeAuth(app, options) {
      events.push(["auth", app.name, options]);
      return auth;
    },

    connectAuthEmulator(instance, url) {
      assert.equal(instance, auth);
      events.push(["auth-emulator", url]);
    },

    async signInWithEmailAndPassword(instance) {
      assert.equal(instance, auth);

      auth.currentUser = {
        uid: "synthetic-citizen"
      };

      return {user: auth.currentUser};
    },

    async signOut() {
      if (control.logoutError) {
        throw control.logoutError;
      }

      auth.currentUser = null;
    }
  };

  const functionsSdk = {
    getFunctions(app, region) {
      events.push(["functions", app.name, region]);
      return functions;
    },

    connectFunctionsEmulator(instance, host, port) {
      assert.equal(instance, functions);
      events.push(["functions-emulator", host, port]);
    },

    httpsCallable(instance, endpoint, options) {
      assert.equal(instance, functions);
      assert.equal(options.timeout, 60000);

      return async data => {
        events.push(["call", endpoint, data]);

        if (endpoint === "getAccessContext") {
          return {data: control.context};
        }

        if (control.callError) {
          throw control.callError;
        }

        if (control.pending) {
          return control.pending;
        }

        return {data: control.response};
      };
    }
  };

  return {
    auth,
    events,
    control,
    persistence,
    options: {
      appSdk,
      authSdk,
      functionsSdk,
      origin: "http://127.0.0.1:8000"
    }
  };
}

async function makeClient() {
  const {createHarimagaClient} = await modulePromise;
  const f = fixture();

  return {
    ...f,
    client: createHarimagaClient(f.options)
  };
}

const login = client => client.signIn(
  "synthetic@example.com",
  "synthetic-test-password"
);

// 01

test("nonlocal and malformed origins are rejected", async () => {
  const {createHarimagaClient} = await modulePromise;

  for (const origin of [
    "https://example.com",
    "http://localhost.example.com",
    "http://192.168.1.20",
    "file://",
    "http://localhost:8000/path",
    "https://localhost:8000",
    "null"
  ]) {
    const f = fixture();

    assert.throws(
      () => createHarimagaClient({...f.options, origin}),
      {code: "client/environment-denied"}
    );

    assert.equal(f.events.length, 0);
  }
});

// 02

test("SDK connects to local emulators with memory persistence",
  async () => {
    const f = await makeClient();

    assert.equal(f.events[0][1].projectId, "demo-harimaga-ai");

    assert.equal(
      f.events[1][2].persistence,
      f.persistence
    );

    assert.deepEqual(
      f.events[2],
      ["auth-emulator", "http://127.0.0.1:9099"]
    );

    assert.equal(f.events[3][2], "asia-south1");

    assert.deepEqual(
      f.events[4],
      ["functions-emulator", "127.0.0.1", 5001]
    );

    assert.equal(f.client.getSession(), null);
    assert.ok(Object.isFrozen(f.client));
  }
);

// 03

test("duplicate integration client initialization is denied",
  async () => {
    const {createHarimagaClient} = await modulePromise;
    const f = await makeClient();

    assert.throws(
      () => createHarimagaClient(f.options),
      {code: "client/already-initialized"}
    );
  }
);

// 04

test("login accepts the server-verified access context",
  async () => {
    const f = await makeClient();

    f.control.context = {
      authenticated: true,
      uid: "synthetic-citizen",
      role: "officer",
      departmentId: "department_immigration_emigration"
    };

    const session = await login(f.client);

    assert.deepEqual(session, f.control.context);
    assert.ok(Object.isFrozen(session));
    assert.equal(f.client.getSession(), session);

    assert.deepEqual(
      f.events.at(-1),
      ["call", "getAccessContext", {}]
    );
  }
);

// 05

test("invalid account context fails closed and signs out",
  async () => {
    for (const invalid of [
      {authenticated: true, uid: "other"},
      {
        authenticated: true,
        uid: "synthetic-citizen",
        role: "officer",
        departmentId: null
      },
      {
        authenticated: true,
        uid: "synthetic-citizen",
        role: "citizen",
        departmentId: "unexpected"
      }
    ]) {
      const f = await makeClient();

      f.control.context = invalid;

      await assert.rejects(
        login(f.client),
        {code: "client/invalid-context"}
      );

      assert.equal(f.client.getSession(), null);
      assert.equal(f.auth.currentUser, null);
    }
  }
);

// 06

test("anonymous sessions and unknown endpoints are blocked",
  async () => {
    const f = await makeClient();

    await assert.rejects(
      f.client.call("listMyApplications"),
      {code: "client/unauthenticated"}
    );

    await login(f.client);

    const count = f.events.length;

    for (const endpoint of [
      "https://example.com",
      "../unknown",
      "constructor",
      "__proto__"
    ]) {
      await assert.rejects(
        f.client.call(endpoint),
        {code: "client/endpoint-denied"}
      );
    }

    assert.equal(f.events.length, count);
  }
);

// 07

test("authorized calls preserve payloads and sanitize errors",
  async () => {
    const f = await makeClient();

    await login(f.client);

    const request = {limit: 10, cursor: null};

    assert.deepEqual(
      await f.client.call("listMyApplications", request),
      {prototype: true}
    );

    assert.deepEqual(
      f.events.at(-1),
      ["call", "listMyApplications", request]
    );

    f.control.callError = Object.assign(
      new Error("SYNTHETIC PRIVATE SERVER DETAIL"),
      {code: "functions/permission-denied"}
    );

    await assert.rejects(
      f.client.call("listMyApplications", request),
      error => {
        assert.equal(
          error.code,
          "functions/permission-denied"
        );

        assert.equal(
          error.message.includes("PRIVATE SERVER DETAIL"),
          false
        );

        return true;
      }
    );
  }
);

// 08

test("logout invalidates an in-flight application response",
  async () => {
    const f = await makeClient();

    await login(f.client);

    let resolve;

    f.control.pending = new Promise(done => {
      resolve = done;
    });

    const pending = f.client.call("listMyApplications");

    const rejected = assert.rejects(
      pending,
      {code: "client/session-changed"}
    );

    await f.client.signOut();

    assert.equal(f.client.getSession(), null);

    resolve({data: {items: ["synthetic"]}});

    await rejected;
  }
);

// 09

test("failed SDK logout still locks the integration client",
  async () => {
    const f = await makeClient();

    await login(f.client);

    f.control.logoutError = Object.assign(
      new Error("Private SDK detail"),
      {code: "auth/network-request-failed"}
    );

    await assert.rejects(
      f.client.signOut(),
      {code: "auth/network-request-failed"}
    );

    assert.equal(f.client.getSession(), null);

    await assert.rejects(
      f.client.call("listMyApplications"),
      {code: "client/unauthenticated"}
    );
  }
);
