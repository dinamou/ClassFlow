import { Account, Client, Storage, TablesDB } from "appwrite";

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT?.trim();
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID?.trim();

export const appwriteConfigured = Boolean(endpoint && projectId);

const client = appwriteConfigured
  ? new Client().setEndpoint(endpoint!).setProject(projectId!)
  : null;

export const appwriteClient = client;
export const appwriteAccount = client ? new Account(client) : null;
export const appwriteTables = client ? new TablesDB(client) : null;
export const appwriteStorage = client ? new Storage(client) : null;

/** Cloud services remain optional until a teacher signs in and the project is configured. */
export function requireAppwrite() {
  if (!client || !appwriteAccount || !appwriteTables || !appwriteStorage) {
    throw new Error("Appwrite is not configured. Add the VITE_APPWRITE environment variables.");
  }
  return { client, account: appwriteAccount, tables: appwriteTables, storage: appwriteStorage };
}
