/**
 * Preferencias de comodidad guardadas en este navegador (meta diaria, último conjunto visitado).
 * El almacenamiento puede no existir o fallar (modo privado, datos bloqueados): todo va en try/catch
 * y la app funciona igual sin él. Nunca se guarda aquí nada que deba sobrevivir o compartirse.
 */
const PREFIX = 'english-learning:';

export function readPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writePref<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Sin almacenamiento: la preferencia vale solo durante esta visita.
  }
}

export function removePref(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // Nada que limpiar.
  }
}
