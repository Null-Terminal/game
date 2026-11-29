import { promiseStore, requestPromise, transactionPromise } from "#lib/storage/promises";
import { Destroyable } from "#lib/destroyable";

import type { Storage } from "#lib/storage/types";

export type { Storage } from "#lib/storage/types";

export class IndexedDBStorage<S extends string> extends Destroyable implements Storage<S> {
  readonly #dbName: string;
  readonly #dbVersion: number;
  readonly #storeNames: readonly S[];

  #dbPromise: Promise<IDBDatabase> | null = null;

  constructor(databaseName: string, version: number, stores: readonly S[]) {
    super();

    this.#dbName = databaseName;
    this.#dbVersion = version;
    this.#storeNames = stores;

    this.onDestroy(() => {
      const pending = this.#dbPromise;
      this.#dbPromise = null;

      if (pending != null) {
        void pending.then((database) => database.close(), () => {});
      }
    });
  }

  async get<T>(store: S, key: IDBValidKey): Promise<T | undefined> {
    const database = await this.#getDatabase();
    return promiseStore(database.transaction(store, "readonly").objectStore(store)).get<T>(key);
  }

  async put(store: S, key: IDBValidKey, value: unknown): Promise<void> {
    const database = await this.#getDatabase();
    const transaction = database.transaction(store, "readwrite");

    await Promise.all([
      promiseStore(transaction.objectStore(store)).put(value, key),
      transactionPromise(transaction)
    ]);
  }

  async delete(store: S, key: IDBValidKey): Promise<void> {
    const database = await this.#getDatabase();

    const transaction = database.transaction(store, "readwrite");

    await Promise.all([
      promiseStore(transaction.objectStore(store)).delete(key),
      transactionPromise(transaction)
    ]);
  }

  async getAllKeys(store: S): Promise<IDBValidKey[]> {
    const database = await this.#getDatabase();

    return promiseStore(database.transaction(store, "readonly").objectStore(store)).getAllKeys();
  }

  async #getDatabase(): Promise<IDBDatabase> {
    if (this.destroyed) {
      throw new Error(`${this.constructor.name}: storage was destroyed`);
    }

    const database = await this.#open();

    if (this.destroyed) {
      throw new Error(`${this.constructor.name}: storage was destroyed`);
    }

    return database;
  }

  #open(): Promise<IDBDatabase> {
    if (this.#dbPromise != null) {
      return this.#dbPromise;
    }

    const request = indexedDB.open(this.#dbName, this.#dbVersion);

    request.addEventListener("upgradeneeded", () => {
      const database = request.result;

      for (const store of this.#storeNames) {
        if (!database.objectStoreNames.contains(store)) {
          database.createObjectStore(store);
        }
      }
    });

    const pending = requestPromise(request);
    this.#dbPromise = pending;

    void pending.then((database) => {
      database.addEventListener("versionchange", () => {
        database.close();

        if (this.#dbPromise === pending) {
          this.#dbPromise = null;
        }
      });

    }, () => {
      if (this.#dbPromise === pending) {
        this.#dbPromise = null;
      }
    });

    return pending;
  }
}
