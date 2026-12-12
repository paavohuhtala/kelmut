/** One object store in its own IndexedDB database, opened on first use. */
export function objectStore(databaseName: string, storeName: string, options?: IDBObjectStoreParameters) {
  let created = false
  let database: Promise<IDBDatabase> | null = null
  const open = () =>
    (database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1)
      request.addEventListener('upgradeneeded', (e) => {
        created = e.oldVersion === 0
        request.result.createObjectStore(storeName, options)
      })
      request.addEventListener('success', () => resolve(request.result))
      request.addEventListener('error', () => reject(request.error))
    }))

  /** Runs `fn` in a transaction of its own and resolves with the last request's result once the transaction commits. */
  async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
    const transaction = (await open()).transaction(storeName, mode)
    const request = fn(transaction.objectStore(storeName))
    return new Promise<T>((resolve, reject) => {
      transaction.addEventListener('complete', () => resolve(request ? request.result : (undefined as T)))
      transaction.addEventListener('error', () => reject(transaction.error))
      transaction.addEventListener('abort', () => reject(transaction.error))
    })
  }

  return {
    run,
    /** Whether this page created the database, so it is the first visit. */
    wasCreated: async () => (await open(), created),
  }
}
