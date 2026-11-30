/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * 100% browser-local IndexedDB persistence (`nl_design_projects_v1`)
 * plus `.nldesign.json` export & import validation. Zero server persistence.
 */

import type { DesignProject, DesignUploadedAsset } from './design.types';

const DB_NAME = 'nl_design_projects_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_UPLOADS = 'uploads';
const LAST_ACTIVE_KEY = 'nl_design_last_project_id_v1';

const memoryProjects = new Map<string, DesignProject>();
const memoryUploads = new Map<string, DesignUploadedAsset>();

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDesignDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_UPLOADS)) {
          db.createObjectStore(STORE_UPLOADS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listSavedProjects(): Promise<DesignProject[]> {
  const db = await openDesignDb();
  if (!db) {
    return [...memoryProjects.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as DesignProject[]) : [];
        resolve(rows.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveProjectLocal(project: DesignProject): Promise<void> {
  const snapshot: DesignProject = { ...project, updatedAt: Date.now() };
  memoryProjects.set(snapshot.id, snapshot);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LAST_ACTIVE_KEY, snapshot.id);
    }
  } catch {
    /* ignore */
  }
  const db = await openDesignDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadProjectLocal(projectId: string): Promise<DesignProject | null> {
  const db = await openDesignDb();
  if (!db) {
    return memoryProjects.get(projectId) ?? null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(projectId);
      req.onsuccess = () => resolve((req.result as DesignProject | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadLastActiveProject(): Promise<DesignProject | null> {
  let lastId: string | null = null;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      lastId = window.localStorage.getItem(LAST_ACTIVE_KEY);
    }
  } catch {
    /* ignore */
  }
  if (lastId) {
    const exact = await loadProjectLocal(lastId);
    if (exact) return exact;
  }
  const all = await listSavedProjects();
  return all[0] ?? null;
}

export async function deleteProjectLocal(projectId: string): Promise<void> {
  memoryProjects.delete(projectId);
  const db = await openDesignDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listUploadedAssets(): Promise<DesignUploadedAsset[]> {
  const db = await openDesignDb();
  if (!db) {
    return [...memoryUploads.values()].sort((a, b) => b.createdAt - a.createdAt);
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_UPLOADS, 'readonly');
      const req = tx.objectStore(STORE_UPLOADS).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as DesignUploadedAsset[]) : [];
        resolve(rows.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function saveUploadedAsset(asset: DesignUploadedAsset): Promise<void> {
  memoryUploads.set(asset.id, asset);
  const db = await openDesignDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_UPLOADS, 'readwrite');
      tx.objectStore(STORE_UPLOADS).put(asset);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteUploadedAsset(assetId: string): Promise<void> {
  memoryUploads.delete(assetId);
  const db = await openDesignDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_UPLOADS, 'readwrite');
      tx.objectStore(STORE_UPLOADS).delete(assetId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function serializeDesignProjectJson(project: DesignProject): string {
  return JSON.stringify({ format: 'nl-design-v1', project }, null, 2);
}

export function parseDesignProjectJson(raw: string): DesignProject {
  const parsed = JSON.parse(raw) as unknown;
  const candidate =
    parsed && typeof parsed === 'object' && 'project' in parsed
      ? (parsed as { project: unknown }).project
      : parsed;

  if (!candidate || typeof candidate !== 'object') {
    throw new Error('Invalid .nldesign.json file.');
  }
  const proj = candidate as Partial<DesignProject>;
  if (
    typeof proj.id !== 'string' ||
    typeof proj.title !== 'string' ||
    typeof proj.width !== 'number' ||
    typeof proj.height !== 'number' ||
    !Array.isArray(proj.pages) ||
    proj.pages.length === 0
  ) {
    throw new Error('Missing required project dimensions or pages in .nldesign.json.');
  }
  return {
    id: proj.id,
    title: proj.title,
    presetKind: proj.presetKind ?? 'custom',
    width: Math.max(64, Math.min(8000, Math.round(proj.width))),
    height: Math.max(64, Math.min(8000, Math.round(proj.height))),
    pages: proj.pages,
    updatedAt: Date.now(),
  };
}
