import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "./index";
import { users } from "./schema";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: "audience" | "creator";
  createdAt: string;
}

const LOCAL_USERS_FILE = path.join(process.cwd(), ".mindframe-users.json");

function readLocalUsers(): UserRecord[] {
  try {
    if (!fs.existsSync(LOCAL_USERS_FILE)) return [];
    const raw = fs.readFileSync(LOCAL_USERS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalUsers(list: UserRecord[]): void {
  fs.writeFileSync(LOCAL_USERS_FILE, JSON.stringify(list, null, 2), "utf-8");
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalized = email.trim().toLowerCase();
  const db = getDb();
  if (db) {
    const rows = await db.select().from(users).where(eq(users.email, normalized)).limit(1);
    if (!rows[0]) return null;
    return {
      id: rows[0].id,
      email: rows[0].email,
      name: rows[0].name,
      passwordHash: rows[0].passwordHash,
      role: rows[0].role,
      createdAt: rows[0].createdAt.toISOString(),
    };
  }

  return readLocalUsers().find((u) => u.email === normalized) ?? null;
}

export async function createUser(params: {
  email: string;
  name: string;
  passwordHash: string;
  role: "audience" | "creator";
}): Promise<UserRecord> {
  const normalized = params.email.trim().toLowerCase();
  const record: UserRecord = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    email: normalized,
    name: params.name.trim(),
    passwordHash: params.passwordHash,
    role: params.role,
    createdAt: new Date().toISOString(),
  };

  const db = getDb();
  if (db) {
    await db.insert(users).values({
      id: record.id,
      email: record.email,
      name: record.name,
      passwordHash: record.passwordHash,
      role: record.role,
    });
    return record;
  }

  const list = readLocalUsers();
  list.push(record);
  writeLocalUsers(list);
  return record;
}
