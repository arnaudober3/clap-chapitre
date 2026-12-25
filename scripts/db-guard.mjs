// Decides whether a piece of SQL only reads. Used by db-query.mjs to keep
// production read-only unless --write is passed explicitly.
//
// D1 has no read-only users, so this check is the guard. It errs on the side of
// refusing: a SELECT that calls replace() is fine, anything that could change a
// row, a table or the schema is not.

const READ = /^(select|with|explain|pragma\s+(table_info|table_list|table_xinfo|index_list|index_info|foreign_key_list)\b)/i
const WRITE = /\b(insert|update|delete|drop|alter|create|attach|detach|vacuum|reindex|truncate)\b|\breplace\b(?!\s*\()/i

// Comments and string literals are blanked first, so a word like "update" inside
// a quoted value or a comment never counts as a statement.
function clean(sql) {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''")
}

export function statements(sql) {
  return clean(String(sql))
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function isReadOnly(sql) {
  const list = statements(sql)
  return list.length > 0 && list.every((s) => READ.test(s) && !WRITE.test(s))
}
