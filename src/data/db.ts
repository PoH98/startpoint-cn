import type { Statement } from "better-sqlite3";
import getDatabase, { Database } from ".";

export function getDb() {
    return getDatabase(Database.WDFP_DATA);
}

// Reuse compiled SQL per connection. Always read the current row so revocations
// and account changes take effect on the next lookup.
export function prepareLookup(sql: string) {
    const statements = new WeakMap<ReturnType<typeof getDb>, Statement>()
    return () => {
        const db = getDb()
        let statement = statements.get(db)
        if (!statement) {
            statement = db.prepare(sql)
            statements.set(db, statement)
        }
        return statement
    }
}
