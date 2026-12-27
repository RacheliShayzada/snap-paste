import { useState, useEffect, useRef } from "react";
import { Store } from "@tauri-apps/plugin-store";
import { invoke } from "@tauri-apps/api/core";
import { SNIPPETS } from "../data/snippets";
import type { SnippetItem } from "../types/snippet";

const STORE_FILE = "snippets.json";
const STORE_KEY = "snippets";

interface SavedImageMetadata {
  id: string;
  width: number;
  height: number;
  size: number;
}

function normalizeSnippet(value: unknown): SnippetItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== 'number' || typeof item.title !== 'string') return null;
  if (
    item.type === 'image' && typeof item.imageId === 'string' &&
    typeof item.width === 'number' && typeof item.height === 'number' && typeof item.size === 'number'
  ) {
    if (!/^[0-9a-f]{64}$/.test(item.imageId) || item.width < 1 || item.height < 1 || item.width > 8192 || item.height > 8192 || item.width * item.height > 16_000_000 || item.size < 1 || item.size > 24 * 1024 * 1024) {
      return null;
    }
    return {
      type: 'image', id: item.id, title: item.title, imageId: item.imageId,
      width: item.width, height: item.height, size: item.size,
    };
  }
  return { type: 'text', id: item.id, title: item.title, content: typeof item.content === 'string' ? item.content : '' };
}

export function useSnippets() {
  const [snippets, setSnippets] = useState<SnippetItem[]>(SNIPPETS);
  const [ready, setReady] = useState(false);
  const storeRef = useRef<Store | null>(null);
  const snippetsRef = useRef(snippets);
  snippetsRef.current = snippets;

  const persist = async (updated: SnippetItem[]) => {
    const currentStore = storeRef.current;
    if (!currentStore) throw new Error('Snippet storage is not ready');
    await currentStore.set(STORE_KEY, updated);
    await currentStore.save();
  };

  useEffect(() => {
    let mounted = true;

    void (async () => {
      try {
        const s = await Store.load(STORE_FILE);
        if (!mounted) return;
        storeRef.current = s;

        const saved = await s.get<unknown[]>(STORE_KEY);
        const hasSavedList = Array.isArray(saved);
        const loaded = hasSavedList
          ? saved.map(normalizeSnippet).filter((item): item is SnippetItem => item !== null)
          : [...SNIPPETS];
        await s.set(STORE_KEY, loaded);
        await s.save();
        setSnippets(loaded);
        snippetsRef.current = loaded;
        try {
          await invoke('reconcile_saved_images', {
            referencedIds: loaded.flatMap((item) => item.type === 'image' ? [item.imageId] : []),
          });
        } catch (error) {
          console.warn('[useSnippets] saved image reconciliation failed:', error);
        }
      } catch (error) {
        console.error('[useSnippets] failed to initialize snippet storage:', error);
      } finally {
        if (mounted) setReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const addSnippet = async (title: string, content: string): Promise<void> => {
    const newItem: SnippetItem = { type: 'text', id: nextId(), title, content };
    const updated = [...snippetsRef.current, newItem];
    await persist(updated);
    snippetsRef.current = updated;
    setSnippets(updated);
  };

  const addImageSnippet = async (title: string, image: SavedImageMetadata): Promise<void> => {
    const newItem: SnippetItem = {
      type: 'image', id: nextId(), title,
      imageId: image.id, width: image.width, height: image.height, size: image.size,
    };
    const updated = [...snippetsRef.current, newItem];
    await persist(updated);
    snippetsRef.current = updated;
    setSnippets(updated);
  };

  const editSnippet = async (
    id: number,
    title: string,
    content?: string
  ): Promise<void> => {
    const updated = snippetsRef.current.map((item): SnippetItem => {
      if (item.id !== id) return item;
      return item.type === 'text'
        ? { ...item, title, content: content ?? item.content }
        : { ...item, title };
    });
    await persist(updated);
    snippetsRef.current = updated;
    setSnippets(updated);
  };

  const editImageSnippet = async (id: number, title: string, image: SavedImageMetadata): Promise<void> => {
    const updated = snippetsRef.current.map((item): SnippetItem => item.id === id && item.type === 'image'
      ? { ...item, title, imageId: image.id, width: image.width, height: image.height, size: image.size }
      : item);
    await persist(updated);
    snippetsRef.current = updated;
    setSnippets(updated);
    await reconcileImageAssets();
  };

  const deleteSnippet = async (id: number): Promise<void> => {
    const updated = snippetsRef.current.filter((s) => s.id !== id);
    await persist(updated);
    const deleted = snippetsRef.current.find((item) => item.id === id);
    snippetsRef.current = updated;
    setSnippets(updated);
    if (deleted?.type === 'image') {
      await reconcileImageAssets();
    }
  };

  const reorderSnippets = async (sourceIndex: number, destIndex: number): Promise<void> => {
    const updated = [...snippetsRef.current];
    const [moved] = updated.splice(sourceIndex, 1);
    updated.splice(destIndex, 0, moved);
    await persist(updated);
    setSnippets(updated);
    snippetsRef.current = updated;
  };

  const reconcileImageAssets = async (): Promise<void> => {
    const referencedIds = snippetsRef.current.flatMap((item) => item.type === 'image' ? [item.imageId] : []);
    try {
      await invoke('reconcile_saved_images', { referencedIds });
    } catch (error) {
      console.warn('[useSnippets] saved image reconciliation failed:', error);
    }
  };

  const nextId = () => Math.max(Date.now(), ...snippetsRef.current.map((item) => item.id + 1));

  return { snippets, ready, addSnippet, addImageSnippet, editSnippet, editImageSnippet, deleteSnippet, reorderSnippets, reconcileImageAssets };
}
